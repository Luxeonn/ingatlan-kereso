package ingatlanok.web;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.util.List;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.web.context.WebApplicationContext;
import org.springframework.web.filter.CorsFilter;

import ingatlanok.common.JsonSupport;
import ingatlanok.config.RequestLoggingFilter;
import ingatlanok.config.SecurityHeadersFilter;
import ingatlanok.model.IngatlanItem;
import ingatlanok.model.PresetUiFilters;
import ingatlanok.model.SearchCriteria;
import ingatlanok.model.SearchPreset;
import ingatlanok.persistence.ListingStorage;

@SpringBootTest
class RestApiControllerIntegrationTest {

  @Autowired private WebApplicationContext webApplicationContext;

  @Autowired private ListingStorage listingStorage;

  @Autowired private SecurityHeadersFilter securityHeadersFilter;

  @Autowired private RequestLoggingFilter requestLoggingFilter;

  @Autowired private CorsFilter corsFilter;

  private MockMvc mockMvc;

  @BeforeEach
  void setupMockMvc() {
    mockMvc =
        MockMvcBuilders.webAppContextSetup(webApplicationContext)
            .addFilters(securityHeadersFilter, requestLoggingFilter, corsFilter)
            .build();
  }

  @Test
  @DisplayName("GET /api/status - Spring Boot státusz válasz ellenőrzése")
  void testGetStatus() throws Exception {
    mockMvc
        .perform(get("/api/status"))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.status").value("UP"))
        .andExpect(jsonPath("$.totalInDb").exists())
        .andExpect(jsonPath("$.trackedCities").isArray());
  }

  @Test
  @DisplayName("GET /api/portals - Portál metaadatok lekérése")
  void testGetPortals() throws Exception {
    mockMvc
        .perform(get("/api/portals"))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$").isArray())
        .andExpect(jsonPath("$[0].id").exists());
  }

  @Test
  @DisplayName("GET /api/cities - Előre definiált városok lekérése")
  void testGetCities() throws Exception {
    mockMvc
        .perform(get("/api/cities"))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.predefined").isArray())
        .andExpect(jsonPath("$.presets").isMap());
  }

  @Test
  @DisplayName("GET /api/config és POST /api/config - Keresési feltételek perzisztálása")
  void testConfigFlow() throws Exception {
    SearchCriteria criteria = new SearchCriteria();
    criteria.setCity("Debrecen");
    criteria.setMinPriceMillion(60);
    criteria.setMaxPriceMillion(110);

    mockMvc
        .perform(
            post("/api/config")
                .contentType(MediaType.APPLICATION_JSON)
                .content(JsonSupport.mapper().writeValueAsString(criteria)))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.success").value(true));

    mockMvc
        .perform(get("/api/config"))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.minPriceMillion").value(60))
        .andExpect(jsonPath("$.maxPriceMillion").value(110));
  }

