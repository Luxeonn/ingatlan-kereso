import type { FC, ReactNode } from 'react'
import { Building2, Sparkles, TrendingDown } from 'lucide-react'
import type { DashboardResponseDto } from '../../types/api'
import type { IngatlanItem } from '../../types/property'
import { isItemBargain, isListingNew } from '../../utils/listingFilters'
import { formatPricePerSqm, getTotalSourceListingsCount } from '../../utils/formatters'
import { useFilterStore } from '../../store/useFilterStore'
import { useUiStore } from '../../store/useUiStore'
import { cn } from '../../utils/cn'

interface MultiSourceNoticeProps {
  itemsCount: number
  totalSourceListingsCount: number
  serverFilteredCount?: number
  medianPricePerSqm?: number | null
  compact?: boolean
}

const MultiSourceNotice: FC<MultiSourceNoticeProps> = ({
  itemsCount,
  totalSourceListingsCount,
  serverFilteredCount,
  medianPricePerSqm,
  compact = false,
}) => {
  const mergedDuplicatesCount = Math.max(0, totalSourceListingsCount - itemsCount)
  const hasFiltered = serverFilteredCount !== undefined && serverFilteredCount > 0
  const hasMedian =
    medianPricePerSqm !== null && medianPricePerSqm !== undefined && medianPricePerSqm > 0
  if (mergedDuplicatesCount === 0 && !hasFiltered && !hasMedian) return null

  return (
    <div
      data-testid="multi-source-summary-notice"
      className={cn(
        'border border-[#0071e3]/20 bg-[#0071e3]/8 text-[#005bb5] tabular-nums',
        compact
          ? 'w-full rounded-xl px-2.5 py-1.5 text-[11px] leading-snug'
          : 'inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs',
      )}
    >
      <span>
        <strong className="font-bold text-[#005bb5]">{itemsCount} egyedi ingatlan</strong>
        {mergedDuplicatesCount > 0 && (
          <> ({totalSourceListingsCount} hirdetésből · {mergedDuplicatesCount} összevonva)</>
        )}
        {hasFiltered && (
          <> · <strong className="font-bold text-[#005bb5]">{serverFilteredCount} szűrt</strong></>
        )}
        {hasMedian && (
          <> · Medián m² ár: <strong className="font-bold text-[#005bb5]">{formatPricePerSqm(medianPricePerSqm)}</strong></>
        )}
      </span>
    </div>
  )
}

export type MarketStatsLayout = 'horizontal' | 'sidebar' | 'rail'

interface MarketStatsBarProps {
  data: DashboardResponseDto | null
  sessionViewedUrls?: ReadonlySet<string>
  rawItems?: IngatlanItem[]
  serverFilteredCount?: number
  medianPricePerSqm?: number | null
  showMultiSourceSummary?: boolean
  layout?: MarketStatsLayout
}

function resolveActiveKpiCounts(
  data: DashboardResponseDto,
  sessionViewedUrls?: ReadonlySet<string>,
): { total: number; newCount: number; bargainCount: number } {
  const items = data.items
  if (Array.isArray(items) && items.length > 0) {
    const activeItems = items.filter((item) => !item.hidden)
    return {
      total: activeItems.length,
      newCount: activeItems.filter((item) => isListingNew(item, sessionViewedUrls)).length,
      bargainCount: activeItems.filter(isItemBargain).length,
    }
  }
  const statsBargainCount = data.marketStats?.bargainCount
  return {
    total: data.totalFound ?? 0,
    newCount: data.newCount ?? 0,
    bargainCount:
      statsBargainCount !== null && statsBargainCount !== undefined ? statsBargainCount : 0,
  }
}

interface KpiPillButtonProps {
  testId: string
  label: string
  count: number
  isActive: boolean
  activeLabel: string
  inactiveLabel: string
  activeClasses: string
  iconBoxClass: string
  activePillClass: string
  icon: ReactNode
  layout: MarketStatsLayout
  onClick: () => void
}

