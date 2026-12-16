import { processBikelanes } from '@tilda-geo/bicycle-infrastructure'
import {
  LANE_MARKING_DEFAULT,
  laneRoadSide,
  lookupKeys,
} from '../requirements/required-attributes.ts'
import type { BikelaneResult, OsmTags } from '../types.ts'
import { removeTagsFix, setTagFix } from './fix.ts'
import type { Rule, RuleHit, RuleScope } from './types.ts'

/**
 * Rules on the delimitation of lanes on the road: the line towards the carriageway, and traffic
 * modes that TILDA reads from the road anyway.
 */

/** The tagged key of a lane's own key (`marking:left`), most specific first, and its value */
function taggedKey(tags: OsmTags, row: BikelaneResult, key: string) {
  const found = lookupKeys(key, row._side, row._prefix).find((k) => tags[k] !== undefined)
  return found === undefined ? undefined : { key: found, value: tags[found]! }
}

const scopeOf = (row: BikelaneResult): RuleScope => row._side

/**
 * A protected cycle lane without a line towards the carriageway (`marking:<road side>=no`). A
 * protected lane has a barrier or parked cars and nearly always a white line as well; `no` is
 * mostly a mix-up with the separation.
 */
const protectedLaneWithoutMarking: Rule = {
  id: 'protected_lane_without_marking',
  severity: 'warning',
  source: 'radnetz',
  appliesTo: ['self', 'left', 'right'],
  keys: ['marking:left', 'marking:right'],
  message: { code: 'protected_lane_without_marking' },
  check({ tags, bikelanes }) {
    return bikelanes()
      .filter((row) => row.category === 'cyclewayOnHighwayProtected')
      .flatMap((row): RuleHit[] => {
        const road = laneRoadSide(tags, row._side, row._prefix)
        const marking = taggedKey(tags, row, `marking:${road}`)
        if (marking?.value !== 'no') return []
        return [
          {
            scope: scopeOf(row),
            keys: [marking.key],
            message: { params: { key: marking.key } },
            fixes: [removeTagsFix([marking.key])],
          },
        ]
      })
  },
}

/**
 * A protected cycle lane with `traffic_mode:<far side>=foot`. A protected lane lies on the
 * carriageway; on the far side is the kerb and then the footway, which needs no tag. TILDA reads a
 * separate way with foot traffic right next to it (no separation there) as the cycle half of a
 * segregated foot and cycle path, so the tag is at best redundant and on separate ways misleading.
 */
const protectedLaneFootNextToIt: Rule = {
  id: 'protected_lane_foot_next_to_it',
  severity: 'warning',
  source: 'radnetz',
  appliesTo: ['self', 'left', 'right'],
  keys: ['traffic_mode:left', 'traffic_mode:right'],
  message: { code: 'protected_lane_foot_next_to_it' },
  check({ tags, bikelanes }) {
    return bikelanes()
      .filter((row) => row.category === 'cyclewayOnHighwayProtected')
      .flatMap((row): RuleHit[] => {
        const far = laneRoadSide(tags, row._side, row._prefix) === 'left' ? 'right' : 'left'
        const mode = taggedKey(tags, row, `traffic_mode:${far}`)
        if (mode?.value !== 'foot') return []
        return [
          {
            scope: scopeOf(row),
            keys: [mode.key],
            message: { params: { key: mode.key } },
            fixes: [removeTagsFix([mode.key])],
          },
        ]
      })
  },
}

const LINE_OF = { solid_line: 'solid', double_solid_line: 'solid', dashed_line: 'dashed' } as const

/**
 * A Radfahrstreifen (`lane=exclusive`) with a dashed line towards the carriageway, or a
 * Schutzstreifen (`lane=advisory`) with a solid one: the law sets the line by the kind of lane, so
 * one of the two tags is wrong. Only the side towards the carriageway: a dashed line towards
 * parking is normal on both.
 */
