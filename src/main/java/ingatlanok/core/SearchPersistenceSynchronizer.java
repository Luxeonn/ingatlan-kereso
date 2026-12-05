package ingatlanok.core;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;

import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;

import ingatlanok.model.IngatlanItem;
import ingatlanok.model.PortalScrapeResult;
import ingatlanok.model.PortalScrapeStatus;
import ingatlanok.model.SourceListing;
import ingatlanok.persistence.ListingStorage;
import ingatlanok.portal.PortalEngine;
import ingatlanok.portal.PortalEngineRegistry;

/**
 * Synchronizes scraped listing items with persisted storage state (viewed flags, price deltas,
 * status history) and reconciles per-portal scrape counts and diagnostic status cards.
 */
@Component
@RequiredArgsConstructor
public class SearchPersistenceSynchronizer {

  private final PortalEngineRegistry portalRegistry;
  private final ListingStorage listingStorage;

  public void enrichWithPersistedState(List<IngatlanItem> items) {
    if (items == null || items.isEmpty()) {
      return;
    }
    List<String> urls =
        items.stream()
            .map(IngatlanItem::getUrl)
            .filter(u -> u != null && !u.isBlank())
            .map(String::trim)
            .distinct()
            .toList();
    if (urls.isEmpty()) {
      return;
    }
    Map<String, IngatlanItem> persistedByUrl = listingStorage.findByUrls(urls);
    if (persistedByUrl == null || persistedByUrl.isEmpty()) {
      return;
    }
    for (IngatlanItem item : items) {
      if (item != null && item.getUrl() != null) {
        applyPersistedFields(item, persistedByUrl.get(item.getUrl().trim()));
      }
    }
  }

  private void applyPersistedFields(IngatlanItem item, IngatlanItem persisted) {
    if (persisted == null) {
      return;
    }
    item.setViewed(persisted.isViewed());
    item.setViewedAt(persisted.getViewedAt());
    item.setHidden(persisted.isHidden());
    item.setHiddenAt(persisted.getHiddenAt());
    item.setPriceDelta(persisted.getPriceDelta());
    item.setPriceChangePercent(persisted.getPriceChangePercent());
    item.setLastPriceChangeAt(persisted.getLastPriceChangeAt());
    if (persisted.getStatus() != null) {
      item.setStatus(persisted.getStatus());
    }
    item.setNewConstruction(item.isNewConstruction() || persisted.isNewConstruction());
  }

  public void recalculateRelevantPortalCounts(
      Map<String, Integer> portalCounts, List<IngatlanItem> relevantItems) {
    portalCounts.replaceAll((k, v) -> 0);
    if (relevantItems == null || relevantItems.isEmpty()) {
      return;
    }
    for (IngatlanItem item : relevantItems) {
      if (item == null || item.isHidden()) {
        continue;
      }
      String key = resolvePortalCountKey(item);
      portalCounts.merge(key, 1, Integer::sum);
    }
  }

  public String resolvePortalCountKey(IngatlanItem item) {
    String portalId = item.getSource() != null ? item.getSource().portalId() : null;
    if (portalId != null && !portalId.isBlank()) {
      Optional<PortalEngine> engineOpt = portalRegistry.getEngine(portalId);
      if (engineOpt.isPresent()) {
        return engineOpt.get().getName();
      }
    }
    String rawPortal =
        item.getPortal() != null && !item.getPortal().isBlank()
            ? item.getPortal().trim()
            : (item.getSource() != null && item.getSource().portalName() != null
                ? item.getSource().portalName().trim()
                : "Ismeretlen");
    return resolvePortalCountKeyByName(rawPortal);
  }

  private String resolvePortalCountKeyByName(String rawPortal) {
    for (PortalEngine engine : portalRegistry.getAllEngines()) {
      if (engine.getName().equalsIgnoreCase(rawPortal)
          || engine.getId().equalsIgnoreCase(rawPortal)) {
        return engine.getName();
      }
    }
    return rawPortal;
  }

  public List<PortalScrapeResult> aggregatePortalResultsByPortal(
      List<PortalScrapeResult> allScrapeResults, List<IngatlanItem> relevantItems) {
    return aggregatePortalResultsByPortal(allScrapeResults, null, relevantItems);
  }

