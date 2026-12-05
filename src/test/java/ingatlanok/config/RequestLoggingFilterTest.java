package ingatlanok.config;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.nio.charset.StandardCharsets;
import java.util.concurrent.atomic.AtomicReference;

import ch.qos.logback.classic.Level;
import ch.qos.logback.classic.Logger;
import ch.qos.logback.classic.spi.ILoggingEvent;
import ch.qos.logback.core.read.ListAppender;
import org.junit.jupiter.api.Test;
import org.slf4j.LoggerFactory;
import org.slf4j.MDC;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpServletResponse;

class RequestLoggingFilterTest {

  private final RequestLoggingFilter filter = new RequestLoggingFilter();

  @Test
  void setsIdInMdcAndHeaderAndClearsAfterwards() throws Exception {
    MockHttpServletResponse response = new MockHttpServletResponse();
    AtomicReference<String> inside = new AtomicReference<>();
    filter.doFilter(
        new MockHttpServletRequest("POST", "/api/search"),
        response,
        (req, res) -> inside.set(MDC.get(RequestLoggingFilter.MDC_KEY)));
    assertEquals(inside.get(), response.getHeader(RequestLoggingFilter.HEADER));
    assertEquals(16, inside.get().length());
    assertNull(MDC.get(RequestLoggingFilter.MDC_KEY));
  }

  @Test
  void acceptsSafeInboundIdAndReplacesUnsafeOnes() {
    assertEquals("trace-123.AB_cd", RequestLoggingFilter.resolveId(" trace-123.AB_cd "));
    assertEquals(16, RequestLoggingFilter.resolveId("bad id\r\nX: 1").length());
    assertEquals(16, RequestLoggingFilter.resolveId(null).length());
  }

  @Test
  void clearsMdcWhenChainFails() {
    try {
      filter.doFilter(
          new MockHttpServletRequest("GET", "/api/x"),
          new MockHttpServletResponse(),
          (req, res) -> {
            throw new jakarta.servlet.ServletException("fail");
          });
    } catch (Exception expected) {
      assertEquals("fail", expected.getMessage());
    }
    assertNull(MDC.get(RequestLoggingFilter.MDC_KEY));
  }

  @Test
  void suppressesNoisySuccessfulGetLogsAndLogsMutationPayloadsWithoutStatusSpam() throws Exception {
    Logger logger = (Logger) LoggerFactory.getLogger(RequestLoggingFilter.class);
    Level previousLevel = logger.getLevel();
    logger.setLevel(Level.INFO);
    ListAppender<ILoggingEvent> appender = new ListAppender<>();
    appender.start();
    logger.addAppender(appender);
    try {
      for (String uri : new String[] {"/api/status", "/api/cities", "/api/portals"}) {
        MockHttpServletResponse okResponse = new MockHttpServletResponse();
        filter.doFilter(
            new MockHttpServletRequest("GET", uri), okResponse, (req, res) -> okResponse.setStatus(200));
        assertNotNull(okResponse.getHeader(RequestLoggingFilter.HEADER));
      }
      assertTrue(appender.list.isEmpty(), "Successful fast GET requests should not spam INFO logs");

      MockHttpServletRequest searchRequest = new MockHttpServletRequest("POST", "/api/search");
      searchRequest.setContentType("application/json");
      searchRequest.setContent(
          "{\"cities\":[\"Hajdúszoboszló\"],\n\"minPrice\":60}".getBytes(StandardCharsets.UTF_8));
      MockHttpServletResponse searchResponse = new MockHttpServletResponse();
      AtomicReference<String> seenEncoding = new AtomicReference<>();
      filter.doFilter(
          searchRequest,
          searchResponse,
          (req, res) -> {
            seenEncoding.set(req.getCharacterEncoding());
            req.getInputStream().readAllBytes();
            searchResponse.setStatus(200);
          });
      assertEquals(StandardCharsets.UTF_8.name(), seenEncoding.get());
      assertEquals(1, appender.list.size(), "Mutation should emit a single concise INFO log");
      assertEquals(Level.INFO, appender.list.getFirst().getLevel());
      String searchMsg = appender.list.getFirst().getFormattedMessage();
      assertTrue(searchMsg.contains("POST /api/search"), searchMsg);
      assertTrue(
          searchMsg.contains("payload={\"cities\":[\"Hajdúszoboszló\"], \"minPrice\":60}"), searchMsg);
      assertTrue(!searchMsg.contains("-> 200"), "Redundant HTTP 200 should not appear in INFO log");
      assertTrue(!searchMsg.contains("\n"), "Payload log must stay single-line");

      appender.list.clear();
      MockHttpServletRequest deleteRequest = new MockHttpServletRequest("DELETE", "/api/presets/7");
      MockHttpServletResponse deleteResponse = new MockHttpServletResponse();
      filter.doFilter(deleteRequest, deleteResponse, (req, res) -> deleteResponse.setStatus(200));
      assertEquals(1, appender.list.size());
      assertEquals(Level.INFO, appender.list.getFirst().getLevel());
      String deleteMsg = appender.list.getFirst().getFormattedMessage();
      assertTrue(deleteMsg.contains("DELETE /api/presets/7"), deleteMsg);
      assertTrue(!deleteMsg.contains("payload="), deleteMsg);
      assertTrue(!deleteMsg.contains("-> 200"), deleteMsg);
    } finally {
      logger.detachAppender(appender);
      logger.setLevel(previousLevel);
    }
  }

