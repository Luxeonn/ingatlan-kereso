import { useState, useEffect, type FC, type FormEvent, type MouseEvent, type KeyboardEvent } from 'react'
import {
  Bookmark,
  BookmarkPlus,
  Loader2,
} from 'lucide-react'
import {
  usePresets,
  useCreatePreset,
  useUpdatePreset,
  useDeletePreset,
  useApplyPreset,
} from '../../hooks/usePresets'
import { extractPresetUiFilters, useFilterStore } from '../../store/useFilterStore'
import type { SearchPreset } from '../../types/api'
import {
  PresetFeedbackBanners,
  PresetEditForm,
  PresetChip,
  PresetCreateForm,
  SearchPresetsRailCard,
} from './SearchPresetsBarParts'

export type SearchPresetsLayout = 'card' | 'rail'

interface SearchPresetsBarProps {
  onSearch: () => void
  layout?: SearchPresetsLayout
  onExpandSidebar?: () => void
}

function generateDefaultName(criteria: ReturnType<typeof useFilterStore.getState>['criteria']): string {
  const city = criteria.cities && criteria.cities.length > 0 ? criteria.cities.join(', ') : criteria.city || 'Keresés'
  const typeMap: Record<string, string> = {
    HAZ: 'Ház',
    LAKAS: 'Lakás',
    TELEK: 'Telek',
    haz: 'Ház',
    lakas: 'Lakás',
    telek: 'Telek',
  }
  const propType = criteria.propertyType || ''
  const typeStr = Object.prototype.hasOwnProperty.call(typeMap, propType)
    ? (typeMap[propType] ?? propType)
    : propType
  return `${city} ${typeStr} ${criteria.minPriceMillion}-${criteria.maxPriceMillion}M`
}

interface PresetListStatusProps {
  isLoading: boolean
  isError: boolean
  isEmpty: boolean
}

const PresetListStatus: FC<PresetListStatusProps> = ({ isLoading, isError, isEmpty }) => {
  if (isLoading) {
    return (
      <div className="flex items-center gap-1.5 text-[11px] text-[var(--text-secondary)]">
        <Loader2 className="h-3 w-3 animate-spin text-blue-600" />
        <span>Betöltés...</span>
      </div>
    )
  }
  if (isError) {
    return (
      <span role="alert" className="text-[11px] font-medium text-rose-700">
        Nem sikerült betölteni a keresési sablonokat.
      </span>
    )
  }
  if (isEmpty) {
    return (
      <span className="text-[11px] text-[var(--text-secondary)] italic">
        Nincsenek mentett sablonok.
      </span>
    )
  }
  return null
}

