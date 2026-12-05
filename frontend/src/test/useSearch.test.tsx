import { describe, it, expect, vi, beforeEach } from 'vitest'
import { renderHook, act, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import { useSearch } from '../hooks/useSearch'
import { useFilterStore } from '../store/useFilterStore'
import { useUiStore } from '../store/useUiStore'
import { createMockIngatlanItem } from './testFixtures'
import * as searchApi from '../api/searchApi'
import * as propertyApi from '../api/propertyApi'
import * as dedupApi from '../api/dedupApi'
import type { DashboardResponseDto } from '../types/api'

vi.mock('../api/searchApi', () => ({
  executeSearch: vi.fn(),
}))

vi.mock('../api/dedupApi', () => ({
  splitCluster: vi.fn(),
  mergeListings: vi.fn(),
  getDedupOverrides: vi.fn(),
  deleteDedupOverride: vi.fn(),
}))

vi.mock('../api/propertyApi', () => ({
  markAsViewed: vi.fn(),
  getHistory: vi.fn(),
  clearHistory: vi.fn(),
  hideProperty: vi.fn(),
  restoreProperty: vi.fn(),
  getHiddenProperties: vi.fn(),
}))

describe('useSearch custom hook and race condition protection (#378)', () => {
  let queryClient: QueryClient

  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  )

  const mockItem1 = createMockIngatlanItem({
    id: 'item-1',
    url: 'https://dh.hu/ingatlan/1',
    title: 'Debreceni felújított tégla lakás',
    city: 'Debrecen',
    viewed: false,
    hidden: false,
    priceInfo: { amountHuf: 45_000_000, amountMillion: 45 },
  })

  const mockItem2 = createMockIngatlanItem({
    id: 'item-2',
    url: 'https://oc.hu/ingatlan/2',
    title: 'Nagy kertes családi ház',
    city: 'Szeged',
    viewed: false,
    hidden: false,
    priceInfo: { amountHuf: 85_000_000, amountMillion: 85 },
  })

  const mockDashboard: DashboardResponseDto = {
    items: [mockItem1, mockItem2],
    newCount: 2,
    totalFound: 2,
  }

  beforeEach(() => {
    vi.clearAllMocks()
    queryClient = new QueryClient({
      defaultOptions: {
        queries: { retry: false, gcTime: 0 },
        mutations: { retry: false },
      },
    })

    useFilterStore.getState().resetToDefaults()
    useUiStore.setState({
      dashboardTab: 'listings',
      listingSubView: 'listings',
      starredUrls: [],
      starredItemsCache: {},
    })

    vi.mocked(propertyApi.getHistory).mockResolvedValue([])
    vi.mocked(propertyApi.getHiddenProperties).mockResolvedValue([])
    vi.mocked(searchApi.executeSearch).mockResolvedValue(mockDashboard)
    vi.mocked(propertyApi.markAsViewed).mockResolvedValue({ success: true } as never)
    vi.mocked(propertyApi.hideProperty).mockResolvedValue({ success: true } as never)
    vi.mocked(propertyApi.restoreProperty).mockResolvedValue({ success: true } as never)
    vi.mocked(propertyApi.clearHistory).mockResolvedValue({ success: true } as never)
  })

  it('initializes with default empty state', () => {
    const { result } = renderHook(() => useSearch(), { wrapper })

    expect(result.current.data).toBeNull()
    expect(result.current.items).toEqual([])
    expect(result.current.rawCount).toBe(0)
    expect(result.current.toastMessage).toBeNull()
    expect(result.current.isLoading).toBe(false)
  })

  it('triggers search mutation and updates results state', async () => {
    const { result } = renderHook(() => useSearch(), { wrapper })

    act(() => {
      result.current.search({ city: 'Debrecen' })
    })

    await waitFor(() => {
      expect(result.current.data).toEqual(mockDashboard)
    })

    expect(result.current.items).toHaveLength(2)
    expect(result.current.rawCount).toBe(2)
    expect(searchApi.executeSearch).toHaveBeenCalledWith(
      expect.objectContaining({ city: 'Debrecen' }),
    )
  })

  it('marks listing as viewed optimistically and updates state', async () => {
    const { result } = renderHook(() => useSearch(), { wrapper })

    act(() => {
      result.current.search({ city: 'Debrecen' })
    })

    await waitFor(() => expect(result.current.items).toHaveLength(2))

    act(() => {
      result.current.markAsViewed(mockItem1.url)
    })

    await waitFor(() => {
      const updatedItem = result.current.items.find((i) => i.id === 'item-1')
      expect(updatedItem?.viewed).toBe(true)
    })
    expect(propertyApi.markAsViewed).toHaveBeenCalledWith(mockItem1.url)
  })

  it('marks multi-source listing as viewed when a secondary source URL is opened (#390)', async () => {
    const multiSourceItem = createMockIngatlanItem({
      id: 'item-multi',
      url: 'https://oc.hu/ingatlan/primary',
      title: 'Többforrású ház',
      city: 'Debrecen',
      viewed: false,
      isNew: true,
      sourcesCount: 2,
      sourceListings: [
        { portal: 'oc', url: 'https://oc.hu/ingatlan/primary', viewed: false },
        { portal: 'dh', url: 'https://dh.hu/ingatlan/secondary', viewed: false },
      ],
    })
    vi.mocked(searchApi.executeSearch).mockResolvedValueOnce({
      items: [multiSourceItem],
      newCount: 1,
      totalFound: 1,
    })

    const { result } = renderHook(() => useSearch(), { wrapper })

    act(() => {
      result.current.search({ city: 'Debrecen' })
    })

    await waitFor(() => expect(result.current.items).toHaveLength(1))

    act(() => {
      result.current.markAsViewed('https://dh.hu/ingatlan/secondary')
    })

    await waitFor(() => {
      const updated = result.current.items.find((i) => i.id === 'item-multi')
      expect(updated?.viewed).toBe(true)
      expect(updated?.isNew).toBe(false)
      expect(updated?.sourceListings?.[1]?.viewed).toBe(true)
    })
  })

  it('hides and restores property with undo toast feedback', async () => {
    const { result } = renderHook(() => useSearch(), { wrapper })

    act(() => {
      result.current.search({ city: 'Debrecen' })
    })
    await waitFor(() => expect(result.current.items).toHaveLength(2))

    // 1. Hide item
    act(() => {
      result.current.hideProperty(mockItem1)
    })

    await waitFor(() => {
      expect(result.current.items).toHaveLength(1)
      expect(result.current.toastMessage).toBe('Hirdetés elrejtve')
      expect(result.current.toastUndoItem?.id).toBe(mockItem1.id)
    })
    expect(propertyApi.hideProperty).toHaveBeenCalledWith(mockItem1.id, [mockItem1.url])

    // 2. Restore item
    act(() => {
      result.current.restoreProperty(mockItem1)
    })

    await waitFor(() => {
      expect(result.current.items).toHaveLength(2)
      expect(result.current.toastMessage).toBeNull()
      expect(result.current.toastUndoItem).toBeNull()
    })
    expect(propertyApi.restoreProperty).toHaveBeenCalledWith(mockItem1.id, [mockItem1.url])
  })

  it('clears toast notification via clearToast', async () => {
    const { result } = renderHook(() => useSearch(), { wrapper })

    act(() => {
      result.current.search({ city: 'Debrecen' })
    })
    await waitFor(() => expect(result.current.items).toHaveLength(2))

    act(() => {
      result.current.hideProperty(mockItem1)
    })
    await waitFor(() => expect(result.current.toastMessage).toBe('Hirdetés elrejtve'))

    act(() => {
      result.current.clearToast()
    })

    expect(result.current.toastMessage).toBeNull()
    expect(result.current.toastUndoItem).toBeNull()
  })

  it('resolves favorite items and falls back to buildOrphanItem for uncached URLs', async () => {
    const cachedFav = createMockIngatlanItem({
      id: 'cached-1',
      url: 'https://dh.hu/ingatlan/cached-1',
      title: 'Cache-elt kedvenc',
    })
    const orphanUrl = 'https://oc.hu/ingatlan/orphan-99'

    useUiStore.setState({
      starredUrls: [cachedFav.url, orphanUrl],
      starredItemsCache: { [cachedFav.url]: cachedFav },
    })

    const { result } = renderHook(() => useSearch(), { wrapper })

    expect(result.current.favoriteItems).toHaveLength(2)
    const cached = result.current.favoriteItems.find((i) => i.url === cachedFav.url)
    const orphan = result.current.favoriteItems.find((i) => i.url === orphanUrl)

    expect(cached?.title).toBe('Cache-elt kedvenc')
    expect(orphan?.title).toContain('Elmentett hirdetés')
    expect(orphan?.portal).toBe('Otthon Centrum')
  })

  it('clears archive history asynchronously', async () => {
    const { result } = renderHook(() => useSearch(), { wrapper })

    await act(async () => {
      await result.current.clearArchiveHistory('Debrecen')
    })

    expect(propertyApi.clearHistory).toHaveBeenCalledWith('Debrecen')
  })

  it('discards earlier slow search response when newer fast search resolves first', async () => {
    let resolveSlow!: (val: DashboardResponseDto) => void
    let resolveFast!: (val: DashboardResponseDto) => void

    const slowPromise = new Promise<DashboardResponseDto>((resolve) => {
      resolveSlow = resolve
    })
    const fastPromise = new Promise<DashboardResponseDto>((resolve) => {
      resolveFast = resolve
    })

    const slowDashboard: DashboardResponseDto = {
      items: [mockItem1],
      newCount: 1,
      totalFound: 1,
    }

    const fastDashboard: DashboardResponseDto = {
      items: [mockItem2],
      newCount: 1,
      totalFound: 1,
    }

    vi.mocked(searchApi.executeSearch)
      .mockImplementationOnce(() => slowPromise)
      .mockImplementationOnce(() => fastPromise)

    const { result } = renderHook(() => useSearch(), { wrapper })

    // 1. Trigger slow search
    act(() => {
      result.current.search({ city: 'Debrecen' })
    })
    expect(result.current.isLoading).toBe(true)

    // 2. Trigger fast search while slow is pending
    act(() => {
      result.current.search({ city: 'Szeged' })
    })

    // 3. Fast search finishes first
    await act(async () => {
      resolveFast(fastDashboard)
    })

    await waitFor(() => {
      expect(result.current.items).toHaveLength(1)
      expect(result.current.items[0]?.id).toBe('item-2')
      expect(result.current.isLoading).toBe(false)
    })

    // 4. Slow search finishes afterwards
    await act(async () => {
      resolveSlow(slowDashboard)
    })

    // 5. Must NOT overwrite with stale slow data
    expect(result.current.items).toHaveLength(1)
    expect(result.current.items[0]?.id).toBe('item-2')
    expect(result.current.isLoading).toBe(false)
  })

  it('ignores errors from superseded search requests when a newer request is active', async () => {
    let rejectSlow!: (err: Error) => void
    let resolveFast!: (val: DashboardResponseDto) => void

    const slowPromise = new Promise<DashboardResponseDto>((_, reject) => {
      rejectSlow = reject
    })
    const fastPromise = new Promise<DashboardResponseDto>((resolve) => {
      resolveFast = resolve
    })

    const fastDashboard: DashboardResponseDto = {
      items: [mockItem2],
      newCount: 1,
      totalFound: 1,
    }

    vi.mocked(searchApi.executeSearch)
      .mockImplementationOnce(() => slowPromise)
      .mockImplementationOnce(() => fastPromise)

    const { result } = renderHook(() => useSearch(), { wrapper })

    // 1. Trigger search 1 (slow, will fail)
    act(() => {
      result.current.search({ city: 'Debrecen' })
    })

    // 2. Trigger search 2 (fast, will succeed)
    act(() => {
      result.current.search({ city: 'Szeged' })
    })

    // 3. Search 2 succeeds
    await act(async () => {
      resolveFast(fastDashboard)
    })

    await waitFor(() => {
      expect(result.current.items).toHaveLength(1)
      expect(result.current.items[0]?.id).toBe('item-2')
    })

    // 4. Search 1 rejects
    await act(async () => {
      rejectSlow(new Error('Slow search failed'))
    })

    // 5. Active successful state must remain intact
    expect(result.current.isError).toBe(false)
    expect(result.current.error).toBeNull()
    expect(result.current.items).toHaveLength(1)
    expect(result.current.items[0]?.id).toBe('item-2')
  })

  it('scopes showHidden and hiddenCount strictly to current search results (#442)', async () => {
    const miskolcHiddenFlat = createMockIngatlanItem({
      id: 'miskolc-hidden',
      url: 'https://koltozzbe.hu/miskolc-1',
      title: 'Miskolci elrejtett panellakás',
      city: 'Miskolc',
      propertyType: 'LAKAS',
      hidden: true,
      priceInfo: { amountHuf: 25_000_000, amountMillion: 25 },
    })
    vi.mocked(propertyApi.getHiddenProperties).mockResolvedValue([miskolcHiddenFlat])

    const hajduActiveHouse = createMockIngatlanItem({
      id: 'hajdu-active',
      url: 'https://dh.hu/hajdu-1',
      title: 'Hajdúszoboszlói aktív ház',
      city: 'Hajdúszoboszló',
      propertyType: 'HAZ',
      hidden: false,
      priceInfo: { amountHuf: 90_000_000, amountMillion: 90 },
    })
    const hajduHiddenHouse = createMockIngatlanItem({
      id: 'hajdu-hidden',
      url: 'https://oc.hu/hajdu-2',
      title: 'Hajdúszoboszlói elrejtett ház',
      city: 'Hajdúszoboszló',
      propertyType: 'HAZ',
      hidden: true,
      priceInfo: { amountHuf: 95_000_000, amountMillion: 95 },
    })

    vi.mocked(searchApi.executeSearch).mockResolvedValueOnce({
      items: [hajduActiveHouse, hajduHiddenHouse],
      newCount: 1,
      totalFound: 2,
    })

    const { result } = renderHook(() => useSearch(), { wrapper })

    act(() => {
      result.current.search({ city: 'Hajdúszoboszló', propertyType: 'HAZ' })
    })

    await waitFor(() => {
      expect(result.current.items).toHaveLength(1)
    })

    // Normal view: only active item shown, hiddenCount strictly reflects current search (1, not global)
    expect(result.current.items[0]?.id).toBe('hajdu-active')
    expect(result.current.hiddenCount).toBe(1)

    // Toggle showHidden -> only current search's hidden item appears, never Miskolc flat
    act(() => {
      useFilterStore.getState().setShowHidden(true)
    })

    expect(result.current.items).toHaveLength(1)
    expect(result.current.items[0]?.id).toBe('hajdu-hidden')
    expect(result.current.rawItems).toHaveLength(1)
    expect(result.current.rawCount).toBe(1)
    expect(result.current.items.some((i) => i.id === 'miskolc-hidden')).toBe(false)
  })

  it('preserves item order and length after markAsViewed without excludeViewed (#459)', async () => {
    const { result } = renderHook(() => useSearch(), { wrapper })

    act(() => {
      result.current.search({ city: 'Debrecen' })
    })

    await waitFor(() => expect(result.current.items).toHaveLength(2))
    const initialIds = result.current.items.map((i) => i.id)

    act(() => {
      result.current.markAsViewed(mockItem1.url)
    })

    await waitFor(() => {
      expect(result.current.items.find((i) => i.id === 'item-1')?.viewed).toBe(true)
    })

    expect(result.current.items).toHaveLength(2)
    expect(result.current.items.map((i) => i.id)).toEqual(initialIds)
  })

  it('keeps newly viewed item visible in current session when excludeViewed is active until filter or search changes (#459)', async () => {
    act(() => {
      useFilterStore.getState().setExcludeViewed(true)
    })

    const { result } = renderHook(() => useSearch(), { wrapper })

    act(() => {
      result.current.search({ city: 'Debrecen', excludeViewed: true })
    })

    await waitFor(() => expect(result.current.items).toHaveLength(2))

    act(() => {
      result.current.markAsViewed(mockItem1.url)
    })

    await waitFor(() => {
      expect(result.current.items.find((i) => i.id === 'item-1')?.viewed).toBe(true)
    })

    // Item remains visible in the grid with viewed=true so layout does not shift
    expect(result.current.items).toHaveLength(2)
    expect(result.current.items.map((i) => i.id)).toEqual(['item-1', 'item-2'])

    // Changing a filter clears session-viewed grace period and hides viewed items
    act(() => {
      useFilterStore.getState().setSortOption('price_desc')
    })

    await waitFor(() => {
      expect(result.current.items).toHaveLength(1)
    })
    expect(result.current.items[0]?.id).toBe('item-2')
  })

  it('automatically triggers silent search refresh after mergeSelected in listings view (#487)', async () => {
    const mergedItem = createMockIngatlanItem({
      id: 'item-1',
      url: mockItem1.url,
      title: mockItem1.title,
      city: 'Debrecen',
      manuallyMerged: true,
      sourcesCount: 2,
      sourceListings: [
        { portal: 'dh', url: mockItem1.url, priceHuf: 45_000_000 },
        { portal: 'oc', url: mockItem2.url, priceHuf: 85_000_000 },
      ],
    })
    const refreshedDashboard: DashboardResponseDto = {
      items: [mergedItem],
      newCount: 1,
      totalFound: 1,
    }

    vi.mocked(searchApi.executeSearch)
      .mockResolvedValueOnce(mockDashboard)
      .mockResolvedValueOnce(refreshedDashboard)
    vi.mocked(dedupApi.mergeListings).mockResolvedValueOnce({
      items: [mergedItem],
      overrides: [],
      message: 'Hirdetések sikeresen összevonva',
    })

    const { result } = renderHook(() => useSearch(), { wrapper })

    act(() => {
      result.current.search({ city: 'Debrecen' })
    })
    await waitFor(() => expect(result.current.items).toHaveLength(2))

    await act(async () => {
      await result.current.mergeSelected([mockItem1.url, mockItem2.url])
    })

    await waitFor(() => {
      expect(searchApi.executeSearch).toHaveBeenCalledTimes(2)
      expect(result.current.data).toEqual(refreshedDashboard)
    })
    expect(result.current.isLoading).toBe(false)
    expect(result.current.items).toHaveLength(1)
  })

  it('keeps sessionViewedUrls and rawItems consistent across hide, restore, and markAsViewed mutations (#502)', async () => {
    const bargainNewItem = createMockIngatlanItem({
      id: 'item-1',
      url: 'https://dh.hu/ingatlan/1',
      isNew: true,
      viewed: false,
      isBargain: true,
      hidden: false,
    })
    const regularItem = createMockIngatlanItem({
      id: 'item-2',
      url: 'https://oc.hu/ingatlan/2',
      isNew: false,
      viewed: false,
      isBargain: false,
      hidden: false,
    })
    vi.mocked(searchApi.executeSearch).mockResolvedValueOnce({
      items: [bargainNewItem, regularItem],
      newCount: 1,
      totalFound: 2,
    })

    const { result } = renderHook(() => useSearch(), { wrapper })
    act(() => {
      result.current.search({ city: 'Debrecen' })
    })
    await waitFor(() => expect(result.current.rawCount).toBe(2))

    // Mark viewed -> tracked in sessionViewedUrls
    act(() => {
      result.current.markAsViewed(bargainNewItem.url)
    })
    await waitFor(() => {
      expect(result.current.sessionViewedUrls.has(bargainNewItem.url)).toBe(true)
    })

    // Hide -> immediately removed from rawItems/data active view
    act(() => {
      result.current.hideProperty(bargainNewItem)
    })
    await waitFor(() => expect(result.current.rawCount).toBe(1))
    expect(result.current.data?.items.filter((i) => !i.hidden)).toHaveLength(1)

    // Restore -> immediately back in rawItems/data active view
    act(() => {
      result.current.restoreProperty(bargainNewItem)
    })
    await waitFor(() => expect(result.current.rawCount).toBe(2))
    expect(result.current.data?.items.filter((i) => !i.hidden)).toHaveLength(2)
  })

  it('uses the latest Zustand criteria when setCriteria and search are invoked in the same tick (preset select)', async () => {
    useFilterStore.getState().setCriteria({
      cities: ['nagyhegyes'],
      city: 'nagyhegyes',
      minPriceMillion: 60,
      maxPriceMillion: 120,
    })

    const { result } = renderHook(() => useSearch(), { wrapper })

    // Simulate clicking a preset: setCriteria + onSearch() run synchronously before React re-renders
    act(() => {
      useFilterStore.getState().setCriteria({
        cities: ['Hajdúszoboszló'],
        city: 'Hajdúszoboszló',
        minPriceMillion: 60,
        maxPriceMillion: 120,
      })
      result.current.search()
    })

    await waitFor(() => {
      expect(searchApi.executeSearch).toHaveBeenCalledTimes(1)
    })

    expect(searchApi.executeSearch).toHaveBeenCalledWith(
      expect.objectContaining({
        cities: ['Hajdúszoboszló'],
        city: 'Hajdúszoboszló',
      }),
    )
  })
})
