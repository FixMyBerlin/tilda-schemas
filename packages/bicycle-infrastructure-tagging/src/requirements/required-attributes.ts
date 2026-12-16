import {
  CATEGORY_DEFINITIONS,
  DIRECTIONAL_PARKING_INFERENCE_CATEGORIES,
  MAJOR_ROAD_CLASSES,
  MARKING_ALLOWED,
  MINOR_ROAD_CLASSES,
  PARKING_ALLOWED,
  PROTECTIVE_SEPARATION,
  SEPARATION_ALLOWED,
  SURFACE_ALLOWED,
  SURFACE_COLOR_ALLOWED,
  TRAFFIC_MODE_ALLOWED,
  TRUNK_MOTORWAY_CLASSES,
  carriagewaySide,
  writeKeyForSide,
  highwayClass,
} from '@tilda-geo/bicycle-infrastructure'
import type { LineRelation } from '../geometry/line-relation.ts'
import { sideOnewayDefault } from '../oneway.ts'
import { pathRole } from '../path-role.ts'
import type { BikelaneResult, OsmTags, ResultSide } from '../types.ts'
import { contraflowSide } from '../validations/cycleway-oneway.ts'
import type {
  AttributeState,
  RequiredAttribute,
  RequirementOptions,
  RequirementsProfile,
  RuleSet,
} from './types.ts'

/**
 * The attributes a way needs for a bicycle infrastructure dataset, per TILDA category. Keys are
 * written for the own way (`width`) and turned into side keys (`cycleway:right:width`) with
 * `writeKeyForSide`. What belongs to one dataset (which dataset attribute a tag feeds, signs,
 * sources) comes from the `RequirementsProfile`, see `profiles/radnetz-berlin`.
 */

type RuleContext = {
  tags: OsmTags
  result: BikelaneResult | undefined
  side: ResultSide
  prefix: string | null
  /** the target category, or the current one */
  category: string
  /** `category` is a target the mapper chose, not what TILDA reads now */
  isTarget: boolean
  /** keys changed in this editing session (tagged now, compared to the downloaded data) */
  edited: ReadonlySet<string>
  profile: RequirementsProfile
  /** how the line of a way of its own runs next to its road (`RequirementOptions.lineRelation`) */
  lineRelation: LineRelation | undefined
  /** tagged value for an own-way key on this side */
  value: (key: string) => string | undefined
}

type Rule = {
  id: string
  key: string
  /** set by `define` */
  ruleSet?: RuleSet
  options?: readonly string[] | ((ctx: RuleContext) => readonly string[])
  /** only values in `options` are valid (else any value, e.g. numbers); for rules without `tilda` */
  strict?: boolean
  /** other keys that also count as tagged; the value shows all of them (`left=no, right=lane`) */
  alsoKeys?: string[]
  /** other keys TILDA reads for the same value, after `key` (`surface:colour` for `cycleway:surface:colour`); not written */
  readKeys?: string[]
  /**
   * Directional keys `<key>:forward` / `<key>:backward` that replace the plain key together; with
   * only one of them the other direction is still missing
   */
  directions?: boolean
  /** what TILDA reads for this attribute */
  tilda?: (ctx: RuleContext) => string | number | null | undefined
  /** TILDA values that are only a guess, not tagged information */
  guesses?: readonly string[]
  /** the value assumed when the tag is missing, if that default is reliable (state `assumed`) */
  assumed?: (ctx: RuleContext) => string | undefined
  /** values offered for an `assumed` attribute (default: `options` without the default value) */
  assumedOptions?: readonly string[]
  /** what each value means here, as text ids (`RequiredAttribute.optionMeanings`) */
  optionMeanings?: (ctx: RuleContext) => Record<string, string>
  /** id of the text for an `assumed` attribute (default: a generic text) */
  note?: string | ((ctx: RuleContext) => string | undefined)
  /** id of the text that frames when the attribute applies at all, in every state */
  hint?: string
  /** id of the label text, where it is not the label of `id` (`RequiredAttribute.label`) */
  label?: (ctx: RuleContext) => string | undefined
  /**
   * The rule is the source of another key: `source:<key for this side>`, e.g. `source:cycleway:right:width`
   * (Radinfra FAQ decision: `source:` in front, not `cycleway:right:source:width`)
   */
  sourceFor?: string
  /** the tag TILDA derives the value from when the key is missing (state `inherited`, with that tag) */
  derivedFrom?: (ctx: RuleContext) => { tag: string; tilda: string } | undefined
  /** The tag TILDA reads instead of this key when both are there (`oneway:bicycle` wins over `oneway`) */
  overriddenBy?: (ctx: RuleContext) => string | undefined
  /**
   * A key TILDA reads first on the way itself (`oneway:bicycle` before `oneway`): when it is tagged,
   * the row shows and writes that key, and the own key, if tagged too, only as not used
   */
  preferredKey?: string
  /**
   * Write `preferredKey` even when only the own key is tagged; the own key is still read. On a
   * way that pedestrians use too, `oneway` would also apply to them; `oneway:bicycle` says it is
   * about bicycles. TILDA reads both keys the same.
   */
  preferredKeyAlways?: (ctx: RuleContext) => boolean
  when?: (ctx: RuleContext) => boolean
  /**
   * Show the row when one of its keys is tagged, even if `when` does not hold yet: a decision the
   * mapper already made stays visible (the separation towards parking before parking is set)
   */
  showWhenTagged?: boolean
  /** the rule does not apply here (another rule replaces it) */
  unless?: (ctx: RuleContext) => boolean
  optional?: boolean | ((ctx: RuleContext) => boolean)
}

/** Marks the rules of one set, so a profile can say which dataset attribute each one feeds. */
function define(ruleSet: RuleSet, rules: Rule[]): Rule[] {
  return rules.map((rule) => ({ ...rule, ruleSet }))
}