const KpiPillButton: FC<KpiPillButtonProps> = ({
  testId,
  label,
  count,
  isActive,
  activeLabel,
  inactiveLabel,
  activeClasses,
  iconBoxClass,
  activePillClass,
  icon,
  layout,
  onClick,
}) => {
  if (layout === 'rail') {
    const titleText = `${label}: ${count} db (${isActive ? activeLabel : inactiveLabel})`
    return (
      <button
        type="button"
        data-testid={testId}
        aria-pressed={isActive}
        aria-label={titleText}
        title={titleText}
        onClick={onClick}
        className={cn(
          'inline-flex w-10 flex-col items-center justify-center gap-0.5 rounded-xl border py-1.5 transition-all cursor-pointer tabular-nums',
          isActive
            ? activeClasses
            : 'border-[var(--border-hairline)] bg-white/75 text-[var(--text-primary)] hover:border-[#0071e3]/35',
        )}
      >
        <span className={cn('flex h-5 w-5 shrink-0 items-center justify-center rounded-full', iconBoxClass)}>
          {icon}
        </span>
        <span className="text-[10px] font-extrabold leading-none text-[var(--text-primary)]">
          {count}
        </span>
        <span className="sr-only">
          {label} {count} db
        </span>
      </button>
    )
  }

  if (layout === 'sidebar') {
    return (
      <button
        type="button"
        data-testid={testId}
        aria-pressed={isActive}
        onClick={onClick}
        className={cn(
          'flex w-full items-center justify-between gap-2 rounded-xl border px-2.5 py-1.5 text-left transition-all cursor-pointer',
          isActive
            ? activeClasses
            : 'border-[var(--border-hairline)] bg-white/75 text-[var(--text-primary)] hover:border-[#0071e3]/35',
        )}
      >
        <span className="flex min-w-0 items-center gap-2">
          <span className={cn('flex h-5 w-5 shrink-0 items-center justify-center rounded-full', iconBoxClass)}>
            {icon}
          </span>
          <span className="truncate text-[11px] font-semibold text-[var(--text-secondary)]">
            {label}
          </span>
        </span>
        <span className="flex shrink-0 items-center gap-1.5">
          <span className="text-xs font-extrabold text-[var(--text-primary)] tabular-nums">
            {count} db
          </span>
          <span
            className={cn(
              'rounded-full px-1.5 py-0.5 text-[10px] font-bold leading-none',
              isActive ? activePillClass : 'bg-black/5 text-[var(--text-secondary)]',
            )}
          >
            {isActive ? activeLabel : inactiveLabel}
          </span>
        </span>
      </button>
    )
  }

  return (
    <button
      type="button"
      data-testid={testId}
      aria-pressed={isActive}
      onClick={onClick}
      className={cn(
        'inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-left transition-all cursor-pointer whitespace-nowrap',
        isActive
          ? activeClasses
          : 'border-[var(--border-hairline)] bg-white/75 text-[var(--text-primary)] hover:border-[#0071e3]/35',
      )}
    >
      <span className={cn('flex h-6 w-6 shrink-0 items-center justify-center rounded-full', iconBoxClass)}>
        {icon}
      </span>
      <span className="text-xs font-semibold text-[var(--text-secondary)]">{label}</span>
      <span className="text-xs font-extrabold text-[var(--text-primary)] tabular-nums">{count} db</span>
      <span
        className={cn(
          'rounded-full px-1.5 py-0.5 text-[10px] font-bold leading-none',
          isActive ? activePillClass : 'bg-black/5 text-[var(--text-secondary)]',
        )}
      >
        {isActive ? activeLabel : inactiveLabel}
      </span>
    </button>
  )
}

