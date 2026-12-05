package ingatlanok.portal.jofogas;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.util.ArrayList;
import java.util.List;

import org.jsoup.Jsoup;
import org.jsoup.nodes.Document;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import ingatlanok.model.PortalScrapeResult;
import ingatlanok.model.PortalScrapeStatus;
import ingatlanok.model.PropertyType;
import ingatlanok.model.SearchCriteria;
import ingatlanok.testsupport.TestFixtures;

class JofogasPortalEngineTest {

  @Test
  @DisplayName("Hivatalos Jófogás URL generálás: Hajdúszoboszló eladó ház szűrőkkel")
  void testBuildSearchUrlHajduszoboszloHaz() {
    JofogasUrlBuilder urlBuilder = new JofogasUrlBuilder();
    SearchCriteria criteria = new SearchCriteria();
    criteria.setCity("Hajdúszoboszló");
    criteria.setPropertyType("haz");
    criteria.setMinPriceMillion(80);
    criteria.setMaxPriceMillion(100);
    criteria.setMinArea(90);
    criteria.setMaxArea(200);

    String url = urlBuilder.buildSearchUrl(criteria);

    assertEquals(
        "https://ingatlan.jofogas.hu/hajdu-bihar/hajduszoboszlo/haz?max_price=100000000&max_size=200&min_price=80000000&min_size=90&st=s",
        url);
  }

  @Test
  @DisplayName("Jófogás URL generálás Budapest esetén dedikált útvonalat használ")
  void testBuildSearchUrlBudapest() {
    JofogasUrlBuilder urlBuilder = new JofogasUrlBuilder();
    SearchCriteria criteria = new SearchCriteria();
    criteria.setCity("Budapest");
    criteria.setPropertyType("lakas");
    criteria.setMinPriceMillion(null);
    criteria.setMaxPriceMillion(null);
    criteria.setMinArea(null);
    criteria.setMaxArea(null);

    String url = urlBuilder.buildSearchUrl(criteria);

    assertEquals("https://ingatlan.jofogas.hu/budapest/lakas?st=s", url);
  }

  @Test
  @DisplayName("#555: Jófogás TELEK URL generálás a hivatalos /telek-fold kategória-slugot használja")
  void testBuildSearchUrlDebrecenDefaults() {
    JofogasUrlBuilder urlBuilder = new JofogasUrlBuilder();
    SearchCriteria criteria = new SearchCriteria();
    criteria.setCity("Debrecen");
    criteria.setPropertyType("telek");
    criteria.setMinPriceMillion(null);
    criteria.setMaxPriceMillion(null);
    criteria.setMinArea(null);
    criteria.setMaxArea(null);

    String url = urlBuilder.buildSearchUrl(criteria);

    assertEquals("https://ingatlan.jofogas.hu/hajdu-bihar/debrecen/telek-fold?st=s", url);
  }

  @Test
  @DisplayName("#555: Jófogás IPARI_KERESKEDELMI URL a hivatalos kategória-slugot használja")
  void testBuildSearchUrlIndustrialCategorySlug() {
    JofogasUrlBuilder urlBuilder = new JofogasUrlBuilder();
    SearchCriteria criteria = new SearchCriteria();
    criteria.setCity("Debrecen");
    criteria.setPropertyType(ingatlanok.model.PropertyType.IPARI_KERESKEDELMI);
    criteria.setMinPriceMillion(null);
    criteria.setMaxPriceMillion(null);
    criteria.setMinArea(null);
    criteria.setMaxArea(null);

    String url = urlBuilder.buildSearchUrl(criteria);

    assertEquals(
        "https://ingatlan.jofogas.hu/hajdu-bihar/debrecen/iroda-uzlethelyiseg-ipari-ingatlan?st=s",
        url);
  }

