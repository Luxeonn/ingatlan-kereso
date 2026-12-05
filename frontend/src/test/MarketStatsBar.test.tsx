import { describe, it, expect, beforeEach } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import { MarketStatsBar } from '../components/kpi/MarketStatsBar'
import { useFilterStore } from '../store/useFilterStore'
import { useUiStore } from '../store/useUiStore'
import type { DashboardResponseDto } from '../types/api'
import type { IngatlanItem } from '../types/property'
import { createMockIngatlanItem } from './testFixtures'

describe('MarketStatsBar component (3 interactive filter KPI cards)', () => {
  const sampleData: DashboardResponseDto = {
    totalFound: 42,
    newCount: 7,
    items: [],
    marketStats: {
      averagePriceMillion: 85.5,
      averagePricePerM2: 750000,
      bargainCount: 3,
      medianPricePerM2: 750000,
    },
  }

  beforeEach(() => {
    useFilterStore.getState().resetToDefaults()
    useUiStore.setState({
      dashboardTab: 'listings',
      listingSubView: 'listings',
    })
  })

  it('returns null when data is null', () => {
    const { container } = render(<MarketStatsBar data={null} />)
    expect(container.firstChild).toBeNull()
  })

  it('renders the 3 KPI filter cards without Medián m² ár card', () => {
    render(<MarketStatsBar data={sampleData} />)

    const bar = screen.getByTestId('market-stats-bar')
    expect(bar).toBeTruthy()
    expect(bar.getAttribute('role')).toBe('region')
    expect(bar.getAttribute('aria-label')).toBe('Piaci gyorsösszegző szűrők')

    expect(screen.getByText('Összes Találat')).toBeTruthy()
    expect(screen.getByText('42 db')).toBeTruthy()

    expect(screen.getByText('Új Felfedezés')).toBeTruthy()
    expect(screen.getByText('7 db')).toBeTruthy()

    expect(screen.getByText('Alkalmi Vételek')).toBeTruthy()
    expect(screen.getByText('3 db')).toBeTruthy()

    expect(screen.queryByText('Medián m² ár')).toBeNull()
  })

  it('acts as quick filter toggles when clicking Új Felfedezés, Alkalmi Vételek, and Összes Találat', () => {
    render(<MarketStatsBar data={sampleData} />)

    const allBtn = screen.getByTestId('kpi-filter-all')
    const newBtn = screen.getByTestId('kpi-filter-new')
    const bargainBtn = screen.getByTestId('kpi-filter-bargain')

    expect(allBtn.getAttribute('aria-pressed')).toBe('true')
    expect(newBtn.getAttribute('aria-pressed')).toBe('false')
    expect(bargainBtn.getAttribute('aria-pressed')).toBe('false')

    // Click Új Felfedezés -> enables onlyNew
    fireEvent.click(newBtn)
    expect(useFilterStore.getState().onlyNew).toBe(true)
    expect(newBtn.getAttribute('aria-pressed')).toBe('true')
    expect(allBtn.getAttribute('aria-pressed')).toBe('false')

    // Click Alkalmi Vételek -> enables onlyBargain
    fireEvent.click(bargainBtn)
    expect(useFilterStore.getState().onlyBargain).toBe(true)
    expect(bargainBtn.getAttribute('aria-pressed')).toBe('true')

    // Click Összes Találat -> resets both filters
    fireEvent.click(allBtn)
    expect(useFilterStore.getState().onlyNew).toBe(false)
    expect(useFilterStore.getState().onlyBargain).toBe(false)
    expect(allBtn.getAttribute('aria-pressed')).toBe('true')
  })

  it('handles missing marketStats and missing counts gracefully with 0 db', () => {
    const incompleteData: DashboardResponseDto = {
      items: [],
      newCount: 0,
      totalFound: 0,
    }
    render(<MarketStatsBar data={incompleteData} />)

    expect(screen.getByText('Összes Találat')).toBeTruthy()
    expect(screen.getAllByText('0 db').length).toBe(3)
    expect(screen.getByText('Új Felfedezés')).toBeTruthy()
    expect(screen.getByText('Alkalmi Vételek')).toBeTruthy()
  })

  it('falls back to counting bargains from items when marketStats.bargainCount is omitted', () => {
    const fallbackData: DashboardResponseDto = {
      totalFound: 4,
      newCount: 1,
      items: [
        createMockIngatlanItem({ id: 'b-1', isBargain: true }),
        createMockIngatlanItem({ id: 'b-2', isBargain: true }),
        createMockIngatlanItem({ id: 'b-3', isBargain: false }),
      ],
    }
    render(<MarketStatsBar data={fallbackData} />)

    expect(screen.getByText('Alkalmi Vételek')).toBeTruthy()
    expect(screen.getByText('2 db')).toBeTruthy()
  })

  it('excludes hidden items, respects sessionViewedUrls, and stays consistent after client mutations (#502)', () => {
    const mixedData: DashboardResponseDto = {
      totalFound: 84,
      newCount: 10,
      marketStats: { bargainCount: 20 },
      items: [
        createMockIngatlanItem({
          id: 'a-1',
          url: 'https://dh.hu/a1',
          isNew: true,
          isBargain: true,
          hidden: false,
        }),
        createMockIngatlanItem({
          id: 'a-2',
          url: 'https://oc.hu/a2',
          isNew: false,
          viewed: true,
          isBargain: false,
          hidden: false,
        }),
        createMockIngatlanItem({
          id: 'a-3',
          url: 'https://dh.hu/a3',
          isNew: true,
          viewed: false,
          isBargain: false,
          hidden: false,
        }),
        createMockIngatlanItem({
          id: 'h-1',
          url: 'https://dh.hu/h1',
          isNew: true,
          isBargain: true,
          hidden: true,
        }),
      ],
    }

    const sessionViewed = new Set(['https://oc.hu/a2'])
    render(<MarketStatsBar data={mixedData} sessionViewedUrls={sessionViewed} />)

    // Active total: 3 (excluding hidden h-1), newCount: 3 (a-1, a-3 + sessionViewed a-2), bargain: 1 (a-1)
    expect(screen.getByTestId('kpi-filter-all').textContent).toContain('3 db')
    expect(screen.getByTestId('kpi-filter-new').textContent).toContain('3 db')
    expect(screen.getByTestId('kpi-filter-bargain').textContent).toContain('1 db')
  })

  it('renders median sqm price and multi-source summary notice inside MarketStatsBar', () => {
    const items = [
      createMockIngatlanItem({
        id: 'm-1',
        url: 'https://example.com/m-1',
        sourcesCount: 2,
        sourceListings: [
          { portal: 'dh', url: 'https://example.com/m-1' },
          { portal: 'oc', url: 'https://example.com/m-1-oc' },
        ],
      }),
      createMockIngatlanItem({
        id: 'm-2',
        url: 'https://example.com/m-2',
        sourcesCount: 1,
      }),
    ]
    render(
      <MarketStatsBar
        data={{ ...sampleData, items }}
        rawItems={items}
        serverFilteredCount={1}
        medianPricePerSqm={778571}
      />,
    )

    const notice = screen.getByTestId('multi-source-summary-notice')
    expect(notice.textContent).toContain('2 egyedi ingatlan (3 hirdetésből · 1 összevonva) · 1 szűrt')
    expect(notice.textContent).toContain('Medián m² ár:')
    expect(notice.textContent).toMatch(/778\s571 Ft\/m²/)
  })

  it('accurately calculates 6 unique properties, 9 total source listings, and 3 merged duplicates (#358, #432)', () => {
    const sixItemsNineSources: IngatlanItem[] = [
      createMockIngatlanItem({ id: 'dh-1', url: 'https://dh.hu/1', sourcesCount: 1 }),
      createMockIngatlanItem({ id: 'dh-2', url: 'https://dh.hu/2', sourcesCount: 1 }),
      createMockIngatlanItem({ id: 'dh-3', url: 'https://dh.hu/3', sourcesCount: 1 }),
      createMockIngatlanItem({ id: 'dh-4', url: 'https://dh.hu/4', sourcesCount: 1 }),
      createMockIngatlanItem({
        id: 'dh-5',
        url: 'https://dh.hu/5',
        sourcesCount: 2,
        sourceListings: [
          { portal: 'dh', url: 'https://dh.hu/5a' },
          { portal: 'dh', url: 'https://dh.hu/5b' },
        ],
      }),
      createMockIngatlanItem({
        id: 'dh-6',
        url: 'https://dh.hu/6',
        sourcesCount: 1,
        sourceListings: [
          { portal: 'dh', url: 'https://dh.hu/6a' },
          { portal: 'dh', url: 'https://dh.hu/6b' },
          { portal: 'oc', url: 'https://oc.hu/6c' },
        ],
      }),
    ]

    render(
      <MarketStatsBar
        data={{ ...sampleData, items: sixItemsNineSources }}
        rawItems={sixItemsNineSources}
        serverFilteredCount={1}
      />,
    )

    const notice = screen.getByTestId('multi-source-summary-notice')
    expect(notice.textContent).toBe('6 egyedi ingatlan (9 hirdetésből · 3 összevonva) · 1 szűrt')
  })

  it('hides multi-source summary notice when showMultiSourceSummary is false', () => {
    const items = [
      createMockIngatlanItem({ id: 'm-1', url: 'https://example.com/m-1', sourcesCount: 2 }),
    ]
    render(
      <MarketStatsBar
        data={{ ...sampleData, items }}
        rawItems={items}
        medianPricePerSqm={778571}
        showMultiSourceSummary={false}
      />,
    )

    expect(screen.queryByTestId('multi-source-summary-notice')).toBeNull()
  })

  it('renders stacked sidebar layout (304px) with compact multi-source notice and rail layout (56px) when collapsed', () => {
    const items = [
      createMockIngatlanItem({ id: 's-1', url: 'https://example.com/s-1', sourcesCount: 2 }),
    ]
    const { rerender } = render(
      <MarketStatsBar
        layout="sidebar"
        data={{ ...sampleData, items }}
        rawItems={items}
        medianPricePerSqm={750664}
      />,
    )

    const sidebarBar = screen.getByTestId('market-stats-bar')
    expect(sidebarBar.getAttribute('data-layout')).toBe('sidebar')
    expect(sidebarBar.className).toContain('w-[304px]')
    expect(screen.getByTestId('multi-source-summary-notice')).toBeTruthy()

    rerender(
      <MarketStatsBar
        layout="rail"
        data={{ ...sampleData, items }}
        rawItems={items}
        medianPricePerSqm={750664}
      />,
    )

    const railBar = screen.getByTestId('market-stats-bar')
    expect(railBar.getAttribute('data-layout')).toBe('rail')
    expect(railBar.className).toContain('w-[56px]')
    expect(screen.queryByTestId('multi-source-summary-notice')).toBeNull()
    expect(screen.getByTestId('kpi-filter-bargain').getAttribute('title')).toContain('Alkalmi Vételek')
  })
})
