import type { CanonicalPropertyType } from '../../types/property'

type NormalizedPropertyTypeKey = Lowercase<CanonicalPropertyType>

const PROPERTY_TYPE_LABELS: Record<NormalizedPropertyTypeKey, string> = {
  haz: 'Családi ház',
  lakas: 'Lakás',
  telek: 'Telek',
  garazs: 'Garázs',
  ipari_kereskedelmi: 'Ipari / Kereskedelmi',
  egyeb_ismeretlen: 'Egyéb',
}

export function resolveCitiesSummary(cities?: string[], defaultCity?: string): string {
  if (cities && cities.length > 0) return cities.join(', ')
  return defaultCity || 'Hajdúszoboszló'
}

export function resolveTypeLabel(propertyType?: string): string {
  const key = (propertyType || 'haz').trim().toLowerCase()
  if (Object.prototype.hasOwnProperty.call(PROPERTY_TYPE_LABELS, key)) {
    return PROPERTY_TYPE_LABELS[key as NormalizedPropertyTypeKey]
  }
  return propertyType || 'Családi ház'
}