export const MarketStatsBar: FC<MarketStatsBarProps> = ({
  data,
  sessionViewedUrls,
  rawItems,
  serverFilteredCount,
  medianPricePerSqm,
  showMultiSourceSummary = true,
  layout = 'horizontal',
}) => {
  const { onlyNew, setOnlyNew, onlyBargain, setOnlyBargain } = useFilterStore()
  const { setDashboardTab, setListingSubView } = useUiStore()

  if (!data) return null

  const { total, newCount, bargainCount } = resolveActiveKpiCounts(data, sessionViewedUrls)
  const isAllActive = !onlyNew && !onlyBargain
  const summaryItems = rawItems ?? data.items ?? []
  const totalSourceListingsCount = getTotalSourceListingsCount(summaryItems)

  const focusListingsView = () => {
    setDashboardTab('listings')
    setListingSubView('listings')
  }

  const containerClass =
    layout === 'rail'
      ? 'flex w-[56px] shrink-0 flex-col items-center gap-1.5 rounded-2xl glass-chrome px-2 py-2.5'
      : layout === 'sidebar'
        ? 'flex w-[304px] shrink-0 flex-col gap-2 rounded-2xl glass-chrome p-2.5'
        : 'flex flex-wrap items-center justify-between gap-2.5 rounded-2xl glass-surface px-3.5 py-2'

  const groupClass =
    layout === 'rail'
      ? 'flex flex-col items-center gap-1.5'
      : layout === 'sidebar'
        ? 'flex flex-col gap-1.5'
        : 'flex flex-wrap items-center gap-2'

  return (
    <div
      data-testid="market-stats-bar"
      data-layout={layout}
      role="region"
      aria-label="Piaci gyorsösszegző szűrők"
      className={containerClass}
    >
      <div className={groupClass}>
        <KpiPillButton
          testId="kpi-filter-all"
          label="Összes Találat"
          count={total}
          isActive={isAllActive}
          activeLabel="Aktív"
          inactiveLabel="Mind"
          activeClasses="border-[#0071e3]/45 bg-[#0071e3]/10 ring-1 ring-[#0071e3]/20"
          iconBoxClass="bg-[#0071e3]/12 text-[#0071e3]"
          activePillClass="bg-[#0071e3] text-white"
          icon={<Building2 className="h-3.5 w-3.5" />}
          layout={layout}
          onClick={() => {
            setOnlyNew(false)
            setOnlyBargain(false)
            focusListingsView()
          }}
        />

        <KpiPillButton
          testId="kpi-filter-new"
          label="Új Felfedezés"
          count={newCount}
          isActive={onlyNew}
          activeLabel="Szűrt"
          inactiveLabel="Szűrés"
          activeClasses="border-emerald-500/45 bg-emerald-500/10 ring-1 ring-emerald-500/20"
          iconBoxClass="bg-[var(--status-bargain-bg)] text-[var(--status-bargain-fg)]"
          activePillClass="bg-[var(--status-bargain-bg)] text-[var(--status-bargain-fg)]"
          icon={<Sparkles className="h-3.5 w-3.5" />}
          layout={layout}
          onClick={() => {
            const next = !onlyNew
            setOnlyNew(next)
            if (next) focusListingsView()
          }}
        />

        <KpiPillButton
          testId="kpi-filter-bargain"
          label="Alkalmi Vételek"
          count={bargainCount}
          isActive={onlyBargain}
          activeLabel="Szűrt"
          inactiveLabel="Szűrés"
          activeClasses="border-amber-500/45 bg-amber-500/10 ring-1 ring-amber-500/20"
          iconBoxClass="bg-amber-500/12 text-amber-700"
          activePillClass="bg-[var(--status-warn-bg)] text-[var(--status-warn-fg)]"
          icon={<TrendingDown className="h-3.5 w-3.5" />}
          layout={layout}
          onClick={() => {
            const next = !onlyBargain
            setOnlyBargain(next)
            if (next) focusListingsView()
          }}
        />
      </div>

      {showMultiSourceSummary && layout !== 'rail' && (
        <MultiSourceNotice
          itemsCount={summaryItems.length}
          totalSourceListingsCount={totalSourceListingsCount}
          serverFilteredCount={serverFilteredCount}
          medianPricePerSqm={medianPricePerSqm}
          compact={layout === 'sidebar'}
        />
      )}
    </div>
  )
}