  public List<PortalScrapeResult> aggregatePortalResultsByPortal(
      List<PortalScrapeResult> allScrapeResults,
      List<IngatlanItem> liveFilteredItems,
      List<IngatlanItem> relevantItems) {
    if (allScrapeResults == null || allScrapeResults.isEmpty()) {
      return List.of();
    }
    Map<String, List<PortalScrapeResult>> grouped = new LinkedHashMap<>();
    for (PortalScrapeResult pr : allScrapeResults) {
      if (pr != null) {
        grouped.computeIfAbsent(resolveGroupKey(pr), k -> new ArrayList<>()).add(pr);
      }
    }

    List<PortalScrapeResult> aggregated = new ArrayList<>(grouped.size());
    for (List<PortalScrapeResult> group : grouped.values()) {
      aggregated.add(buildAggregatedResult(group, liveFilteredItems, relevantItems));
    }
    return aggregated;
  }

  private boolean matchesPortal(IngatlanItem item, String portalId, String portalName) {
    if (item == null) {
      return false;
    }
    return matchesPortalId(item, portalId)
        || matchesPortalName(item, portalName)
        || matchesPortalIdToName(item, portalId)
        || matchesResolvedKey(item, portalName)
        || matchesSourceListings(item, portalId, portalName);
  }

  private boolean matchesSourceListings(IngatlanItem item, String portalId, String portalName) {
    List<SourceListing> listings = item.getSourceListings();
    if (listings == null || listings.isEmpty()) {
      return false;
    }
    for (SourceListing sl : listings) {
      if (matchesSingleSourceListing(sl, portalId, portalName)) {
        return true;
      }
    }
    return false;
  }

  private boolean matchesSingleSourceListing(
      SourceListing sl, String portalId, String portalName) {
    if (sl == null || sl.getPortal() == null || sl.getPortal().isBlank()) {
      return false;
    }
    String slPortal = sl.getPortal().trim();
    if (portalId != null && portalId.equalsIgnoreCase(slPortal)) {
      return true;
    }
    if (portalName == null) {
      return false;
    }
    return portalName.equalsIgnoreCase(slPortal)
        || portalName.equalsIgnoreCase(resolvePortalCountKeyByName(slPortal));
  }

  private boolean matchesPortalId(IngatlanItem item, String portalId) {
    String itemPortalId = item.getSource() != null ? item.getSource().portalId() : null;
    return portalId != null && itemPortalId != null && portalId.equalsIgnoreCase(itemPortalId);
  }

  private boolean matchesPortalName(IngatlanItem item, String portalName) {
    String itemPortalName =
        item.getSource() != null && item.getSource().portalName() != null
            ? item.getSource().portalName()
            : item.getPortal();
    return portalName != null
        && itemPortalName != null
        && portalName.equalsIgnoreCase(itemPortalName);
  }

  private boolean matchesPortalIdToName(IngatlanItem item, String portalId) {
    String itemPortalName =
        item.getSource() != null && item.getSource().portalName() != null
            ? item.getSource().portalName()
            : item.getPortal();
    return portalId != null && itemPortalName != null && portalId.equalsIgnoreCase(itemPortalName);
  }

  private boolean matchesResolvedKey(IngatlanItem item, String portalName) {
    String resolvedKey = resolvePortalCountKey(item);
    return portalName != null && portalName.equalsIgnoreCase(resolvedKey);
  }

  private String resolveGroupKey(PortalScrapeResult pr) {
    if (pr.getPortalId() != null && !pr.getPortalId().isBlank()) {
      return pr.getPortalId().trim().toLowerCase(Locale.ROOT);
    }
    if (pr.getPortalName() != null) {
      return pr.getPortalName().trim().toLowerCase(Locale.ROOT);
    }
    return "unknown";
  }

