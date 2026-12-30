'use client'

// Browser side of Google Identity Services: the "Sign in with Google" button
// and the popup that lets the app create files in the user's Google Drive.
// Only the public client ID is used here.

export const GOOGLE_CLIENT_ID = process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID ?? ''
/** Only the files this app creates; it can't see anything else in Drive. */
export const DRIVE_FILE_SCOPE = 'https://www.googleapis.com/auth/drive.file'

type TokenResponse = {
  access_token?: string
  expires_in?: number
  scope?: string
  error?: string
  error_description?: string
}

declare global {
  interface Window {
    google?: {
      accounts: {
        id: {
          initialize: (cfg: {
            client_id: string
            callback: (r: { credential?: string }) => void
            ux_mode?: 'popup' | 'redirect'
            use_fedcm_for_button?: boolean
          }) => void
          renderButton: (el: HTMLElement, opts: Record<string, unknown>) => void
        }
        oauth2: {
          initTokenClient: (cfg: {
            client_id: string
            scope: string
            callback: (r: TokenResponse) => void
            error_callback?: (e: { type: string; message?: string }) => void
          }) => { requestAccessToken: (o?: { login_hint?: string }) => void }
        }
      }
    }
  }
}

let loading: Promise<void> | null = null

export function loadGoogle(): Promise<void> {
  if (window.google?.accounts) return Promise.resolve()
  loading ??= new Promise<void>((resolve, reject) => {
    const s = document.createElement('script')
    s.src = 'https://accounts.google.com/gsi/client'
    s.async = true
    s.onload = () => resolve()
    s.onerror = () => {
      loading = null
      reject(new Error('google-unreachable'))
    }
    document.head.appendChild(s)
  })
  return loading
}

let driveToken: { token: string; expiresAt: number } | null = null

/**
 * A short-lived token for creating files in Drive. Opens Google's popup the
 * first time, so call it from a tap. Kept in memory only.
 */
export async function getDriveToken(): Promise<string> {
  if (driveToken && driveToken.expiresAt - 60_000 > Date.now())
    return driveToken.token
  if (!GOOGLE_CLIENT_ID) throw new Error('google-not-configured')
  await loadGoogle()
  return new Promise((resolve, reject) => {
    window
      .google!.accounts.oauth2.initTokenClient({
        client_id: GOOGLE_CLIENT_ID,
        scope: DRIVE_FILE_SCOPE,
        callback: (r) => {
          if (r.error || !r.access_token) return reject(new Error('cancelled'))
          if (r.scope && !r.scope.split(' ').includes(DRIVE_FILE_SCOPE))
            return reject(new Error('cancelled'))
          driveToken = {
            token: r.access_token,
            expiresAt: Date.now() + (r.expires_in ?? 3600) * 1000,
          }
          resolve(r.access_token)
        },
        error_callback: (e) =>
          reject(
            new Error(
              e.type === 'popup_failed_to_open' ? 'blocked' : 'cancelled',
            ),
          ),
      })
      .requestAccessToken()
  })
}

export function forgetDriveToken() {
  driveToken = null
}

export type SavedSheet = { id: string; webViewLink: string }

/**
 * Upload a CSV as a Google Sheet in the user's Drive, or replace the contents
 * of the sheet saved last time so its link keeps working.
 */
export async function saveCsvAsSheet(
  csv: string,
  name: string,
  existingId?: string,
): Promise<SavedSheet> {
  const token = await getDriveToken()
  const boundary = 'splitter' + Math.random().toString(36).slice(2)
  const meta = existingId
    ? { name }
    : { name, mimeType: 'application/vnd.google-apps.spreadsheet' }
  const body =
    `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(meta)}\r\n` +
    `--${boundary}\r\nContent-Type: text/csv; charset=UTF-8\r\n\r\n${csv}\r\n--${boundary}--`
  const url = existingId
    ? `https://www.googleapis.com/upload/drive/v3/files/${encodeURIComponent(existingId)}?uploadType=multipart&fields=id,webViewLink`
    : 'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,webViewLink'
  const res = await fetch(url, {
    method: existingId ? 'PATCH' : 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': `multipart/related; boundary=${boundary}`,
    },
    body,
  })
  if (res.status === 401) {
    forgetDriveToken()
    throw new Error('expired')
  }
  // The sheet was deleted or is no longer ours: make a new one.
  if (existingId && (res.status === 404 || res.status === 403))
    return saveCsvAsSheet(csv, name)
  if (!res.ok) throw new Error(`drive-${res.status}`)
  return (await res.json()) as SavedSheet
}
