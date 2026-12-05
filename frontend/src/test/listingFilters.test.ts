import { describe, it, expect } from 'vitest'
import {
  normalizeSearchText,
  isItemBargain,
  getBargainPercentage,
  applyItemFilters,
  filterAndSortItems,
} from '../utils/listingFilters'
import { createMockIngatlanItem } from './testFixtures'
import type { IngatlanItem } from '../types/property'

describe('listingFilters utility', () => {
  describe('normalizeSearchText', () => {
    it('normalizes diacritics, converts to lowercase, and handles falsy values', () => {
      expect(normalizeSearchText('Árvíztűrő TÜKÖRFÚRÓGÉP')).toBe('arvizturo tukorfurogep')
      expect(normalizeSearchText('Hajdúszoboszló, Bánomkert')).toBe('hajduszoboszlo, banomkert')
      expect(normalizeSearchText('')).toBe('')
      expect(normalizeSearchText(null)).toBe('')
      expect(normalizeSearchText(undefined)).toBe('')
    })
  })

  describe('isItemBargain', () => {
    it('returns false for null or undefined items', () => {
      expect(isItemBargain(null as unknown as IngatlanItem)).toBe(false)
      expect(isItemBargain(undefined as unknown as IngatlanItem)).toBe(false)
    })

    it('identifies bargains via isBargain flag or percentage threshold', () => {
      const normalItem = createMockIngatlanItem({ isBargain: false })
      expect(isItemBargain(normalItem)).toBe(false)

      const flaggedItem = createMockIngatlanItem({ isBargain: true })
      expect(isItemBargain(flaggedItem)).toBe(true)

      const percentageItem = createMockIngatlanItem({ percentageBelowMedian: 22 })
      expect(isItemBargain(percentageItem)).toBe(true)

      const belowThresholdItem = createMockIngatlanItem({ percentageBelowMedian: 15 })
      expect(isItemBargain(belowThresholdItem)).toBe(false)
    })
  })

  describe('getBargainPercentage', () => {
    it('extracts percentage or falls back to -Infinity safely', () => {
      expect(getBargainPercentage(createMockIngatlanItem({ percentageBelowMedian: 30 }))).toBe(30)
      expect(getBargainPercentage(createMockIngatlanItem())).toBe(-Infinity)
    })
  })

  describe('applyItemFilters', () => {
    const item1 = createMockIngatlanItem({
      id: '1',
      title: 'Kossuth utcai családi ház',
      city: 'Debrecen',
      location: 'Nagyerdő',
      isNew: true,
      viewed: false,
      newConstruction: true,
      isBargain: true,
      qualityScore: 92,
      portal: 'Duna House',
      sourcesCount: 1,
    })

    const item2 = createMockIngatlanItem({
      id: '2',
      title: 'Belvárosi garzonlakás',
      city: 'Debrecen',
      location: 'Belváros',
      isNew: false,
      viewed: true,
      newConstruction: false,
      isBargain: false,
      qualityScore: 65,
      portal: 'Otthon Centrum',
      source: {
        portalId: 'oc',
        portalName: 'Otthon Centrum',
        directListing: true,
      },
      sourcesCount: 3,
      sourceListings: [
        { portal: 'oc', url: 'https://oc.hu/2' },
        { portal: 'dh', url: 'https://dh.hu/2' },
        { portal: 'jf', url: 'https://jofogas.hu/2' },
      ],
    })

    const items = [item1, item2]

    it('returns empty array when input is empty or invalid', () => {
      expect(applyItemFilters([], {})).toEqual([])
      expect(applyItemFilters(null as unknown as IngatlanItem[], {})).toEqual([])
    })

    it('filters by onlyNew flag', () => {
      const filtered = applyItemFilters(items, { onlyNew: true })
      expect(filtered).toHaveLength(1)
      expect(filtered[0]!.id).toBe('1')
    })

    it('filters by excludeViewed flag', () => {
      const filtered = applyItemFilters(items, { excludeViewed: true })
      expect(filtered).toHaveLength(1)
      expect(filtered[0]!.id).toBe('1')
    })

    it('filters by onlyNewConstruction flag', () => {
      const filtered = applyItemFilters(items, { onlyNewConstruction: true })
      expect(filtered).toHaveLength(1)
      expect(filtered[0]!.id).toBe('1')
    })

    it('filters by onlyBargain flag', () => {
      const filtered = applyItemFilters(items, { onlyBargain: true })
      expect(filtered).toHaveLength(1)
      expect(filtered[0]!.id).toBe('1')
    })

    it('filters by excludeMultiSource flag', () => {
      const filtered = applyItemFilters(items, { excludeMultiSource: true })
      expect(filtered).toHaveLength(1)
      expect(filtered[0]!.id).toBe('1')
    })

    it('filters by onlyMultiSource flag retaining only merged multi-source listings (#436)', () => {
      const filtered = applyItemFilters(items, { onlyMultiSource: true })
      expect(filtered).toHaveLength(1)
      expect(filtered[0]!.id).toBe('2')
    })

    it('filters by selectedPortalFilter matching only the primary winning portal (#432)', () => {
      const dhItems = applyItemFilters(items, { selectedPortalFilter: 'dh' })
      expect(dhItems).toHaveLength(1)
      expect(dhItems.map((i) => i.id)).toEqual(['1'])

      const ocItems = applyItemFilters(items, { selectedPortalFilter: 'oc' })
      expect(ocItems).toHaveLength(1)
      expect(ocItems[0]!.id).toBe('2')

      const jfItems = applyItemFilters(items, { selectedPortalFilter: 'jofogas' })
      expect(jfItems).toHaveLength(0)

      const allItems = applyItemFilters(items, { selectedPortalFilter: 'all' })
      expect(allItems).toHaveLength(2)
    })

    it('filters by quickSearchQuery matching multiple tokens with diacritic insensitivity', () => {
      const matchBoth = applyItemFilters(items, { quickSearchQuery: 'Debrecen' })
      expect(matchBoth).toHaveLength(2)

      const matchNagyerdohaz = applyItemFilters(items, { quickSearchQuery: 'nagyerdő haz' })
      expect(matchNagyerdohaz).toHaveLength(1)
      expect(matchNagyerdohaz[0]!.id).toBe('1')

      const noMatch = applyItemFilters(items, { quickSearchQuery: 'Miskolc' })
      expect(noMatch).toHaveLength(0)
    })

    it('matches exact room count on "6 szoba" without false positives from price/area digits (#551)', () => {
      const sixRoomHouse = createMockIngatlanItem({
        id: 'rooms-6',
        title: 'Nagy családi ház Debrecenben',
        city: 'Debrecen',
        price: '99 M Ft',
        priceInfo: { amountHuf: 99_000_000, amountMillion: 99, rawText: '99 M Ft' },
        details: '180 m², 6 szoba',
        detailsInfo: { areaSquareMeters: 180, roomCount: 6, pricePerSquareMeter: 550_000 },
      })
      const threeRoomWithDigit6 = createMockIngatlanItem({
        id: 'rooms-3-with-6',
        title: 'Családi ház Debrecenben',
        city: 'Debrecen',
        price: '96 M Ft',
        priceInfo: { amountHuf: 96_000_000, amountMillion: 96, rawText: '96 M Ft' },
        details: '160 m², 3 szoba',
        detailsInfo: { areaSquareMeters: 160, roomCount: 3, pricePerSquareMeter: 600_000 },
      })
      const sixteenRoomHotel = createMockIngatlanItem({
        id: 'rooms-16',
        title: 'Panzió Debrecenben',
        city: 'Debrecen',
        price: '120 M Ft',
        priceInfo: { amountHuf: 120_000_000, amountMillion: 120, rawText: '120 M Ft' },
        details: '300 m², 16 szoba',
        detailsInfo: { areaSquareMeters: 300, roomCount: 16, pricePerSquareMeter: 400_000 },
      })
      const sixRoomOtherCity = createMockIngatlanItem({
        id: 'rooms-6-szeged',
        title: 'Tágas ház Szegeden',
        city: 'Szeged',
        location: 'Szeged, Belváros',
        price: '95 M Ft',
        priceInfo: { amountHuf: 95_000_000, amountMillion: 95, rawText: '95 M Ft' },
        details: '190 m², 6 szoba',
        detailsInfo: { areaSquareMeters: 190, roomCount: 6, pricePerSquareMeter: 500_000 },
      })

      const pool = [sixRoomHouse, threeRoomWithDigit6, sixteenRoomHotel, sixRoomOtherCity]

      expect(applyItemFilters(pool, { quickSearchQuery: '6 szoba' }).map((i) => i.id)).toEqual([
        'rooms-6',
        'rooms-6-szeged',
      ])
      expect(
        applyItemFilters(pool, { quickSearchQuery: 'debrecen 6 szobás' }).map((i) => i.id),
      ).toEqual(['rooms-6'])
    })

    it('matches exact floor area on "60 m²" and exact effective sqm price on "Ft/m²" (#551)', () => {
      const area60 = createMockIngatlanItem({
        id: 'area-60',
        price: '50 M Ft',
        priceInfo: { amountHuf: 50_000_000, amountMillion: 50, rawText: '50 M Ft' },
        details: '60 m², 2 szoba',
        detailsInfo: { areaSquareMeters: 60, roomCount: 2, pricePerSquareMeter: 833_333 },
      })
      const area160 = createMockIngatlanItem({
        id: 'area-160',
        price: '60 M Ft',
        priceInfo: { amountHuf: 60_000_000, amountMillion: 60, rawText: '60 M Ft' },
        details: '160 m², 4 szoba',
        detailsInfo: { areaSquareMeters: 160, roomCount: 4, pricePerSquareMeter: 375_000 },
      })
      const sqm582k = createMockIngatlanItem({
        id: 'sqm-582k',
        price: '99 M Ft',
        priceInfo: { amountHuf: 99_000_000, amountMillion: 99, rawText: '99 M Ft' },
        details: '170 m², 4 szoba',
        detailsInfo: { areaSquareMeters: 170, roomCount: 4, pricePerSquareMeter: 582_353 },
      })

      const pool = [area60, area160, sqm582k]

      expect(applyItemFilters(pool, { quickSearchQuery: '60 m²' }).map((i) => i.id)).toEqual([
        'area-60',
      ])
      expect(
        applyItemFilters(pool, { quickSearchQuery: '582\u00a0353 Ft/m²' }).map((i) => i.id),
      ).toEqual(['sqm-582k'])
    })
  })

  describe('filterAndSortItems', () => {
    it('sorts by price_asc stably even when prices are missing without returning NaN', () => {
      const cheap = createMockIngatlanItem({ id: 'c', priceInfo: { amountHuf: 30_000_000 } })
      const exp = createMockIngatlanItem({ id: 'e', priceInfo: { amountHuf: 90_000_000 } })
      const noPrice1 = createMockIngatlanItem({ id: 'n1', priceInfo: undefined })
      const noPrice2 = createMockIngatlanItem({ id: 'n2', priceInfo: undefined })

      const sorted = filterAndSortItems([noPrice1, exp, noPrice2, cheap], {
        sortOption: 'price_asc',
      })
      expect(sorted[0]!.id).toBe('c')
      expect(sorted[1]!.id).toBe('e')
      // Both noPrice items are stably placed at the end without throwing or breaking sort
      expect(['n1', 'n2']).toContain(sorted[2]!.id)
      expect(['n1', 'n2']).toContain(sorted[3]!.id)
    })

    it('sorts by price_desc stably even when prices are missing', () => {
      const cheap = createMockIngatlanItem({ id: 'c', priceInfo: { amountHuf: 30_000_000 } })
      const exp = createMockIngatlanItem({ id: 'e', priceInfo: { amountHuf: 90_000_000 } })
      const noPrice = createMockIngatlanItem({ id: 'n', priceInfo: undefined })

      const sorted = filterAndSortItems([cheap, noPrice, exp], { sortOption: 'price_desc' })
      expect(sorted[0]!.id).toBe('e')
      expect(sorted[1]!.id).toBe('c')
      expect(sorted[2]!.id).toBe('n')
    })

    it('sorts by area_desc', () => {
      const small = createMockIngatlanItem({ id: 's', detailsInfo: { areaSquareMeters: 40 } })
      const large = createMockIngatlanItem({ id: 'l', detailsInfo: { areaSquareMeters: 120 } })
      const noArea = createMockIngatlanItem({ id: 'n', detailsInfo: undefined })

      const sorted = filterAndSortItems([small, noArea, large], { sortOption: 'area_desc' })
      expect(sorted[0]!.id).toBe('l')
      expect(sorted[1]!.id).toBe('s')
      expect(sorted[2]!.id).toBe('n')
    })

    it('sorts by date_desc', () => {
      const oldItem = createMockIngatlanItem({ id: 'old', discoveredAt: '2026-01-01 10:00:00' })
      const newItem = createMockIngatlanItem({ id: 'new', discoveredAt: '2026-03-01 10:00:00' })

      const sorted = filterAndSortItems([oldItem, newItem], { sortOption: 'date_desc' })
      expect(sorted[0]!.id).toBe('new')
      expect(sorted[1]!.id).toBe('old')
    })

    it('sorts by bargain_desc without NaN issues when no bargain info exists', () => {
      const topBargain = createMockIngatlanItem({ id: 'b1', percentageBelowMedian: 35 })
      const midBargain = createMockIngatlanItem({ id: 'b2', percentageBelowMedian: 20 })
      const nonBargain1 = createMockIngatlanItem({ id: 'nb1', percentageBelowMedian: undefined })
      const nonBargain2 = createMockIngatlanItem({ id: 'nb2', percentageBelowMedian: undefined })

      const sorted = filterAndSortItems([nonBargain1, topBargain, nonBargain2, midBargain], {
        sortOption: 'bargain_desc',
      })
      expect(sorted[0]!.id).toBe('b1')
      expect(sorted[1]!.id).toBe('b2')
      expect(['nb1', 'nb2']).toContain(sorted[2]!.id)
      expect(['nb1', 'nb2']).toContain(sorted[3]!.id)
    })

    it('uses default sortOption price_asc when omitted', () => {
      const cheap = createMockIngatlanItem({ id: 'c', priceInfo: { amountHuf: 20_000_000 } })
      const exp = createMockIngatlanItem({ id: 'e', priceInfo: { amountHuf: 80_000_000 } })

      const sorted = filterAndSortItems([exp, cheap])
      expect(sorted[0]!.id).toBe('c')
      expect(sorted[1]!.id).toBe('e')
    })

    it('sorts by effective lowest active price from sourceListings when priceInfo differs', () => {
      const multiWithLowerActiveSource = createMockIngatlanItem({
        id: 'multi-low',
        priceInfo: { amountHuf: 80_000_000, amountMillion: 80 },
        sourceListings: [
          { portal: 'DH', url: 'https://dh.hu/1', priceHuf: 80_000_000, status: 'ACTIVE' },
          { portal: 'OC', url: 'https://oc.hu/1', priceHuf: 65_000_000, status: 'ACTIVE' },
        ],
      })
      const singleMidPrice = createMockIngatlanItem({
        id: 'single-mid',
        priceInfo: { amountHuf: 70_000_000, amountMillion: 70 },
      })

      const sortedAsc = filterAndSortItems([singleMidPrice, multiWithLowerActiveSource], {
        sortOption: 'price_asc',
      })
      expect(sortedAsc.map((i) => i.id)).toEqual(['multi-low', 'single-mid'])
    })

    it('filters out listings without valid image when excludeNoImage is true (#460)', () => {
      const withImage = createMockIngatlanItem({ id: 'with-img', imageUrl: 'https://dh.hu/1.jpg' })
      const noImage = createMockIngatlanItem({ id: 'no-img', imageUrl: '' })
      const placeholderImg = createMockIngatlanItem({
        id: 'placeholder-img',
        imageUrl: 'https://dh.hu/placeholder.png',
      })
      const multiWithSourceImg = createMockIngatlanItem({
        id: 'multi-source-img',
        imageUrl: '',
        sourcesCount: 2,
        sourceListings: [
          { portal: 'dh', url: 'https://dh.hu/m1', imageUrl: '' },
          { portal: 'oc', url: 'https://oc.hu/m1', imageUrl: 'https://oc.hu/photo.jpg' },
        ],
      })
      const input = [withImage, noImage, placeholderImg, multiWithSourceImg]

      expect(filterAndSortItems(input, { excludeNoImage: true }).map((i) => i.id)).toEqual([
        'with-img',
        'multi-source-img',
      ])
      expect(filterAndSortItems(input, { excludeNoImage: false })).toHaveLength(4)
    })
  })
})