// Values TILDA accepts, from the sanitizers of @tilda-geo/bicycle-infrastructure. Values that are
// a list of two (`kerb;bollard`) or just `yes` are accepted by TILDA but not offered or valid here.
const plainValues = (values: readonly string[]) =>
  values.filter((value) => !value.includes(';') && value !== 'yes')
const SURFACE_OPTIONS = plainValues(SURFACE_ALLOWED)
const SURFACE_COLOUR_OPTIONS = [...SURFACE_COLOR_ALLOWED]
const SEPARATION_OPTIONS = plainValues(SEPARATION_ALLOWED)
/** Protected lane: the protective values first (by use in Berlin, `bollard` first), then the others */
const PROTECTED_SEPARATION_OPTIONS = [
  ...PROTECTIVE_SEPARATION,
  ...SEPARATION_OPTIONS.filter((v) => !(PROTECTIVE_SEPARATION as readonly string[]).includes(v)),
]
/** TILDA has no `no` for marking: it drops the value, which means the same as untagged, so `no` is valid */
const MARKING_OPTIONS = ['no', ...MARKING_ALLOWED]
const TRAFFIC_MODE_OPTIONS = [...TRAFFIC_MODE_ALLOWED]

function trafficSignOptions(ctx: RuleContext): string[] {
  return [...ctx.profile.trafficSignOptions(ctx.category), ...ctx.profile.damageSigns]
}

function isSeparateWayCategory(category: string) {
  return (
    /^(cycleway_|footAndCycleway|footwayBicycleYes)/.test(category) ||
    category === 'needsClarification'
  )
}

/** A cycle track (Radweg) in the sense of ERA 2010: own or next to the road, also with pedestrians */
function isCycleTrack(category: string) {
  return /^(cycleway_|footAndCycleway)/.test(category)
}

function isOnRoadLaneCategory(category: string) {
  return (
    category.startsWith('cyclewayOnHighway_') ||
    category === 'cyclewayOnHighwayBetweenLanes' ||
    category.startsWith('sharedBusLane')
  )
}

function sidepathFromCategory(category: string) {
  if (category.endsWith('_adjoining')) return 'yes'
  if (category.endsWith('_isolated')) return 'no'
  return undefined
}

function field(name: keyof BikelaneResult) {
  return (ctx: RuleContext) => ctx.result?.[name] as string | number | null | undefined
}

/** TILDA has no `no` for marking: it drops the value, which means the same as untagged, so `no` is valid */
function markingField(side: 'left' | 'right') {
  return (ctx: RuleContext) =>
    ctx.result?.[`marking_${side}`] ?? (ctx.value(`marking:${side}`) === 'no' ? 'no' : undefined)
}

/**
 * `traffic_mode:*` from the road's `parking:<side>` (or `parking:both`), like TILDA infers it for
 * bicycle roads and lanes on the road: any parking means `parking`. `parking=no` gives no traffic
 * mode at all, like the LUA processing (the iD fork had `no`).
 */
function trafficModeFromParking(parkingSide: (ctx: RuleContext) => string) {
  return (ctx: RuleContext) => {
    if (
      !DIRECTIONAL_PARKING_INFERENCE_CATEGORIES.has(ctx.category) &&
      !ctx.category.startsWith('bicycleRoad')
    ) {
      return undefined
    }
    const key = [`parking:${parkingSide(ctx)}`, 'parking:both'].find(
      (k) => ctx.tags[k] !== undefined,
    )
    const value = key && ctx.tags[key]
    if (!key || !value || !(PARKING_ALLOWED as readonly string[]).includes(value)) return undefined
    if (value === 'no') return undefined
    return { tag: `${key}=${value}`, tilda: 'parking' }
  }
}

type Side = 'left' | 'right'
/** The side towards the carriageway, and the side away from it (kerb or sidewalk on the road) */
type Role = 'road' | 'far'

const ROAD_SIDES = new WeakMap<RuleContext, Side>()

/**
 * On which side of the lane the carriageway lies, in the left/right of its own tags, as TILDA
 * reads it (`carriageway_side.lua`): left in the riding direction, so `right` e.g. for
 * `cycleway:left` on `oneway=yes` or for a way of its own with `oneway=-1`.
 */
function roadSide(ctx: RuleContext): Side {
  // every rule of the protection and parking sets asks: compute it once per context
  const cached = ROAD_SIDES.get(ctx)
  if (cached) return cached
  const side = laneRoadSide(ctx.tags, ctx.side, ctx.prefix)
  ROAD_SIDES.set(ctx, side)
  return side
}

/**
 * The side of a lane (a road side, or a way of its own) towards the carriageway, in the left/right
 * of the lane's own tags (`cycleway:left:separation:<this>`), as TILDA reads it
 */
export function laneRoadSide(tags: OsmTags, side: ResultSide, prefix: string | null): Side {
  if (side === 'self') return carriagewaySide(tags).roadSide
  const value = (key: string) =>
    lookupKeys(key, side, prefix)
      .map((k) => tags[k])
      .find((v) => v !== undefined)
  const laneTags = {
    _side: side,
    _parent: tags,
    oneway: value('oneway'),
    'oneway:bicycle': value('oneway:bicycle'),
  }
  return carriagewaySide(laneTags as unknown as OsmTags).roadSide
}

function sideOf(role: Role, ctx: RuleContext): Side {
  const road = roadSide(ctx)
  return role === 'road' ? road : road === 'left' ? 'right' : 'left'
}

/**
 * `traffic_mode` on this side is parking: tagged, read by TILDA, or (away from the carriageway)
 * inferred from the road's `parking:<side>`
 */
