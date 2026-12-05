import type { FC, FormEvent, MouseEvent, KeyboardEvent } from 'react'
import {
  Bookmark,
  Check,
  Pencil,
  Trash2,
  X,
  AlertCircle,
} from 'lucide-react'
import type { SearchPreset } from '../../types/api'

interface PresetFeedbackBannersProps {
  successMessage: string | null
  errorMessage: string | null
  onClearSuccess: () => void
  onClearError: () => void
}

export const PresetFeedbackBanners: FC<PresetFeedbackBannersProps> = ({
  successMessage,
  errorMessage,
  onClearSuccess,
  onClearError,
}) => {
  if (!successMessage && !errorMessage) return null

  return (
    <>
      {successMessage && (
        <div
          role="status"
          data-testid="preset-success-banner"
          className="inline-flex items-center gap-1 rounded-md border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 text-xs font-medium text-emerald-700"
        >
          <Check className="h-3 w-3 shrink-0" />
          <span>{successMessage}</span>
          <button
            type="button"
            onClick={onClearSuccess}
            title="Értesítés bezárása"
            className="ml-1 text-emerald-700 hover:text-emerald-700 cursor-pointer"
          >
            <X className="h-3 w-3" />
          </button>
        </div>
      )}

      {errorMessage && (
        <div
          role="alert"
          data-testid="preset-error-banner"
          className="inline-flex items-center gap-1 rounded-md border border-rose-500/30 bg-rose-500/10 px-2 py-0.5 text-xs font-medium text-rose-700"
        >
          <AlertCircle className="h-3 w-3 shrink-0" />
          <span>{errorMessage}</span>
          <button
            type="button"
            onClick={onClearError}
            title="Hibaüzenet bezárása"
            className="ml-1 text-rose-700 hover:text-rose-700 cursor-pointer"
          >
            <X className="h-3 w-3" />
          </button>
        </div>
      )}
    </>
  )
}

interface PresetEditFormProps {
  presetId: number
  editingName: string
  isPending: boolean
  onNameChange: (val: string) => void
  onSave: (e: FormEvent | KeyboardEvent, id: number) => void
  onCancel: (e?: MouseEvent | KeyboardEvent) => void
}

export const PresetEditForm: FC<PresetEditFormProps> = ({
  presetId,
  editingName,
  isPending,
  onNameChange,
  onSave,
  onCancel,
}) => (
  <form
    onSubmit={(e) => onSave(e, presetId)}
    className="inline-flex items-center gap-1 rounded-lg border border-blue-500 bg-[var(--bg-input)] px-2 py-1"
  >
    <input
      type="text"
      value={editingName}
      onChange={(e) => onNameChange(e.target.value)}
      onKeyDown={(e) => {
        if (e.key === 'Enter') {
          onSave(e, presetId)
        } else if (e.key === 'Escape') {
          onCancel(e)
        }
      }}
      autoFocus
      className="min-w-0 flex-1 bg-transparent text-xs text-[var(--text-primary)] focus:outline-none"
    />
    <button
      type="submit"
      title="Mentés"
      disabled={isPending}
      className="text-emerald-700 hover:text-emerald-700 disabled:opacity-40 cursor-pointer"
    >
      <Check className="h-3.5 w-3.5" />
    </button>
    <button
      type="button"
      onClick={onCancel}
      title="Mégse"
      className="text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
    >
      <X className="h-3.5 w-3.5" />
    </button>
  </form>
)

interface PresetChipProps {
  preset: SearchPreset
  isActive: boolean
  onSelect: (preset: SearchPreset) => void
  onStartEdit: (e: MouseEvent, preset: SearchPreset) => void
  onDelete: (e: MouseEvent, id: number) => void
}

