package ingatlanok.core.dedup;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.util.List;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import ingatlanok.core.DeduplicationEngine;
import ingatlanok.core.dedup.LocationConflictDetector.ExtractedLocation;
import ingatlanok.model.IngatlanItem;
import ingatlanok.model.PriceInfo;
import ingatlanok.model.PropertyDetails;
import ingatlanok.model.PropertyType;
import ingatlanok.testsupport.TestFixtures;

/**
 * Regression tests for #541: deterministic deduplication bug fixes and heuristic refinements
 * derived from real manual merge clusters in Ebes and Hajduszoboszlo.
 */
class DeduplicationIssue541RegressionTest {

  private final DeduplicationEngine engine = TestFixtures.deduplicationEngine();

  @Test
  @DisplayName("#541: Megyenév ('Hajdú-Bihar megye') nem minősül városrésznek és nem ütközik valódi városrésszel")
  void testCountyNameNotExtractedAsQuarter() {
    IngatlanItem icCounty = createHouse(
        "ic-1", "Ingatlan.com", "https://ingatlan.com/35610769",
        "Ebes, Hajdú-Bihar megye", "Ebes", 151.0, 5.0, 94_900_000L, false);
    ExtractedLocation locEbes = LocationConflictDetector.extractLocation(icCounty, "ebes");
    assertNull(locEbes.quarter(), "A megyenév nem lehet városrész");

    IngatlanItem icSzoboszlo = createHouse(
        "ic-2", "Ingatlan.com", "https://ingatlan.com/35000001",
        "Hajdúszoboszló, Hajdú-Bihar megye", "Hajdúszoboszló", 110.0, 3.0, 84_990_000L, false);
    IngatlanItem ibKertvaros = createHouse(
        "ib-1", "Ingatlanbazár",
        "https://www.ingatlanbazar.hu/Hajduszoboszlo-ingatlan-elado-haz-ikerhaz-Kertvaros-110-m2-84990000-Ft/user-id-1/a",
        "Hajdúszoboszló, Hajdúszoboszlói kistérség, ingatlan, eladó, ház, 110 m2",
        "Hajdúszoboszló", 110.0, 3.0, 84_990_000L, false);

    ExtractedLocation locCounty = LocationConflictDetector.extractLocation(icSzoboszlo, "hajduszoboszlo");
    ExtractedLocation locKertvaros = LocationConflictDetector.extractLocation(ibKertvaros, "hajduszoboszlo");
    assertNull(locCounty.quarter());
    assertEquals("kertvaros", locKertvaros.quarter());
    assertFalse(
        LocationConflictDetector.hasConflict(locCounty, locKertvaros, "hajduszoboszlo"),
        "Megyenév nem ütközhet valódi városrésszel");
  }

  @Test
  @DisplayName("#541: Hosszú Ingatlanbazár URL-ből az utcanév csonkolás nélkül nyerhető ki")
  void testLongUrlStreetExtractionNotTruncated() {
    IngatlanItem ib = createHouse(
        "ib-nyugati", "Ingatlanbazár",
        "https://www.ingatlanbazar.hu/Ebes-ingatlan-elado-haz-csaladi-haz-Nyugati-utca-151-m2-94900000-Ft/user-id-521579/ed4479f0",
        "Ebes, Hajdúszoboszlói kistérség, ingatlan, eladó, ház, 151 m2 - ebese új ház, ritka jó ajánlat",
        "Ebes", 151.0, 5.0, 94_900_000L, false);
    ExtractedLocation loc = LocationConflictDetector.extractLocation(ib, "ebes");
    assertEquals("nyugati", loc.street(), "Hosszabb URL-ből is tiszta 'nyugati' utcatő kell kijöjjön");
  }