  @Test
  @DisplayName("GET, POST, PUT, USE, DELETE /api/presets - Keresési sablonok CRUD ciklusa")
  void testPresetsCrudFlow() throws Exception {
    mockMvc
        .perform(get("/api/presets"))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$").isArray());

    SearchCriteria criteria = new SearchCriteria();
    criteria.setCity("Hajdúszoboszló");
    criteria.setPropertyType("haz");
    criteria.setMinPriceMillion(70);
    criteria.setMaxPriceMillion(120);

    PresetUiFilters uiFilters =
        PresetUiFilters.builder()
            .sortOption("price_desc")
            .onlyNew(true)
            .onlyBargain(true)
            .excludeNoImage(true)
            .quickSearchQuery("terasz")
            .selectedPortalFilter("oc")
            .build();
    SearchPreset newPreset =
        new SearchPreset(
            null, "Hajdúszoboszló Ház 70-120M", criteria, uiFilters, null, null, null);

    String createResponse =
        mockMvc
            .perform(
                post("/api/presets")
                    .contentType(MediaType.APPLICATION_JSON)
                    .content(JsonSupport.mapper().writeValueAsString(newPreset)))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.id").exists())
            .andExpect(jsonPath("$.name").value("Hajdúszoboszló Ház 70-120M"))
            .andExpect(jsonPath("$.criteria.city").value("Hajdúszoboszló"))
            .andExpect(jsonPath("$.criteria.minPriceMillion").value(70))
            .andExpect(jsonPath("$.uiFilters.sortOption").value("price_desc"))
            .andExpect(jsonPath("$.uiFilters.onlyNew").value(true))
            .andExpect(jsonPath("$.uiFilters.onlyBargain").value(true))
            .andExpect(jsonPath("$.uiFilters.excludeNoImage").value(true))
            .andExpect(jsonPath("$.uiFilters.quickSearchQuery").value("terasz"))
            .andExpect(jsonPath("$.uiFilters.selectedPortalFilter").value("oc"))
            .andExpect(jsonPath("$.createdAt").exists())
            .andReturn()
            .getResponse()
            .getContentAsString();

    SearchPreset created = JsonSupport.mapper().readValue(createResponse, SearchPreset.class);
    Long presetId = created.id();

    mockMvc
        .perform(
            post("/api/presets/" + presetId + "/use"))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.lastUsedAt").exists())
        .andExpect(jsonPath("$.uiFilters.sortOption").value("price_desc"));

    SearchCriteria updatedCriteria = new SearchCriteria();
    updatedCriteria.setCity("Debrecen");
    updatedCriteria.setMinPriceMillion(80);
    SearchPreset updatePayload = new SearchPreset(presetId, "Debrecen Ház 80M+", updatedCriteria, null, null, null);

    mockMvc
        .perform(
            put("/api/presets/" + presetId)
                .contentType(MediaType.APPLICATION_JSON)
                .content(JsonSupport.mapper().writeValueAsString(updatePayload)))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.name").value("Debrecen Ház 80M+"))
        .andExpect(jsonPath("$.criteria.city").value("Debrecen"))
        .andExpect(jsonPath("$.uiFilters.quickSearchQuery").value("terasz"));

    mockMvc
        .perform(delete("/api/presets/" + presetId))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.success").value(true));

    mockMvc
        .perform(delete("/api/presets/" + presetId))
        .andExpect(status().isNotFound());
  }

  @Test
  @DisplayName("POST /api/search - Párhuzamos keresés lefutása és DTO válasz")
  void testSearchExecution() throws Exception {
    SearchCriteria criteria = new SearchCriteria();
    criteria.setCity("Debrecen");
    criteria.setPortals(List.of("ingatlancom"));

    mockMvc
        .perform(
            post("/api/search")
                .contentType(MediaType.APPLICATION_JSON)
                .content(JsonSupport.mapper().writeValueAsString(criteria)))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.items").isArray())
        .andExpect(jsonPath("$.portalStatuses").isArray());
  }

