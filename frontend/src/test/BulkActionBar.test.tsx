import { describe, it, expect, beforeEach } from 'vitest'
import { render, screen, fireEvent, within } from '@testing-library/react'
import { BulkActionBar } from '../components/listings/BulkActionBar'
import { useFilterStore } from '../store/useFilterStore'
import { useUiStore, DEFAULT_PINNED_QUICK_FILTERS, ALL_QUICK_FILTER_IDS } from '../store/useUiStore'
import { createMockIngatlanItem } from './testFixtures'
import type { IngatlanItem } from '../types/property'

const sampleItems = [
  createMockIngatlanItem({
    id: 'prop-1',
    url: 'https://dh.hu/1',
    title: 'Debreceni családi ház',
    isNew: true,
    viewed: false,
    isBargain: true,
    newConstruction: true,
  }),
  createMockIngatlanItem({
    id: 'prop-2',
    url: 'https://oc.hu/2',
    title: 'Belvárosi lakás',
    isNew: false,
    viewed: true,
    isBargain: false,
    newConstruction: false,
  }),
]

describe('BulkActionBar & Customizable QuickFilterChipsRow (#359)', () => {
  beforeEach(() => {
    localStorage.clear()
    useFilterStore.getState().resetToDefaults()
    useUiStore.setState({
      viewMode: 'grid',
      pinnedQuickFilters: [...DEFAULT_PINNED_QUICK_FILTERS],
    })
  })

  it('AC2: omits Összes megnyitása and Mind megtekintett buttons while keeping Quick Search, Sort, Count, and View Mode toggles', () => {
    render(
      <BulkActionBar
        items={sampleItems}
        rawItems={sampleItems}
        totalRawCount={2}
      />,
    )

    expect(screen.queryByRole('button', { name: /Összes megnyitása/i })).toBeNull()
    expect(screen.queryByRole('button', { name: /Mind megtekintett/i })).toBeNull()

    expect(screen.getByPlaceholderText(/Gyorskeresés a találatok között/i)).toBeTruthy()
    expect(screen.getByLabelText('Rendezés')).toBeTruthy()
    expect(screen.getByText('2 db')).toBeTruthy()
    expect(screen.getByTitle('Rács nézet')).toBeTruthy()
    expect(screen.getByTitle('Lista nézet')).toBeTruthy()
  })

  it('AC3: displays the 3 default pinned quick filters: Alkalmi vétel, Új találatok, Töröltek', () => {
    render(
      <BulkActionBar
        items={sampleItems}
        rawItems={sampleItems}
        totalRawCount={2}
        hiddenCount={3}
      />,
    )

    const filterRow = screen.getByTestId('filter-chips-row')
    expect(within(filterRow).getByTestId('bargain-filter-toggle')).toBeTruthy()
    expect(within(filterRow).getByRole('button', { name: /Új találatok/i })).toBeTruthy()
    expect(within(filterRow).getByTestId('hidden-filter-toggle')).toBeTruthy()
    expect(within(filterRow).getByTestId('exclude-no-image-filter')).toBeTruthy()

    // Non-default filters are not pinned initially
    expect(within(filterRow).queryByRole('button', { name: /Megtekintettek/i })).toBeNull()
    expect(within(filterRow).queryByRole('button', { name: /Új építésű/i })).toBeNull()
    expect(within(filterRow).queryByRole('button', { name: /Összevontak/i })).toBeNull()

    // Selector button shows (4/7)
    const selectorBtn = within(filterRow).getByTestId('quick-filter-selector-btn')
    expect(selectorBtn.textContent).toContain('Szűrők (4/7)')
  })

  it('AC4: allows customizing pinned quick filters via popover and persists to localStorage', () => {
    render(
      <BulkActionBar
        items={sampleItems}
        rawItems={sampleItems}
        totalRawCount={2}
      />,
    )

    const selectorBtn = screen.getByTestId('quick-filter-selector-btn')
    fireEvent.click(selectorBtn)

    const popover = screen.getByTestId('quick-filter-selector-popover')
    expect(popover).toBeTruthy()

    const bargainCheckbox = screen.getByTestId('quick-filter-checkbox-bargain') as HTMLInputElement
    const onlyNewCheckbox = screen.getByTestId('quick-filter-checkbox-onlyNew') as HTMLInputElement
    const hiddenCheckbox = screen.getByTestId('quick-filter-checkbox-hidden') as HTMLInputElement
    const excludeNoImageCheckbox = screen.getByTestId('quick-filter-checkbox-excludeNoImage') as HTMLInputElement
    const excludeViewedCheckbox = screen.getByTestId('quick-filter-checkbox-excludeViewed') as HTMLInputElement
    const newConstructionCheckbox = screen.getByTestId('quick-filter-checkbox-onlyNewConstruction') as HTMLInputElement
    const onlyMultiCheckbox = screen.getByTestId('quick-filter-checkbox-onlyMultiSource') as HTMLInputElement

    // Initially 4 are checked, and remaining unchecked options are enabled (can pin up to all 7)
    expect(bargainCheckbox.checked).toBe(true)
    expect(onlyNewCheckbox.checked).toBe(true)
    expect(hiddenCheckbox.checked).toBe(true)
    expect(excludeNoImageCheckbox.checked).toBe(true)
    expect(excludeViewedCheckbox.checked).toBe(false)
    expect(excludeViewedCheckbox.disabled).toBe(false)
    expect(newConstructionCheckbox.checked).toBe(false)
    expect(newConstructionCheckbox.disabled).toBe(false)
    expect(onlyMultiCheckbox.checked).toBe(false)
    expect(onlyMultiCheckbox.disabled).toBe(false)

    // Uncheck 'hidden' -> now 3/7 selected, unchecked options remain enabled
    fireEvent.click(hiddenCheckbox)
    expect(useUiStore.getState().pinnedQuickFilters).toEqual(['bargain', 'onlyNew', 'excludeNoImage'])
    expect(selectorBtn.textContent).toContain('Szűrők (3/7)')
    expect(screen.queryByTestId('hidden-filter-toggle')).toBeNull()
    expect(excludeViewedCheckbox.disabled).toBe(false)
    expect(newConstructionCheckbox.disabled).toBe(false)
    expect(onlyMultiCheckbox.disabled).toBe(false)

    // Check 'excludeViewed' -> back to 4/7 selected
    fireEvent.click(excludeViewedCheckbox)
    expect(useUiStore.getState().pinnedQuickFilters).toEqual([
      'bargain',
      'onlyNew',
      'excludeNoImage',
      'excludeViewed',
    ])
    expect(selectorBtn.textContent).toContain('Szűrők (4/7)')

    // Verify localStorage persistence
    const stored = JSON.parse(localStorage.getItem('pinned_quick_filters') || '[]')
    expect(stored).toEqual(['bargain', 'onlyNew', 'excludeNoImage', 'excludeViewed'])

    // Verify the newly pinned 'Megtekintettek' button is rendered and interactive
    const excludeViewedChip = screen.getByRole('button', { name: /Megtekintettek/i })
    expect(excludeViewedChip).toBeTruthy()
    fireEvent.click(excludeViewedChip)
    expect(useFilterStore.getState().criteria.excludeViewed).toBe(true)

    // Close popover via Escape key
    fireEvent.keyDown(document, { key: 'Escape' })
    expect(screen.queryByTestId('quick-filter-selector-popover')).toBeNull()
  })

  it('allows pinning and toggling the excludeMultiSource quick filter via 3-state Összevontak (#369)', () => {
    render(
      <BulkActionBar
        items={sampleItems}
        rawItems={sampleItems}
        totalRawCount={2}
      />,
    )

    fireEvent.click(screen.getByTestId('quick-filter-selector-btn'))
    fireEvent.click(screen.getByTestId('quick-filter-checkbox-onlyNew'))
    fireEvent.click(screen.getByTestId('quick-filter-checkbox-onlyMultiSource'))
    fireEvent.click(screen.getByTestId('tri-state-onlyMultiSource-exclude'))

    expect(useUiStore.getState().pinnedQuickFilters).toContain('onlyMultiSource')
    expect(useFilterStore.getState().excludeMultiSource).toBe(true)
    expect(localStorage.getItem('preferred_exclude_multi_source')).toBe('true')

    fireEvent.click(screen.getByTestId('tri-state-onlyMultiSource-all'))
    expect(useFilterStore.getState().excludeMultiSource).toBe(false)
  })

  it('allows pinning and toggling onlyMultiSource with mutual exclusion against excludeMultiSource (#436)', () => {
    render(
      <BulkActionBar
        items={sampleItems}
        rawItems={sampleItems}
        totalRawCount={2}
      />,
    )

    fireEvent.click(screen.getByTestId('quick-filter-selector-btn'))
    fireEvent.click(screen.getByTestId('quick-filter-checkbox-onlyMultiSource'))

    fireEvent.click(screen.getByTestId('tri-state-onlyMultiSource-exclude'))
    expect(useFilterStore.getState().excludeMultiSource).toBe(true)
    expect(useFilterStore.getState().onlyMultiSource).toBe(false)

    const onlyChip = screen.getByTestId('only-multi-source-toggle')
    fireEvent.click(onlyChip)
    expect(useFilterStore.getState().onlyMultiSource).toBe(true)
    expect(useFilterStore.getState().excludeMultiSource).toBe(false)
    expect(onlyChip.getAttribute('aria-pressed')).toBe('true')
  })

  it('verifies sort select does not contain Ft/m² options (#369)', () => {
    render(
      <BulkActionBar
        items={sampleItems}
        rawItems={sampleItems}
        totalRawCount={2}
      />,
    )

    const sortSelect = screen.getByLabelText('Rendezés') as HTMLSelectElement
    const optionValues = Array.from(sortSelect.options).map((o) => o.value)
    expect(optionValues).not.toContain('sqm_price_asc')
    expect(optionValues).not.toContain('sqm_price_desc')
    expect(optionValues).toEqual(['price_asc', 'price_desc', 'area_desc', 'date_desc', 'bargain_desc'])
  })
})