function parkingOn(role: Role) {
  return (ctx: RuleContext) => {
    const side = sideOf(role, ctx)
    return (
      (ctx.value(`traffic_mode:${side}`) ??
        (role === 'far' ? trafficModeFromParking((c) => c.side)(ctx)?.tilda : undefined) ??
        ctx.result?.[`traffic_mode_${side}`]) === 'parking'
    )
  }
}

/**
 * Rules for both carriageway sides: `rules(road, far)` gives the rules for a lane whose carriageway
 * is on `road`; only the variant that matches the lane applies. Row ids name the tagged side
 * (`separation_left` is `separation:left`), so the right row of a lane with the carriageway on its
 * right asks what protects it.
 */
function forRoadSide(rules: (road: Side, far: Side) => Rule[]): Rule[] {
  return (['left', 'right'] as const).flatMap((road) =>
    rules(road, road === 'left' ? 'right' : 'left').map((rule): Rule => ({
      ...rule,
      unless: (ctx) => roadSide(ctx) !== road || (rule.unless?.(ctx) ?? false),
    })),
  )
}

/** Categories whose oneway default TILDA rates as reliable (lanes run with the traffic, bicycle roads are two-way) */
const RELIABLE_ONEWAY_DEFAULT = new Set(
  CATEGORY_DEFINITIONS.filter(
    (category) =>
      category.implicitOneWayConfidence === 'high' ||
      category.implicitOneWayConfidence === 'medium',
  ).map((category) => category.id),
)

/** TILDA takes the direction from `oneway:bicycle` when it is tagged (`derive_oneway.lua`) */
function onewayBicycleTag(ctx: RuleContext) {
  const value = ctx.side === 'self' ? ctx.tags['oneway:bicycle'] : undefined
  return value === undefined ? undefined : `oneway:bicycle=${value}`
}

/**
 * The oneway default, as a tag value, where it is reliable: on a road side the direction of its
 * traffic (never ask for `cycleway:<side>:oneway`; see `sideOnewayDefault`), else TILDA's default
 * for the category. Not on a road side that TILDA reads as both ways (`assumed_no`): a track with
 * no cycling infrastructure on the other side of the road (tilda-geo PR 424), or a service road.
 * That guess has low confidence, so the mapper confirms or tags the direction.
 */
function assumedOneway(ctx: RuleContext) {
  if (ctx.side !== 'self') {
    if (!ctx.isTarget && ctx.result?.oneway === 'assumed_no') return undefined
    return sideOnewayDefault(ctx.tags, ctx.side)
  }
  if (!RELIABLE_ONEWAY_DEFAULT.has(ctx.category)) return undefined
  const category = CATEGORY_DEFINITIONS.find((c) => c.id === ctx.category)
  return category?.implicitOneWay ? 'yes' : 'no'
}

/**
 * The direction values a mapper can pick, with what they mean here.
 * - A way of its own: `yes` (with the line) and `no`. `-1` is never offered: a way ridden against
 *   its line is reversed instead. A tagged `-1` still counts. With `options.lineRelation` the meaning
 *   of `yes` says whether the line runs with or against the traffic on the road side next to it.
 * - A road side: the side's default (with its traffic, `sideOnewayDefault`) and `no` (first where TILDA
 *   reads the side as both ways), plus the one
 *   other direction that is real information: `yes` on the left of a two-way road (a left lane
 *   ridden in the line's direction), and the contraflow lane of a one-way road open to bicycles
 *   (`contraflowSide`).
 */
function onewayMeanings(ctx: RuleContext): Record<string, string> {
  if (ctx.side === 'self') {
    // with the geometry, say how the line runs next to the road (`lineRelationToRoad`)
    const yes = ctx.lineRelation === undefined ? 'with_line' : `with_line_${ctx.lineRelation.line}`
    return { yes, no: 'both', '-1': 'against_line' }
  }
  const fallback = sideOnewayDefault(ctx.tags, ctx.side)
  // TILDA reads the side as both ways (`assumed_no`, see `assumedOneway`): that value comes first
  const twoWay = !ctx.isTarget && ctx.result?.oneway === 'assumed_no'
  const meanings: Record<string, string> = twoWay
    ? { no: 'both', [fallback]: 'with_traffic' }
    : { [fallback]: 'with_traffic', no: 'both' }
  const contraflow = contraflowSide(ctx.tags)
  if (contraflow?.side === ctx.side) meanings[contraflow.value] = 'contraflow'
  else if (ctx.side === 'left' && fallback === '-1') meanings.yes = 'left_with_line'
  return meanings
}

function onewayOptions(ctx: RuleContext): string[] {
  if (ctx.side === 'self') return ['yes', 'no']
  return Object.keys(onewayMeanings(ctx))
}

/** The width was tagged in this session: then say where the value comes from (not for existing widths) */
function widthEdited(key: string) {
  return (ctx: RuleContext) =>
    lookupKeys(key, ctx.side, ctx.prefix).some(
      (k) => ctx.tags[k] !== undefined && ctx.edited.has(k),
    )
}

const sourceWidthOptions = (ctx: RuleContext) => ctx.profile.widthSourceOptions

const SOURCE_WIDTH: Rule = {
  id: 'source_width',
  key: 'source:width',
  sourceFor: 'width',
  options: sourceWidthOptions,
  when: widthEdited('width'),
}

/** The footway of a cycleway mapped as two lines is tagged on its left (and not on its right) */
function footwayOnTheLeft(ctx: RuleContext) {
  return (
    ctx.side === 'self' &&
    ctx.tags['traffic_mode:left'] === 'foot' &&
    ctx.tags['traffic_mode:right'] !== 'foot'
  )
}

/**
 * The way carries both modes on one line, and the parts are separate (`segregated=yes`). How to map
 * such a way is no matter of the profile: every profile asks for the width and colour of the cycleway
 * part, which TILDA reads first (`cycleway:width` before `width`, `cycleway:surface:colour`).
 */
