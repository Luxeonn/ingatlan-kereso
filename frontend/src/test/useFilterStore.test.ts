import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { useFilterStore, SORT_OPTIONS, DEFAULT_PORTALS } from '../store/useFilterStore'
import { getStoredExcludeNoImage } from '../store/filterStoreHelpers'

describe('useFilterStore', () => {
  const originalLocation = window.location
  const originalPushState = window.history.pushState
  const originalReplaceState = window.history.replaceState

  function setLocation(url: string) {
    Object.defineProperty(window, 'location', {
      value: new URL(url),
      writable: true,
      configurable: true,
    })
  }

  beforeEach(() => {
    localStorage.clear()
    setLocation('https://example.com/')
    window.history.pushState = vi.fn()
    window.history.replaceState = vi.fn()
    useFilterStore.getState().resetToDefaults()
  })

  afterEach(() => {
    Object.defineProperty(window, 'location', {
      value: originalLocation,
      writable: true,
      configurable: true,
    })
    window.history.pushState = originalPushState
    window.history.replaceState = originalReplaceState
  })

  describe('initial state and options', () => {
    it('initializes with default search criteria, excludeNoImage enabled, and sort options (#547)', () => {
      const state = useFilterStore.getState()
      expect(state.criteria.cities).toEqual(['Hajdúszoboszló'])
      expect(state.criteria.propertyType).toBe('HAZ')
      expect(state.criteria.minPriceMillion).toBe(70)
      expect(state.criteria.maxPriceMillion).toBe(120)
      expect(state.criteria.portals).toEqual(DEFAULT_PORTALS)
      expect(state.excludeNoImage).toBe(true)
      expect(state.sortOption).toBe('price_asc')
      expect(SORT_OPTIONS).toHaveLength(5)
    })

    it('defaults getStoredExcludeNoImage to true when no preference is stored, and respects stored false (#547)', () => {
      localStorage.removeItem('preferred_exclude_no_image')
      expect(getStoredExcludeNoImage()).toBe(true)

      localStorage.setItem('preferred_exclude_no_image', 'false')
      expect(getStoredExcludeNoImage()).toBe(false)

      localStorage.setItem('preferred_exclude_no_image', 'true')
      expect(getStoredExcludeNoImage()).toBe(true)
    })
  })

  describe('city management actions', () => {
    it('adds unique cities and trims input whitespace', () => {
      useFilterStore.getState().addCity('  Debrecen  ')
      expect(useFilterStore.getState().criteria.cities).toEqual(['Hajdúszoboszló', 'Debrecen'])
      expect(useFilterStore.getState().criteria.city).toBe('Hajdúszoboszló')

      // Adding duplicate city is ignored
      useFilterStore.getState().addCity('Debrecen')
      expect(useFilterStore.getState().criteria.cities).toEqual(['Hajdúszoboszló', 'Debrecen'])

      // Adding empty string is ignored
      useFilterStore.getState().addCity('   ')
      expect(useFilterStore.getState().criteria.cities).toEqual(['Hajdúszoboszló', 'Debrecen'])
    })

    it('removes city and updates primary city to first remaining or default', () => {
      useFilterStore.getState().setCities(['Debrecen', 'Szeged', 'Miskolc'])
      expect(useFilterStore.getState().criteria.city).toBe('Debrecen')

      useFilterStore.getState().removeCity('Debrecen')
      expect(useFilterStore.getState().criteria.cities).toEqual(['Szeged', 'Miskolc'])
      expect(useFilterStore.getState().criteria.city).toBe('Szeged')

      // Removing all falls back to default city
      useFilterStore.getState().setCities([])
      expect(useFilterStore.getState().criteria.city).toBe('Hajdúszoboszló')
    })
  })

  describe('criteria property setters', () => {
    it('updates property type and numeric ranges', () => {
      useFilterStore.getState().setPropertyType('lakas')
      expect(useFilterStore.getState().criteria.propertyType).toBe('LAKAS')

      useFilterStore.getState().setMinPriceMillion(45)
      useFilterStore.getState().setMaxPriceMillion(95)
      expect(useFilterStore.getState().criteria.minPriceMillion).toBe(45)
      expect(useFilterStore.getState().criteria.maxPriceMillion).toBe(95)

      useFilterStore.getState().setMinArea(50)
      useFilterStore.getState().setMaxArea(110)
      expect(useFilterStore.getState().criteria.minArea).toBe(50)
      expect(useFilterStore.getState().criteria.maxArea).toBe(110)
    })

    it('toggles portal selection and automatically adjusts selectedPortalFilter', () => {
      expect(useFilterStore.getState().criteria.portals).toContain('dh')

      // Toggle off 'dh'
      useFilterStore.getState().togglePortal('dh')
      expect(useFilterStore.getState().criteria.portals).not.toContain('dh')

      // Toggle back on
      useFilterStore.getState().togglePortal('dh')
      expect(useFilterStore.getState().criteria.portals).toContain('dh')

      // If only single portal remains, selectedPortalFilter automatically aligns
      useFilterStore.getState().setAllPortals(['oc'])
      expect(useFilterStore.getState().selectedPortalFilter).toBe('oc')

      // If current filter is removed, falls back to 'all'
      useFilterStore.getState().setAllPortals(['dh', 'jofogas'])
      expect(useFilterStore.getState().selectedPortalFilter).toBe('all')
    })

    it('updates boolean search flags and persists preferences in localStorage', () => {
      useFilterStore.getState().setExcludeViewed(true)
      expect(useFilterStore.getState().criteria.excludeViewed).toBe(true)
      expect(localStorage.getItem('preferred_exclude_viewed')).toBe('true')

      useFilterStore.getState().setOnlyNewConstruction(true)
      expect(useFilterStore.getState().criteria.onlyNewConstruction).toBe(true)
    })
  })

  describe('UI filters, sorting, and search query', () => {
    it('updates sortOption and persists preferred_sort_option', () => {
      useFilterStore.getState().setSortOption('area_desc')
      expect(useFilterStore.getState().sortOption).toBe('area_desc')
      expect(localStorage.getItem('preferred_sort_option')).toBe('area_desc')
    })

    it('updates onlyNew and onlyBargain', () => {
      useFilterStore.getState().setOnlyNew(true)
      expect(useFilterStore.getState().onlyNew).toBe(true)

      useFilterStore.getState().setOnlyBargain(true)
      expect(useFilterStore.getState().onlyBargain).toBe(true)
    })

    it('updates quickSearchQuery, selectedPortalFilter, and showHidden', () => {
      useFilterStore.getState().setQuickSearchQuery('felújított terasz')
      expect(useFilterStore.getState().quickSearchQuery).toBe('felújított terasz')

      useFilterStore.getState().setSelectedPortalFilter('jofogas')
      expect(useFilterStore.getState().selectedPortalFilter).toBe('jofogas')

      useFilterStore.getState().setShowHidden(true)
      expect(useFilterStore.getState().showHidden).toBe(true)
    })

    it('enforces mutual exclusion between onlyMultiSource and excludeMultiSource and persists to storage (#436)', () => {
      useFilterStore.getState().setExcludeMultiSource(true)
      expect(useFilterStore.getState().excludeMultiSource).toBe(true)
      expect(useFilterStore.getState().onlyMultiSource).toBe(false)

      useFilterStore.getState().setOnlyMultiSource(true)
      expect(useFilterStore.getState().onlyMultiSource).toBe(true)
      expect(useFilterStore.getState().excludeMultiSource).toBe(false)
      expect(localStorage.getItem('preferred_only_multi_source')).toBe('true')
      expect(localStorage.getItem('preferred_exclude_multi_source')).toBe('false')

      useFilterStore.getState().setExcludeMultiSource(true)
      expect(useFilterStore.getState().excludeMultiSource).toBe(true)
      expect(useFilterStore.getState().onlyMultiSource).toBe(false)
      expect(localStorage.getItem('preferred_exclude_multi_source')).toBe('true')
      expect(localStorage.getItem('preferred_only_multi_source')).toBe('false')

      useFilterStore.getState().setExcludeNoImage(true)
      expect(useFilterStore.getState().excludeNoImage).toBe(true)
      expect(localStorage.getItem('preferred_exclude_no_image')).toBe('true')
    })
  })

  describe('resetToDefaults & URL synchronization', () => {
    it('resets all state values and clears URL query string', () => {
      useFilterStore.getState().addCity('Debrecen')
      useFilterStore.getState().setOnlyBargain(true)
      useFilterStore.getState().setOnlyMultiSource(true)
      useFilterStore.getState().setExcludeNoImage(false)
      useFilterStore.getState().setSortOption('bargain_desc')
      useFilterStore.getState().setExcludeViewed(true)

      useFilterStore.getState().resetToDefaults()

      const state = useFilterStore.getState()
      expect(state.criteria.cities).toEqual(['Hajdúszoboszló'])
      expect(state.onlyBargain).toBe(false)
      expect(state.onlyMultiSource).toBe(false)
      expect(state.excludeMultiSource).toBe(false)
      expect(state.excludeNoImage).toBe(true)
      expect(localStorage.getItem('preferred_only_multi_source')).toBe('false')
      expect(localStorage.getItem('preferred_exclude_no_image')).toBe('true')
      expect(state.sortOption).toBe('price_asc')
      expect(state.criteria.excludeViewed).toBe(false)
      expect(localStorage.getItem('preferred_sort_option')).toBe('price_asc')
      expect(localStorage.getItem('preferred_exclude_viewed')).toBe('false')
      expect(state.quickSearchQuery).toBe('')
      expect(state.selectedPortalFilter).toBe('all')
      expect(window.history.replaceState).toHaveBeenCalled()
    })

    it('synchronizes state from URL query parameters via syncFromUrl', () => {
      setLocation(
        'https://example.com/?cities=Debrecen,Nyíregyháza&type=lakas&minPrice=40&maxPrice=80&sort=price_desc&onlyBargain=true&excludeNoImage=false',
      )

      useFilterStore.getState().syncFromUrl()

      const state = useFilterStore.getState()
      expect(state.criteria.cities).toEqual(['Debrecen', 'Nyíregyháza'])
      expect(state.criteria.propertyType).toBe('LAKAS')
      expect(state.criteria.minPriceMillion).toBe(40)
      expect(state.criteria.maxPriceMillion).toBe(80)
      expect(state.sortOption).toBe('price_desc')
      expect(state.onlyBargain).toBe(true)
      expect(state.excludeNoImage).toBe(false)
    })

    it('applies preset criteria together with full uiFilters and resolves mutual exclusions (#549)', () => {
      useFilterStore.getState().applyPreset(
        {
          cities: ['Debrecen'],
          city: 'Debrecen',
          propertyType: 'LAKAS',
          minPriceMillion: 45,
          maxPriceMillion: 85,
          portals: ['dh', 'oc'],
          excludeViewed: true,
          onlyNewConstruction: true,
        },
        {
          sortOption: 'bargain_desc',
          onlyNew: true,
          excludeNew: true, // mutually exclusive with onlyNew -> should resolve to false
          onlyBargain: true,
          excludeBargain: true, // mutually exclusive with onlyBargain -> should resolve to false
          onlyViewed: true, // mutually exclusive with criteria.excludeViewed -> should resolve to false
          excludeNewConstruction: true, // mutually exclusive with criteria.onlyNewConstruction -> should resolve to false
          onlyMultiSource: true,
          excludeMultiSource: true, // mutually exclusive with onlyMultiSource -> should resolve to false
          excludeNoImage: true,
          onlyNoImage: false,
          includeHidden: true,
          showHidden: false,
          quickSearchQuery: 'felújított erkély',
          selectedPortalFilter: 'oc',
        },
      )

      const state = useFilterStore.getState()
      expect(state.criteria.cities).toEqual(['Debrecen'])
      expect(state.criteria.propertyType).toBe('LAKAS')
      expect(state.criteria.excludeViewed).toBe(true)
      expect(state.criteria.onlyNewConstruction).toBe(true)
      expect(state.sortOption).toBe('bargain_desc')
      expect(state.onlyNew).toBe(true)
      expect(state.excludeNew).toBe(false)
      expect(state.onlyBargain).toBe(true)
      expect(state.excludeBargain).toBe(false)
      expect(state.onlyViewed).toBe(false)
      expect(state.excludeNewConstruction).toBe(false)
      expect(state.onlyMultiSource).toBe(true)
      expect(state.excludeMultiSource).toBe(false)
      expect(state.excludeNoImage).toBe(true)
      expect(state.onlyNoImage).toBe(false)
      expect(state.includeHidden).toBe(true)
      expect(state.showHidden).toBe(false)
      expect(state.quickSearchQuery).toBe('felújított erkély')
      expect(state.selectedPortalFilter).toBe('oc')
      expect(localStorage.getItem('preferred_sort_option')).toBe('bargain_desc')
      expect(localStorage.getItem('preferred_exclude_viewed')).toBe('true')
      expect(localStorage.getItem('preferred_only_multi_source')).toBe('true')
      expect(localStorage.getItem('preferred_exclude_multi_source')).toBe('false')
      expect(localStorage.getItem('preferred_exclude_no_image')).toBe('true')
    })

    it('preserves existing UI filters when applying a legacy preset without uiFilters (#549)', () => {
      useFilterStore.getState().setSortOption('area_desc')
      useFilterStore.getState().setOnlyBargain(true)
      useFilterStore.getState().setQuickSearchQuery('kertváros')

      useFilterStore.getState().applyPreset(
        {
          cities: ['Szeged'],
          city: 'Szeged',
          propertyType: 'HAZ',
          portals: ['dh', 'oc'],
          excludeViewed: false,
          onlyNewConstruction: false,
        },
        null,
      )

      const state = useFilterStore.getState()
      expect(state.criteria.cities).toEqual(['Szeged'])
      expect(state.sortOption).toBe('area_desc')
      expect(state.onlyBargain).toBe(true)
      expect(state.quickSearchQuery).toBe('kertváros')
    })
  })
})
