import type { FC, ReactNode } from 'react'
import {
  CheckCircle,
  AlertTriangle,
  XCircle,
  ShieldAlert,
  Clock,
  Layers,
  ExternalLink,
} from 'lucide-react'
import type { PortalStatusDto } from '../../types/portal'
import { cn } from '../../utils/cn'
import { openExternalUrl } from '../../utils/formatters'

interface PortalStatusCardProps {
  portal: PortalStatusDto
  onOpenImport: () => void
}

function getStatusTheme(status: string): {
  badge: string
  messageBox: string
  borderAccent: string
  iconBg: string
} {
  if (status === 'SUCCESS') {
    return {
      badge: 'bg-[var(--status-bargain-bg)] text-[var(--status-bargain-fg)] border-emerald-500/30',
      messageBox: 'bg-[var(--status-bargain-bg)] text-[var(--status-bargain-fg)] border-emerald-500/25',
      borderAccent: 'border-l-4 border-l-emerald-500',
      iconBg: 'bg-emerald-500/12 text-emerald-700',
    }
  }
  if (status === 'BOT_PROTECTED') {
    return {
      badge: 'bg-[var(--status-warn-bg)] text-[var(--status-warn-fg)] border-amber-500/30',
      messageBox: 'bg-[var(--status-warn-bg)] text-[var(--status-warn-fg)] border-amber-500/25',
      borderAccent: 'border-l-4 border-l-amber-500',
      iconBg: 'bg-amber-500/12 text-amber-700',
    }
  }
  if (status === 'EMPTY') {
    return {
      badge: 'bg-slate-100 text-slate-700 border-slate-300',
      messageBox: 'bg-slate-100/90 text-slate-700 border-slate-300',
      borderAccent: 'border-l-4 border-l-slate-400',
      iconBg: 'bg-slate-500/12 text-slate-700',
    }
  }
  return {
    badge: 'bg-[var(--status-danger-bg)] text-[var(--status-danger-fg)] border-rose-500/30',
    messageBox: 'bg-[var(--status-danger-bg)] text-[var(--status-danger-fg)] border-rose-500/25',
    borderAccent: 'border-l-4 border-l-rose-500',
    iconBg: 'bg-rose-500/12 text-rose-700',
  }
}

function renderStatusIcon(status: string): ReactNode {
  if (status === 'SUCCESS') return <CheckCircle className="h-5 w-5" />
  if (status === 'BOT_PROTECTED') return <ShieldAlert className="h-5 w-5" />
  if (status === 'EMPTY') return <Layers className="h-5 w-5" />
  return <XCircle className="h-5 w-5" />
}

function renderMessageIcon(status: string): ReactNode {
  if (status === 'SUCCESS') return <CheckCircle className="h-4 w-4 shrink-0" />
  if (status === 'EMPTY') return <Layers className="h-4 w-4 shrink-0" />
  return <AlertTriangle className="h-4 w-4 shrink-0" />
}

const PortalCardFooterActions: FC<{ portal: PortalStatusDto; onOpenImport: () => void }> = ({
  portal: p,
  onOpenImport,
}) => {
  if (!p.fallbackUrl && p.portalId !== 'ingatlancom') return null
  return (
    <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-hairline)] pt-2.5">
      {p.fallbackUrl ? (
        <span
          className="truncate font-mono text-[11px] text-[#42526b] max-w-[55%]"
          title={p.fallbackUrl}
        >
          {p.fallbackUrl}
        </span>
      ) : (
        <span />
      )}
      <div className="flex flex-wrap items-center gap-2 ml-auto">
        {p.portalId === 'ingatlancom' && (
          <button
            type="button"
            data-testid="diagnostics-import-ingatlancom-btn"
            onClick={onOpenImport}
            className="inline-flex items-center gap-1.5 rounded-full border border-[#0071e3]/35 bg-[#0071e3]/10 px-3 py-1.5 text-xs font-bold text-[#005bb5] hover:bg-[#0071e3]/15 transition-colors cursor-pointer"
          >
            <span>2., 3., ... oldal importálása böngészőből</span>
          </button>
        )}
        {p.fallbackUrl && (
          <button
            type="button"
            data-testid={`fallback-link-${p.portalId}`}
            onClick={() => openExternalUrl(p.fallbackUrl)}
            className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-[var(--border-hairline)] bg-white/80 px-3 py-1.5 text-xs font-bold text-[#0b1220] transition-colors hover:border-[#0071e3]/50 hover:text-[#0071e3] cursor-pointer"
          >
            <ExternalLink className="h-3.5 w-3.5 text-[#0071e3]" />
            <span>Keresés megnyitása itt: {p.portalName}</span>
          </button>
        )}
      </div>
    </div>
  )
}

