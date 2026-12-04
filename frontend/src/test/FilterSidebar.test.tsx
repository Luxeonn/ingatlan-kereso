import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { FilterSidebar } from '../components/filters/FilterSidebar'
import { CollapsedFilterSummary } from '../components/filters/CollapsedFilterSummary'
import {
  resolveCitiesSummary,
  resolveTypeLabel,
} from '../components/filters/filterSummaryHelpers'
import { useFilterStore } from '../store/useFilterStore'
import { useUiStore } from '../store/useUiStore'

describe('FilterSidebar component', () => {
  let queryClient: QueryClient
  const onSearch = vi.fn()

  const renderFilterSidebar = (isLoading = false) =>
    render(
      <QueryClientProvider client={queryClient}>
        <FilterSidebar onSearch={onSearch} isLoading={isLoading} />
      </QueryClientProvider>,
    )

  beforeEach(() => {
    vi.clearAllMocks()
    queryClient = new QueryClient({
      defaultOptions: {
        queries: { retry: false, gcTime: 0 },
      },
    })
    useFilterStore.getState().resetToDefaults()
    useUiStore.setState({
      isFiltersCollapsed: false,
    })
  })

  it('renders all main search controls in expanded mode', () => {
    renderFilterSidebar(false)

    expect(screen.getByText('Keresési Paraméterek & Szűrők')).toBeTruthy()
    expect(screen.getByText(/Keresési Települések/i)).toBeTruthy()
    expect(screen.getByText('Ingatlan Típusa')).toBeTruthy()
    expect(screen.getByText('Minimális ár')).toBeTruthy()
    expect(screen.getByText('Maximális ár')).toBeTruthy()
    expect(screen.getByText('Minimális alapterület')).toBeTruthy()
    expect(screen.getByText('Maximális alapterület')).toBeTruthy()
    expect(screen.getByText(/Keresési Portálok/i)).toBeTruthy()
    expect(screen.getByRole('button', { name: /Ingatlanok Keresése/i })).toBeTruthy()
  })

  it('collapses sidebar and displays CollapsedFilterSummary with expand action', () => {
    const { unmount } = renderFilterSidebar(false)

    const toggleBtn = screen.getByRole('button', { name: /Összecsukás/i })
    fireEvent.click(toggleBtn)

    expect(useUiStore.getState().isFiltersCollapsed).toBe(true)
    unmount()

    const { criteria } = useFilterStore.getState()
    render(
      <CollapsedFilterSummary
        citiesSummary={resolveCitiesSummary(criteria.cities, criteria.city)}
        typeLabel={resolveTypeLabel(criteria.propertyType)}
        minPriceMillion={criteria.minPriceMillion}
        maxPriceMillion={criteria.maxPriceMillion}
        minArea={criteria.minArea}
        maxArea={criteria.maxArea}
        portalsCount={criteria.portals.length}
        onExpand={() => useUiStore.getState().setFiltersCollapsed(false)}
      />,
    )

    const summary = screen.getByTestId('collapsed-filter-summary')
    expect(summary).toBeTruthy()
    expect(summary.textContent).toContain('Hajdúszoboszló')
    expect(summary.textContent).toContain('Családi ház')
    expect(summary.textContent).toContain('70 - 120 M Ft')
    expect(summary.textContent).toContain('90 - 200 m²')

    // Click to expand again
    const expandBtn = screen.getByRole('button', { name: /Kibontás/i })
    fireEvent.click(expandBtn)
    expect(useUiStore.getState().isFiltersCollapsed).toBe(false)
  })

  it('shows validation warning and disables submit when minPrice > maxPrice', () => {
    useFilterStore.getState().setMinPriceMillion(150)
    useFilterStore.getState().setMaxPriceMillion(50)

    renderFilterSidebar(false)

    const warning = screen.getByTestId('search-validation-warning')
    expect(warning).toBeTruthy()
    expect(warning.textContent).toContain('A minimális ár (150 M Ft) nem lehet nagyobb a maximális árnál (50 M Ft)')

    const submitBtn = screen.getByRole('button', { name: /Ingatlanok Keresése/i })
    expect(submitBtn.getAttribute('disabled')).not.toBeNull()

    // Submitting form should be blocked
    fireEvent.click(submitBtn)
    expect(onSearch).not.toHaveBeenCalled()
  })

  it('shows validation warning and disables submit when minArea > maxArea', () => {
    useFilterStore.getState().setMinArea(250)
    useFilterStore.getState().setMaxArea(80)

    renderFilterSidebar(false)

    const warning = screen.getByTestId('search-validation-warning')
    expect(warning).toBeTruthy()
    expect(warning.textContent).toContain('A minimális alapterület (250 m²) nem lehet nagyobb a maximális alapterületnél (80 m²)')

    const submitBtn = screen.getByRole('button', { name: /Ingatlanok Keresése/i })
    expect(submitBtn.getAttribute('disabled')).not.toBeNull()
  })

  it('disables submit button when no portals are selected', () => {
    useFilterStore.getState().setAllPortals([])

    renderFilterSidebar(false)

    const submitBtn = screen.getByRole('button', { name: /Ingatlanok Keresése/i })
    expect(submitBtn.getAttribute('disabled')).not.toBeNull()
  })

  it('displays loading state and disables submit when isLoading is true', () => {
    renderFilterSidebar(true)

    expect(screen.getByText('Keresés folyamatban...')).toBeTruthy()
    const submitBtn = screen.getByRole('button', { name: /Keresés folyamatban.../i })
    expect(submitBtn.getAttribute('disabled')).not.toBeNull()
  })

  it('submits form successfully when inputs are valid', () => {
    renderFilterSidebar(false)

    const submitBtn = screen.getByRole('button', { name: /Ingatlanok Keresése/i })
    expect(submitBtn.getAttribute('disabled')).toBeNull()

    fireEvent.click(submitBtn)
    expect(onSearch).toHaveBeenCalledTimes(1)
  })

  it('does not trigger onSearch when interacting with SearchPresetsBar (#394)', () => {
    renderFilterSidebar(false)

    // Open the preset create form in SearchPresetsBar
    const savePresetBtn = screen.getByTestId('save-preset-button')
    fireEvent.click(savePresetBtn)

    // The submit button inside SearchPresetsBar
    const presetSaveSubmitBtn = screen.getByTitle('Mentés sablonként')
    expect(presetSaveSubmitBtn).toBeTruthy()

    // Submitting preset should not trigger onSearch
    fireEvent.click(presetSaveSubmitBtn)
    expect(onSearch).not.toHaveBeenCalled()
  })
})

