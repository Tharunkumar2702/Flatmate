export type GeoPoint = {
  lat: number
  lng: number
  /** Neighborhood matches use a tight radius. Metro-only matches stay inside that city. */
  kind: 'area' | 'metro'
}

const AREA_RADIUS_KM = 8
const METRO_RADIUS_KM = 25

const PLACES: { names: string[]; point: GeoPoint }[] = [
  { names: ['electronic city phase 2', 'electronic city'], point: { lat: 12.8452, lng: 77.6602, kind: 'area' } },
  { names: ['bommasandra'], point: { lat: 12.8166, lng: 77.691, kind: 'area' } },
  { names: ['hebbagodi'], point: { lat: 12.826, lng: 77.68, kind: 'area' } },
  { names: ['hsr layout', 'hsr'], point: { lat: 12.9116, lng: 77.6389, kind: 'area' } },
  { names: ['koramangala'], point: { lat: 12.9352, lng: 77.6245, kind: 'area' } },
  { names: ['indiranagar'], point: { lat: 12.9784, lng: 77.6408, kind: 'area' } },
  { names: ['whitefield'], point: { lat: 12.9698, lng: 77.75, kind: 'area' } },
  { names: ['powai'], point: { lat: 19.1176, lng: 72.906, kind: 'area' } },
  { names: ['bandra west', 'bandra'], point: { lat: 19.0596, lng: 72.8295, kind: 'area' } },
  { names: ['gurgaon sector 29', 'sector 29'], point: { lat: 28.467, lng: 77.063, kind: 'area' } },
  { names: ['cyber city'], point: { lat: 28.494, lng: 77.089, kind: 'area' } },
  { names: ['saket'], point: { lat: 28.5245, lng: 77.2066, kind: 'area' } },
  { names: ['jubilee hills'], point: { lat: 17.4326, lng: 78.4071, kind: 'area' } },
  { names: ['baner'], point: { lat: 18.559, lng: 73.7868, kind: 'area' } },
  { names: ['fort kochi'], point: { lat: 9.9658, lng: 76.2421, kind: 'area' } },
  { names: ['bangalore', 'bengaluru'], point: { lat: 12.9716, lng: 77.5946, kind: 'metro' } },
  { names: ['mumbai', 'bombay'], point: { lat: 19.076, lng: 72.8777, kind: 'metro' } },
  { names: ['gurgaon', 'gurugram'], point: { lat: 28.4595, lng: 77.0266, kind: 'metro' } },
  { names: ['delhi', 'new delhi'], point: { lat: 28.6139, lng: 77.209, kind: 'metro' } },
  { names: ['hyderabad'], point: { lat: 17.385, lng: 78.4867, kind: 'metro' } },
  { names: ['pune'], point: { lat: 18.5204, lng: 73.8567, kind: 'metro' } },
  { names: ['kochi', 'cochin'], point: { lat: 9.9312, lng: 76.2673, kind: 'metro' } },
]

function normalizePlace(value: string): string {
  return value
    .toLowerCase()
    .replace(/[—–]/g, ' ')
    .replace(/[^a-z0-9,\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

export function resolvePlace(value: string): GeoPoint | null {
  const normalized = normalizePlace(value)
  if (!normalized) return null
  let best: { length: number; point: GeoPoint } | null = null
  for (const place of PLACES) {
    for (const name of place.names) {
      if (normalized === name || normalized.includes(name)) {
        if (!best || name.length > best.length) {
          best = { length: name.length, point: place.point }
        }
      }
    }
  }
  return best?.point ?? null
}

function toRad(degrees: number): number {
  return (degrees * Math.PI) / 180
}

export function distanceKm(a: GeoPoint, b: GeoPoint): number {
  const earthKm = 6371
  const dLat = toRad(b.lat - a.lat)
  const dLng = toRad(b.lng - a.lng)
  const lat1 = toRad(a.lat)
  const lat2 = toRad(b.lat)
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) ** 2
  return 2 * earthKm * Math.asin(Math.min(1, Math.sqrt(h)))
}

/** Strict nearby check. Unknown places never match, so another city cannot leak in. */
export function isNearby(userCity: string, listingCity: string): boolean {
  const user = resolvePlace(userCity)
  const listing = resolvePlace(listingCity)
  if (!user || !listing) return false
  const radius = user.kind === 'area' ? AREA_RADIUS_KM : METRO_RADIUS_KM
  return distanceKm(user, listing) <= radius
}

/** Radius isNearby applies for this viewer, or null when the place is unknown (nothing matches). */
export function nearbyRadiusKm(userCity: string): number | null {
  const user = resolvePlace(userCity)
  if (!user) return null
  return user.kind === 'area' ? AREA_RADIUS_KM : METRO_RADIUS_KM
}

/** Short chip label: "Indiranagar, Bangalore" → "Indiranagar", "Pune — Baner" → "Pune". */
export function areaLabel(city: string): string {
  const first = city.split(/[,—–]/)[0]?.trim() ?? ''
  return first || city.trim() || 'Nearby'
}