const BOILERPLATE_TECHNICAL_DETAILS = new Set([
  'Sikeres HTTP 200 válasz',
  'A lekérdezés 0 találatot eredményezett a keresési kritériumok alapján',
])

function hasCountBreakdown(portal: PortalStatusDto): boolean {
  return typeof portal.rawFoundCount === 'number' && (portal.rawFoundCount > 0 || portal.foundCount > 0)
}

function getStatusLabel(status: string): string {
  if (status === 'BOT_PROTECTED') return 'Bot-védett'
  if (status === 'EMPTY') return 'Üres'
  if (status === 'SPA_FALLBACK') return 'Kliensoldali'
  if (status === 'SUCCESS') return 'Sikeres'
  return 'Hiba'
}

function shouldShowMessage(portal: PortalStatusDto, breakdownVisible: boolean): boolean {
  if (!portal.message || portal.status === 'BOT_PROTECTED') return false
  if (!breakdownVisible || portal.status !== 'SUCCESS') return true
  const msg = portal.message.trim()
  if (msg.includes('részleges hiba')) return true
  return !msg.startsWith('Sikeres letöltés') && !msg.startsWith('Adatbázis fallback')
}

function shouldShowTechnicalDetails(portal: PortalStatusDto): boolean {
  const details = portal.technicalDetails?.trim()
  if (!details) return false
  if (BOILERPLATE_TECHNICAL_DETAILS.has(details)) return false
  if (portal.message && details === portal.message.trim()) return false
  return true
}

const PortalCountBreakdown: FC<{ portal: PortalStatusDto }> = ({ portal: p }) => {
  if (typeof p.rawFoundCount !== 'number') return null
  const raw = p.rawFoundCount
  const shown = p.foundCount
  if (raw === 0 && shown === 0) return null

  const filtered = typeof p.filteredOutCount === 'number' ? p.filteredOutCount : 0
  const merged = typeof p.deduplicatedCount === 'number' ? p.deduplicatedCount : 0
  const isDbFallback = raw === 0 && shown > 0

  if (isDbFallback) {
    return (
      <div
        data-testid={`portal-breakdown-${p.portalId}`}
        className="mt-2.5 grid grid-cols-2 gap-2 rounded-xl border border-[var(--border-hairline)] bg-white/70 p-2.5 text-[11px] tabular-nums"
      >
        <div className="flex flex-col">
          <span className="text-[10px] font-medium text-[#42526b]">Élő letöltés (portálon)</span>
          <span className="text-xs font-bold text-[#0b1220]">0 db</span>
        </div>
        <div className="flex flex-col border-l border-[var(--border-hairline)] pl-2.5">
          <span className="text-[10px] font-medium text-[#42526b]">Mentett (DB fallback)</span>
          <span className="text-xs font-bold text-[#005bb5]">{shown} db</span>
        </div>
      </div>
    )
  }

  return (
    <div
      data-testid={`portal-breakdown-${p.portalId}`}
      className="mt-2.5 grid grid-cols-4 gap-2 rounded-xl border border-[var(--border-hairline)] bg-white/70 p-2.5 text-[11px] tabular-nums"
    >
      <div className="flex flex-col">
        <span className="text-[10px] font-medium text-[#42526b]">Portálon talált</span>
        <span className="text-xs font-extrabold text-[#0b1220]">{raw} db</span>
      </div>
      <div
        className="flex flex-col border-l border-[var(--border-hairline)] pl-2.5"
        title="Ár, alapterület, település vagy megtekintett szűrő által kiszűrt hirdetések"
      >
        <span className="text-[10px] font-medium text-[#42526b]">Kiszűrve</span>
        <span className={cn('text-xs font-bold', filtered > 0 ? 'text-amber-700' : 'text-[#42526b]')}>
          {filtered > 0 ? `−${filtered} db` : '0 db'}
        </span>
      </div>
      <div
        className="flex flex-col border-l border-[var(--border-hairline)] pl-2.5"
        title="Azonos ingatlan több hirdetése egy kártyára összevonva (deduplikáció)"
      >
        <span className="text-[10px] font-medium text-[#42526b]">Összevonva</span>
        <span className={cn('text-xs font-bold', merged > 0 ? 'text-[#005bb5]' : 'text-[#42526b]')}>
          {merged > 0 ? `−${merged} db` : '0 db'}
        </span>
      </div>
      <div className="flex flex-col border-l border-[var(--border-hairline)] pl-2.5">
        <span className="text-[10px] font-medium text-[#42526b]">Megjelenítve</span>
        <span className="text-xs font-extrabold text-emerald-700">{shown} egyedi</span>
      </div>
    </div>
  )
}

