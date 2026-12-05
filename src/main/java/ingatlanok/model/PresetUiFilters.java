package ingatlanok.model;

import jakarta.validation.constraints.Size;
import lombok.Builder;

/**
 * Immutable UI filter state saved alongside a {@link SearchPreset}, capturing quick-filter
 * tri-state toggles, sort order, quick search text, and active portal chip selection.
 */
@Builder
public record PresetUiFilters(
    @Size(max = 40, message = "A rendezési opció túl hosszú (max. 40 karakter)!")
        String sortOption,
    Boolean onlyNew,
    Boolean excludeNew,
    Boolean onlyBargain,
    Boolean excludeBargain,
    Boolean onlyViewed,
    Boolean excludeNewConstruction,
    Boolean onlyMultiSource,
    Boolean excludeMultiSource,
    Boolean excludeNoImage,
    Boolean onlyNoImage,
    Boolean includeHidden,
    Boolean showHidden,
    @Size(max = 200, message = "A szöveges gyorsszűrő túl hosszú (max. 200 karakter)!")
        String quickSearchQuery,
    @Size(max = 50, message = "A portálszűrő értéke túl hosszú (max. 50 karakter)!")
        String selectedPortalFilter) {}