  private PortalScrapeResult buildAggregatedResult(
      List<PortalScrapeResult> group,
      List<IngatlanItem> liveFilteredItems,
      List<IngatlanItem> relevantItems) {
    PortalScrapeResult first = group.get(0);
    String portalId = first.getPortalId();
    String portalName = first.getPortalName();
    List<IngatlanItem> portalRelevantItems =
        relevantItems == null
            ? List.of()
            : relevantItems.stream()
                .filter(item -> matchesPortal(item, portalId, portalName))
                .toList();

    GroupScrapeMetrics metrics = GroupScrapeMetrics.from(group);
    int rawCount = metrics.rawFoundCount;
    int displayedCount = portalRelevantItems.size();
    int liveAfterFilter =
        liveFilteredItems != null
            ? Math.min(rawCount, countMatchingItems(liveFilteredItems, portalId, portalName))
            : Math.min(rawCount, displayedCount);
    int filteredOutCount = Math.max(0, rawCount - liveAfterFilter);
    int deduplicatedCount = Math.max(0, liveAfterFilter - displayedCount);
    ScrapeStatusDetails statusDetails = resolveStatusDetails(portalRelevantItems, metrics, first);

    return PortalScrapeResult.builder()
        .portalId(portalId)
        .portalName(portalName)
        .status(statusDetails.status())
        .items(new ArrayList<>(portalRelevantItems))
        .fallbackUrl(metrics.fallbackUrl)
        .message(statusDetails.message())
        .executionTimeMs(metrics.totalExecutionMs)
        .httpStatusCode(statusDetails.httpStatusCode())
        .technicalDetails(statusDetails.technicalDetails())
        .rawFoundCount(rawCount)
        .filteredOutCount(filteredOutCount)
        .deduplicatedCount(deduplicatedCount)
        .build();
  }

  private int countMatchingItems(List<IngatlanItem> items, String portalId, String portalName) {
    int count = 0;
    for (IngatlanItem item : items) {
      if (matchesPortal(item, portalId, portalName)) {
        count++;
      }
    }
    return count;
  }

  private ScrapeStatusDetails resolveStatusDetails(
      List<IngatlanItem> items, GroupScrapeMetrics metrics, PortalScrapeResult first) {
    if (!items.isEmpty()) {
      String baseMsg = formatSuccessMessage(metrics.rawFoundCount, items.size());
      String msg =
          metrics.hasFailed || metrics.hasBotProtected
              ? baseMsg
                  + " • részleges hiba: "
                  + (metrics.errorMessage != null
                      ? metrics.errorMessage
                      : "egyes városok nem érhetők el")
              : baseMsg;
      String tech =
          metrics.technicalDetails != null ? metrics.technicalDetails : "Sikeres HTTP 200 válasz";
      return new ScrapeStatusDetails(PortalScrapeStatus.SUCCESS, msg, 200, tech);
    }
    if (metrics.hasFailed) {
      return resolveFailedDetails(metrics);
    }
    if (metrics.hasBotProtected) {
      return resolveBotProtectedDetails(metrics);
    }
    if (metrics.hasSpaFallback) {
      return resolveSpaFallbackDetails(metrics);
    }
    return resolveEmptyStatusDetails(metrics, first);
  }

  private String formatSuccessMessage(int rawFoundCount, int displayedCount) {
    if (rawFoundCount == 0) {
      return "Adatbázis fallback (" + displayedCount + " mentett találat)";
    }
    if (rawFoundCount == displayedCount) {
      return "Sikeres letöltés (" + displayedCount + " találat)";
    }
    return "Sikeres letöltés (" + rawFoundCount + " letöltve → " + displayedCount + " megjelenítve)";
  }

  private ScrapeStatusDetails resolveFailedDetails(GroupScrapeMetrics metrics) {
    return new ScrapeStatusDetails(
        PortalScrapeStatus.FAILED,
        metrics.errorMessage != null ? metrics.errorMessage : "Hiba a letöltés során",
        metrics.httpStatusCode != null ? metrics.httpStatusCode : 500,
        metrics.technicalDetails != null ? metrics.technicalDetails : metrics.errorMessage);
  }

  private ScrapeStatusDetails resolveBotProtectedDetails(GroupScrapeMetrics metrics) {
    return new ScrapeStatusDetails(
        PortalScrapeStatus.BOT_PROTECTED,
        metrics.errorMessage != null
            ? metrics.errorMessage
            : "Cloudflare WAF bot-védelem aktív; közvetlen keresőlink biztosítva",
        metrics.httpStatusCode != null ? metrics.httpStatusCode : 403,
        metrics.technicalDetails != null
            ? metrics.technicalDetails
            : "HTTP 403 Forbidden / Cloudflare Turnstile JavaScript challenge detektálva");
  }

