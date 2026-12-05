package ingatlanok.config;

import java.io.IOException;
import java.nio.charset.Charset;
import java.nio.charset.StandardCharsets;
import java.util.Locale;
import java.util.Set;
import java.util.UUID;
import java.util.regex.Pattern;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import lombok.extern.slf4j.Slf4j;
import org.slf4j.MDC;
import org.springframework.core.Ordered;
import org.springframework.core.annotation.Order;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;
import org.springframework.web.util.ContentCachingRequestWrapper;

/**
 * Assigns a correlation id to every request (MDC key {@code cid}, echoed in {@code
 * X-Correlation-Id}) and emits high-signal request logs: mutating requests are logged once with
 * their sanitized payload (without redundant HTTP 200 status noise), slow read-only requests emit
 * warnings, and 4xx/5xx failures are logged with status and payload context.
 */
@Slf4j
@Component
@Order(Ordered.HIGHEST_PRECEDENCE + 1)
public class RequestLoggingFilter extends OncePerRequestFilter {

  public static final String HEADER = "X-Correlation-Id";
  public static final String MDC_KEY = "cid";

  private static final int MAX_PAYLOAD_CACHE_BYTES = 2048;
  private static final int MAX_PAYLOAD_LOG_CHARS = 512;
  private static final int MAX_QUERY_LOG_CHARS = 256;
  private static final long SLOW_REQUEST_THRESHOLD_MS = 1000L;
  private static final Set<String> MUTATING_METHODS = Set.of("POST", "PUT", "PATCH", "DELETE");
  private static final Pattern VALID_ID = Pattern.compile("^[A-Za-z0-9._-]{8,64}$");
  private static final Pattern WHITESPACE = Pattern.compile("\\s+");

  static String resolveId(String incoming) {
    if (incoming != null && VALID_ID.matcher(incoming.trim()).matches()) {
      return incoming.trim();
    }
    return UUID.randomUUID().toString().replace("-", "").substring(0, 16);
  }

  static boolean isMutatingMethod(String method) {
    return method != null && MUTATING_METHODS.contains(method.toUpperCase(Locale.ROOT));
  }

  @Override
  protected void doFilterInternal(
      HttpServletRequest request, HttpServletResponse response, FilterChain filterChain)
      throws ServletException, IOException {
    String cid = resolveId(request.getHeader(HEADER));
    MDC.put(MDC_KEY, cid);
    response.setHeader(HEADER, cid);
    long start = System.nanoTime();
    ContentCachingRequestWrapper wrappedRequest = wrapIfMutating(request);
    HttpServletRequest requestToUse = wrappedRequest != null ? wrappedRequest : request;
    try {
      filterChain.doFilter(requestToUse, response);
    } finally {
      long elapsedMs = (System.nanoTime() - start) / 1_000_000;
      String payload = wrappedRequest != null ? extractPayload(wrappedRequest) : "";
      logCompletedRequest(
          request.getMethod(),
          formatTarget(request),
          response.getStatus(),
          elapsedMs,
          payload);
      MDC.remove(MDC_KEY);
    }
  }

  void logCompletedRequest(
      String method, String target, int status, long elapsedMs, String payload) {
    String payloadSuffix = payload.isEmpty() ? "" : " | payload=" + payload;
    if (status >= 500) {
      log.error("API hiba: {} {} -> {} ({} ms){}", method, target, status, elapsedMs, payloadSuffix);
      return;
    }
    if (status >= 400) {
      log.warn("API hiba: {} {} -> {} ({} ms){}", method, target, status, elapsedMs, payloadSuffix);
      return;
    }
    if (isMutatingMethod(method)) {
      log.info("{} {}{} ({} ms)", method, target, payloadSuffix, elapsedMs);
      return;
    }
    if (elapsedMs >= SLOW_REQUEST_THRESHOLD_MS) {
      log.warn("Lassú kérés: {} {} ({} ms)", method, target, elapsedMs);
    }
  }

  private ContentCachingRequestWrapper wrapIfMutating(HttpServletRequest request) {
    if (!isMutatingMethod(request.getMethod())) {
      return null;
    }
    if (request instanceof ContentCachingRequestWrapper existing) {
      return existing;
    }
    return new Utf8DefaultCachingRequestWrapper(request, MAX_PAYLOAD_CACHE_BYTES);
  }

  private static final class Utf8DefaultCachingRequestWrapper
      extends ContentCachingRequestWrapper {

    private Utf8DefaultCachingRequestWrapper(HttpServletRequest request, int contentCacheLimit) {
      super(request, contentCacheLimit);
    }

    @Override
    public String getCharacterEncoding() {
      String encoding = getRequest().getCharacterEncoding();
      return encoding != null ? encoding : StandardCharsets.UTF_8.name();
    }
  }

  private String formatTarget(HttpServletRequest request) {
    String uri = request.getRequestURI();
    String query = request.getQueryString();
    if (query == null || query.isBlank()) {
      return uri;
    }
    return uri + "?" + sanitizeAndTruncate(query, MAX_QUERY_LOG_CHARS, false);
  }

  private String extractPayload(ContentCachingRequestWrapper request) {
    byte[] bytes = request.getContentAsByteArray();
    if (bytes.length == 0) {
      return "";
    }
    Charset charset = resolveCharset(request.getCharacterEncoding());
    String raw = new String(bytes, charset);
    boolean truncatedByCache =
        request.getContentLengthLong() > MAX_PAYLOAD_CACHE_BYTES
            || bytes.length >= MAX_PAYLOAD_CACHE_BYTES;
    return sanitizeAndTruncate(raw, MAX_PAYLOAD_LOG_CHARS, truncatedByCache);
  }

  private Charset resolveCharset(String encoding) {
    if (encoding != null && !encoding.isBlank() && Charset.isSupported(encoding)) {
      return Charset.forName(encoding);
    }
    return StandardCharsets.UTF_8;
  }

  private String sanitizeAndTruncate(String value, int maxChars, boolean alreadyTruncated) {
    String normalized = WHITESPACE.matcher(value).replaceAll(" ").trim();
    if (normalized.isEmpty()) {
      return "";
    }
    if (normalized.length() > maxChars) {
      return normalized.substring(0, maxChars) + "... [csonkolva]";
    }
    if (alreadyTruncated) {
      return normalized + "... [csonkolva]";
    }
    return normalized;
  }
}
