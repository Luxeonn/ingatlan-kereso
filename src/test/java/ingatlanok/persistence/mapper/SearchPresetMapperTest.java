package ingatlanok.persistence.mapper;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.mapstruct.factory.Mappers;

import ingatlanok.common.JsonSupport;
import ingatlanok.model.PresetUiFilters;
import ingatlanok.model.SearchCriteria;
import ingatlanok.model.SearchPreset;
import ingatlanok.persistence.entity.SearchPresetEntity;

@DisplayName("SearchPresetMapper Unit Tests")
class SearchPresetMapperTest {

  private final SearchPresetMapper mapper = Mappers.getMapper(SearchPresetMapper.class);

  @Test
  @DisplayName("toModel handles null, blank and invalid JSON fallbacks safely")
  void testToModelNullAndMalformedJsonFallbacks() {
    assertNull(mapper.toModel(null, JsonSupport.mapper()));

    SearchPresetEntity blankEntity =
        SearchPresetEntity.builder()
            .id(1L)
            .name("Üres sablon")
            .criteriaJson("   ")
            .uiFiltersJson("   ")
            .createdAt("2026-11-17T10:00:00Z")
            .updatedAt("2026-11-17T10:00:00Z")
            .build();
    SearchPreset blankModel = mapper.toModel(blankEntity, JsonSupport.mapper());
    assertNotNull(blankModel);
    assertNotNull(blankModel.criteria());
    assertEquals("Hajdúszoboszló", blankModel.criteria().getCity());
    assertNull(blankModel.uiFilters());

    SearchPresetEntity corruptEntity =
        SearchPresetEntity.builder()
            .id(2L)
            .name("Hibás JSON")
            .criteriaJson("{broken-json")
            .uiFiltersJson("{broken-ui-filters")
            .build();
    SearchPreset corruptModel = mapper.toModel(corruptEntity, JsonSupport.mapper());
    assertNotNull(corruptModel);
    assertNotNull(corruptModel.criteria());
    assertNull(corruptModel.uiFilters());
  }

  @Test
  @DisplayName("toNewEntity and updateEntityFromPreset handle nulls and defaults cleanly")
  void testToNewEntityAndUpdateFallbacks() {
    assertNull(mapper.toNewEntity(null, JsonSupport.mapper()));

    SearchPreset blankNamePreset = new SearchPreset(null, "  ", null, null, null, null);
    SearchPresetEntity entity = mapper.toNewEntity(blankNamePreset, JsonSupport.mapper());
    assertNotNull(entity);
    assertEquals("Névtelen sablon", entity.getName());
    assertEquals("{}", entity.getCriteriaJson());
    assertNull(entity.getUiFiltersJson());

    SearchCriteria criteria = new SearchCriteria();
    criteria.setCity("Szeged");
    SearchPreset partialUpdate = new SearchPreset(null, "   ", criteria, null, null, null);
    mapper.updateEntityFromPreset(partialUpdate, entity, JsonSupport.mapper());
    assertEquals("Névtelen sablon", entity.getName());
    assertNotNull(entity.getCriteriaJson());
  }

  @Test
  @DisplayName("uiFilters round-trips via toNewEntity/toModel and is preserved on rename-only update (#549)")
  void testUiFiltersRoundTripAndPartialUpdatePreservation() {
    SearchCriteria criteria = new SearchCriteria();
    criteria.setCity("Debrecen");
    PresetUiFilters uiFilters =
        PresetUiFilters.builder()
            .sortOption("bargain_desc")
            .onlyNew(true)
            .excludeNew(false)
            .onlyBargain(true)
            .excludeBargain(false)
            .onlyViewed(false)
            .excludeNewConstruction(true)
            .onlyMultiSource(true)
            .excludeMultiSource(false)
            .excludeNoImage(true)
            .onlyNoImage(false)
            .includeHidden(false)
            .showHidden(false)
            .quickSearchQuery("terasz garázs")
            .selectedPortalFilter("dh")
            .build();

    SearchPreset preset =
        new SearchPreset(null, "Debrecen Alkalmi", criteria, uiFilters, null, null, null);
    SearchPresetEntity entity = mapper.toNewEntity(preset, JsonSupport.mapper());
    assertNotNull(entity.getUiFiltersJson());

    SearchPreset restored = mapper.toModel(entity, JsonSupport.mapper());
    assertNotNull(restored.uiFilters());
    assertEquals(uiFilters, restored.uiFilters());

    // Rename-only update (uiFilters == null) must preserve existing uiFiltersJson
    SearchPreset renameOnly = new SearchPreset(null, "Debrecen Átnevezett", null, null, null, null);
    mapper.updateEntityFromPreset(renameOnly, entity, JsonSupport.mapper());
    SearchPreset afterRename = mapper.toModel(entity, JsonSupport.mapper());
    assertEquals("Debrecen Átnevezett", afterRename.name());
    assertEquals(uiFilters, afterRename.uiFilters());

    // Explicit uiFilters update overwrites uiFiltersJson
    PresetUiFilters updatedFilters =
        PresetUiFilters.builder().sortOption("area_desc").excludeNoImage(false).build();
    SearchPreset filterUpdate =
        new SearchPreset(null, "Debrecen Átnevezett", null, updatedFilters, null, null, null);
    mapper.updateEntityFromPreset(filterUpdate, entity, JsonSupport.mapper());
    SearchPreset afterFilterUpdate = mapper.toModel(entity, JsonSupport.mapper());
    assertEquals(updatedFilters, afterFilterUpdate.uiFilters());
  }
}