const laneMarkingMismatch: Rule = {
  id: 'lane_marking_mismatch',
  severity: 'error',
  source: 'radnetz',
  appliesTo: ['left', 'right', 'self'],
  keys: ['lane', 'marking:left', 'marking:right'],
  message: { code: 'lane_marking_mismatch' },
  check({ tags, bikelanes }) {
    return bikelanes().flatMap((row): RuleHit[] => {
      const kind = row.category.match(/^cyclewayOnHighway_(advisory|exclusive)$/)?.[1]
      if (!kind) return []
      const road = laneRoadSide(tags, row._side, row._prefix)
      const marking = taggedKey(tags, row, `marking:${road}`)
      const line = marking && LINE_OF[marking.value as keyof typeof LINE_OF]
      if (!marking || !line) return []
      if ((kind === 'exclusive') === (line === 'solid')) return []
      // on a way of its own TILDA reads `cycleway:lane` before `lane`
      const lane =
        (row._side === 'self' ? taggedKey(tags, row, 'cycleway:lane') : undefined) ??
        taggedKey(tags, row, 'lane')
      const otherKind = kind === 'exclusive' ? 'advisory' : 'exclusive'
      return [
        {
          scope: scopeOf(row),
          keys: [...(lane ? [lane.key] : []), marking.key],
          message: {
            code: `lane_marking_mismatch.${kind}`,
            params: { key: marking.key, value: marking.value },
          },
          fixes: [
            setTagFix(tags, marking.key, LANE_MARKING_DEFAULT[kind]!),
            ...(lane ? [setTagFix(tags, lane.key, otherKind)] : []),
          ],
        },
      ]
    })
  },
}

const TRAFFIC_MODE_KEY = /(^|:)traffic_mode:(left|right)$/

/** What TILDA reads per result: the category and the traffic modes */
const readings = (rows: readonly BikelaneResult[]) =>
  rows
    .map((row) =>
      [row._side, row._prefix, row.category, row.traffic_mode_left, row.traffic_mode_right].join(
        '|',
      ),
    )
    .sort()
    .join('\n')

/**
 * `traffic_mode:<side>=parking` that TILDA reads from the road anyway (`parking:<side>=*`, a lane
 * next to parking or a bicycle road): without the tag the category and the traffic modes stay the
 * same, so it is only a second place to keep in sync.
 */
const redundantTrafficModeParking: Rule = {
  id: 'redundant_traffic_mode_parking',
  severity: 'warning',
  source: 'radnetz',
  appliesTo: ['self', 'left', 'right', 'road'],
  keys: ['traffic_mode:left', 'traffic_mode:right'],
  message: { code: 'redundant_traffic_mode_parking' },
  check({ tags, bikelanes }) {
    const keys = Object.keys(tags).filter(
      (key) => TRAFFIC_MODE_KEY.test(key) && tags[key] === 'parking',
    )
    if (!keys.length) return []
    const before = readings(bikelanes())
    return keys.flatMap((key): RuleHit[] => {
      const without = { ...tags }
      delete without[key]
      if (readings(processBikelanes(without)) !== before) return []
      const side = key.match(/^[a-z_]+:(left|right|both):/)?.[1]
      const scope: RuleScope =
        side === 'left' || side === 'right' ? side : side === 'both' ? 'road' : 'self'
      return [
        {
          scope,
          keys: [key],
          message: { params: { key } },
          fixes: [removeTagsFix([key])],
        },
      ]
    })
  },
}

const NOTHING = new Set(['no', 'none', '0'])
const SUB_KEY = /^cycleway:(left|right|both):(marking|buffer|separation)(?::(left|right|both))?$/
const LANE_CATEGORY = /^cyclewayOnHighway_(advisory|exclusive|advisoryOrExclusive)$/
const TRACK_CATEGORY = /^(cycleway_|footAndCycleway)/

/** The sub key of a road side says nothing beyond its default, for one result that reads it */
function redundancy(
  tags: OsmTags,
  row: BikelaneResult,
  base: string,
  ownSide: string | undefined,
  value: string,
): boolean {
  const lane = LANE_CATEGORY.exec(row.category ?? '')
  if (lane) {
    // a lane on the carriageway is delimited by its line only (Tobias, 2026-11)
    if (base === 'separation') return true
    if (NOTHING.has(value)) return true
    if (base !== 'marking' || !ownSide || ownSide === 'both') return false
    const kind = lane[1]!
    return (
      ownSide === laneRoadSide(tags, row._side, row._prefix) && LANE_MARKING_DEFAULT[kind] === value
    )
  }
  // a track: TILDA reads `no` like a missing tag
  if (TRACK_CATEGORY.test(row.category ?? '')) {
    return (base === 'buffer' || base === 'separation') && NOTHING.has(value)
  }
  return false
}