  @Test
  void truncatesLargePayloadsAndLogsClientAndServerErrorsWithContext() throws Exception {
    Logger logger = (Logger) LoggerFactory.getLogger(RequestLoggingFilter.class);
    Level previousLevel = logger.getLevel();
    logger.setLevel(Level.INFO);
    ListAppender<ILoggingEvent> appender = new ListAppender<>();
    appender.start();
    logger.addAppender(appender);
    try {
      String bigHtml = "{\"html\":\"" + "x".repeat(3000) + "\"}";
      MockHttpServletRequest importRequest =
          new MockHttpServletRequest("POST", "/api/portals/ingatlancom/import-html");
      importRequest.setContent(bigHtml.getBytes(StandardCharsets.UTF_8));
      MockHttpServletResponse importResponse = new MockHttpServletResponse();
      filter.doFilter(
          importRequest,
          importResponse,
          (req, res) -> {
            req.getInputStream().readAllBytes();
            importResponse.setStatus(200);
          });
      assertEquals(1, appender.list.size());
      String importMsg = appender.list.getFirst().getFormattedMessage();
      assertTrue(importMsg.contains("[csonkolva]"), importMsg);
      assertTrue(importMsg.length() < 800, "Truncated payload log should stay bounded");

      appender.list.clear();
      MockHttpServletRequest badRequest = new MockHttpServletRequest("POST", "/api/search");
      badRequest.setContent("{\"minPrice\":-5}".getBytes(StandardCharsets.UTF_8));
      MockHttpServletResponse badResponse = new MockHttpServletResponse();
      filter.doFilter(
          badRequest,
          badResponse,
          (req, res) -> {
            req.getInputStream().readAllBytes();
            badResponse.setStatus(400);
          });
      assertEquals(1, appender.list.size());
      assertEquals(Level.WARN, appender.list.getFirst().getLevel());
      String badMsg = appender.list.getFirst().getFormattedMessage();
      assertTrue(badMsg.contains("POST /api/search -> 400"), badMsg);
      assertTrue(badMsg.contains("payload={\"minPrice\":-5}"), badMsg);

      appender.list.clear();
      MockHttpServletRequest errGetRequest = new MockHttpServletRequest("GET", "/api/cities");
      errGetRequest.setQueryString("q=test");
      MockHttpServletResponse errGetResponse = new MockHttpServletResponse();
      filter.doFilter(errGetRequest, errGetResponse, (req, res) -> errGetResponse.setStatus(500));
      assertEquals(1, appender.list.size());
      assertEquals(Level.ERROR, appender.list.getFirst().getLevel());
      assertTrue(
          appender.list.getFirst().getFormattedMessage().contains("GET /api/cities?q=test -> 500"));

      appender.list.clear();
      filter.logCompletedRequest("GET", "/api/cities", 200, 1250L, "");
      assertEquals(1, appender.list.size());
      assertEquals(Level.WARN, appender.list.getFirst().getLevel());
      assertTrue(
          appender.list.getFirst().getFormattedMessage().contains("Lassú kérés: GET /api/cities (1250 ms)"));
    } finally {
      logger.detachAppender(appender);
      logger.setLevel(previousLevel);
    }
  }
}
