import { removeDisallowedValue, sanitizeForLogging } from '../helpers/sanitize-for-logging.ts'
import { trafficMode } from '../sanitize/sanitize-road-tags.ts'
/** Port of topics/roads_bikelanes/bikelanes/helper/derive_traffic_mode.lua */
import type { OsmTags } from '../types.ts'
import { carriagewaySide } from './derive-oneway.ts'

export interface TrafficModeResult {
  traffic_mode_left?: string
  traffic_mode_right?: string
}

/** Categories where `traffic_mode` is inferred from the road's `parking:<side>`, besides bicycle roads. */
export const DIRECTIONAL_PARKING_INFERENCE_CATEGORIES = new Set([
  'cyclewayOnHighway_advisory',
  'cyclewayOnHighway_advisoryOrExclusive',
  'cyclewayOnHighway_exclusive',
  'cyclewayOnHighwayBetweenLanes',
  'cyclewayOnHighwayProtected',
])

export const PARKING_ALLOWED = [
  'no',
  'yes',
  'lane',
  'street_side',
  'on_kerb',
  'half_on_kerb',
  'shoulder',
  'separate',
] as const

function sanitizeParking(value: string | undefined): string | undefined {
  if (value == null) return undefined
  return sanitizeForLogging(value, PARKING_ALLOWED)
}

function inferTrafficModeFromParking(centerlineTags: OsmTags, side: string): 'parking' | undefined {
  const raw = centerlineTags[`parking:${side}`] ?? centerlineTags['parking:both']
  const value = sanitizeParking(raw)
  if (removeDisallowedValue(value) == null) return undefined
  if (value === 'no') return undefined
  return 'parking'
}

export function deriveTrafficMode(
  bikelaneTags: OsmTags,
  centerlineTags: OsmTags,
  categoryId: string,
): TrafficModeResult {
  const left = removeDisallowedValue(trafficMode(bikelaneTags, 'left'))
  const right = removeDisallowedValue(trafficMode(bikelaneTags, 'right'))

  if (left != null || right != null) {
    return { traffic_mode_left: left, traffic_mode_right: right }
  }

  if (categoryId === 'bicycleRoad' || categoryId === 'bicycleRoad_vehicleDestination') {
    return {
      traffic_mode_left: inferTrafficModeFromParking(centerlineTags, 'left'),
      traffic_mode_right: inferTrafficModeFromParking(centerlineTags, 'right'),
    }
  }

  if (DIRECTIONAL_PARKING_INFERENCE_CATEGORIES.has(categoryId)) {
    // `parking:<side>` of the road lies on the kerb side of the lane, away from the carriageway
    // (tilda-geo e9dc14583).
    const { farSide } = carriagewaySide(bikelaneTags)
    return {
      [`traffic_mode_${farSide}`]: inferTrafficModeFromParking(
        centerlineTags,
        bikelaneTags._side ?? 'self',
      ),
    }
  }

  return {}
}
