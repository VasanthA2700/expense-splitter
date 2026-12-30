'use client'

import { cn } from '@/lib/utils'
import {
  Activity,
  BarChart3,
  Info,
  Receipt,
  Scale,
  Settings,
} from 'lucide-react'
import { useTranslations } from 'next-intl'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { ComponentType } from 'react'

type Props = {
  groupId: string
}

export function GroupTabs({ groupId }: Props) {
  const t = useTranslations()
  const pathname = usePathname()
  const value =
    pathname.replace(/\/groups\/[^\/]+\/([^/]+).*/, '$1') || 'expenses'

  const tabs: { value: string; label: string; Icon: ComponentType<any> }[] = [
    { value: 'expenses', label: t('Expenses.title'), Icon: Receipt },
    { value: 'balances', label: t('Balances.title'), Icon: Scale },
    { value: 'information', label: t('Information.title'), Icon: Info },
    { value: 'stats', label: t('Stats.title'), Icon: BarChart3 },
    { value: 'activity', label: t('Activity.title'), Icon: Activity },
    { value: 'edit', label: t('Settings.title'), Icon: Settings },
  ]

  // On a phone all six fit in one row as icon-over-label buttons, like an
  // app's tab bar; from sm up they are the usual pills with full names.
  return (
    <nav
      aria-label={t('Groups.tabsLabel')}
      className="-mx-2 grid grid-cols-6 gap-0.5 sm:mx-0 sm:flex sm:gap-1"
    >
      {tabs.map(({ value: tab, label, Icon }) => {
        const active = tab === value
        return (
          <Link
            key={tab}
            href={`/groups/${groupId}/${tab}`}
            aria-current={active ? 'page' : undefined}
            aria-label={label}
            className={cn(
              'flex min-w-0 flex-col items-center gap-1 rounded-xl px-1 py-1.5 text-[11px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:shrink-0 sm:flex-row sm:gap-1.5 sm:rounded-full sm:px-3.5 sm:py-2 sm:text-sm',
              active
                ? 'bg-foreground text-background'
                : 'text-muted-foreground hover:bg-secondary hover:text-foreground',
            )}
          >
            <Icon className="h-5 w-5 sm:h-4 sm:w-4" />
            <span className="max-w-full truncate sm:hidden">
              {t(`Groups.tabsShort.${tab}`)}
            </span>
            <span className="hidden sm:inline">{label}</span>
          </Link>
        )
      })}
    </nav>
  )
}