function isSegregatedWay(ctx: RuleContext) {
  if (ctx.side !== 'self') return false
  const role = pathRole(ctx.tags, { category: ctx.category })
  return role.style === 'oneLine' && role.segregated === true
}

/**
 * A cycleway line of two lines (the footway is a line of its own): `width` is its width. It has no
 * `segregated` and no part widths.
 */
function isCyclewayPartAlone(ctx: RuleContext) {
  if (ctx.side !== 'self') return false
  const role = pathRole(ctx.tags, { category: ctx.category })
  return role.style === 'twoLines' && role.part === 'bike'
}

/**
 * Footway and cycleway as separate parts of one way: we only measure the cycleway part. An
 * existing `width` is usually the whole way, so `cycleway:width` is asked for in any case, and
 * `width` is not.
 */
const SEGREGATED_WIDTH: Rule[] = [
  { id: 'cycleway_width', key: 'cycleway:width', options: [] },
  {
    id: 'source_cycleway_width',
    key: 'source:cycleway:width',
    sourceFor: 'cycleway:width',
    options: sourceWidthOptions,
    when: widthEdited('cycleway:width'),
  },
]

const COMMON = define('common', [
  {
    id: 'traffic_sign',
    key: 'traffic_sign',
    directions: true,
    options: trafficSignOptions,
    tilda: field('traffic_sign'),
  },
  {
    id: 'width',
    key: 'width',
    options: [],
    tilda: field('width'),
    // shared bus lanes: the lane width is only a side benefit (Radinfra FAQ)
    optional: (ctx) => ctx.category.startsWith('sharedBusLane'),
    unless: isSegregatedWay,
  },
  { ...SOURCE_WIDTH, unless: isSegregatedWay },
  { id: 'surface', key: 'surface', options: SURFACE_OPTIONS, tilda: field('surface') },
  {
    id: 'sett_length',
    key: 'sett:length',
    options: (ctx) => ctx.profile.settLengthOptions,
    when: (ctx) => ctx.value('surface') === 'sett',
  },
  {
    id: 'surface_colour',
    key: 'surface:colour',
    options: SURFACE_COLOUR_OPTIONS,
    strict: true,
    tilda: field('surface_color'),
    optional: true,
    assumed: () => 'no',
    note: 'surface_colour',
    unless: isSegregatedWay,
  },
  // footway and cycleway apart: only the cycleway part matters, so ask for `cycleway:surface:colour`
  // (`surface:colour` would be the colour of the footway part or of the whole way)
  {
    id: 'surface_colour',
    key: 'cycleway:surface:colour',
    options: SURFACE_COLOUR_OPTIONS,
    strict: true,
    tilda: field('surface_color'),
    optional: true,
    assumed: () => 'no',
    note: 'surface_colour',
    when: isSegregatedWay,
  },
  {
    id: 'oneway',
    key: 'oneway',
    options: onewayOptions,
    optionMeanings: onewayMeanings,
    tilda: field('oneway'),
    guesses: ['assumed_no', 'implicit_yes'],
    // lanes on the road run with the traffic, bicycle roads are two-way: TILDA's default is reliable there
    assumed: assumedOneway,
    // TILDA reads `oneway:bicycle` first (`derive_oneway.lua`): show that tag, `oneway` next to it is not used
    preferredKey: 'oneway:bicycle',
    preferredKeyAlways: (ctx) => onewayKey(ctx.tags) === 'oneway:bicycle',
    note: (ctx) => (ctx.side !== 'self' ? 'oneway_side' : undefined),
    // ERA 2010 says one-way or two-way only for cycle tracks (Radwege), shared foot and cycle paths
    // included; lanes, bicycle roads and footways open to bicycles keep the plain label
    label: (ctx) => (isCycleTrack(ctx.category) ? 'oneway_cycle_track' : undefined),
  },
])

const SEPARATE_WAY = define('separateWay', [
  ...SEGREGATED_WIDTH.map((rule) => ({
    ...rule,
    when: (ctx: RuleContext) => isSegregatedWay(ctx) && (rule.when?.(ctx) ?? true),
  })),
  {
    id: 'is_sidepath',
    key: 'is_sidepath',
    options: ['yes', 'no'],
    strict: true,
    // TILDA derives it from `footway=sidewalk` and similar; a chosen target category is no source
    tilda: (ctx) => (ctx.isTarget ? undefined : sidepathFromCategory(ctx.category)),
    when: (ctx) => ctx.side === 'self' && isSeparateWayCategory(ctx.category),
  },
  // a cycleway without foot access is the cycleway part alone: `segregated` is about one way for both modes
  {
    id: 'segregated',
    key: 'segregated',
    options: ['yes', 'no'],
    strict: true,
    when: (ctx) => ctx.category.startsWith('footAndCycleway') && !isCyclewayPartAlone(ctx),
  },
  // the cycleway part of a segregated foot and cycle path mapped as two lines: the footway is the
  // other line, usually right of it (TILDA reads `traffic_mode:right|left=foot` as "Getrennter Geh-
  // und Radweg"); the row is about the left side when the footway is tagged there
  {
    id: 'traffic_mode_foot',
    key: 'traffic_mode:right',
    options: ['foot'],
    strict: true,
    optional: true,
    hint: 'traffic_mode_foot',
    when: (ctx) => ctx.category.startsWith('footAndCyclewaySegregated') && isCyclewayPartAlone(ctx),
    unless: footwayOnTheLeft,
  },
  {
    id: 'traffic_mode_foot',
    key: 'traffic_mode:left',
    options: ['foot'],
    strict: true,
    optional: true,
    hint: 'traffic_mode_foot',
    when: (ctx) =>
      ctx.category.startsWith('footAndCyclewaySegregated') &&
      isCyclewayPartAlone(ctx) &&
      footwayOnTheLeft(ctx),
  },
])