  @Test
  @DisplayName("POST /api/items/viewed - Megtekintett jelölés")
  void testMarkViewed() throws Exception {
    String testUrl = "https://teszt-ingatlan.hu/1";
    IngatlanItem item =
        new IngatlanItem(
            "t1", "dh", testUrl, "Teszt lakás", "50 M Ft", "Debrecen", "60 m²", "2026-10-16", true);
    listingStorage.saveAll(List.of(item));

    mockMvc
        .perform(
            post("/api/items/viewed")
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"url\":\"" + testUrl + "\"}"))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.success").value(true));
  }

  @Test
  @DisplayName("GET /api/properties/price-history - Hiányzó paraméter esetén 400 Bad Request")
  void testGetPriceHistoryMissingParamsReturnsBadRequest() throws Exception {
    mockMvc
        .perform(get("/api/properties/price-history"))
        .andExpect(status().isBadRequest())
        .andExpect(jsonPath("$.error").exists());
  }

  @Test
  @DisplayName("GET /api/properties/price-history - Érvényes ID és PathVariable esetén 200 OK")
  void testGetPriceHistoryValidId() throws Exception {
    mockMvc
        .perform(get("/api/properties/price-history?id=t1"))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$").isArray());

    mockMvc
        .perform(get("/api/properties/t1/price-history"))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$").isArray());
  }

  @Test
  @DisplayName("GET /api/properties/status-log - Hiányzó paraméter esetén 400 Bad Request")
  void testGetStatusLogMissingParamsReturnsBadRequest() throws Exception {
    mockMvc
        .perform(get("/api/properties/status-log"))
        .andExpect(status().isBadRequest())
        .andExpect(jsonPath("$.error").exists());
  }

  @Test
  @DisplayName("GET /api/properties/status-log - Érvényes ID és PathVariable esetén 200 OK")
  void testGetStatusLogValidId() throws Exception {
    mockMvc
        .perform(get("/api/properties/status-log?url=https://teszt.hu/1"))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$").isArray());

    mockMvc
        .perform(get("/api/properties/t1/status-log"))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$").isArray());
  }

  @Test
  @DisplayName("GET /api/properties/discounted - Árcsökkentett ingatlanok lekérése")
  void testGetDiscountedProperties() throws Exception {
    mockMvc
        .perform(get("/api/properties/discounted"))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$").isArray());

    mockMvc
        .perform(get("/api/properties/discounted?city=Debrecen"))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$").isArray());
  }

  @Test
  @DisplayName("GET /api/history - Szűrt keresési előzmények")
  void testGetHistoryWithFilters() throws Exception {
    mockMvc
        .perform(
            get("/api/history")
                .param("city", "Debrecen")
                .param("minPrice", "30.0")
                .param("maxPrice", "90.0")
                .param("minArea", "40.0")
                .param("maxArea", "100.0")
                .param("minRooms", "1.0")
                .param("maxRooms", "3.0")
                .param("onlyNewConstruction", "true")
                .param("sortBy", "PRICE_ASC")
                .param("limit", "10")
                .param("offset", "0"))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$").isArray());
  }

  @Test
  @DisplayName("POST /api/history/clear - Város és teljes előzmény törlése")
  void testClearHistory() throws Exception {
    mockMvc
        .perform(post("/api/history/clear?city=Debrecen"))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.clearedCity").value("Debrecen"));

    mockMvc
        .perform(
            post("/api/history/clear")
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"city\":\"Szeged\"}"))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.clearedCity").value("Szeged"));

    mockMvc
        .perform(post("/api/history/clear"))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.clearedAll").value(true));
  }

  @Test
  @DisplayName(
      "CORS és biztonsági fejlécek - Localhost, IPv6 loopback és 0.0.0.0 engedélyezett, külső"
          + " origin tiltott")
  void testCorsAndSecurityHeaders() throws Exception {
    mockMvc
        .perform(get("/api/status").header("Origin", "http://localhost:3000"))
        .andExpect(status().isOk())
        .andExpect(
            org.springframework.test.web.servlet.result.MockMvcResultMatchers.header()
                .string("Access-Control-Allow-Origin", "http://localhost:3000"))
        .andExpect(
            org.springframework.test.web.servlet.result.MockMvcResultMatchers.header()
                .string(
                    "Content-Security-Policy",
                    org.hamcrest.Matchers.containsString("default-src 'self'")))
        .andExpect(
            org.springframework.test.web.servlet.result.MockMvcResultMatchers.header()
                .string("X-Content-Type-Options", "nosniff"))
        .andExpect(
            org.springframework.test.web.servlet.result.MockMvcResultMatchers.header()
                .string("X-Frame-Options", "DENY"));

    mockMvc
        .perform(get("/api/status").header("Origin", "http://[::1]:8080"))
        .andExpect(status().isOk())
        .andExpect(
            org.springframework.test.web.servlet.result.MockMvcResultMatchers.header()
                .string("Access-Control-Allow-Origin", "http://[::1]:8080"));

    mockMvc
        .perform(get("/api/status").header("Origin", "http://0.0.0.0:8080"))
        .andExpect(status().isOk())
        .andExpect(
            org.springframework.test.web.servlet.result.MockMvcResultMatchers.header()
                .string("Access-Control-Allow-Origin", "http://0.0.0.0:8080"));

    mockMvc
        .perform(get("/api/status").header("Origin", "https://localhost:5173"))
        .andExpect(status().isOk())
        .andExpect(
            org.springframework.test.web.servlet.result.MockMvcResultMatchers.header()
                .string("Access-Control-Allow-Origin", "https://localhost:5173"));

    mockMvc
        .perform(
            org.springframework.test.web.servlet.request.MockMvcRequestBuilders.options(
                    "/api/search")
                .header("Origin", "http://127.0.0.1:8080")
                .header("Access-Control-Request-Method", "POST"))
        .andExpect(status().isOk())
        .andExpect(
            org.springframework.test.web.servlet.result.MockMvcResultMatchers.header()
                .string("Access-Control-Allow-Origin", "http://127.0.0.1:8080"));

    mockMvc
        .perform(
            org.springframework.test.web.servlet.request.MockMvcRequestBuilders.options(
                    "/api/search")
                .header("Origin", "http://[::1]:8080")
                .header("Access-Control-Request-Method", "POST"))
        .andExpect(status().isOk())
        .andExpect(
            org.springframework.test.web.servlet.result.MockMvcResultMatchers.header()
                .string("Access-Control-Allow-Origin", "http://[::1]:8080"));

    mockMvc
        .perform(
            org.springframework.test.web.servlet.request.MockMvcRequestBuilders.options(
                    "/api/search")
                .header("Origin", "http://0.0.0.0:8080")
                .header("Access-Control-Request-Method", "POST"))
        .andExpect(status().isOk())
        .andExpect(
            org.springframework.test.web.servlet.result.MockMvcResultMatchers.header()
                .string("Access-Control-Allow-Origin", "http://0.0.0.0:8080"));

    mockMvc
        .perform(
            org.springframework.test.web.servlet.request.MockMvcRequestBuilders.options(
                    "/api/search")
                .header("Origin", "http://malicious-site.com")
                .header("Access-Control-Request-Method", "POST"))
        .andExpect(status().isForbidden());

    mockMvc
        .perform(
            org.springframework.test.web.servlet.request.MockMvcRequestBuilders.options(
                    "/api/search")
                .header("Origin", "http://[2001:db8::1]:8080")
                .header("Access-Control-Request-Method", "POST"))
        .andExpect(status().isForbidden());

    mockMvc
        .perform(
            org.springframework.test.web.servlet.request.MockMvcRequestBuilders.options(
                    "/api/search")
                .header("Origin", "http://localhost.attacker.com")
                .header("Access-Control-Request-Method", "POST"))
        .andExpect(status().isForbidden())
        .andExpect(
            org.springframework.test.web.servlet.result.MockMvcResultMatchers.header()
                .string("X-Content-Type-Options", "nosniff"))
        .andExpect(
            org.springframework.test.web.servlet.result.MockMvcResultMatchers.header()
                .exists(RequestLoggingFilter.HEADER));

    mockMvc
        .perform(
            org.springframework.test.web.servlet.request.MockMvcRequestBuilders.options(
                "/api/search"))
        .andExpect(status().isOk())
        .andExpect(
            org.springframework.test.web.servlet.result.MockMvcResultMatchers.header()
                .string("Access-Control-Allow-Origin", "http://127.0.0.1"));
  }

  @Test
  @DisplayName("POST /api/items/viewed - Üres és érvénytelen törzs kezelése")
  void testMarkViewedEdgeCases() throws Exception {
    mockMvc
        .perform(post("/api/items/viewed").contentType(MediaType.APPLICATION_JSON).content("{}"))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.marked").value(false));
  }

  @Test
  @DisplayName(
      "GET /api/history hibás limit típussal - GlobalExceptionHandler 400 Bad Request JSON választ"
          + " ad")
  void testGetHistoryInvalidLimitParamTriggersGlobalExceptionHandler() throws Exception {
    mockMvc
        .perform(get("/api/history?limit=not-a-number"))
        .andExpect(status().isBadRequest())
        .andExpect(jsonPath("$.status").value(400))
        .andExpect(jsonPath("$.error").value("Bad Request"))
        .andExpect(jsonPath("$.message").value(org.hamcrest.Matchers.containsString("limit")))
        .andExpect(jsonPath("$.path").value("/api/history"))
        .andExpect(jsonPath("$.timestamp").exists());
  }

  @Test
  @DisplayName(
      "GET / és GET /dashboard - Headless REST API esetén nincs beágyazott SPA router fallback (404"
          + " Not Found)")
  void testHeadlessNoSpaFallbackRouting() throws Exception {
    mockMvc
        .perform(get("/"))
        .andExpect(status().isNotFound())
        .andExpect(jsonPath("$.status").value(404))
        .andExpect(jsonPath("$.error").value("Not Found"));

    mockMvc
        .perform(get("/dashboard"))
        .andExpect(status().isNotFound())
        .andExpect(jsonPath("$.status").value(404))
        .andExpect(jsonPath("$.error").value("Not Found"));
  }

  @Test
  @DisplayName(
      "POST /api/status és GET /api/search - Nem támogatott HTTP metódus 405 Method Not Allowed"
          + " választ ad")
  void testUnsupportedHttpMethodsReturn405MethodNotAllowed() throws Exception {
    mockMvc
        .perform(post("/api/status"))
        .andExpect(status().isMethodNotAllowed())
        .andExpect(jsonPath("$.status").value(405))
        .andExpect(jsonPath("$.error").value("Method Not Allowed"))
        .andExpect(jsonPath("$.path").value("/api/status"));

    mockMvc
        .perform(get("/api/search"))
        .andExpect(status().isMethodNotAllowed())
        .andExpect(jsonPath("$.status").value(405))
        .andExpect(jsonPath("$.error").value("Method Not Allowed"))
        .andExpect(jsonPath("$.path").value("/api/search"));
  }

  @Test
  @DisplayName("POST /api/search hibás JSON-nal - 400 Bad Request választ ad")
  void testMalformedJsonReturns400BadRequest() throws Exception {
    mockMvc
        .perform(
            post("/api/search")
                .contentType(MediaType.APPLICATION_JSON)
                .content("{invalid json body}"))
        .andExpect(status().isBadRequest())
        .andExpect(jsonPath("$.status").value(400))
        .andExpect(jsonPath("$.error").value("Bad Request"))
        .andExpect(jsonPath("$.path").value("/api/search"));
  }

  @Test
  @DisplayName(
      "POST /api/search nem támogatott Content-Type-pal - 415 Unsupported Media Type választ ad")
  void testUnsupportedContentTypeReturns415UnsupportedMediaType() throws Exception {
    mockMvc
        .perform(
            post("/api/search").contentType(MediaType.TEXT_PLAIN).content("plain text content"))
        .andExpect(status().isUnsupportedMediaType())
        .andExpect(jsonPath("$.status").value(415))
        .andExpect(jsonPath("$.error").value("Unsupported Media Type"))
        .andExpect(jsonPath("$.path").value("/api/search"));
  }

  @Test
  @DisplayName("GET /api/status nem elfogadható Accept fejléccel - 406 Not Acceptable választ ad")
  void testUnacceptableMediaTypeReturns406NotAcceptable() throws Exception {
    mockMvc
        .perform(get("/api/status").accept(MediaType.APPLICATION_XML))
        .andExpect(status().isNotAcceptable())
        .andExpect(jsonPath("$.status").value(406))
        .andExpect(jsonPath("$.error").value("Not Acceptable"))
        .andExpect(jsonPath("$.path").value("/api/status"));
  }

  @Test
  @DisplayName("GET /actuator és /actuator/health - Actuator modul kivezetve, 404 Not Found")
  void testActuatorEndpointsNotExposed() throws Exception {
    mockMvc.perform(get("/actuator")).andExpect(status().isNotFound());

    mockMvc.perform(get("/actuator/health")).andExpect(status().isNotFound());
  }
}