  @Test
  @DisplayName("#541: HAZ new_construction eltérés önmagában nem tiltja le az összevonást")
  void testHouseNewConstructionFlagMismatchAllowedWithoutConditionConflict() {
    IngatlanItem koltozzbe = createHouse(
        "k-151", "Költözzbe", "https://koltozzbe.hu/elado-csaladi_haz-ebes/h11012252",
        "Eladó családi ház, Ebesen 94.9 M Ft, 5 szobás",
        "Ebes", 151.0, 5.0, 94_900_000L, true);
    IngatlanItem ib = createHouse(
        "ib-151", "Ingatlanbazár",
        "https://www.ingatlanbazar.hu/Ebes-ingatlan-elado-haz-csaladi-haz-151-m2-94900000-Ft/user-id-521554/3f3fa57e",
        "Ebes, Hajdúszoboszlói kistérség, ingatlan, eladó, ház, 151 m2 - Eladó 151 nm-es ház Ebes",
        "Ebes", 151.0, 5.0, 94_900_000L, false);

    assertTrue(engine.isMatch(koltozzbe, ib), "Azonos 151 m2 / 94.9M ház new_construction eltéréssel is egyezik");

    // Intra-portal new_construction flag mismatch for identical house
    IngatlanItem kNew = createHouse(
        "k-100a", "Költözzbe", "https://koltozzbe.hu/elado-ikerhaz-ebes/h1",
        "Eladó ikerház, Ebesen 95 M Ft, 4 szobás",
        "Ebes", 100.0, 4.0, 95_000_000L, true);
    IngatlanItem kOld = createHouse(
        "k-100b", "Költözzbe", "https://koltozzbe.hu/elado-ikerhaz-ebes/h2",
        "Eladó ikerház, Ebesen 95 M Ft, 4 szobás",
        "Ebes", 100.0, 4.0, 95_000_000L, false);
    assertTrue(engine.isMatch(kNew, kOld), "Intra-portál azonos ikerház new_construction flag eltéréssel is egyezik");
  }

  @Test
  @DisplayName("#541: Marketing töltelékszavak és kistérség jelzők nem okoznak hamis DirectTitleConflict-ot")
  void testMarketingAndSubregionTitleNoiseDoesNotBlockExactHouseMatch() {
    IngatlanItem dh = createHouse(
        "dh-151", "Duna House",
        "https://dh.hu/ingatlan/HZ056421/elado-haz-hajdu-bihar-megye-ebes-ebes-uj-osztasu-reszen-csaladi-haz-elado!",
        "Áresés 4211 Ebes Ebes új osztású részén családi ház ELADÓ! HZ056421",
        "Ebes", 151.0, 5.0, 94_900_000L, false);
    IngatlanItem ib = createHouse(
        "ib-151b", "Ingatlanbazár",
        "https://www.ingatlanbazar.hu/Ebes-ingatlan-elado-haz-csaladi-haz-Nyugati-utca-151-m2-94900000-Ft/user-id-521579/ed4479f0",
        "Ebes, Hajdúszoboszlói kistérség, ingatlan, eladó, ház, 151 m2 - ebese új ház, ritka jó ajánlat",
        "Ebes", 151.0, 5.0, 94_900_000L, false);

    assertTrue(engine.isMatch(dh, ib), "Marketing szavak nem okozhatnak DirectTitleConflict-ot azonos háznál");
  }