/**
 * The line towards the carriageway that the law sets for the kind of lane: a solid line for a
 * Radfahrstreifen (`lane=exclusive`), a dashed one for a Schutzstreifen (`lane=advisory`). The
 * other one is the error `lane_marking_mismatch`.
 */
export const LANE_MARKING_DEFAULT: Readonly<Record<string, string>> = {
  exclusive: 'solid_line',
  advisory: 'dashed_line',
}

/** `cyclewayOnHighway_exclusive` → `exclusive`; nothing for `_advisoryOrExclusive` */
function laneKind(ctx: RuleContext) {
  return ctx.category.match(/^cyclewayOnHighway_(advisory|exclusive)$/)?.[1]
}

const LANE = define('lane', [
  // TILDA has `_advisory` / `_exclusive` only from this tag, so the category is no source for it
  {
    id: 'lane',
    key: 'lane',
    options: ['advisory', 'exclusive'],
    strict: true,
    // a lane as a line of its own: both keys count, TILDA reads `cycleway:lane` first
    preferredKey: 'cycleway:lane',
    preferredKeyAlways: () => true,
    when: (ctx) => ctx.category.startsWith('cyclewayOnHighway_'),
  },
  // the line the law sets is the default: shown, not missing, the mapper only tags what differs
  ...forRoadSide((road) => [
    {
      id: `marking_${road}`,
      key: `marking:${road}`,
      options: [...MARKING_ALLOWED],
      tilda: markingField(road),
      assumed: (ctx) => {
        const kind = laneKind(ctx)
        return kind ? LANE_MARKING_DEFAULT[kind] : undefined
      },
      note: 'lane_marking',
      when: (ctx) => laneKind(ctx) !== undefined,
      showWhenTagged: true,
    },
  ]),
])

/**
 * Parking next to the lane, away from the carriageway: the buffer to it; TILDA infers parking from
 * `parking:<side>`. The lines are set by law, so no marking; no buffer is left untagged (Radinfra
 * FAQ), so a missing one is `no`. Usually that is the right side, the left one where the
 * carriageway is on the right of the lane (`roadSide`).
 */
const NEXT_TO_PARKING = define(
  'nextToParking',
  forRoadSide((_road, far) => [
    // without parking TILDA has no traffic mode; so only needed where parking is not tagged on the road
    {
      id: `traffic_mode_${far}`,
      key: `traffic_mode:${far}`,
      options: TRAFFIC_MODE_OPTIONS,
      strict: true,
      tilda: field(`traffic_mode_${far}`),
      optional: true,
      // TILDA reads the road's parking on the lane's side
      derivedFrom: trafficModeFromParking((ctx) => ctx.side),
      assumed: () => 'no',
      // checked on site: only parked cars are worth a tag, anything else stays untagged
      assumedOptions: ['parking'],
      note: 'traffic_mode_parking',
    },
    {
      id: `buffer_${far}`,
      key: `buffer:${far}`,
      options: (ctx) => ctx.profile.bufferOptions,
      tilda: field(`buffer_${far}`),
      when: parkingOn('far'),
      showWhenTagged: true,
      assumed: () => 'no',
    },
  ]),
)

/** `separation:<side>` protects the lane (`bollard`, `flex_post`, ...), as `cyclewayOnHighwayProtected` reads it */
function protectiveSeparation(side: Side) {
  return (ctx: RuleContext) => {
    const value = ctx.value(`separation:${side}`)
    return value !== undefined && (PROTECTIVE_SEPARATION as readonly string[]).includes(value)
  }
}

/**
 * Protected lane. The first question is what protects it towards the carriageway, as
 * `cyclewayOnHighwayProtected` in `bikelane_categories.lua` reads it: a barrier
 * (`separation:left=bollard`, `flex_post`, ...) or parked cars (`traffic_mode:left=parking`). The
 * traffic mode is asked only without a barrier; the separation is optional once parked cars
 * protect, so with neither both are missing. In Berlin (2026-11) 174 protected lanes have a
 * barrier, 63 parking and 29 both. The marking towards the carriageway is always asked, without
 * `no`. The traffic mode away from the carriageway does not matter for the category: it shows only
 * when tagged (TILDA reads parking there from `parking:*`); the delimitation and the buffers on
 * that side follow parking. Rows that wait for
 * parking show up anyway once their key is tagged (`showWhenTagged`). Left and right follow the
 * riding direction (`roadSide`): the carriageway is usually left, right e.g. on the left of a
 * one-way road.
 */
