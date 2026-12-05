package ingatlanok.portal.koltozzbe;

import java.util.ArrayList;
import java.util.List;

import org.springframework.stereotype.Component;

import ingatlanok.model.SearchCriteria;
import ingatlanok.portal.PortalSupport;
import ingatlanok.portal.PortalUrlBuilder;

@Component
public class KoltozzbeUrlBuilder implements PortalUrlBuilder {

  public static final String BASE_URL = "https://koltozzbe.hu";

  @Override
  public String buildSearchUrl(SearchCriteria criteria) {
    SearchCriteria safe = PortalSupport.normalizeCriteria(criteria);
    String citySlug = PortalSupport.resolveCitySlug(safe);
    String typeSlug = PortalSupport.resolvePropertyTypeSlug(safe);

    String route = "/elado-" + typeSlug + "-" + citySlug;
    List<String> params = new ArrayList<>();

    if (safe.getMinPriceMillion() != null) {
      params.add("p1=" + safe.getMinPriceMillion() * 1_000_000L);
    }
    if (safe.getMaxPriceMillion() != null) {
      params.add("p2=" + safe.getMaxPriceMillion() * 1_000_000L);
    }
    String minAreaKey = "telek".equals(typeSlug) ? "l1" : "a1";
    String maxAreaKey = "telek".equals(typeSlug) ? "l2" : "a2";
    if (safe.getMinArea() != null) {
      params.add(minAreaKey + "=" + safe.getMinArea());
    }
    if (safe.getMaxArea() != null) {
      params.add(maxAreaKey + "=" + safe.getMaxArea());
    }

    if (params.isEmpty()) {
      return BASE_URL + route;
    }
    return BASE_URL + route + "?" + String.join("&", params);
  }

  @Override
  public String buildPageUrl(String baseSearchUrl, int page) {
    return PortalUrlBuilder.appendPageQueryParam(baseSearchUrl, "page", page);
  }
}
