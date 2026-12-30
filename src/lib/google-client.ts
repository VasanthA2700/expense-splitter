/**
 * The public OAuth client ID for Google sign-in and Google Drive, shared by all
 * our apps. Not a secret. Unset means the Google features are hidden.
 */
export function googleClientId() {
  return process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID?.trim() || ''
}