function delimitation(road: Side, far: Side): Rule[] {
  const hint = road === 'left' ? 'protection' : 'protection_road_right'
  return [
    {
      id: `separation_${road}`,
      key: `separation:${road}`,
      options: PROTECTED_SEPARATION_OPTIONS,
      strict: true,
      tilda: field(`separation_${road}`),
      optional: parkingOn('road'),
      hint,
    },
    // parked cars protect the lane only where no barrier does: with a barrier the row is not asked
    {
      id: `traffic_mode_${road}`,
      key: `traffic_mode:${road}`,
      options: TRAFFIC_MODE_OPTIONS,
      strict: true,
      tilda: field(`traffic_mode_${road}`),
      when: (ctx) => !protectiveSeparation(road)(ctx),
      showWhenTagged: true,
      optional: protectiveSeparation(road),
      hint,
    },
    // a protected lane always has a line towards the carriageway: no `no` (a tagged `no` is the
    // validation `protected_lane_without_marking`)
    {
      id: `marking_${road}`,
      key: `marking:${road}`,
      options: [...MARKING_ALLOWED],
      tilda: markingField(road),
    },
    // the buffer exists only towards parking
    {
      id: `buffer_${road}`,
      key: `buffer:${road}`,
      options: (ctx: RuleContext) => ctx.profile.bufferOptions,
      tilda: field(`buffer_${road}`),
      when: parkingOn('road'),
      showWhenTagged: true,
    },
    // what is on the other side does not make a protected lane: only shown when tagged
    {
      id: `traffic_mode_${far}`,
      key: `traffic_mode:${far}`,
      options: TRAFFIC_MODE_OPTIONS,
      strict: true,
      tilda: field(`traffic_mode_${far}`),
      optional: true,
      when: () => false,
      showWhenTagged: true,
      derivedFrom: trafficModeFromParking((ctx) => ctx.side),
    },
    ...(
      [
        {
          id: `separation_${far}`,
          key: `separation:${far}`,
          options: SEPARATION_OPTIONS,
          strict: true,
          tilda: field(`separation_${far}`),
        },
        {
          id: `marking_${far}`,
          key: `marking:${far}`,
          options: MARKING_OPTIONS,
          strict: true,
          tilda: markingField(far),
        },
        {
          id: `buffer_${far}`,
          key: `buffer:${far}`,
          options: (ctx: RuleContext) => ctx.profile.bufferOptions,
          tilda: field(`buffer_${far}`),
        },
      ] as Rule[]
    ).map((rule): Rule => ({ ...rule, when: parkingOn('far'), showWhenTagged: true })),
  ]
}

const PROTECTION = define('protection', forRoadSide(delimitation))

// TILDA reads both as one-way without `oneway` (normalize_oneway_tags.lua). The wiki differs:
// `junction=roundabout` implies `oneway=yes`, `junction=circular` requires `oneway` to be tagged.
// https://wiki.openstreetmap.org/wiki/Tag:junction=roundabout
// https://wiki.openstreetmap.org/wiki/Tag:junction=circular
const ONEWAY_JUNCTIONS = new Set(['roundabout', 'circular'])

function onewayJunction(ctx: RuleContext) {
  return ctx.tags.junction !== undefined && ONEWAY_JUNCTIONS.has(ctx.tags.junction)
}

/**
 * One-way roads: only `oneway:bicycle=no` says something; without the tag bicycles follow the one-way.
 * Not on roundabouts: bicycles ride with the roundabout there, so it shows only when it is tagged.
 */
const ONEWAY_BICYCLE: Rule = {
  id: 'oneway_bicycle',
  key: 'oneway:bicycle',
  options: ['no', 'yes'],
  strict: true,
  assumed: () => 'yes',
  note: 'oneway_bicycle',
  when: (ctx) => ctx.value('oneway') === 'yes' && !onewayJunction(ctx),
  showWhenTagged: true,
}

/** Bicycle roads: the white marking on both sides; with a line, the buffer to it (Radinfra FAQ) */
function lineMarking(side: 'left' | 'right') {
  return (ctx: RuleContext) =>
    ['solid_line', 'dashed_line', 'double_solid_line'].includes(ctx.value(`marking:${side}`) ?? '')
}

const BICYCLE_ROAD = define('bicycleRoad', [
  ONEWAY_BICYCLE,
  // the width inside the marking, without the buffer. Only where there is a marking, so optional.
  { id: 'width_effective', key: 'width:effective', options: [], optional: true },
  ...(['left', 'right'] as const).flatMap(
    (side) =>
      [
        {
          id: `traffic_mode_${side}`,
          key: `traffic_mode:${side}`,
          options: TRAFFIC_MODE_OPTIONS,
          strict: true,
          tilda: field(`traffic_mode_${side}`),
          optional: true,
          derivedFrom: trafficModeFromParking(() => side),
          assumed: () => 'no',
        },
        {
          id: `marking_${side}`,
          key: `marking:${side}`,
          options: MARKING_OPTIONS,
          strict: true,
          tilda: markingField(side),
        },
        {
          id: `buffer_${side}`,
          key: `buffer:${side}`,
          options: (ctx: RuleContext) => ctx.profile.bufferOptions,
          tilda: field(`buffer_${side}`),
          when: lineMarking(side),
          showWhenTagged: true,
        },
      ] as Rule[],
  ),
])

function rulesForCategory(category: string): Rule[] {
  if (category === 'cyclewayOnHighwayProtected') return [...COMMON, ...PROTECTION]
  if (isOnRoadLaneCategory(category)) return [...COMMON, ...LANE, ...NEXT_TO_PARKING]
  if (category.startsWith('bicycleRoad')) return [...COMMON, ...BICYCLE_ROAD]
  return [...COMMON, ...SEPARATE_WAY]
}

/**
 * Keys that TILDA reads for an own-way key on one side, most specific first:
 * `separation:left` → `separation:both` → `separation` (left only), and on a road side
 * `cycleway:right:<key>` → `cycleway:both:<key>` → `cycleway:<key>`.
 */
export function lookupKeys(key: string, side: ResultSide, prefix: string | null): string[] {
  const sided = key.match(/^(.*):(left|right)$/)
  const ownKeys = sided
    ? [key, `${sided[1]}:both`, ...(sided[2] === 'left' ? [sided[1]!] : [])]
    : [key]
  if (side === 'self' || !prefix) return ownKeys
  return ownKeys.flatMap((ownKey) => [
    `${prefix}:${side}:${ownKey}`,
    `${prefix}:both:${ownKey}`,
    `${prefix}:${ownKey}`,
  ])
}

function displayValue(value: unknown) {
  return value === null || value === undefined ? undefined : String(value)
}

/** `key=value` of all tagged keys, without their common prefix */
function summary(ctx: RuleContext, keys: string[]) {
  const tagged = keys.filter((key) => ctx.value(key) !== undefined)
  if (!tagged.length) return undefined
  if (tagged.length === 1) return ctx.value(tagged[0]!)
  return tagged.map((key) => `${key.split(':').pop()}=${ctx.value(key)}`).join(', ')
}