  @Test
  @DisplayName("#541: ±1 szoba eltérés egyező HAZ (<=2% m2, <=1% ár) esetén és 'két generáció' multi-gen felismerés")
  void testHousePlusMinusOneRoomDiffAndMultiGenPhrase() {
    IngatlanItem jfMulti = createHouse(
        "jf-100", "Jófogás Ingatlan",
        "https://ingatlan.jofogas.hu/hajdu_bihar/Elado_ket_generacio_szamara_is_alkalmas_csaladi_haz_Ebesen__163136895.htm",
        "Eladó két generáció számára is alkalmas családi ház Ebesen!",
        "Ebes", 100.0, 2.0, 78_000_000L, false);
    IngatlanItem ib100 = createHouse(
        "ib-100", "Ingatlanbazár",
        "https://www.ingatlanbazar.hu/Ebes-Ebes-ingatlan-elado-haz-csaladi-haz-100-m2-78000000-Ft/user-id-440032/236ef340",
        "Ebes, Ebes, ingatlan, eladó, ház, 100 m2",
        "Ebes", 100.0, 3.0, 78_000_000L, false);

    assertTrue(TextualSimilarityMatcher.isMultiGeneration(jfMulti), "'két generáció' mintát fel kell ismerni");
    assertTrue(engine.isMatch(jfMulti, ib100), "100 m2 / 78M 2 vs 3 szobás kétgenerációs ház egyezik");

    // Ebes 114 m2 / 99.9M: nappali + 3 háló -> 3 vs 4 szoba
    IngatlanItem ic114 = createHouse(
        "ic-114", "Ingatlan.com", "https://ingatlan.com/35328673",
        "Ebes, Szent István utca 25. [Új építésű]",
        "Ebes", 114.0, 3.0, 99_900_000L, true);
    IngatlanItem k114 = createHouse(
        "k-114", "Költözzbe", "https://koltozzbe.hu/elado-sorhaz-ebes/h10770221",
        "Eladó sorház, Ebesen 99.9 M Ft, 4 szobás / költözzbe.hu",
        "Ebes", 114.0, 4.0, 99_900_000L, true);
    assertTrue(engine.isMatch(ic114, k114), "114 m2 / 99.9M 3 vs 4 szobás ház egyezik");

    // Negative guard: 114 m2 99.9M vs 104.9M (4.8% price diff) with room diff must NOT merge
    IngatlanItem k114Expensive = createHouse(
        "k-114-exp", "Költözzbe", "https://koltozzbe.hu/elado-sorhaz-ebes/h99999999",
        "Eladó sorház, Ebesen 104.9 M Ft, 4 szobás",
        "Ebes", 114.0, 4.0, 104_900_000L, true);
    assertFalse(engine.isMatch(ic114, k114Expensive), "Eltérő árú (99.9M vs 104.9M) sorházegység nem olvadhat össze");
  }

