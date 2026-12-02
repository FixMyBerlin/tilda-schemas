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
      const lane = taggedKey(tags, row, 'lane')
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

export const LANE_RULES: readonly Rule[] = [
  protectedLaneWithoutMarking,
  laneMarkingMismatch,
  redundantTrafficModeParking,
]