export const PresetChip: FC<PresetChipProps> = ({
  preset,
  isActive,
  onSelect,
  onStartEdit,
  onDelete,
}) => (
  <div
    data-testid={`preset-chip-${preset.id}`}
    onClick={() => onSelect(preset)}
    role="button"
    tabIndex={0}
    onKeyDown={(e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault()
        onSelect(preset)
      }
    }}
    className={`group inline-flex w-full min-w-0 cursor-pointer items-center justify-between gap-2 rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0071e3]/40 ${
      isActive
        ? 'border-[#0071e3]/50 bg-[#0071e3]/10 text-[#005bb5] shadow-xs'
        : 'border-[var(--border-hairline)] bg-white/85 text-[var(--text-primary)] hover:border-[#0071e3]/40 hover:text-[#005bb5]'
    }`}
  >
    <span className="flex-1 text-left truncate">{preset.name}</span>
    <div className="flex items-center gap-1.5 border-l border-[var(--border-hairline)] pl-2 opacity-70 group-hover:opacity-100 group-focus-within:opacity-100 transition-opacity">
      <button
        type="button"
        onClick={(e) => onStartEdit(e, preset)}
        title="Sablon átnevezése"
        className="text-[var(--text-secondary)] hover:text-blue-600 cursor-pointer"
      >
        <Pencil className="h-3 w-3" />
      </button>
      <button
        type="button"
        onClick={(e) => onDelete(e, preset.id)}
        title="Sablon törlése"
        className="text-[var(--text-secondary)] hover:text-rose-700 cursor-pointer"
      >
        <Trash2 className="h-3 w-3" />
      </button>
    </div>
  </div>
)

interface PresetCreateFormProps {
  name: string
  isPending: boolean
  onNameChange: (val: string) => void
  onSave: (e?: FormEvent | KeyboardEvent) => void
  onCancel: () => void
}

export const PresetCreateForm: FC<PresetCreateFormProps> = ({
  name,
  isPending,
  onNameChange,
  onSave,
  onCancel,
}) => (
  <form
    onSubmit={onSave}
    className="inline-flex w-full items-center gap-1.5 rounded-lg border border-[#0071e3] bg-[var(--bg-input)] px-2 py-1 shadow-sm"
  >
    <input
      type="text"
      value={name}
      onChange={(e) => onNameChange(e.target.value)}
      onKeyDown={(e) => {
        if (e.key === 'Enter') {
          onSave(e)
        } else if (e.key === 'Escape') {
          onCancel()
        }
      }}
      placeholder="Sablon neve"
      autoFocus
      className="min-w-0 flex-1 bg-transparent text-xs text-[var(--text-primary)] focus:outline-none"
    />
    <button
      type="submit"
      disabled={isPending}
      title="Mentés sablonként"
      className="flex items-center gap-0.5 rounded px-1.5 py-0.5 font-bold text-emerald-700 hover:bg-emerald-500/10 disabled:opacity-40 cursor-pointer"
    >
      <Check className="h-3.5 w-3.5" />
      <span>Mentés</span>
    </button>
    <button
      type="button"
      onClick={onCancel}
      title="Mégse"
      className="rounded p-0.5 text-[var(--text-secondary)] hover:bg-[var(--bg-surface-hover)] hover:text-[var(--text-primary)] cursor-pointer"
    >
      <X className="h-3.5 w-3.5" />
    </button>
  </form>
)

interface SearchPresetsRailCardProps {
  count: number
  onExpandSidebar?: () => void
}

export const SearchPresetsRailCard: FC<SearchPresetsRailCardProps> = ({
  count,
  onExpandSidebar,
}) => {
  const titleText =
    count > 0
      ? `Keresési sablonok (${count} db) — kattints a panel kinyitásához`
      : 'Keresési sablonok — kattints a panel kinyitásához'

  return (
    <section
      data-testid="search-presets-bar"
      data-layout="rail"
      aria-label="Keresési sablonok"
      className="flex w-[56px] shrink-0 flex-col items-center rounded-2xl glass-chrome px-2 py-2.5"
    >
      <button
        type="button"
        data-testid="presets-rail-expand-btn"
        aria-label={titleText}
        title={titleText}
        onClick={onExpandSidebar}
        className="inline-flex w-10 flex-col items-center justify-center gap-0.5 rounded-xl border border-[var(--border-hairline)] bg-white/75 py-1.5 text-[var(--text-primary)] transition-all hover:border-[#0071e3]/40 hover:text-[#005bb5] cursor-pointer tabular-nums"
      >
        <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#0071e3]/12 text-[#0071e3]">
          <Bookmark className="h-3.5 w-3.5" />
        </span>
        <span className="text-[10px] font-extrabold leading-none text-[var(--text-primary)]">
          {count}
        </span>
        <span className="sr-only">Keresési sablonok {count} db</span>
      </button>
    </section>
  )
}
