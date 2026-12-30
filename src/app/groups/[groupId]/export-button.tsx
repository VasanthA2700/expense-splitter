'use client'

import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { ToastAction } from '@/components/ui/toast'
import { useToast } from '@/components/ui/use-toast'
import { useAnalytics } from '@/lib/analytics/context'
import {
  getDriveToken,
  GOOGLE_CLIENT_ID,
  loadGoogle,
  saveCsvAsSheet,
} from '@/lib/google-gis'
import { Download, FileDown, FileJson, Sheet } from 'lucide-react'
import { useTranslations } from 'next-intl'
import Link from 'next/link'

const sheetKey = (groupId: string) => `drive-sheet:${groupId}`

/** "Goa trip" from the CSV's file name, "Spliit Export - Goa trip - 2026-12-30.csv". */
function groupNameFrom(disposition: string | null) {
  // filename* only appears when the name has non-ASCII characters.
  const star = /filename\*=UTF-8''([^;]+)/i.exec(disposition ?? '')
  const plain = /filename="([^"]+)"/i.exec(disposition ?? '')
  const file = star ? decodeURIComponent(star[1]) : (plain?.[1] ?? '')
  return (
    file
      .replace(/^Spliit Export - /, '')
      .replace(/ - \d{4}-\d{2}-\d{2}\.csv$/, '') || 'Splitter'
  )
}

export default function ExportButton({ groupId }: { groupId: string }) {
  const t = useTranslations('Expenses')
  const sendEvent = useAnalytics()
  const { toast } = useToast()
  const trackExport = (format: 'csv' | 'json' | 'drive') =>
    sendEvent(
      { event: 'group: export expenses', props: { format } },
      `/groups/${groupId}/expenses`,
    )
  return (
    // Load Google's script as the menu opens, so the tap on "Save to Google
    // Drive" can open Google's window straight away.
    <DropdownMenu
      onOpenChange={(open) => {
        if (open && GOOGLE_CLIENT_ID) loadGoogle().catch(() => {})
      }}
    >
      <DropdownMenuTrigger asChild>
        <Button title={t('export')} variant="secondary" size="icon">
          <Download className="w-4 h-4" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent>
        <DropdownMenuItem asChild>
          <Link
            prefetch={false}
            href={`/groups/${groupId}/expenses/export/json`}
            target="_blank"
            title={t('exportJson')}
            onClick={() => trackExport('json')}
          >
            <div className="flex items-center gap-2">
              <FileJson className="w-4 h-4" />
              <p>{t('exportJson')}</p>
            </div>
          </Link>
        </DropdownMenuItem>
        <DropdownMenuItem asChild>
          <Link
            prefetch={false}
            href={`/groups/${groupId}/expenses/export/csv`}
            target="_blank"
            title={t('exportCsv')}
            onClick={() => trackExport('csv')}
          >
            <div className="flex items-center gap-2">
              <FileDown className="w-4 h-4" />
              <p>{t('exportCsv')}</p>
            </div>
          </Link>
        </DropdownMenuItem>
        {GOOGLE_CLIENT_ID && (
          <DropdownMenuItem
            onSelect={async () => {
              trackExport('drive')
              toast({ description: t('savingToDrive') })
              try {
                // Ask for access first: reading the CSV before opening Google's
                // window would use up the tap that lets the popup open.
                await getDriveToken()
                const res = await fetch(
                  `/groups/${groupId}/expenses/export/csv`,
                )
                if (!res.ok) throw new Error('export')
                const csv = (await res.text()).replace(/^\uFEFF/, '')
                const name = `${groupNameFrom(res.headers.get('content-disposition'))} – expenses`
                const saved = await saveCsvAsSheet(
                  csv,
                  name,
                  localStorage.getItem(sheetKey(groupId)) ?? undefined,
                )
                localStorage.setItem(sheetKey(groupId), saved.id)
                toast({
                  description: t('savedToDrive'),
                  action: (
                    <ToastAction
                      altText={t('openSheet')}
                      onClick={() =>
                        window.open(saved.webViewLink, '_blank', 'noopener')
                      }
                    >
                      {t('openSheet')}
                    </ToastAction>
                  ),
                })
              } catch (error) {
                toast({
                  description: t(
                    error instanceof Error && error.message === 'blocked'
                      ? 'driveBlocked'
                      : 'driveFailed',
                  ),
                  variant: 'destructive',
                })
              }
            }}
          >
            <div className="flex items-center gap-2">
              <Sheet className="w-4 h-4" />
              <p>{t('saveToDrive')}</p>
            </div>
          </DropdownMenuItem>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
