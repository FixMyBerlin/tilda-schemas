import { ALLOWED_HIGHWAYS } from '../helpers/highway-classes.ts'
import { containsSubstring } from '../helpers/strings.ts'
/**
 * Pre-categorization tag transforms, ported from tilda-geo
 * (processing/topics/roads_bikelanes/helper/transform_tags/*). These mutate the raw way
 * tags in-place BEFORE `getTransformedObjects`, exactly as `roads_bikelanes.lua` does.
 */
import type { OsmTags } from '../types.ts'

/** The access tags that signal a (construction/closure) restriction, per highway type. */
function restrictedAccessTags(tags: OsmTags): string[] {
  const restricted: string[] = []
  if (tags.access === 'no') restricted.push('access')
  if (tags.highway === 'cycleway' && tags.bicycle === 'no') restricted.push('bicycle')
  if (tags.highway === 'footway' && tags.foot === 'no') restricted.push('foot')
  return restricted
}

/**
 * The highway class TILDA uses for a way: on a way under construction (`highway=construction` +
 * `construction=<hw>`) the class it will have, else `highway`. The same test as
 * `transformLifecycleTags`.
 */
export function highwayClass(tags: OsmTags): string | undefined {
  if (!tags.highway) return undefined
  return isUnderConstruction(tags) ? tags.construction : tags.highway
}

/** `construction=<hw>` names a highway class: TILDA reads the way as that class with `lifecycle=construction` */
export function isUnderConstruction(tags: OsmTags): boolean {
  return !!tags.highway && tags.construction != null && ALLOWED_HIGHWAYS.has(tags.construction)
}

/** transform_lifecycle_tags.lua — `highway=construction` + `construction=<hw>` → real highway. */
export function transformLifecycleTags(tags: OsmTags): void {
  if (!tags.highway) return

  if (isUnderConstruction(tags)) {
    tags.highway = tags.construction
    tags.lifecycle = 'construction'
    tags.construction = undefined
  }

  // Construction-related access restrictions (access:reason/description/note/fixme mention construction).
  // Mappers often keep the reason only in `fixme` (tilda-geo 752a4ec35).
  const constructionRestricted = restrictedAccessTags(tags)
  if (constructionRestricted.length > 0) {
    const text =
      `${tags['access:reason'] ?? ''} ${tags.description ?? ''} ${tags.note ?? ''} ${tags.fixme ?? ''}`.toLowerCase()
    if (containsSubstring(text, 'construction') || containsSubstring(text, 'baustelle')) {
      tags.lifecycle = 'construction_no_access'
      for (const t of constructionRestricted) tags[t] = undefined
    }
  }

  // Blocked / closure restrictions (description/note/fixme mention a closure term).
  const blockedTerms = [
    'sperrung',
    'gesperrt',
    'blockiert',
    'blocked',
    'closure',
    'closed',
    'blocked off',
  ]
  const blockedRestricted = restrictedAccessTags(tags)
  if (blockedRestricted.length > 0) {
    const text = `${tags.description ?? ''} ${tags.note ?? ''} ${tags.fixme ?? ''}`.toLowerCase()
    if (blockedTerms.some((term) => containsSubstring(text, term))) {
      tags.lifecycle = 'blocked'
      for (const t of blockedRestricted) tags[t] = undefined
    }
  }

  transformTemporary(tags)
}

const TEMPORARY_SIDE_PREFIXES = ['cycleway', 'sidewalk'].flatMap((prefix) =>
  ['', ':left', ':right', ':both'].map((infix) => `${prefix}${infix}`),
)

/**
 * `temporary=yes` → `lifecycle=temporary`, `cycleway:right:temporary=yes` →
 * `cycleway:right:lifecycle=temporary` (same for `sidewalk` and all sides). An existing lifecycle
 * wins; the `temporary` key is removed (transform_lifecycle_tags.lua, tilda-geo `08b1428b5`).
 */
function transformTemporary(tags: OsmTags): void {
  if (tags.temporary === 'yes') {
    tags.temporary = undefined
    tags.lifecycle ??= 'temporary'
  }
  for (const prefix of TEMPORARY_SIDE_PREFIXES) {
    if (tags[`${prefix}:temporary`] !== 'yes') continue
    tags[`${prefix}:temporary`] = undefined
    tags[`${prefix}:lifecycle`] ??= 'temporary'
  }
}