  @Test
  @DisplayName("#555: JofogasRawParser kinyeri a __NEXT_DATA__ category_tree kategóriát a típusbesoroláshoz")
  void testJofogasRawParserExtractsCategoryTreeFromNextData() {
    String html =
        "<html><head><script id=\"__NEXT_DATA__\" type=\"application/json\">"
            + "{\"props\":{\"pageProps\":{\"adList\":{\"ads\":["
            + "{\"list_id\":\"160852448\",\"subject\":\"Étterem eladó Hajdúszoboszló Fürdőnegyed\","
            + "\"price\":{\"value\":85000000},"
            + "\"category_tree\":[{\"id\":\"1000\",\"name\":\"Ingatlan\"},"
            + "{\"id\":\"1080\",\"name\":\"Iroda, üzlethelyiség, ipari ingatlan\"}],"
            + "\"parameters\":[{\"key\":\"city\",\"values\":[{\"label\":\"Hajdúszoboszló\"}]},"
            + "{\"key\":\"size\",\"values\":[{\"label\":\"200 m²\"}]}]},"
            + "{\"list_id\":\"160718823\",\"subject\":\"Belterületi ingatlan eladó\","
            + "\"price\":{\"value\":35000000},"
            + "\"category_tree\":[{\"id\":\"1000\",\"name\":\"Ingatlan\"},"
            + "{\"id\":\"1060\",\"name\":\"Telek, föld\"}],"
            + "\"parameters\":[{\"key\":\"city\",\"values\":[{\"label\":\"Hajdúszoboszló\"}]},"
            + "{\"key\":\"size\",\"values\":[{\"label\":\"800 m²\"}]}]}"
            + "]}}}}</script></head><body>"
            + "<a href=\"https://ingatlan.jofogas.hu/hajdu_bihar/Etterem_elado_160852448.htm\">"
            + "Étterem eladó Hajdúszoboszló Fürdőnegyed 85 M Ft 200 m2</a>"
            + "<a href=\"https://ingatlan.jofogas.hu/hajdu_bihar/Belteruleti_ingatlan_160718823.htm\">"
            + "Belterületi ingatlan eladó 35 M Ft 800 m2</a>"
            + "</body></html>";
    Document doc = Jsoup.parse(html, JofogasUrlBuilder.BASE_URL);
    SearchCriteria criteria = new SearchCriteria();
    criteria.setCity("Hajdúszoboszló");
    criteria.setPropertyType(ingatlanok.model.PropertyType.TELEK);

    JofogasPortalEngine engine = TestFixtures.jofogasEngine();
    PortalScrapeResult result = engine.scrape(criteria, url -> doc);

    assertEquals(PortalScrapeStatus.SUCCESS, result.getStatus());
    assertEquals(2, result.getItems().size());
    assertEquals(
        ingatlanok.model.PropertyType.IPARI_KERESKEDELMI,
        result.getItems().get(0).getPropertyType());
    assertEquals(
        ingatlanok.model.PropertyType.TELEK,
        result.getItems().get(1).getPropertyType());
  }

  @Test
  @DisplayName("JofogasPortalEngine determinisztikus mock dokumentummal")
  void testEngineScrapeWithMockFetcher() {
    SearchCriteria criteria = new SearchCriteria();
    criteria.setCity("Hajdúszoboszló");
    criteria.setPropertyType("haz");
    criteria.setMinPriceMillion(80);
    criteria.setMaxPriceMillion(100);
    criteria.setMinArea(90);
    criteria.setMaxArea(200);

    String html =
        "<html><body>"
            + "<a href=\"https://ingatlan.jofogas.hu/hajdu_bihar/Hajduszoboszlo_haz_12345678.htm\">"
            + "  Hajdúszoboszló eladó családi ház 95 M Ft 150 m2 4 szoba"
            + "</a>"
            + "</body></html>";
    Document doc = Jsoup.parse(html, JofogasUrlBuilder.BASE_URL);

    JofogasPortalEngine engine = TestFixtures.jofogasEngine();
    PortalScrapeResult result = engine.scrape(criteria, url -> doc);

    assertEquals(PortalScrapeStatus.SUCCESS, result.getStatus());
    assertEquals("jofogas", result.getPortalId());
    assertEquals(1, result.getItems().size());
    assertEquals("12345678", result.getItems().get(0).getId());
    assertEquals(95_000_000L, result.getItems().get(0).getPriceInfo().amountHuf());
  }