export const SearchPresetsBar: FC<SearchPresetsBarProps> = ({
  onSearch,
  layout = 'card',
  onExpandSidebar,
}) => {
  const { criteria, applyPreset } = useFilterStore()
  const { data, isLoading, isError } = usePresets()
  const presets = Array.isArray(data) ? data : []
  const createMutation = useCreatePreset()
  const updateMutation = useUpdatePreset()
  const deleteMutation = useDeletePreset()
  const applyMutation = useApplyPreset()

  const [activePresetId, setActivePresetId] = useState<number | null>(null)
  const [isCreating, setIsCreating] = useState(false)
  const [newPresetName, setNewPresetName] = useState('')
  const [editingPresetId, setEditingPresetId] = useState<number | null>(null)
  const [editingName, setEditingName] = useState('')
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const [successMessage, setSuccessMessage] = useState<string | null>(null)

  useEffect(() => {
    if (!successMessage) return
    const timer = setTimeout(() => {
      setSuccessMessage(null)
    }, 4000)
    return () => clearTimeout(timer)
  }, [successMessage])

  const handleStartCreate = () => {
    setNewPresetName(generateDefaultName(criteria))
    setIsCreating(true)
    setEditingPresetId(null)
    setErrorMessage(null)
  }

  const handleCancelCreate = () => {
    setIsCreating(false)
    setNewPresetName('')
    setErrorMessage(null)
  }

  const handleSaveNew = (e?: FormEvent | KeyboardEvent) => {
    if (e) {
      e.preventDefault()
      e.stopPropagation()
    }
    const trimmed = newPresetName.trim()
    if (!trimmed) {
      setErrorMessage('A sablon neve nem lehet üres.')
      return
    }
    setErrorMessage(null)
    const uiFilters = extractPresetUiFilters(useFilterStore.getState())
    createMutation.mutate(
      { name: trimmed, criteria, uiFilters },
      {
        onSuccess: (saved) => {
          setIsCreating(false)
          setNewPresetName('')
          setErrorMessage(null)
          const name = saved?.name || trimmed
          setSuccessMessage(`Sablon sikeresen elmentve: "${name}"`)
          if (saved && typeof saved.id === 'number') {
            setActivePresetId(saved.id)
          }
        },
        onError: (err: unknown) => {
          const msg = err instanceof Error ? err.message : 'Nem sikerült menteni a keresési sablont.'
          setErrorMessage(msg)
        },
      },
    )
  }

  const handleSelectPreset = (preset: SearchPreset) => {
    if (!preset.criteria) return
    setActivePresetId(preset.id)
    applyPreset(preset.criteria, preset.uiFilters)
    applyMutation.mutate(preset.id)
    onSearch()
  }

  const handleStartEdit = (e: MouseEvent, preset: SearchPreset) => {
    e.stopPropagation()
    setEditingPresetId(preset.id)
    setEditingName(preset.name)
    setIsCreating(false)
    setErrorMessage(null)
  }

  const handleCancelEdit = (e?: MouseEvent | KeyboardEvent) => {
    if (e) e.stopPropagation()
    setEditingPresetId(null)
    setEditingName('')
    setErrorMessage(null)
  }

  const handleSaveEdit = (e: FormEvent | KeyboardEvent, id: number) => {
    e.preventDefault()
    e.stopPropagation()
    const trimmed = editingName.trim()
    if (!trimmed) {
      setErrorMessage('A sablon neve nem lehet üres.')
      return
    }
    setErrorMessage(null)
    updateMutation.mutate(
      { id, preset: { name: trimmed } },
      {
        onSuccess: () => {
          setEditingPresetId(null)
          setEditingName('')
          setErrorMessage(null)
          setSuccessMessage(`Sablon sikeresen módosítva: "${trimmed}"`)
        },
        onError: (err: unknown) => {
          const msg = err instanceof Error ? err.message : 'Nem sikerült módosítani a sablont.'
          setErrorMessage(msg)
        },
      },
    )
  }

  const handleDelete = (e: MouseEvent, id: number) => {
    e.stopPropagation()
    setErrorMessage(null)
    deleteMutation.mutate(id, {
      onSuccess: () => {
        if (activePresetId === id) {
          setActivePresetId(null)
        }
        setErrorMessage(null)
        setSuccessMessage('Sablon sikeresen törölve.')
      },
      onError: (err: unknown) => {
        const msg = err instanceof Error ? err.message : 'Nem sikerült törölni a sablont.'
        setErrorMessage(msg)
      },
    })
  }

  if (layout === 'rail') {
    return <SearchPresetsRailCard count={presets.length} onExpandSidebar={onExpandSidebar} />
  }

  const showBannerArea = Boolean(successMessage || errorMessage || isCreating)

  return (
    <section
      data-testid="search-presets-bar"
      data-layout="card"
      aria-label="Keresési sablonok"
      className="flex w-full shrink-0 flex-col rounded-2xl glass-chrome px-3 py-2.5"
    >
      <div className="flex items-center justify-between gap-1.5">
        <div className="flex min-w-0 items-center gap-1.5">
          <Bookmark className="h-3.5 w-3.5 shrink-0 text-[#0071e3]" />
          <h2 className="truncate text-xs font-extrabold tracking-tight text-[var(--text-primary)]">
            Keresési sablonok
          </h2>
          {presets.length > 0 && (
            <span className="rounded-full border border-[var(--border-hairline)] bg-white/85 px-1.5 py-0.5 text-[10px] font-bold text-[var(--text-secondary)] tabular-nums">
              {presets.length}
            </span>
          )}
        </div>

        {!isCreating && (
          <button
            type="button"
            onClick={handleStartCreate}
            data-testid="save-preset-button"
            className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-[#0071e3]/30 bg-[#0071e3]/10 px-2 py-0.5 text-[11px] font-bold text-[#005bb5] shadow-xs transition-all hover:bg-[#0071e3] hover:text-white cursor-pointer"
          >
            <BookmarkPlus className="h-3 w-3" />
            <span>Mentés sablonként</span>
          </button>
        )}
      </div>

      {showBannerArea && (
        <div className="mt-1.5 flex flex-col gap-1.5">
          <PresetFeedbackBanners
            successMessage={successMessage}
            errorMessage={errorMessage}
            onClearSuccess={() => setSuccessMessage(null)}
            onClearError={() => setErrorMessage(null)}
          />

          {isCreating && (
            <PresetCreateForm
              name={newPresetName}
              isPending={createMutation.isPending}
              onNameChange={(val) => {
                setNewPresetName(val)
                if (errorMessage) setErrorMessage(null)
              }}
              onSave={handleSaveNew}
              onCancel={handleCancelCreate}
            />
          )}
        </div>
      )}

      <div className="mt-1.5 flex max-h-24 flex-col gap-1 overflow-y-auto border-t border-[var(--border-hairline)] pt-1.5 text-xs">
        <PresetListStatus
          isLoading={isLoading}
          isError={isError}
          isEmpty={presets.length === 0 && !isCreating}
        />

        {presets.map((preset) => {
          const isActive = activePresetId === preset.id
          const isEditing = editingPresetId === preset.id

          if (isEditing) {
            return (
              <PresetEditForm
                key={preset.id}
                presetId={preset.id}
                editingName={editingName}
                isPending={updateMutation.isPending}
                onNameChange={(val) => {
                  setEditingName(val)
                  if (errorMessage) setErrorMessage(null)
                }}
                onSave={handleSaveEdit}
                onCancel={handleCancelEdit}
              />
            )
          }

          return (
            <PresetChip
              key={preset.id}
              preset={preset}
              isActive={isActive}
              onSelect={handleSelectPreset}
              onStartEdit={handleStartEdit}
              onDelete={handleDelete}
            />
          )
        })}
      </div>
    </section>
  )
}
