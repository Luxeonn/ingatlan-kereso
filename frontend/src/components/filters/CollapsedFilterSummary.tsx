import type { FC } from 'react'
import {
  MapPin,
  Home,
  Coins,
  Ruler,
  Globe,
  SlidersHorizontal,
  ChevronRight,
} from 'lucide-react'
import { DEFAULT_PORTALS } from '../../store/useFilterStore'

export interface CollapsedFilterSummaryProps {
  citiesSummary: string
  typeLabel: string
  minPriceMillion: number
  maxPriceMillion: number
  minArea: number
  maxArea: number
  portalsCount: number
  onExpand: () => void
}

export const CollapsedFilterSummary: FC<CollapsedFilterSummaryProps> = ({
  citiesSummary,
  typeLabel,
  minPriceMillion,
  maxPriceMillion,
  minArea,
  maxArea,
  portalsCount,
  onExpand,
}) => {
  const priceLabel = `${minPriceMillion} - ${maxPriceMillion} M Ft`
  const areaLabel = `${minArea} - ${maxArea} m²`
  const portalsLabel = `${portalsCount}/${DEFAULT_PORTALS.length} portál`

  return (
    <div
      data-testid="collapsed-filter-summary"
      className="flex w-[56px] shrink-0 flex-col items-center gap-2.5 px-2 py-3 text-xs text-[var(--text-secondary)] tabular-nums"
    >
      <button
        type="button"
        data-testid="sidebar-toggle-btn"
        onClick={onExpand}
        aria-expanded={false}
        aria-label="Kibontás"
        title="Szűrőpanel kibontása"
        className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#0071e3] text-white shadow-xs transition-colors hover:bg-[#0077ed] cursor-pointer"
      >
        <ChevronRight className="h-4 w-4" />
        <span className="sr-only">Kibontás</span>
      </button>

      <div className="h-px w-7 bg-[var(--border-hairline)]" aria-hidden="true" />

      <div className="flex flex-col items-center gap-2">
        <button
          type="button"
          onClick={onExpand}
          title={`Település: ${citiesSummary}`}
          aria-label={`Település: ${citiesSummary}`}
          className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[var(--border-hairline)] bg-white/75 text-[var(--text-primary)] hover:border-[#0071e3]/40 transition-colors cursor-pointer"
        >
          <MapPin className="h-4 w-4 shrink-0 text-[#0071e3]" />
          <span className="sr-only">{citiesSummary}</span>
        </button>

        <button
          type="button"
          onClick={onExpand}
          title={`Típus: ${typeLabel}`}
          aria-label={`Típus: ${typeLabel}`}
          className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[var(--border-hairline)] bg-white/75 hover:border-[#0071e3]/40 hover:text-[var(--text-primary)] transition-colors cursor-pointer"
        >
          <Home className="h-4 w-4 shrink-0 text-amber-700" />
          <span className="sr-only">{typeLabel}</span>
        </button>

        <button
          type="button"
          onClick={onExpand}
          title={`Ár: ${priceLabel}`}
          aria-label={`Ár: ${priceLabel}`}
          className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[var(--border-hairline)] bg-white/75 hover:border-[#0071e3]/40 hover:text-[var(--text-primary)] transition-colors cursor-pointer"
        >
          <Coins className="h-4 w-4 shrink-0 text-emerald-700" />
          <span className="sr-only">{priceLabel}</span>
        </button>

        <button
          type="button"
          onClick={onExpand}
          title={`Alapterület: ${areaLabel}`}
          aria-label={`Alapterület: ${areaLabel}`}
          className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[var(--border-hairline)] bg-white/75 hover:border-[#0071e3]/40 hover:text-[var(--text-primary)] transition-colors cursor-pointer"
        >
          <Ruler className="h-4 w-4 shrink-0 text-purple-700" />
          <span className="sr-only">{areaLabel}</span>
        </button>

        <button
          type="button"
          onClick={onExpand}
          title={`Portálok: ${portalsLabel}`}
          aria-label={`Portálok: ${portalsLabel}`}
          className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[var(--border-hairline)] bg-white/75 hover:border-[#0071e3]/40 hover:text-[var(--text-primary)] transition-colors cursor-pointer"
        >
          <Globe className="h-4 w-4 shrink-0 text-[#0071e3]" />
          <span className="sr-only">{portalsLabel}</span>
        </button>
      </div>

      <div className="h-px w-7 bg-[var(--border-hairline)]" aria-hidden="true" />

      <div className="flex flex-col items-center gap-1.5 py-0.5 text-[var(--text-tertiary)] select-none" aria-hidden="true">
        <SlidersHorizontal className="h-3.5 w-3.5 text-[#0071e3]/80" />
        <span className="text-[10px] font-bold uppercase tracking-[0.18em] [writing-mode:vertical-rl] rotate-180">
          Szűrők
        </span>
      </div>
    </div>
  )
}