  @Test
  @DisplayName("#541: Azonos portálon több ügynökség által feltöltött azonos HAZ hirdetések összevonása")
  void testIntraPortalMultiAgencyHouseDuplicatesMerged() {
    IngatlanItem ib1 = createHouse(
        "ib-a", "Ingatlanbazár",
        "https://www.ingatlanbazar.hu/Ebes-ingatlan-elado-haz-csaladi-haz-151-m2-94900000-Ft/user-id-521554/aaa",
        "Ebes, Hajdúszoboszlói kistérség, ingatlan, eladó, ház, 151 m2 - Eladó 151 nm-es ház Ebes",
        "Ebes", 151.0, 5.0, 94_900_000L, false);
    IngatlanItem ib2 = createHouse(
        "ib-b", "Ingatlanbazár",
        "https://www.ingatlanbazar.hu/Ebes-ingatlan-elado-haz-csaladi-haz-151-m2-94900000-Ft/user-id-521580/bbb",
        "Ebes, Hajdúszoboszlói kistérség, ingatlan, eladó, ház, 151 m2 - Nappali + 4 hálós önálló családiház Ebesen",
        "Ebes", 151.0, 5.0, 94_900_000L, false);

    assertTrue(engine.isMatch(ib1, ib2), "Eltérő user-id, konkrét település + 151 m2 + 94.9M + 5 szoba összevonandó");

    // Ebes 114 m2 / 99.9M - 99.99M: 4 Ingatlan.com + 1 Koltozzbe -> 1 cluster
    IngatlanItem ic1 = createHouse(
        "ic-a", "Ingatlan.com", "https://ingatlan.com/35329455",
        "Ebes, Hajdú-Bihar megye", "Ebes", 114.0, 4.0, 99_900_000L, false);
    IngatlanItem ic2 = createHouse(
        "ic-b", "Ingatlan.com", "https://ingatlan.com/35519340",
        "Ebes, Hajdú-Bihar megye", "Ebes", 114.0, 4.0, 99_990_000L, false);
    IngatlanItem ic3 = createHouse(
        "ic-c", "Ingatlan.com", "https://ingatlan.com/35498478",
        "Ebes, Szent István utca", "Ebes", 114.0, 4.0, 99_900_000L, false);
    IngatlanItem ic4 = createHouse(
        "ic-d", "Ingatlan.com", "https://ingatlan.com/35678524",
        "Ebes, Szent István utca", "Ebes", 114.0, 3.0, 99_900_000L, false);
    IngatlanItem koltozzbe = createHouse(
        "k-c", "Költözzbe", "https://koltozzbe.hu/elado-csaladi_haz-ebes/h10758207",
        "Eladó családi ház, Ebesen 99.99 M Ft, 4 szobás", "Ebes", 114.0, 4.0, 99_990_000L, false);

    List<IngatlanItem> clusters = engine.deduplicateMultiSignal(List.of(ic1, ic2, ic3, ic4, koltozzbe));
    assertEquals(1, clusters.size(), "Az 5 ebesi 114 m2-es hirdetés 1 klaszterbe kell olvadjon");
    assertEquals(5, clusters.get(0).getSourcesCount());

    // Negative guard: same portal with conflicting streets must NOT merge
    IngatlanItem otherStreet = createHouse(
        "ic-e", "Ingatlan.com", "https://ingatlan.com/39999999",
        "Ebes, Kossuth utca", "Ebes", 114.0, 4.0, 99_900_000L, false);
    assertFalse(engine.isMatch(ic3, otherStreet), "Eltérő utcanév (Szent István vs Kossuth) sosem olvadhat össze");

    // Negative guard: URL-encoded sorhaz vs ikerhaz in same quarter must NOT merge
    IngatlanItem ibSorhaz = createHouse(
        "ib-sor", "Ingatlanbazár",
        "https://www.ingatlanbazar.hu/Debrecen-ingatlan-elado-haz-sorhaz-Homokkert-180-m2-79500000-Ft/user-id-1/a",
        "Debrecen, Homokkert, ingatlan, eladó, ház, 180 m2",
        "Debrecen", 180.0, 5.0, 79_500_000L, false);
    IngatlanItem ibIkerhaz = createHouse(
        "ib-iker", "Ingatlanbazár",
        "https://www.ingatlanbazar.hu/Debrecen-ingatlan-elado-haz-ikerhaz-Homokkert-180-m2-79500000-Ft/user-id-2/b",
        "Debrecen, Homokkert, ingatlan, eladó, ház, 180 m2",
        "Debrecen", 180.0, 5.0, 79_500_000L, false);
    assertFalse(engine.isMatch(ibSorhaz, ibIkerhaz), "URL-ben kódolt sorház vs ikerház eltérés tiltsa a mergelést");
  }