/**
 * Where the contraflow lane|track of a oneway road lies and which `cycleway:<side>:oneway` says
 * "against the road direction". `oneway=-1` flows against the way, so both are mirrored.
 * Mirrored `oneway=-1` and the explicit side direction as in tilda-geo `bac701775`.
 */
const CONTRAFLOW: Record<
  string,
  { side: 'left' | 'right'; otherSide: 'left' | 'right'; oneway: string }
> = {
  yes: { side: 'left', otherSide: 'right', oneway: '-1' },
  '-1': { side: 'right', otherSide: 'left', oneway: 'yes' },
}

const OPPOSITE_INFRASTRUCTURE: Record<string, string> = {
  opposite_lane: 'lane',
  opposite_track: 'track',
}

/** transform_cycleway_opposite_schema.lua — `cycleway=opposite*` → oneway schema. */
export function transformCyclewayOppositeSchema(tags: OsmTags): void {
  const direction = tags.oneway === undefined ? undefined : CONTRAFLOW[tags.oneway]
  if (direction === undefined) return

  if (tags.cycleway === 'opposite') {
    tags.cycleway = 'no'
    tags['oneway:bicycle'] = 'no'
    return
  }

  const infrastructure =
    tags.cycleway === undefined ? undefined : OPPOSITE_INFRASTRUCTURE[tags.cycleway]
  if (infrastructure !== undefined) {
    const sideKey = `cycleway:${direction.side}`
    const sideOnewayKey = `${sideKey}:oneway`
    tags.cycleway = undefined
    tags[`cycleway:${direction.otherSide}`] = 'no'
    tags[sideKey] = infrastructure
    // Explicit, because the default on a oneway road is "with the road direction" on both sides.
    tags[sideOnewayKey] = tags[sideOnewayKey] ?? direction.oneway
    tags['oneway:bicycle'] = 'no'
  }
}

/** transform_construction_prefix.lua — `construction:<tag>=v` → `<tag>=v` + lifecycle marker. */
export function transformConstructionPrefix(tags: OsmTags): void {
  const constructionKeys: Array<[string, string]> = []
  for (const key of Object.keys(tags)) {
    const value = tags[key]
    if (value !== undefined && key.startsWith('construction:')) constructionKeys.push([key, value])
  }
  for (const [key, value] of constructionKeys) {
    const baseTag = key.slice('construction:'.length)
    tags[baseTag] = value
    tags[key] = undefined
    // `construction:cycleway=lane` is the cycleway of the road, not the road: `cycleway:lifecycle`
    if (/^(cycleway|sidewalk)(:|$)/.test(baseTag)) {
      tags[`${baseTag}:lifecycle`] = 'construction'
    } else {
      tags.lifecycle = 'construction'
    }
  }
}

/** Every key of the access fallback chains (`sanitize_access_tags.lua`). */
const ACCESS_KEYS = [
  'access',
  'bicycle',
  'bus',
  'foot',
  'hgv',
  'motor_vehicle',
  'motorcar',
  'psv',
  'vehicle',
]
/** Values only for others (`no`) or only with permission (`private`); `official` is old `designated` */
const MAPPED_ACCESS_VALUES: Record<string, string> = {
  official: 'designated',
  military: 'no',
  emergency: 'no',
  psv: 'no',
  bus: 'no',
  residents: 'private',
  employees: 'private',
  restricted: 'private',
}
/** Read like no tag: `unknown` means nobody checked; `optional_sidepath` has no consensus */
const NO_TAG_ACCESS_VALUES = new Set(['unknown', 'optional_sidepath'])
const AGRICULTURAL_OR_FORESTRY = new Set([
  'agricultural',
  'forestry',
  'agricultural;forestry',
  'forestry;agricultural',
])
/** Most open first; other values do not take part in a list */
const ACCESS_OPENNESS = [
  'yes',
  'designated',
  'permissive',
  'discouraged',
  'dismount',
  'use_sidepath',
  'destination',
  'customers',
  'delivery',
  'permit',
  'agricultural_or_forestry',
  'private',
  'no',
]

