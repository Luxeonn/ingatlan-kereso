package ingatlanok.config;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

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
  void suppressesRoutineLogsForHealthyStatusProbesButLogsErrorsAndNormalRequests() throws Exception {
    Logger logger = (Logger) LoggerFactory.getLogger(RequestLoggingFilter.class);
    Level previousLevel = logger.getLevel();
    logger.setLevel(Level.INFO);
    ListAppender<ILoggingEvent> appender = new ListAppender<>();
    appender.start();
    logger.addAppender(appender);
    try {
      MockHttpServletResponse okStatusResponse = new MockHttpServletResponse();
      filter.doFilter(
          new MockHttpServletRequest("GET", "/api/status"),
          okStatusResponse,
          (req, res) -> okStatusResponse.setStatus(200));
      assertNotNull(okStatusResponse.getHeader(RequestLoggingFilter.HEADER));
      assertTrue(appender.list.isEmpty(), "Healthy GET /api/status should not emit INFO logs");

      MockHttpServletResponse errStatusResponse = new MockHttpServletResponse();
      filter.doFilter(
          new MockHttpServletRequest("GET", "/api/status"),
          errStatusResponse,
          (req, res) -> errStatusResponse.setStatus(500));
      assertEquals(1, appender.list.size());
      assertEquals(Level.WARN, appender.list.getFirst().getLevel());
      assertTrue(appender.list.getFirst().getFormattedMessage().contains("GET /api/status -> 500"));

      appender.list.clear();
      MockHttpServletResponse searchResponse = new MockHttpServletResponse();
      filter.doFilter(
          new MockHttpServletRequest("POST", "/api/search"),
          searchResponse,
          (req, res) -> searchResponse.setStatus(200));
      assertEquals(2, appender.list.size());
      assertEquals(Level.INFO, appender.list.get(0).getLevel());
      assertEquals(Level.INFO, appender.list.get(1).getLevel());
    } finally {
      logger.detachAppender(appender);
      logger.setLevel(previousLevel);
    }
  }
}