  @Test
  @DisplayName("#541: Ház altípus nélküli Ingatlan.com cím nem ütközhet új építésű ikerházzal eltérő flagnél")
  void testUnspecifiedHouseSubtypeNotConflictingWithNewConstructionTwinHouse() {
    // Bocskaikert 99M / 100 m2 / 2 szoba: Ingatlan.com (unspecified, new=false) + Koltozzbe + OC (new=true)
    IngatlanItem ic99 = createHouse(
        "ic-99", "Ingatlan.com", "https://ingatlan.com/35458499",
        "Bocskaikert, Rákóczikert", "Bocskaikert", 100.0, 2.0, 99_000_000L, false);
    IngatlanItem k99 = createHouse(
        "k-99", "Költözzbe", "https://koltozzbe.hu/elado-ikerhaz-bocskaikert/h10849141",
        "Eladó ikerház, Bocskaikerten 99 M Ft, 2 szobás", "Bocskaikert", 100.0, 2.0, 99_000_000L, true);
    IngatlanItem oc99 = createHouse(
        "oc-99", "Otthon Centrum", "https://www.oc.hu/ingatlanok/U0050130",
        "Hamarosan átadásra kész állapot-IKERHÁZ-BOCSKAIKERT", "Bocskaikert", 100.0, 2.0, 99_000_000L, true);

    assertTrue(
        engine.isMatch(ic99, k99),
        "Altípus nélküli Ingatlan.com (new=false) és Költözzbe ikerház (new=true) egyezik");
    assertTrue(
        engine.isMatch(ic99, oc99),
        "Altípus nélküli Ingatlan.com (new=false) és OC ikerház (new=true) egyezik");
    List<IngatlanItem> cluster99 = engine.deduplicateMultiSignal(List.of(ic99, k99, oc99));
    assertEquals(1, cluster99.size(), "A 3 db 99M bocskaikerti 100 m2 ikerház 1 klaszterbe kell olvadjon");
    assertEquals(3, cluster99.get(0).getSourcesCount());

    // Bocskaikert 98M / 100 m2 / 3 szoba: Ingatlan.com (new=true) + Koltozzbe (new=false) + OC (new=true)
    IngatlanItem ic98 = createHouse(
        "ic-98", "Ingatlan.com", "https://ingatlan.com/35452139",
        "Bocskaikert, Rákóczikert [Új építésű]", "Bocskaikert", 100.0, 3.0, 98_000_000L, true);
    IngatlanItem k98 = createHouse(
        "k-98", "Költözzbe", "https://koltozzbe.hu/elado-ikerhaz-bocskaikert/h10839502",
        "Eladó ikerház, Bocskaikerten 98 M Ft, 3 szobás", "Bocskaikert", 100.0, 3.0, 98_000_000L, false);
    IngatlanItem oc98 = createHouse(
        "oc-98", "Otthon Centrum", "https://www.oc.hu/ingatlanok/U0050067",
        "Új építésű ikerház-álomotthon, Bocskaikerten !", "Bocskaikert", 100.0, 3.0, 98_000_000L, true);

    assertTrue(
        engine.isMatch(ic98, k98),
        "Altípus nélküli Ingatlan.com (new=true) és Költözzbe ikerház (new=false) egyezik");
    List<IngatlanItem> cluster98 = engine.deduplicateMultiSignal(List.of(ic98, k98, oc98));
    assertEquals(1, cluster98.size(), "A 3 db 98M bocskaikerti 100 m2 ikerház 1 klaszterbe kell olvadjon");
    assertEquals(3, cluster98.get(0).getSourcesCount());

    // Negative guard: explicit used csaladi haz vs new ikerhaz MUST STILL conflict
    IngatlanItem usedFamilyHouse = createHouse(
        "k-used-family", "Költözzbe", "https://koltozzbe.hu/elado-csaladi_haz-bocskaikert/h99999999",
        "Eladó családi ház, Bocskaikerten 98 M Ft, 3 szobás", "Bocskaikert", 100.0, 3.0, 98_000_000L, false);
    assertFalse(
        engine.isMatch(usedFamilyHouse, oc98),
        "Explicit használt családi ház és új építésű ikerház továbbra is ütközzön");
  }

  private IngatlanItem createHouse(
      String id,
      String portal,
      String url,
      String title,
      String city,
      double area,
      double rooms,
      long priceHuf,
      boolean newConstruction) {
    IngatlanItem item = new IngatlanItem();
    item.setId(id);
    item.setPortal(portal);
    item.setUrl(url);
    item.setTitle(title);
    item.setCity(city);
    item.setLocation(city);
    item.setPropertyType(PropertyType.HAZ);
    item.setNewConstruction(newConstruction);
    item.setDetailsInfo(
        new PropertyDetails(
            Math.round(area) + " m² • " + Math.round(rooms) + " szoba",
            area,
            rooms,
            Math.round((double) priceHuf / area)));
    item.setPriceInfo(
        new PriceInfo((priceHuf / 1_000_000.0) + " M Ft", priceHuf, priceHuf / 1_000_000.0));
    item.setPrice((priceHuf / 1_000_000.0) + " M Ft");
    item.setStatus("ACTIVE");
    return item;
  }
}