describe('BulkActionBar result counter with multi-source listings (#358)', () => {
  beforeEach(() => {
    useFilterStore.getState().resetToDefaults()
  })

  it('displays standard item count when all items have a single source', () => {
    const singleSourceItems: IngatlanItem[] = [
      createMockIngatlanItem({ id: '1', sourcesCount: 1 }),
      createMockIngatlanItem({ id: '2', sourcesCount: 1 }),
    ]

    render(
      <BulkActionBar
        items={singleSourceItems}
        rawItems={singleSourceItems}
        totalRawCount={2}
      />,
    )

    expect(screen.getByText('2 db')).toBeTruthy()
  })

  it('displays both unique property count and total source listings count for 6 properties / 9 listings (4x1 + 1x2 + 1x3) (#358)', () => {
    const clusteredItems: IngatlanItem[] = [
      createMockIngatlanItem({ id: '1', sourcesCount: 1 }),
      createMockIngatlanItem({ id: '2', sourcesCount: 1 }),
      createMockIngatlanItem({ id: '3', sourcesCount: 1 }),
      createMockIngatlanItem({ id: '4', sourcesCount: undefined, sourceListings: undefined }),
      createMockIngatlanItem({
        id: '5',
        sourcesCount: 2,
        sourceListings: [
          { portal: 'dh', url: 'https://dh.hu/5a' },
          { portal: 'dh', url: 'https://dh.hu/5b' },
        ],
      }),
      createMockIngatlanItem({
        id: '6',
        sourcesCount: 3,
        sourceListings: [
          { portal: 'dh', url: 'https://dh.hu/6a' },
          { portal: 'dh', url: 'https://dh.hu/6b' },
          { portal: 'oc', url: 'https://oc.hu/6c' },
        ],
      }),
    ]

    render(
      <BulkActionBar
        items={clusteredItems}
        rawItems={clusteredItems}
        totalRawCount={6}
      />,
    )

    expect(screen.getByText('6 ingatlan (9 hirdetés)')).toBeTruthy()
  })

  it('includes total source listings count when filtered and omits DOM batch Megjelenítve prefix (#358, #432)', () => {
    const clusteredItems: IngatlanItem[] = [
      createMockIngatlanItem({ id: '1', sourcesCount: 2 }),
      createMockIngatlanItem({ id: '2', sourcesCount: 3 }),
    ]

    const { unmount } = render(
      <BulkActionBar
        items={clusteredItems}
        rawItems={clusteredItems}
        totalRawCount={5}
      />,
    )

    expect(screen.getByText('2 / 5 db (5 hirdetés)')).toBeTruthy()
    expect(screen.getByText('(szűrve)')).toBeTruthy()
    unmount()

    render(
      <BulkActionBar
        items={clusteredItems}
        rawItems={clusteredItems}
        totalRawCount={2}
      />,
    )

    expect(screen.getByText('2 ingatlan (5 hirdetés)')).toBeTruthy()
    expect(screen.queryByText(/Megjelenítve:/i)).toBeNull()
  })

  it('counts only the primary winning portal per item in portal quick-filter chips so sum equals net total (#432)', () => {
    const multiPortalItems: IngatlanItem[] = [
      createMockIngatlanItem({
        id: '1',
        portal: 'Otthon Centrum',
        source: { portalId: 'oc', portalName: 'Otthon Centrum' },
        sourcesCount: 2,
        sourceListings: [
          { portal: 'oc', url: 'https://oc.hu/1' },
          { portal: 'dh', url: 'https://dh.hu/1' },
        ],
      }),
      createMockIngatlanItem({
        id: '2',
        portal: 'Költözzbe',
        source: { portalId: 'koltozzbe', portalName: 'Költözzbe' },
        sourcesCount: 2,
        sourceListings: [
          { portal: 'koltozzbe', url: 'https://koltozzbe.hu/2' },
          { portal: 'jofogas', url: 'https://jofogas.hu/2' },
        ],
      }),
    ]

    render(
      <BulkActionBar
        items={multiPortalItems}
        rawItems={multiPortalItems}
        totalRawCount={2}
      />,
    )

    const portalRow = screen.getByTestId('portal-quick-filter-chips')
    const allBtn = within(portalRow).getByRole('button', { name: /Összes/i })
    const dhBtn = within(portalRow).getByRole('button', { name: /Duna House/i })
    const ocBtn = within(portalRow).getByRole('button', { name: /Otthon Centrum/i })
    const kbBtn = within(portalRow).getByRole('button', { name: /Költözzbe/i })
    const jfBtn = within(portalRow).getByRole('button', { name: /Jófogás/i })
    expect(allBtn.textContent).toContain('2')
    expect(ocBtn.textContent).toContain('1')
    expect(kbBtn.textContent).toContain('1')
    expect(dhBtn.textContent).toContain('0')
    expect(jfBtn.textContent).toContain('0')
  })

  it('displays matching item count badges on all quick filter chips when count > 0 and omits them when 0 (#434)', () => {
    useUiStore.setState({ pinnedQuickFilters: [...ALL_QUICK_FILTER_IDS] })

    const itemsWithVariedFlags: IngatlanItem[] = [
      createMockIngatlanItem({
        id: 'q-1',
        isNew: true,
        viewed: false,
        isBargain: true,
        newConstruction: true,
        sourcesCount: 1,
      }),
      createMockIngatlanItem({
        id: 'q-2',
        isNew: true,
        viewed: false,
        isBargain: false,
        newConstruction: false,
        sourcesCount: 2,
        sourceListings: [
          { portal: 'dh', url: 'https://dh.hu/q2a' },
          { portal: 'oc', url: 'https://oc.hu/q2b' },
        ],
      }),
      createMockIngatlanItem({
        id: 'q-3',
        isNew: false,
        viewed: true,
        isBargain: true,
        newConstruction: false,
        sourcesCount: 1,
      }),
    ]

    const { rerender } = render(
      <BulkActionBar
        items={itemsWithVariedFlags}
        rawItems={itemsWithVariedFlags}
        totalRawCount={3}
        hiddenCount={4}
      />,
    )

    expect(screen.getByTestId('bargain-filter-count').textContent).toBe('2')
    expect(screen.getByTestId('only-new-filter-count').textContent).toBe('2')
    expect(screen.getByTestId('hidden-filter-count').textContent).toBe('4')
    expect(screen.getByTestId('exclude-viewed-filter-count').textContent).toBe('1')
    expect(screen.getByTestId('only-new-construction-filter-count').textContent).toBe('1')
    expect(screen.getByTestId('exclude-multi-source-filter-count').textContent).toBe('2')
    expect(screen.getByTestId('only-multi-source-filter-count').textContent).toBe('1')

    rerender(
      <BulkActionBar
        items={[]}
        rawItems={[]}
        totalRawCount={0}
        hiddenCount={0}
      />,
    )

    expect(screen.queryByTestId('bargain-filter-count')).toBeNull()
    expect(screen.queryByTestId('only-new-filter-count')).toBeNull()
    expect(screen.queryByTestId('hidden-filter-count')).toBeNull()
    expect(screen.queryByTestId('exclude-viewed-filter-count')).toBeNull()
    expect(screen.queryByTestId('only-new-construction-filter-count')).toBeNull()
    expect(screen.queryByTestId('exclude-multi-source-filter-count')).toBeNull()
    expect(screen.queryByTestId('only-multi-source-filter-count')).toBeNull()
    expect(screen.queryByTestId('exclude-no-image-filter-count')).toBeNull()
  })

  it('pins and activates exclude-no-image-filter by default, counts items without valid images, and toggles off/on (#460, #503, #547)', () => {
    useUiStore.setState({ pinnedQuickFilters: [...DEFAULT_PINNED_QUICK_FILTERS] })
    const itemsMixedImages: IngatlanItem[] = [
      createMockIngatlanItem({ id: 'img-1', imageUrl: 'https://dh.hu/1.jpg' }),
      createMockIngatlanItem({ id: 'img-2', imageUrl: '' }),
      createMockIngatlanItem({ id: 'img-3', imageUrl: 'https://dh.hu/placeholder.jpg' }),
      createMockIngatlanItem({
        id: 'img-4',
        imageUrl: '',
        sourcesCount: 2,
        sourceListings: [
          { portal: 'dh', url: 'https://dh.hu/4', imageUrl: '' },
          { portal: 'oc', url: 'https://oc.hu/4', imageUrl: 'https://oc.hu/4.jpg' },
        ],
      }),
      createMockIngatlanItem({ id: 'img-5', imageUrl: 'https://dh.hu/5.jpg' }),
    ]

    render(
      <BulkActionBar
        items={itemsMixedImages}
        rawItems={itemsMixedImages}
        totalRawCount={5}
      />,
    )

    const chip = screen.getByTestId('exclude-no-image-filter')
    expect(chip).toBeTruthy()
    expect(screen.getByTestId('exclude-no-image-filter-count').textContent).toBe('2')
    expect(useFilterStore.getState().excludeNoImage).toBe(true)
    expect(chip.getAttribute('aria-pressed')).toBe('true')

    fireEvent.click(chip)
    expect(useFilterStore.getState().excludeNoImage).toBe(false)
    expect(chip.getAttribute('aria-pressed')).toBe('false')

    fireEvent.click(chip)
    expect(useFilterStore.getState().excludeNoImage).toBe(true)
    expect(chip.getAttribute('aria-pressed')).toBe('true')
  })

  it('counts viewed items accurately on exclude-viewed-filter-count (#503)', () => {
    useUiStore.setState({ pinnedQuickFilters: ['excludeViewed'] })
    const itemsMixedViewed: IngatlanItem[] = [
      createMockIngatlanItem({ id: 'v-1', viewed: true }),
      createMockIngatlanItem({ id: 'v-2', viewed: true }),
      createMockIngatlanItem({ id: 'v-3', viewed: false }),
      createMockIngatlanItem({ id: 'v-4', viewed: false }),
      createMockIngatlanItem({ id: 'v-5', viewed: false }),
    ]

    render(
      <BulkActionBar
        items={itemsMixedViewed}
        rawItems={itemsMixedViewed}
        totalRawCount={5}
      />,
    )

    expect(screen.getByTestId('exclude-viewed-filter-count').textContent).toBe('2')
  })

  it('keeps onlyNew chip count in sync with sessionViewedUrls grace period (#502)', () => {
    useUiStore.setState({ pinnedQuickFilters: [...DEFAULT_PINNED_QUICK_FILTERS] })
    const items: IngatlanItem[] = [
      createMockIngatlanItem({ id: 'n1', url: 'https://dh.hu/n1', isNew: true, viewed: false }),
      createMockIngatlanItem({ id: 'n2', url: 'https://oc.hu/n2', isNew: false, viewed: true }),
      createMockIngatlanItem({ id: 'n3', url: 'https://dh.hu/n3', isNew: false, viewed: false }),
    ]

    render(
      <BulkActionBar
        items={items}
        rawItems={items}
        totalRawCount={3}
        sessionViewedUrls={new Set(['https://oc.hu/n2'])}
      />,
    )

    expect(screen.getByTestId('only-new-filter-count').textContent).toBe('2')
  })

  it('establishes relative z-30 stacking context on BulkActionBar and uses WCAG AA --status-info-fg on active blue-tint chips (#535)', () => {
    const { container } = render(
      <BulkActionBar
        items={sampleItems}
        rawItems={sampleItems}
        totalRawCount={2}
      />,
    )

    const barSurface = container.querySelector('.glass-surface')
    expect(barSurface).toBeTruthy()
    expect(barSurface?.className).toContain('relative')
    expect(barSurface?.className).toContain('z-30')

    const bargainToggle = screen.getByTestId('bargain-filter-toggle')
    fireEvent.click(bargainToggle)
    expect(bargainToggle.parentElement?.className).toContain('text-[var(--status-info-fg)]')

    const portalRow = screen.getByTestId('portal-quick-filter-chips')
    const dhChip = within(portalRow).getByRole('button', { name: /Duna House/i })
    fireEvent.click(dhChip)
    expect(dhChip.className).toContain('bg-blue-500/15')
    expect(dhChip.className).toContain('text-[var(--status-info-fg)]')
  })
})
