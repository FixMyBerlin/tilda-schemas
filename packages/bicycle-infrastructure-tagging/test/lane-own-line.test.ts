/** A cycle lane mapped as a line of its own (`highway=cycleway`), as tilda-geo 716fe57fc reads it */
import { describe, expect, it } from 'bun:test'
import { analyzeCategoryGaps, processBikelanes } from '@tilda-geo/bicycle-infrastructure'
import {
  applyCategoryPlan,
  applyTagFix,
  gapTags,
  planCategoryChange,
  renderPlanWarning,
  requiredAttributes,
  validateTags,
  type OsmTags,
} from '../src/index.ts'
import { radnetzBerlin } from '../src/profiles/radnetz-berlin.ts'
import { tildaGeo } from '../src/profiles/tilda-geo.ts'

const LINE: OsmTags = { highway: 'cycleway', is_sidepath: 'yes', oneway: 'yes' }
const LANES = ['advisory', 'exclusive'] as const

const laneRow = (tags: OsmTags, profile = tildaGeo) =>
  requiredAttributes(processBikelanes(tags)[0]!, tags, { profile }).find((a) => a.id === 'lane')!

const plan = (tags: OsmTags, lane: string) => {
  const result = planCategoryChange(tags, `cyclewayOnHighway_${lane}`, 'self')
  return { ...result, next: applyCategoryPlan(tags, result) }
}

describe('required attributes', () => {
  it('lane and cycleway:lane both count; cycleway:lane is asked for and written', () => {
    for (const profile of [tildaGeo, radnetzBerlin]) {
      for (const key of ['lane', 'cycleway:lane']) {
        const row = laneRow({ ...LINE, cycleway: 'lane', [key]: 'exclusive' }, profile)
        expect(row).toMatchObject({ state: 'ok', value: 'exclusive', key: 'cycleway:lane' })
        expect(row.tagged).toEqual([{ key, value: 'exclusive' }])
      }
      const missing = laneRow({ ...LINE, cycleway: 'lane' }, profile)
      expect(missing).toMatchObject({ state: 'missing', key: 'cycleway:lane' })
    }
  })

  it('cycleway:lane wins over lane; on a road side the key stays cycleway:<side>:lane', () => {
    const both = laneRow({ ...LINE, 'cycleway:lane': 'advisory', lane: 'exclusive' })
    expect(both).toMatchObject({ value: 'advisory', unused: 'lane=exclusive' })
    const road = {
      highway: 'secondary',
      'cycleway:right': 'lane',
      'cycleway:right:lane': 'advisory',
    }
    expect(laneRow(road)).toMatchObject({ state: 'ok', key: 'cycleway:right:lane' })
  })

  it('the question of an unclear lane is answered with cycleway:lane', () => {
    const tags = { ...LINE, cycleway: 'lane' }
    const results = processBikelanes(tags)
    const gap = analyzeCategoryGaps(tags, results)[0]!.missing[0]!
    expect(gapTags(gap, results[0]!, 'advisory')).toEqual({ 'cycleway:lane': 'advisory' })
  })
})

describe('planner', () => {
  it('writes cycleway=lane and cycleway:lane together, with a warning', () => {
    for (const lane of LANES) {
      for (const start of [LINE, { highway: 'cycleway' }, { ...LINE, traffic_sign: 'DE:237' }]) {
        const result = plan(start, lane)
        expect(result.aligned).toBe(true)
        expect(result.conflicts).toEqual([])
        expect(result.warnings).toEqual([{ code: 'lane_as_own_line' }])
        expect(result.next).toEqual({ ...start, cycleway: 'lane', 'cycleway:lane': lane })
      }
    }
  })

  it('changes the type on the keys that are tagged', () => {
    const lane = { ...LINE, cycleway: 'lane' }
    expect(plan({ ...lane, lane: 'advisory' }, 'exclusive').next).toEqual({
      ...lane,
      lane: 'exclusive',
    })
    expect(
      plan({ ...lane, lane: 'advisory', 'cycleway:lane': 'advisory' }, 'exclusive').next,
    ).toEqual({ ...lane, lane: 'exclusive', 'cycleway:lane': 'exclusive' })
    // cycleway=lane comes along where it is missing
    expect(plan({ ...LINE, 'cycleway:lane': 'advisory' }, 'exclusive').next).toEqual({
      ...lane,
      'cycleway:lane': 'exclusive',
    })
  })

  it('a way that has the category already: nothing to do, no conflict', () => {
    const result = plan({ ...LINE, cycleway: 'lane', 'cycleway:lane': 'exclusive' }, 'exclusive')
    expect(result).toMatchObject({ aligned: true, add: [], change: [], remove: [], conflicts: [] })
    expect(result.warnings).toEqual([{ code: 'lane_as_own_line' }])
  })

  it('no warning on a road side, still a conflict on a path or a footway', () => {
    const road = planCategoryChange({ highway: 'secondary' }, 'cyclewayOnHighway_advisory', 'right')
    expect(road).toMatchObject({ aligned: true, warnings: [] })
    for (const highway of ['path', 'footway']) {
      const result = plan({ highway }, 'advisory')
      expect(result.conflicts[0]!.code).toBe('geometry_lane_needs_road')
      expect(result.warnings).toEqual([])
    }
  })

  it('the warning has a text in both languages', () => {
    expect(renderPlanWarning({ code: 'lane_as_own_line' }, 'de')).toStartWith('Sehr unüblich:')
    expect(renderPlanWarning({ code: 'lane_as_own_line' }, 'en')).toStartWith('Very unusual:')
  })
})

it('lane_marking_mismatch offers the other type on the key TILDA reads', () => {
  const tags = {
    ...LINE,
    cycleway: 'lane',
    'cycleway:lane': 'advisory',
    'marking:left': 'solid_line',
  }
  const finding = validateTags(tags).find((f) => f.ruleId === 'lane_marking_mismatch')!
  expect(finding.keys).toEqual(['cycleway:lane', 'marking:left'])
  expect(applyTagFix(tags, finding.fixes[1]!)).toEqual({ ...tags, 'cycleway:lane': 'exclusive' })
})