describe('filterSummaryHelpers', () => {
  it('resolves all canonical property types case-insensitively and falls back for unknown values', () => {
    expect(resolveTypeLabel('haz')).toBe('Családi ház')
    expect(resolveTypeLabel('HAZ')).toBe('Családi ház')
    expect(resolveTypeLabel('lakas')).toBe('Lakás')
    expect(resolveTypeLabel('LAKAS')).toBe('Lakás')
    expect(resolveTypeLabel('telek')).toBe('Telek')
    expect(resolveTypeLabel('TELEK')).toBe('Telek')
    expect(resolveTypeLabel('garazs')).toBe('Garázs')
    expect(resolveTypeLabel('GARAZS')).toBe('Garázs')
    expect(resolveTypeLabel('ipari_kereskedelmi')).toBe('Ipari / Kereskedelmi')
    expect(resolveTypeLabel('IPARI_KERESKEDELMI')).toBe('Ipari / Kereskedelmi')
    expect(resolveTypeLabel('egyeb_ismeretlen')).toBe('Egyéb')
    expect(resolveTypeLabel('EGYEB_ISMERETLEN')).toBe('Egyéb')
    expect(resolveTypeLabel('  LAKAS  ')).toBe('Lakás')
    expect(resolveTypeLabel('')).toBe('Családi ház')
    expect(resolveTypeLabel(undefined)).toBe('Családi ház')
    expect(resolveTypeLabel('nyaralo')).toBe('nyaralo')
  })
})