/**
 * The key TILDA reads first is tagged (and has no row of its own): the row is about that key,
 * the own key, if tagged too, is not used
 */
function withPreferredKey(
  rule: Rule,
  active: Rule[],
  ctx: RuleContext,
): { rule: Rule; unused?: string } {
  const preferred = rule.preferredKey
  if (
    !preferred ||
    ctx.side !== 'self' ||
    (ctx.tags[preferred] === undefined && !rule.preferredKeyAlways?.(ctx)) ||
    active.some((other) => other.key === preferred)
  ) {
    return { rule }
  }
  const own = ctx.tags[rule.key]
  if (ctx.tags[preferred] === undefined) {
    // only the own key is tagged: TILDA reads it, the row writes the preferred key
    return { rule: { ...rule, key: preferred, readKeys: [rule.key], alsoKeys: undefined } }
  }
  return {
    rule: { ...rule, key: preferred, readKeys: undefined, alsoKeys: undefined },
    unused: own !== undefined ? `${rule.key}=${own}` : undefined,
  }
}

function evaluate(rules: Rule[], ctx: RuleContext): RequiredAttribute[] {
  const active = rules
    .filter((rule) => !ctx.profile.skipAttributes?.includes(rule.id))
    .filter(
      (rule) =>
        (!rule.when ||
          rule.when(ctx) ||
          (rule.showWhenTagged &&
            lookupKeys(rule.key, ctx.side, ctx.prefix).some((k) => ctx.tags[k] !== undefined))) &&
        !rule.unless?.(ctx),
    )
  return active.map((original) => {
    const { rule, unused } = withPreferredKey(original, active, ctx)
    const ownKeys = [rule.key, ...(rule.alsoKeys ?? [])]
    const keysFor = (key: string) =>
      rule.sourceFor
        ? lookupKeys(rule.sourceFor, ctx.side, ctx.prefix).map((k) => `source:${k}`)
        : [key, ...(key === rule.key ? (rule.readKeys ?? []) : [])].flatMap((k) =>
            lookupKeys(k, ctx.side, ctx.prefix),
          )
    const plain = rule.alsoKeys
      ? summary(ctx, [rule.key, ...rule.alsoKeys])
      : keysFor(rule.key)
          .map((k) => ctx.tags[k])
          .find((v) => v !== undefined)
    const directionKeys =
      rule.directions && plain === undefined
        ? ['forward', 'backward'].map((d) => `${rule.key}:${d}`)
        : []
    const directional = directionKeys.map((key) =>
      keysFor(key).find((k) => ctx.tags[k] !== undefined),
    )
    const oneDirection = directional.filter(Boolean).length === 1
    const value =
      plain ??
      (directional.every(Boolean) && directionKeys.length
        ? directional
            .map((k, i) => `${directionKeys[i]!.split(':').pop()}=${ctx.tags[k!]}`)
            .join(', ')
        : undefined)
    const lookup = [...new Set([...ownKeys, ...directionKeys].flatMap(keysFor))]
    const tagged = [...ownKeys, ...directionKeys]
      .map((key) => keysFor(key).find((k) => ctx.tags[k] !== undefined))
      .filter((key, i, keys): key is string => !!key && keys.indexOf(key) === i)
      .map((key) => ({ key, value: ctx.tags[key]! }))
    const derived = value === undefined ? rule.derivedFrom?.(ctx) : undefined
    const assumed = value === undefined && !derived ? rule.assumed?.(ctx) : undefined
    const tilda = oneDirection
      ? undefined
      : (derived?.tilda ?? assumed ?? displayValue(rule.tilda?.(ctx)))
    const allOptions = [
      ...(typeof rule.options === 'function' ? rule.options(ctx) : (rule.options ?? [])),
    ]
    // a default: offer only the values that say something else
    const options =
      assumed === undefined
        ? allOptions
        : [...(rule.assumedOptions ?? allOptions.filter((option) => option !== assumed))]
    const optional = typeof rule.optional === 'function' ? rule.optional(ctx) : !!rule.optional

    let state: AttributeState
    if (value !== undefined) {
      // TILDA does not read the directional keys, so a missing TILDA value says nothing about them
      const dropped = rule.tilda !== undefined && tilda === undefined && plain !== undefined
      const invalid = rule.tilda === undefined && rule.strict && !allOptions.includes(value)
      state = dropped || invalid ? 'ignored' : 'ok'
    } else if (derived) {
      state = 'inherited'
    } else if (assumed !== undefined) {
      state = 'assumed'
    } else if (tilda !== undefined) {
      state = rule.guesses?.includes(tilda) ? 'guess' : 'inherited'
    } else {
      state = 'missing'
    }

    const key = rule.sourceFor
      ? `source:${writeKeyForSide(rule.sourceFor, ctx.side, ctx.prefix)}`
      : writeKeyForSide(rule.key, ctx.side, ctx.prefix)
    const ruleSet = rule.ruleSet!

    return {
      id: rule.id,
      ruleSet,
      key,
      value,
      tagged,
      lookup,
      tilda,
      source:
        derived?.tag ??
        (value !== undefined && tilda !== undefined && tilda !== value
          ? rule.overriddenBy?.(ctx)
          : undefined),
      unused,
      state,
      options,
      default: state === 'assumed' ? `${key}=${assumed}` : undefined,
      note:
        state === 'assumed'
          ? typeof rule.note === 'function'
            ? rule.note(ctx)
            : rule.note
          : undefined,
      ...(rule.optionMeanings ? { optionMeanings: rule.optionMeanings(ctx) } : {}),
      optional,
      hint: rule.hint,
      ...(rule.label?.(ctx) ? { label: rule.label(ctx) } : {}),
      feeds: [...(ctx.profile.feeds[`${ruleSet}:${rule.id}`] ?? [])],
    }
  })
}