export const PortalStatusCard: FC<PortalStatusCardProps> = ({ portal: p, onOpenImport }) => {
  const isBot = p.status === 'BOT_PROTECTED'
  const theme = getStatusTheme(p.status)
  const isHttpOk = typeof p.httpStatusCode === 'number' && p.httpStatusCode >= 200 && p.httpStatusCode < 300
  const showHttpError = typeof p.httpStatusCode === 'number' && !isHttpOk
  const breakdownVisible = hasCountBreakdown(p)
  const showMessage = shouldShowMessage(p, breakdownVisible)
  const showTechDetails = shouldShowTechnicalDetails(p)

  return (
    <div
      data-testid={`portal-status-card-${p.portalId}`}
      className={cn(
        'rounded-2xl glass-surface p-4 transition-shadow hover:shadow-md',
        theme.borderAccent,
      )}
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className={cn('flex h-9 w-9 shrink-0 items-center justify-center rounded-xl', theme.iconBg)}>
            {renderStatusIcon(p.status)}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <h4 className="text-sm font-bold text-[#0b1220]">{p.portalName}</h4>
            {showHttpError && (
              <span className="rounded px-1.5 py-0.5 text-[11px] font-mono font-semibold border tabular-nums bg-amber-50 text-amber-800 border-amber-200">
                HTTP {p.httpStatusCode}
              </span>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 tabular-nums">
          <span className="inline-flex items-center gap-1 text-xs font-medium text-[#42526b]">
            <Clock className="h-3.5 w-3.5 text-[#42526b]" />
            <span>{p.latencyMs} ms</span>
          </span>
          {!breakdownVisible && p.foundCount > 0 && (
            <span className="inline-flex items-center gap-1 rounded-full border border-[#0071e3]/20 bg-[#0071e3]/10 px-2.5 py-0.5 text-xs font-bold text-[#005bb5]">
              <Layers className="h-3.5 w-3.5 text-[#005bb5]" />
              <span>{p.foundCount} találat</span>
            </span>
          )}
          {p.status !== 'SUCCESS' && (
            <span
              className={cn(
                'rounded-full px-2.5 py-0.5 text-[11px] font-bold border',
                theme.badge,
              )}
            >
              {getStatusLabel(p.status)}
            </span>
          )}
        </div>
      </div>

      <PortalCountBreakdown portal={p} />

      {showMessage && (
        <div
          data-testid={`portal-message-${p.portalId}`}
          className={cn('mt-3 flex items-center gap-2 rounded-xl border p-2.5 text-xs font-semibold', theme.messageBox)}
        >
          {renderMessageIcon(p.status)}
          <span>{p.message}</span>
        </div>
      )}

      {showTechDetails && (
        <div
          data-testid={`portal-tech-details-${p.portalId}`}
          className="mt-2.5 rounded-xl bg-white/60 px-3 py-2 text-[11px] font-mono text-[#42526b] border border-[var(--border-hairline)]"
        >
          {p.technicalDetails}
        </div>
      )}

      {isBot && (
        <div className="mt-3 flex flex-col gap-2.5 rounded-xl bg-[var(--status-warn-bg)] p-3 text-xs text-[var(--status-warn-fg)] border border-amber-500/30">
          <div className="flex items-start gap-2 font-medium">
            <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
            <span>
              A portál Cloudflare / WAF bot-védelmet alkalmaz. A rendszer automatikus graceful fallbackként közvetlen keresőlinket generált.
            </span>
          </div>
          {p.fallbackUrl && (
            <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-amber-500/20">
              <span className="truncate font-mono text-[11px] opacity-90 max-w-[60%]" title={p.fallbackUrl}>
                {p.fallbackUrl}
              </span>
              <button
                type="button"
                data-testid={`fallback-link-${p.portalId}`}
                onClick={() => openExternalUrl(p.fallbackUrl)}
                className="inline-flex w-fit shrink-0 items-center gap-1.5 rounded-full border border-amber-500/40 bg-white/80 px-3 py-1.5 text-xs font-bold text-[var(--status-warn-fg)] transition-colors hover:bg-amber-50 cursor-pointer"
              >
                <ExternalLink className="h-3.5 w-3.5" />
                <span>Keresés megnyitása itt: {p.portalName}</span>
              </button>
            </div>
          )}
        </div>
      )}

      {!isBot && <PortalCardFooterActions portal={p} onOpenImport={onOpenImport} />}
    </div>
  )
}