  private ScrapeStatusDetails resolveSpaFallbackDetails(GroupScrapeMetrics metrics) {
    return new ScrapeStatusDetails(
        PortalScrapeStatus.SPA_FALLBACK,
        metrics.errorMessage != null
            ? metrics.errorMessage
            : "Kliensoldali SPA alkalmazás; közvetlen portállink biztosítva",
        metrics.httpStatusCode != null ? metrics.httpStatusCode : 200,
        metrics.technicalDetails != null
            ? metrics.technicalDetails
            : "Dinamikus kliensoldali JavaScript renderelés szükséges");
  }

  private ScrapeStatusDetails resolveEmptyStatusDetails(
      GroupScrapeMetrics metrics, PortalScrapeResult first) {
    String msg;
    if (metrics.rawFoundCount > 0) {
      msg = metrics.rawFoundCount + " találat letöltve, de mind kiszűrve a feltételek alapján";
    } else if (metrics.hasSuccess) {
      msg = "0 találat a megadott szűrőkre";
    } else {
      msg =
          first.getMessage() != null
              ? first.getMessage()
              : "Nincs találat a megadott feltételekkel";
    }
    int code = first.getHttpStatusCode() != null ? first.getHttpStatusCode() : 200;
    String tech =
        first.getTechnicalDetails() != null
            ? first.getTechnicalDetails()
            : "A lekérdezés 0 találatot eredményezett a keresési kritériumok alapján";
    return new ScrapeStatusDetails(PortalScrapeStatus.EMPTY, msg, code, tech);
  }

  private static final class GroupScrapeMetrics {
    private long totalExecutionMs;
    private int rawFoundCount;
    private String fallbackUrl;
    private String errorMessage;
    private Integer httpStatusCode;
    private String technicalDetails;
    private boolean hasFailed;
    private boolean hasBotProtected;
    private boolean hasSpaFallback;
    private boolean hasSuccess;

    static GroupScrapeMetrics from(List<PortalScrapeResult> group) {
      GroupScrapeMetrics m = new GroupScrapeMetrics();
      for (PortalScrapeResult pr : group) {
        m.accumulate(pr);
      }
      return m;
    }

    private void accumulate(PortalScrapeResult pr) {
      totalExecutionMs += Math.max(0L, pr.getExecutionTimeMs());
      int prRaw =
          pr.getRawFoundCount() != null
              ? pr.getRawFoundCount()
              : (pr.getItems() != null ? pr.getItems().size() : 0);
      rawFoundCount += Math.max(0, prRaw);
      if (fallbackUrl == null && pr.getFallbackUrl() != null && !pr.getFallbackUrl().isBlank()) {
        fallbackUrl = pr.getFallbackUrl();
      }
      updateStatusFlags(pr);
    }

    private void updateStatusFlags(PortalScrapeResult pr) {
      PortalScrapeStatus st = pr.getStatus();
      if (st == PortalScrapeStatus.FAILED) {
        hasFailed = true;
        captureError(pr);
      } else if (st == PortalScrapeStatus.BOT_PROTECTED) {
        hasBotProtected = true;
        if (!hasFailed) {
          captureError(pr);
        }
      } else if (st == PortalScrapeStatus.SPA_FALLBACK) {
        hasSpaFallback = true;
        if (!hasFailed && !hasBotProtected) {
          captureError(pr);
        }
      } else if (st == PortalScrapeStatus.SUCCESS) {
        hasSuccess = true;
      }
    }

    private void captureError(PortalScrapeResult pr) {
      if (errorMessage == null) {
        errorMessage = pr.getMessage();
        httpStatusCode = pr.getHttpStatusCode();
        technicalDetails = pr.getTechnicalDetails();
      }
    }
  }

  private record ScrapeStatusDetails(
      PortalScrapeStatus status,
      String message,
      Integer httpStatusCode,
      String technicalDetails) {}
}