function contextFor(
  tags: OsmTags,
  result: BikelaneResult | undefined,
  side: ResultSide,
  prefix: string | null,
  category: string,
  isTarget: boolean,
  options: RequirementOptions,
): RuleContext {
  return {
    tags,
    result,
    side,
    prefix,
    category,
    isTarget,
    edited: options.edited ?? new Set(),
    profile: options.profile,
    lineRelation: options.lineRelation,
    value: (key) =>
      lookupKeys(key, side, prefix)
        .map((k) => tags[k])
        .find((v) => v !== undefined),
  }
}

/** Categories that have no attributes: no infrastructure, and the ones the profile skips. */
function hasNoRequirements(category: string, profile: RequirementsProfile) {
  const definition = CATEGORY_DEFINITIONS.find((c) => c.id === category)
  return definition?.infrastructureExists === false || profile.skipCategories.includes(category)
}

/**
 * Required attributes for one TILDA result (one side of the way). With a `targetCategory`, the
 * list is for that category (the mapper is changing the way to it).
 */
export function requiredAttributes(
  result: BikelaneResult,
  tags: OsmTags,
  options: RequirementOptions,
): RequiredAttribute[] {
  const { targetCategory, profile } = options
  const category = targetCategory ?? result.category
  if (!targetCategory && !result._infrastructureExists) return []
  if (hasNoRequirements(category, profile)) return []

  const ctx = contextFor(
    tags,
    result,
    result._side,
    result._prefix,
    category,
    category !== result.category,
    options,
  )
  return evaluate(rulesForCategory(category), ctx)
}

const ROAD_CLASSES = new Set<string>([
  ...TRUNK_MOTORWAY_CLASSES,
  ...MAJOR_ROAD_CLASSES,
  ...MINOR_ROAD_CLASSES,
])
ROAD_CLASSES.delete('pedestrian')

/**
 * The key for the bicycle direction of a way of its own: `oneway:bicycle` on a way that
 * pedestrians use too (footway, path, cycleway with `foot=yes|designated` or `segregated=yes`),
 * where `oneway` would also apply to them; `oneway` on a cycleway without foot traffic (as
 * StreetComplete's cycleway direction quest does). TILDA reads both keys the same.
 */
export function onewayKey(tags: OsmTags): 'oneway' | 'oneway:bicycle' {
  const highway = highwayClass(tags)
  if (highway === 'footway' || highway === 'path') return 'oneway:bicycle'
  if (
    highway === 'cycleway' &&
    (tags.foot === 'yes' || tags.foot === 'designated' || tags.segregated === 'yes')
  )
    return 'oneway:bicycle'
  return 'oneway'
}

export function isRoad(tags: OsmTags) {
  return ROAD_CLASSES.has(highwayClass(tags) ?? '')
}

const ROAD = define('road', [
  // a road without `oneway` is two-way (infraVelo drops `oneway=no` anyway); a roundabout is
  // one-way without a tag; on a circular junction TILDA guesses one-way, but the tag is asked for
  {
    id: 'oneway',
    key: 'oneway',
    options: ['yes', 'no', '-1'],
    derivedFrom: (ctx) =>
      ctx.tags.junction === 'roundabout' ? { tag: 'junction=roundabout', tilda: 'yes' } : undefined,
    assumed: (ctx) => (onewayJunction(ctx) ? undefined : 'no'),
    note: 'oneway_road',
    label: () => 'road_oneway',
    tilda: (ctx) => ctx.value('oneway') ?? (ctx.tags.junction === 'circular' ? 'yes' : undefined),
    guesses: ['yes'],
    overriddenBy: onewayBicycleTag,
  },
  ONEWAY_BICYCLE,
  {
    id: 'dual_carriageway',
    key: 'dual_carriageway',
    options: ['yes', 'no'],
    strict: true,
    optional: true,
    assumed: () => 'no',
    note: 'dual_carriageway',
    when: (ctx) => ctx.value('oneway') === 'yes',
  },
  // no width: a road in mixed traffic has no `breite` in the dataset
  { id: 'surface', key: 'surface', options: SURFACE_OPTIONS },
  {
    id: 'sett_length',
    key: 'sett:length',
    options: (ctx) => ctx.profile.settLengthOptions,
    when: (ctx) => ctx.value('surface') === 'sett',
  },
  {
    id: 'cycleway',
    key: 'cycleway:both',
    options: ['no', 'separate', 'lane', 'track'],
    // any of `cycleway`, `cycleway:both`, `cycleway:left`, `cycleway:right` says what is on the sides
    alsoKeys: ['cycleway', 'cycleway:left', 'cycleway:right'],
  },
])

/**
 * The ids of all attributes `requiredAttributes` and `roadAttributes` can return (sorted), for
 * apps that label them.
 */
export const ATTRIBUTE_IDS: readonly string[] = [
  ...new Set(
    [COMMON, SEPARATE_WAY, LANE, NEXT_TO_PARKING, PROTECTION, BICYCLE_ROAD, ROAD].flatMap((rules) =>
      rules.map((rule) => rule.id),
    ),
  ),
].sort()

/**
 * Attributes for the road itself (TILDA `roads` export, mixed traffic). Only for roads; bicycle
 * roads get their list from their bike infrastructure result.
 */
export function roadAttributes(
  tags: OsmTags,
  options: Omit<RequirementOptions, 'targetCategory'>,
): RequiredAttribute[] {
  if (!isRoad(tags)) return []
  return evaluate(ROAD, contextFor(tags, undefined, 'self', null, 'road', false, options))
}