  @Test
  @DisplayName("Null keresési feltételek esetén kivételt dob")
  void testBuildSearchUrlRejectsNullCriteria() {
    JofogasUrlBuilder urlBuilder = new JofogasUrlBuilder();
    assertThrows(IllegalArgumentException.class, () -> urlBuilder.buildSearchUrl(null));
  }

  @Test
  @DisplayName("Null vagy üres város esetén kivételt dob és nem állít be hamis várost")
  void testBuildSearchUrlRejectsBlankCity() {
    JofogasUrlBuilder urlBuilder = new JofogasUrlBuilder();
    SearchCriteria nullCityCriteria =
        new SearchCriteria() {
          @Override
          public String getCity() {
            return null;
          }
        };
    assertThrows(IllegalArgumentException.class, () -> urlBuilder.buildSearchUrl(nullCityCriteria));

    SearchCriteria blankCityCriteria =
        new SearchCriteria() {
          @Override
          public String getCity() {
            return "   ";
          }
        };
    assertThrows(IllegalArgumentException.class, () -> urlBuilder.buildSearchUrl(blankCityCriteria));
  }

  @Test
  @DisplayName("Engine scrape null criteria esetén hibát ad vissza összeomlás nélkül")
  void testEngineScrapeNullCriteriaReturnsFailure() {
    JofogasPortalEngine engine = TestFixtures.jofogasEngine();
    PortalScrapeResult result = engine.scrape(null, url -> null);

    assertEquals(PortalScrapeStatus.FAILED, result.getStatus());
  }

  @Test
  @DisplayName("#555: Jófogás a __NEXT_DATA__ pager.last_page alapján megáll, nem kér 404-es következő oldalt")
  void testJofogasStopsAtPagerLastPageWithoutFetchingNonexistentNextPage() {
    String html =
        "<html><head><script id=\"__NEXT_DATA__\" type=\"application/json\">"
            + "{\"props\":{\"pageProps\":{\"adList\":{"
            + "\"pager\":{\"first_page\":1,\"last_page\":1,\"current_page\":1,\"page_count\":1},"
            + "\"ads\":[{\"list_id\":\"162573436\",\"subject\":\"560 nm-es telek eladó\","
            + "\"price\":{\"value\":28000000},"
            + "\"category_tree\":[{\"id\":\"1060\",\"name\":\"Telek, föld\"}],"
            + "\"parameters\":[{\"key\":\"city\",\"values\":[{\"label\":\"Hajdúszoboszló\"}]},"
            + "{\"key\":\"size\",\"values\":[{\"label\":\"560 m²\"}]}]}]}}}}</script></head>"
            + "<body><a href=\"https://ingatlan.jofogas.hu/hajdu_bihar/telek_162573436.htm\">"
            + "560 nm-es telek eladó 28 M Ft 560 m2</a></body></html>";
    Document page1 = Jsoup.parse(html, JofogasUrlBuilder.BASE_URL);
    List<String> requestedUrls = new ArrayList<>();

    SearchCriteria criteria = new SearchCriteria();
    criteria.setCity("Hajdúszoboszló");
    criteria.setPropertyType(PropertyType.TELEK);

    JofogasPortalEngine engine = TestFixtures.jofogasEngine();
    PortalScrapeResult result =
        engine.scrape(
            criteria,
            url -> {
              requestedUrls.add(url);
              return url.contains("o=2") ? null : page1;
            });

    assertEquals(PortalScrapeStatus.SUCCESS, result.getStatus());
    assertEquals(1, requestedUrls.size(), "Nem szabad a nem létező 2. oldalt lekérni");
    assertEquals(1, result.getItems().size());
    String details = result.getTechnicalDetails() != null ? result.getTechnicalDetails() : "";
    assertFalse(
        details.contains("INTERMEDIATE_PAGE_"),
        "Nem jelölheti részlegesnek a teljes 1 oldalas találatot: " + details);
    assertTrue(details.contains("NO_MORE_PAGES"), "Várt stop ok: NO_MORE_PAGES, kapott: " + details);
  }
}