/**
 * Sub keys of a lane or track on the road line that only repeat the default: `marking=no`, the
 * line the law sets for the kind of lane, `buffer=no`, `separation` on a lane (a lane has only
 * its line), `separation=no` on a track. Found in Berlin by the cleanup of 2026-11 (about 4,600
 * ways); the editors asked for them. Not on protected lanes, where these tags say what protects.
 * A key for both sides (`cycleway:both:`) counts only if it is redundant on both.
 */
const redundantLaneTags: Rule = {
  id: 'redundant_lane_tags',
  severity: 'info',
  source: 'radnetz',
  appliesTo: ['road'],
  keys: ['cycleway:*:marking:*', 'cycleway:*:buffer:*', 'cycleway:*:separation:*'],
  message: { code: 'redundant_lane_tags' },
  check({ tags, bikelanes }) {
    const sides = bikelanes().filter(
      (row) => (row._side === 'left' || row._side === 'right') && row._prefix === 'cycleway',
    )
    if (!sides.length) return []
    const keys = Object.keys(tags).filter((key) => {
      const match = SUB_KEY.exec(key)
      if (!match) return false
      const [, side, base, ownSide] = match
      const readers = sides.filter((row) => side === 'both' || row._side === side)
      if (!readers.length) return false
      return readers.every((row) => redundancy(tags, row, base!, ownSide, tags[key]!))
    })
    // only keys whose removal leaves what TILDA reads unchanged (a separation can keep a footway
    // from making the lane a foot and cycle path)
    const before = readings(sides)
    const unchanged = (remove: readonly string[]) => {
      const without = { ...tags }
      for (const key of remove) delete without[key]
      return (
        readings(
          processBikelanes(without).filter((row) =>
            sides.some((s) => s._side === row._side && s._prefix === row._prefix),
          ),
        ) === before
      )
    }
    const safe = keys.filter((key) => unchanged([key]))
    if (!safe.length || !unchanged(safe)) return []
    return [
      {
        scope: 'road',
        keys: safe,
        message: { params: { keys: safe.join(', ') } },
        fixes: [removeTagsFix(safe)],
      },
    ]
  },
}

/**
 * `cycleway:<side>=lane` with `segregated` or `traffic_mode:*=foot`: tags of a path in the side
 * space. TILDA then reads no lane (a segregated foot and cycle path, or no protected lane). Either
 * the tags are wrong (remove them) or it is a track. Found in Berlin in 2026-11 (issue #26).
 */
const laneWithPathTags: Rule = {
  id: 'lane_with_path_tags',
  severity: 'warning',
  source: 'radnetz',
  appliesTo: ['left', 'right'],
  keys: ['{prefix}', 'segregated', 'traffic_mode:left', 'traffic_mode:right'],
  message: { code: 'lane_with_path_tags' },
  check({ tags }) {
    return (['left', 'right'] as const).flatMap((side): RuleHit[] => {
      const presence = [`cycleway:${side}`, 'cycleway:both', 'cycleway'].find(
        (key) => tags[key] !== undefined,
      )
      if (!presence || tags[presence] !== 'lane') return []
      const pathKeys = [
        ...lookupKeys('segregated', side, 'cycleway'),
        ...lookupKeys('traffic_mode:left', side, 'cycleway'),
        ...lookupKeys('traffic_mode:right', side, 'cycleway'),
      ].filter(
        (key, i, all) =>
          all.indexOf(key) === i &&
          tags[key] !== undefined &&
          (!key.includes('traffic_mode') || tags[key] === 'foot'),
      )
      if (!pathKeys.length) return []
      return [
        {
          scope: side,
          keys: [presence, ...pathKeys],
          message: { params: { keys: pathKeys.join(', ') } },
          // `track` only on the side's own key: `cycleway:both` or `cycleway` would change the other side
          fixes: [
            removeTagsFix(pathKeys),
            ...(presence === `cycleway:${side}` ? [setTagFix(tags, presence, 'track')] : []),
          ],
        },
      ]
    })
  },
}

export const LANE_RULES: readonly Rule[] = [
  protectedLaneWithoutMarking,
  protectedLaneFootNextToIt,
  laneMarkingMismatch,
  redundantTrafficModeParking,
  redundantLaneTags,
  laneWithPathTags,
]