function mapAccessValue(value: string): string | undefined {
  if (NO_TAG_ACCESS_VALUES.has(value)) return undefined
  return MAPPED_ACCESS_VALUES[value] ?? value
}

/** `agricultural;destination` → `destination`; a list without a known value stays as it is */
function mostOpenAccessValue(value: string): string {
  let best = value
  let bestRank = Infinity
  for (const rawPart of value.split(';')) {
    let part = mapAccessValue(rawPart.trim())
    if (part !== undefined && AGRICULTURAL_OR_FORESTRY.has(part)) part = 'agricultural_or_forestry'
    const rank = part === undefined ? -1 : ACCESS_OPENNESS.indexOf(part)
    if (part !== undefined && rank !== -1 && rank < bestRank) {
      best = part
      bestRank = rank
    }
  }
  return best
}

/**
 * transform_access_values.lua (tilda-geo d2d1b209f) — access values TILDA reads as another value, on
 * every access key: `unknown` / `optional_sidepath` as no tag, `official` as `designated`,
 * `military` & co. as `no`, `residents` & co. as `private`, a list as its most open value.
 */
export function transformAccessValues(tags: OsmTags): void {
  for (const key of ACCESS_KEYS) {
    const value = tags[key]
    if (value === undefined) continue
    tags[key] = value.includes(';') ? mostOpenAccessValue(value) : mapAccessValue(value)
  }
}

/** transform_cycleway_both_postfix.lua — `cycleway=no` (no side tags) → `cycleway:both=no`. */
export function transformCyclewayBothPostfix(tags: OsmTags): void {
  if (
    tags.cycleway === 'no' &&
    tags['cycleway:both'] == null &&
    tags['cycleway:left'] == null &&
    tags['cycleway:right'] == null
  ) {
    tags['cycleway:both'] = 'no'
    tags.cycleway = undefined
  }
}

// `1` and `true` mean `yes`: https://wiki.openstreetmap.org/wiki/Key:oneway
const ONEWAY_YES_ALIASES = new Set(['1', 'true'])
// Roundabouts without `oneway` become `oneway=yes`; `oneway=no` overrides it. `junction=roundabout`
// implies `oneway=yes` (https://wiki.openstreetmap.org/wiki/Tag:junction=roundabout). `junction=circular`
// requires `oneway` to be tagged, as some have two-way traffic
// (https://wiki.openstreetmap.org/wiki/Tag:junction=circular): `yes` is a guess there, as in tilda-geo.
const ONEWAY_JUNCTIONS = new Set(['roundabout', 'circular'])
const ONEWAY_KEYS = (() => {
  const keys = ['oneway', 'oneway:bicycle']
  for (const prefix of ['cycleway', 'sidewalk']) {
    for (const infix of ['', ':left', ':right', ':both']) keys.push(`${prefix}${infix}:oneway`)
  }
  // `construction:*` tags become the main tags later (`transformConstructionPrefix`).
  return [...keys, ...keys.map((key) => `construction:${key}`)]
})()

/**
 * normalize_oneway_tags.lua — so that later steps only compare with `yes`, `-1` and `no`:
 * `1`/`true` become `yes`, and a roundabout without `oneway` gets `oneway=yes`.
 */
export function normalizeOnewayTags(tags: OsmTags): void {
  for (const key of ONEWAY_KEYS) {
    const value = tags[key]
    if (value !== undefined && ONEWAY_YES_ALIASES.has(value)) tags[key] = 'yes'
  }
  if (
    tags.oneway === undefined &&
    tags.junction !== undefined &&
    ONEWAY_JUNCTIONS.has(tags.junction)
  ) {
    tags.oneway = 'yes'
  }
}

/** Apply all pre-transforms in the same order as roads_bikelanes_ways.lua. */
export function prepareTags(tags: OsmTags): void {
  transformLifecycleTags(tags)
  // `construction:cycleway=opposite_lane` & co. are real tags for the steps below (tilda-geo d2d1b209f)
  transformConstructionPrefix(tags)
  transformAccessValues(tags)
  normalizeOnewayTags(tags)
  transformCyclewayOppositeSchema(tags)
  transformCyclewayBothPostfix(tags)
}
