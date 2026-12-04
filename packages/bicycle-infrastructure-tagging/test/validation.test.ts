import { describe, expect, test } from 'bun:test'
import { BIKELANE_TODOS, ROAD_TODOS, processBikelanes } from '@tilda-geo/bicycle-infrastructure'
import {
  MESSAGES,
  RADNETZ_RULES,
  RULES,
  RULE_DESCRIPTIONS,
  TILDA_GEO_RULES,
  activeRules,
  applyTagFix,
  renderMessage,
  ruleDescription,
  validateTags,
  type Finding,
  type OsmTags,
  type ValidationOptions,
} from '../src/index.ts'

interface RuleCase {
  /** tags that trigger the rule */
  trigger: OsmTags
  /** tags that look similar and do not */
  quiet: OsmTags
  options?: ValidationOptions
}

const RADNETZ: ValidationOptions = { profile: 'radnetz-berlin' }

const PATH = { highway: 'path', bicycle: 'designated', foot: 'designated' }
const ROAD = { highway: 'residential' }
const CYCLEWAY_237 = { highway: 'cycleway', traffic_sign: 'DE:237', is_sidepath: 'yes' }

/** One trigger and one non-trigger per rule. The test below fails when a rule has no case. */
const CASES: Record<string, RuleCase> = {
  crossing_too_long: {
    trigger: { highway: 'cycleway', cycleway: 'crossing' },
    quiet: { highway: 'cycleway', cycleway: 'crossing' },
    options: { length: 120 },
  },
  needs_clarification: { trigger: { highway: 'cycleway' }, quiet: CYCLEWAY_237 },
  adjoining_or_isolated: {
    trigger: { highway: 'cycleway', traffic_sign: 'DE:237' },
    quiet: CYCLEWAY_237,
  },
  advisory_or_exclusive: {
    trigger: { ...ROAD, 'cycleway:right': 'lane' },
    quiet: { ...ROAD, 'cycleway:right': 'lane', 'cycleway:right:lane': 'exclusive' },
  },
  needs_clarification_track: {
    trigger: { ...ROAD, 'cycleway:right': 'track' },
    quiet: { ...ROAD, 'cycleway:right': 'track', 'cycleway:right:segregated': 'no' },
  },
  mixed_cycleway_both: {
    trigger: { ...ROAD, 'cycleway:both': 'track', 'cycleway:left': 'lane' },
    quiet: { ...ROAD, 'cycleway:both': 'track' },
  },
  unexpected_highway_path: {
    trigger: { highway: 'path', bicycle: 'designated', foot: 'no' },
    quiet: { highway: 'path', bicycle: 'designated', foot: 'yes' },
  },
  missing_traffic_sign_vehicle_destination: {
    trigger: { ...ROAD, bicycle_road: 'yes', vehicle: 'destination', traffic_sign: 'DE:244.1' },
    quiet: {
      ...ROAD,
      bicycle_road: 'yes',
      vehicle: 'destination',
      traffic_sign: 'DE:244.1,1020-30',
    },
  },
  missing_traffic_sign_244: {
    trigger: { ...ROAD, bicycle_road: 'yes' },
    quiet: { ...ROAD, bicycle_road: 'yes', traffic_sign: 'DE:244.1' },
  },
  missing_access_tag_bicycle_road: {
    trigger: { ...ROAD, bicycle_road: 'yes', vehicle: 'no' },
    quiet: { ...ROAD, bicycle_road: 'yes', vehicle: 'no', bicycle: 'designated' },
  },
  missing_traffic_sign: {
    trigger: { ...CYCLEWAY_237, traffic_sign: undefined } as OsmTags,
    quiet: { ...CYCLEWAY_237, traffic_sign: 'none' },
  },
  malformed_traffic_sign: {
    trigger: { ...ROAD, bicycle_road: 'yes', traffic_sign: 'DE:244.1,1020-30, 1026-36' },
    quiet: { ...ROAD, bicycle_road: 'yes', traffic_sign: 'DE:244.1,1020-30,1026-36' },
  },
  missing_access_tag_240: {
    trigger: { highway: 'path', traffic_sign: 'DE:240' },
    quiet: { ...PATH, traffic_sign: 'DE:240', segregated: 'no' },
  },
  missing_segregated: { trigger: PATH, quiet: { ...PATH, segregated: 'yes' } },
  unexpected_bicycle_access_on_footway: {
    trigger: { highway: 'footway', bicycle: 'designated' },
    quiet: { highway: 'footway', bicycle: 'yes' },
  },
  missing_width: { trigger: CYCLEWAY_237, quiet: { ...CYCLEWAY_237, width: '2.5' } },
  unusual_width: {
    trigger: { ...CYCLEWAY_237, width: '250' },
    quiet: { ...CYCLEWAY_237, width: '2.5' },
  },
  missing_surface: {
    trigger: CYCLEWAY_237,
    quiet: { ...CYCLEWAY_237, surface: 'asphalt' },
  },
  missing_oneway: { trigger: CYCLEWAY_237, quiet: { ...CYCLEWAY_237, oneway: 'no' } },
  unexpected_oneway_direction: {
    trigger: { ...ROAD, 'cycleway:left': 'lane', 'cycleway:left:oneway': 'yes' },
    quiet: { ...ROAD, oneway: 'yes', 'cycleway:left': 'lane', 'cycleway:left:oneway': 'yes' },
  },
  deprecated_cycleway_shared: {
    trigger: { ...ROAD, cycleway: 'shared' },
    quiet: { ...ROAD, cycleway: 'lane' },
  },
  width_part_sum: {
    trigger: {
      ...PATH,
      segregated: 'yes',
      width: '4',
      'cycleway:width': '2',
      'footway:width': '1.5',
    },
    quiet: {
      ...PATH,
      segregated: 'yes',
      width: '3.5',
      'cycleway:width': '2',
      'footway:width': '1.5',
    },
    options: RADNETZ,
  },
  width_part_whole: {
    trigger: { ...PATH, segregated: 'yes', width: '1.5', 'cycleway:width': '1.5' },
    quiet: { ...PATH, segregated: 'yes', width: '3', 'cycleway:width': '1.5' },
    options: RADNETZ,
  },
  sidewalk_shared_path: {
    trigger: { highway: 'footway', footway: 'sidewalk', bicycle: 'designated' },
    quiet: { highway: 'footway', footway: 'sidewalk', bicycle: 'yes' },
    options: RADNETZ,
  },
  width_part_unsegregated: {
    trigger: { ...PATH, segregated: 'no', width: '3', 'cycleway:width': '1.5' },
    quiet: { ...PATH, segregated: 'yes', width: '3', 'cycleway:width': '1.5' },
    options: RADNETZ,
  },
  cycleway_oneway_wrong: {
    trigger: {
      ...ROAD,
      oneway: 'yes',
      'oneway:bicycle': 'no',
      'cycleway:left': 'track',
      'cycleway:left:oneway': 'yes',
    },
    quiet: { ...ROAD, oneway: 'yes', 'cycleway:left': 'track', 'cycleway:left:oneway': 'yes' },
    options: RADNETZ,
  },
  cycleway_oneway_contraflow_missing: {
    trigger: { ...ROAD, oneway: 'yes', 'oneway:bicycle': 'no', 'cycleway:left': 'lane' },
    quiet: {
      ...ROAD,
      oneway: 'yes',
      'oneway:bicycle': 'no',
      'cycleway:left': 'lane',
      'cycleway:left:oneway': '-1',
    },
    options: RADNETZ,
  },
  cycleway_oneway_redundant: {
    trigger: { ...ROAD, 'cycleway:right': 'lane', 'cycleway:right:oneway': 'yes' },
    // a track may say "one direction"
    quiet: { ...ROAD, 'cycleway:right': 'track', 'cycleway:right:oneway': 'yes' },
    options: RADNETZ,
  },
  oneway_reverse_way: {
    trigger: { highway: 'cycleway', oneway: '-1' },
    quiet: { highway: 'cycleway', oneway: 'yes' },
    options: RADNETZ,
  },
  sidepath_line_against_traffic: {
    trigger: { highway: 'cycleway', oneway: 'yes' },
    quiet: { highway: 'cycleway', oneway: 'no' },
    options: { ...RADNETZ, lineRelation: { side: 'right', line: 'against_traffic' } },
  },
  protected_lane_foot_next_to_it: {
    trigger: {
      ...ROAD,
      'cycleway:right': 'lane',
      'cycleway:right:separation:left': 'bollard',
      'cycleway:right:traffic_mode:right': 'foot',
    },
    quiet: {
      ...ROAD,
      'cycleway:right': 'lane',
      'cycleway:right:separation:left': 'bollard',
    },
    options: RADNETZ,
  },
  protected_lane_without_marking: {
    trigger: {
      ...ROAD,
      'cycleway:right': 'lane',
      'cycleway:right:separation:left': 'bollard',
      'cycleway:right:marking:left': 'no',
    },
    quiet: {
      ...ROAD,
      'cycleway:right': 'lane',
      'cycleway:right:separation:left': 'bollard',
      'cycleway:right:marking:left': 'solid_line',
    },
    options: RADNETZ,
  },
  lane_marking_mismatch: {
    trigger: {
      ...ROAD,
      'cycleway:right': 'lane',
      'cycleway:right:lane': 'exclusive',
      'cycleway:right:marking:left': 'dashed_line',
    },
    // a dashed line towards parking is normal
    quiet: {
      ...ROAD,
      'cycleway:right': 'lane',
      'cycleway:right:lane': 'exclusive',
      'cycleway:right:marking:right': 'dashed_line',
    },
    options: RADNETZ,
  },
  redundant_lane_tags: {
    trigger: {
      ...ROAD,
      'cycleway:both': 'lane',
      'cycleway:both:lane': 'advisory',
      'cycleway:both:buffer:right': 'no',
    },
    // a real buffer width says something
    quiet: {
      ...ROAD,
      'cycleway:both': 'lane',
      'cycleway:both:lane': 'advisory',
      'cycleway:both:buffer:right': '0.5',
    },
    options: RADNETZ,
  },
  lane_with_path_tags: {
    trigger: { ...ROAD, 'cycleway:right': 'lane', 'cycleway:right:segregated': 'yes' },
    quiet: { ...ROAD, 'cycleway:right': 'track', 'cycleway:right:segregated': 'yes' },
    options: RADNETZ,
  },
  redundant_traffic_mode_parking: {
    trigger: {
      ...ROAD,
      'parking:right': 'lane',
      'cycleway:right': 'lane',
      'cycleway:right:lane': 'exclusive',
      'cycleway:right:traffic_mode:right': 'parking',
    },
    // without parking:right the tag is the only source
    quiet: {
      ...ROAD,
      'cycleway:right': 'lane',
      'cycleway:right:lane': 'exclusive',
      'cycleway:right:traffic_mode:right': 'parking',
    },
    options: RADNETZ,
  },
}

const ids = (findings: Finding[]) => findings.map((finding) => finding.ruleId)

describe('lanes: line and traffic mode', () => {
  test('redundant lane tags: not a separation that keeps the footway away from the lane', () => {
    const tags = {
      highway: 'secondary',
      'cycleway:right': 'lane',
      'cycleway:right:lane': 'exclusive',
      'cycleway:right:traffic_mode:right': 'foot',
      'cycleway:right:separation:right': 'kerb',
    }
    expect(validateTags(tags, { ...RADNETZ, only: ['redundant_lane_tags'] })).toEqual([])
  })

  test('a lane with path tags under cycleway:both offers no track fix (it would change both sides)', () => {
    const tags = {
      highway: 'secondary',
      'cycleway:both': 'lane',
      'cycleway:both:lane': 'exclusive',
      'cycleway:left:segregated': 'yes',
    }
    const [finding] = validateTags(tags, { ...RADNETZ, only: ['lane_with_path_tags'] })
    expect(finding!.fixes.map((fix) => fix.remove)).toEqual([['cycleway:left:segregated']])
  })

  test('a lane with the wrong line can fix the line or the kind of lane', () => {
    const tags = {
      ...ROAD,
      'cycleway:right': 'lane',
      'cycleway:right:lane': 'advisory',
      'cycleway:right:marking:left': 'solid_line',
    }
    const [finding] = validateTags(tags, { ...RADNETZ, only: ['lane_marking_mismatch'] })
    expect(finding).toMatchObject({
      severity: 'error',
      scope: 'right',
      keys: ['cycleway:right:lane', 'cycleway:right:marking:left'],
      message: { code: 'lane_marking_mismatch.advisory' },
    })
    expect(finding!.fixes.map((fix) => fix.change)).toEqual([
      { 'cycleway:right:marking:left': { from: 'solid_line', to: 'dashed_line' } },
      { 'cycleway:right:lane': { from: 'advisory', to: 'exclusive' } },
    ])
  })

  test('redundant lane tags: the default line, no marking, separation; not a line that differs', () => {
    const tags = {
      ...ROAD,
      'cycleway:right': 'lane',
      'cycleway:right:lane': 'exclusive',
      'cycleway:right:marking:left': 'solid_line',
      'cycleway:right:marking:right': 'dashed_line',
      'cycleway:right:separation:right': 'kerb',
      'cycleway:left': 'lane',
      'cycleway:left:lane': 'advisory',
      'cycleway:left:marking:left': 'solid_line',
      'cycleway:left:surface:colour': 'no',
    }
    const [finding] = validateTags(tags, { ...RADNETZ, only: ['redundant_lane_tags'] })
    expect(finding!.keys).toEqual([
      'cycleway:right:marking:left',
      'cycleway:right:separation:right',
    ])
  })

  test('redundant lane tags leave protected lanes alone', () => {
    const tags = {
      ...ROAD,
      'cycleway:right': 'lane',
      'cycleway:right:separation:left': 'bollard',
      'cycleway:right:buffer:left': 'no',
      'cycleway:right:marking:left': 'solid_line',
    }
    expect(validateTags(tags, { ...RADNETZ, only: ['redundant_lane_tags'] })).toEqual([])
  })

  test('parked cars that protect a lane are not redundant: TILDA does not read them from the road', () => {
    const tags = {
      ...ROAD,
      'parking:right': 'lane',
      'cycleway:right': 'track',
      'cycleway:right:traffic_mode:left': 'parking',
    }
    expect(validateTags(tags, { ...RADNETZ, only: ['redundant_traffic_mode_parking'] })).toEqual([])
  })
})

describe('the catalogue', () => {
  test('every rule has an id once, and a case in this file', () => {
    const all = RULES.map((rule) => rule.id)
    expect(new Set(all).size).toBe(all.length)
    expect(Object.keys(CASES).sort()).toEqual([...all].sort())
  })

  test('every todo of the core is a rule of tilda-geo', () => {
    const todos = new Set([...BIKELANE_TODOS, ...ROAD_TODOS].map((todo) => todo.id))
    expect(new Set(TILDA_GEO_RULES.map((rule) => rule.id))).toEqual(todos)
    expect(TILDA_GEO_RULES.every((rule) => rule.source === 'tilda-geo')).toBe(true)
    expect(RADNETZ_RULES.every((rule) => rule.source === 'radnetz')).toBe(true)
  })

  test('a rule of the Radnetz profile does not repeat a todo of tilda-geo', () => {
    const todos = new Set(TILDA_GEO_RULES.map((rule) => rule.id))
    expect(RADNETZ_RULES.filter((rule) => todos.has(rule.id))).toEqual([])
  })

  test('every rule names scopes, keys and a message in both languages', () => {
    for (const rule of RULES) {
      expect(rule.appliesTo.length, rule.id).toBeGreaterThan(0)
      expect(rule.keys.length, rule.id).toBeGreaterThan(0)
      expect(MESSAGES.de[rule.message.code], `de ${rule.id}`).toBeTruthy()
      expect(MESSAGES.en[rule.message.code], `en ${rule.id}`).toBeTruthy()
    }
  })

  test('both languages have the same codes with the same placeholders', () => {
    const placeholders = (text: string | undefined) =>
      [...(text ?? '').matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort()
    expect(Object.keys(MESSAGES.de).sort()).toEqual(Object.keys(MESSAGES.en).sort())
    for (const code of Object.keys(MESSAGES.de)) {
      expect(placeholders(MESSAGES.de[code]), code).toEqual(placeholders(MESSAGES.en[code]))
    }
  })
})

describe('validateTags: every rule triggers and stays quiet', () => {
  for (const rule of RULES) {
    const rule_case = CASES[rule.id]
    if (!rule_case) continue
    const options: ValidationOptions = { profile: 'radnetz-berlin', ...rule_case.options }
    const quietOptions: ValidationOptions = { profile: 'radnetz-berlin', ...rule_case.options }
    // crossing_too_long: the quiet case is the short crossing
    if (rule.id === 'crossing_too_long') quietOptions.length = 50

    test(`${rule.id} triggers`, () => {
      const found = validateTags(rule_case.trigger, options).filter((f) => f.ruleId === rule.id)
      expect(found.length).toBeGreaterThan(0)
      for (const finding of found) {
        expect(finding.severity).toBe(rule.severity)
        expect(finding.source).toBe(rule.source)
        expect(rule.appliesTo).toContain(finding.scope)
        expect(finding.keys.length).toBeGreaterThan(0)
        expect(MESSAGES.de[finding.message.code], finding.message.code).toBeTruthy()
        expect(MESSAGES.en[finding.message.code], finding.message.code).toBeTruthy()
        expect(renderMessage(finding.message, 'de')).not.toMatch(/\{\w+\}/)
        expect(renderMessage(finding.message, 'en')).not.toMatch(/\{\w+\}/)
        for (const fix of finding.fixes) {
          expect(MESSAGES.de[fix.message.code], fix.message.code).toBeTruthy()
          expect(renderMessage(fix.message, 'en')).not.toMatch(/\{\w+\}/)
        }
      }
    })

    test(`${rule.id} stays quiet`, () => {
      expect(ids(validateTags(rule_case.quiet, quietOptions))).not.toContain(rule.id)
    })
  }
})

describe('validateTags: scope, keys and messages', () => {
  const find = (tags: OsmTags, id: string, options?: ValidationOptions) =>
    validateTags(tags, options).filter((finding) => finding.ruleId === id)

  test('a lane is found on its side, with the keys as they are in the tags', () => {
    const [finding, ...more] = find(
      { ...ROAD, 'cycleway:left': 'lane', 'cycleway:left:oneway': 'yes' },
      'unexpected_oneway_direction',
    )
    expect(more).toEqual([])
    expect(finding?.scope).toBe('left')
    expect(finding?.keys).toEqual(['cycleway:left:oneway'])
    expect(finding?.message).toEqual({
      code: 'unexpected_oneway_direction.left_with',
      params: { key: 'cycleway:left:oneway', value: 'yes' },
    })
    expect(finding?.fixes.map((fix) => fix.remove)).toEqual([['cycleway:left:oneway']])
  })

  test('tags that cover both sides give one finding for the road', () => {
    const found = find(
      { ...ROAD, 'cycleway:both': 'lane', 'cycleway:both:oneway': 'yes' },
      'unexpected_oneway_direction',
    )
    expect(found.map((finding) => [finding.scope, finding.keys])).toEqual([
      ['road', ['cycleway:both:oneway']],
    ])
  })

  test('different tags on the two sides give a finding per side', () => {
    const found = find(
      { ...ROAD, 'cycleway:left': 'track', 'cycleway:right': 'track' },
      'needs_clarification_track',
    )
    expect(found.map((finding) => [finding.scope, finding.keys])).toEqual([
      ['left', ['cycleway:left']],
      ['right', ['cycleway:right']],
    ])
  })

  test('the keys of a side finding are the ones the side reads, wherever they are tagged', () => {
    const [finding] = find(
      { ...ROAD, 'cycleway:both': 'lane', 'cycleway:both:width': 'narrow' },
      'unusual_width',
    )
    expect(finding?.keys).toEqual(['cycleway:both:width'])
    expect(finding?.message.params).toEqual({ width: 'narrow' })
    expect(renderMessage(finding!.message, 'de')).toContain('width=narrow')
  })

  test('mixed tagging is one finding for the road, with the keys that are mixed', () => {
    const found = find(
      { ...ROAD, 'cycleway:both': 'track', 'cycleway:left': 'lane' },
      'mixed_cycleway_both',
    )
    expect(found.map((finding) => [finding.scope, finding.keys])).toEqual([
      ['road', ['cycleway:both', 'cycleway:left']],
    ])
  })

  test('unusual_width is listed once for a way: the road repeats nothing the own line has', () => {
    const found = find({ highway: 'cycleway', width: '0' }, 'unusual_width')
    expect(found.map((finding) => [finding.scope, finding.keys])).toEqual([['self', ['width']]])
    const road = find({ ...ROAD, width: '0' }, 'unusual_width')
    expect(road.map((finding) => [finding.scope, finding.keys])).toEqual([['road', ['width']]])
  })

  test('a lane and the road each have their own width finding', () => {
    const found = find(
      { ...ROAD, width: '-1', 'cycleway:right': 'lane', 'cycleway:right:width': 'narrow' },
      'unusual_width',
    )
    expect(found.map((finding) => [finding.scope, finding.keys])).toEqual([
      ['right', ['cycleway:right:width']],
      ['road', ['width']],
    ])
  })

  test('the length of the way decides crossing_too_long', () => {
    const crossing = { highway: 'cycleway', cycleway: 'crossing' }
    expect(find(crossing, 'crossing_too_long')).toEqual([])
    expect(find(crossing, 'crossing_too_long', { length: 100 })).toEqual([])
    expect(find(crossing, 'crossing_too_long', { length: 101 })).toHaveLength(1)
  })

  test('the message texts are German and English with the values filled in', () => {
    const [finding] = find(
      { ...PATH, segregated: 'yes', width: '4', 'cycleway:width': '2', 'footway:width': '1.5' },
      'width_part_sum',
      RADNETZ,
    )
    expect(finding?.message.params).toEqual({
      width: '4',
      cycleway: '2',
      footway: '1.5',
      sum: '3.5',
    })
    expect(renderMessage(finding!.message, 'de')).toBe(
      'width=4 ist nicht die Summe der Teilbreiten (cycleway:width + footway:width = 3.5).',
    )
    expect(renderMessage(finding!.message, 'en')).toBe(
      'width=4 is not the sum of the part widths (cycleway:width + footway:width = 3.5).',
    )
  })

  test('renderMessage returns the code of a text it does not have', () => {
    expect(renderMessage({ code: 'nope', params: {} }, 'de')).toBe('nope')
  })
})

describe('validateTags: options', () => {
  const partWidth = { ...PATH, segregated: 'yes', width: '1.5', 'cycleway:width': '1.5' }

  test('the Radnetz rules run only with the profile', () => {
    expect(ids(validateTags(partWidth))).not.toContain('width_part_whole')
    expect(ids(validateTags(partWidth, { profile: 'tilda-geo' }))).not.toContain('width_part_whole')
    expect(ids(validateTags(partWidth, RADNETZ))).toContain('width_part_whole')
  })

  test('a part as wide as the whole path is an error, whatever segregated says', () => {
    for (const extra of [{ segregated: 'yes' }, { segregated: 'no' }, {}, { foot: 'no' }]) {
      const tags = { ...PATH, ...extra, width: '1', 'cycleway:width': '1' } as OsmTags
      const finding = validateTags(tags, RADNETZ).find((f) => f.ruleId === 'width_part_whole')
      expect({ extra, severity: finding?.severity }).toEqual({ extra, severity: 'error' })
    }
  })

  test('width_part_whole offers both fixes; part widths without width are fine', () => {
    for (const part of ['cycleway', 'footway']) {
      const tags = {
        ...PATH,
        segregated: 'yes',
        width: '1.7',
        'source:width': 'survey',
        [`${part}:width`]: '1.7',
      } as OsmTags
      const finding = validateTags(tags, RADNETZ).find((f) => f.ruleId === 'width_part_whole')
      expect(finding?.fixes.map((fix) => fix.remove)).toEqual([
        [`${part}:width`],
        ['width', 'source:width'],
      ])
      const { width: _width, 'source:width': _source, ...withoutWidth } = tags
      expect(
        ids(validateTags(withoutWidth, RADNETZ)).filter((id) => id.startsWith('width')),
      ).toEqual([])
    }
  })

  test('sidewalk_shared_path: way 887604839 becomes a segregated foot and cycle path', () => {
    const tags: OsmTags = {
      highway: 'footway',
      footway: 'sidewalk',
      bicycle: 'designated',
      foot: 'designated',
      segregated: 'yes',
      is_sidepath: 'yes',
      'is_sidepath:of': 'primary',
      'cycleway:width': '1.7',
      'cycleway:surface': 'paving_stones',
      'footway:surface': 'paving_stones',
      'oneway:bicycle': 'yes',
      traffic_sign: 'none',
    }
    const finding = validateTags(tags, RADNETZ).find((f) => f.ruleId === 'sidewalk_shared_path')
    expect(finding?.severity).toBe('warning')
    expect(finding?.fixes).toHaveLength(1)
    const { highway: _highway, footway: _footway, ...rest } = tags
    expect(applyTagFix(tags, finding!.fixes[0]!)).toEqual({ ...rest, highway: 'path' })
    const fixed = applyTagFix(tags, finding!.fixes[0]!)
    expect(processBikelanes(fixed).find((r) => r._side === 'self')?.category).toStartWith(
      'footAndCyclewaySegregated',
    )
    // foot and is_sidepath are added when missing
    expect(
      applyTagFix(
        { highway: 'footway', footway: 'sidewalk', bicycle: 'designated' },
        validateTags(
          { highway: 'footway', footway: 'sidewalk', bicycle: 'designated' },
          RADNETZ,
        ).find((f) => f.ruleId === 'sidewalk_shared_path')!.fixes[0]!,
      ),
    ).toEqual({ highway: 'path', bicycle: 'designated', foot: 'designated', is_sidepath: 'yes' })
    // not with foot=no|yes, not off the sidewalk, not in the tilda-geo profile
    for (const quiet of [
      { highway: 'footway', footway: 'sidewalk', bicycle: 'designated', foot: 'yes' },
      { highway: 'footway', bicycle: 'designated' },
      { highway: 'footway', footway: 'sidewalk', bicycle: 'permissive' },
    ] as OsmTags[]) {
      expect(ids(validateTags(quiet, RADNETZ))).not.toContain('sidewalk_shared_path')
    }
    expect(ids(validateTags(tags))).not.toContain('sidewalk_shared_path')
  })

  test('deprecated_cycleway_shared names the key that is shared, also on a side', () => {
    for (const key of ['cycleway', 'cycleway:both', 'cycleway:left', 'cycleway:right']) {
      const tags = { ...ROAD, 'cycleway:left': 'lane', [key]: 'shared' } as OsmTags
      const finding = validateTags(tags).find((f) => f.ruleId === 'deprecated_cycleway_shared')
      expect({ key, keys: finding?.keys, params: finding?.message.params }).toEqual({
        key,
        keys: [key],
        params: { key },
      })
    }
  })

  test('only and skip pick rules by id', () => {
    const tags = { ...partWidth, surface: undefined } as OsmTags
    expect(ids(validateTags(tags, { ...RADNETZ, only: ['width_part_whole'] }))).toEqual([
      'width_part_whole',
    ])
    expect(ids(validateTags(tags, { ...RADNETZ, skip: ['width_part_whole'] }))).not.toContain(
      'width_part_whole',
    )
    expect(activeRules({ only: ['width_part_whole'] })).toEqual([])
  })

  test('the tags are not changed', () => {
    const tags: OsmTags = { ...ROAD, 'cycleway:left': 'lane', 'cycleway:left:oneway': 'yes' }
    const before = JSON.stringify(tags)
    validateTags(tags, { ...RADNETZ, length: 20 })
    expect(JSON.stringify(tags)).toBe(before)
  })

  test('tags without bike infrastructure give no finding that is about bikes', () => {
    expect(validateTags({}, RADNETZ)).toEqual([])
    expect(validateTags({ highway: 'residential', maxspeed: '30' }, RADNETZ)).toEqual([])
  })
})

describe('validateTags: overlap with tilda-geo', () => {
  const twoWay = { ...ROAD, 'cycleway:left': 'lane', 'cycleway:left:oneway': 'yes' }

  test('a cycleway:left:oneway=yes on a two-way road is the todo of tilda-geo, not a second finding', () => {
    expect(ids(validateTags(twoWay, RADNETZ)).filter((id) => id.includes('oneway'))).toEqual([
      'unexpected_oneway_direction',
    ])
  })

  test('the contraflow case is found by the Radnetz rule only', () => {
    const contraflow = {
      ...ROAD,
      oneway: 'yes',
      'oneway:bicycle': 'no',
      'cycleway:left': 'lane',
      'cycleway:left:oneway': 'yes',
    }
    expect(ids(validateTags(contraflow, RADNETZ)).filter((id) => id.includes('oneway'))).toEqual([
      'cycleway_oneway_wrong',
    ])
  })

  test('contraflow: a key for both sides becomes -1 on the left, an untagged left lane is asked', () => {
    const road = { ...ROAD, oneway: 'yes', 'oneway:bicycle': 'no', 'cycleway:both': 'lane' }
    const both = { ...road, 'cycleway:both:oneway': 'yes' }
    const fix = validateTags(both, RADNETZ).find((f) => f.ruleId === 'cycleway_oneway_wrong')!
      .fixes[0]!
    const next = applyTagFix(both, fix)
    expect(next['cycleway:both:oneway']).toBeUndefined()
    expect(next['cycleway:left:oneway']).toBe('-1')
    expect(ids(validateTags(next, RADNETZ)).filter((id) => id.includes('oneway'))).toEqual([])

    expect(ids(validateTags(road, RADNETZ))).toContain('cycleway_oneway_contraflow_missing')
    // without contraflow cycling the road direction is right, nothing to ask
    expect(
      ids(validateTags({ ...road, 'oneway:bicycle': undefined } as OsmTags, RADNETZ)),
    ).not.toContain('cycleway_oneway_contraflow_missing')
    // a separately mapped cycleway carries its own oneway
    expect(ids(validateTags({ ...road, 'cycleway:both': 'separate' }, RADNETZ))).not.toContain(
      'cycleway_oneway_contraflow_missing',
    )
  })

  describe('cycleway:both:oneway=yes (Berlin: "one direction" read as "direction of the way")', () => {
    const oneway = (tags: OsmTags) =>
      validateTags(tags, RADNETZ).filter((f) => f.ruleId.includes('oneway'))
    const fixed = (tags: OsmTags, index = 0) => applyTagFix(tags, oneway(tags)[0]!.fixes[index]!)

    test('two-way road, lanes: the fix removes the key, then nothing is left to find', () => {
      const tags = { ...ROAD, 'cycleway:both': 'lane', 'cycleway:both:oneway': 'yes' }
      const findings = oneway(tags)
      expect(findings.map((f) => f.ruleId)).toEqual(['unexpected_oneway_direction'])
      expect(findings[0]!.fixes.map((fix) => fix.remove)).toEqual([['cycleway:both:oneway']])
      const next = fixed(tags)
      expect(next['cycleway:both:oneway']).toBeUndefined()
      expect(oneway(next)).toEqual([])
    })

    test('two-way road, tracks: the first fix splits the key into left -1 and right yes', () => {
      const tags = { ...ROAD, 'cycleway:both': 'track', 'cycleway:both:oneway': 'yes' }
      const next = fixed(tags)
      expect(next['cycleway:both:oneway']).toBeUndefined()
      expect(next['cycleway:left:oneway']).toBe('-1')
      expect(next['cycleway:right:oneway']).toBe('yes')
      // explicit on tracks is fine
      expect(oneway(next)).toEqual([])
    })

    test('lanes with the default direction tagged: redundant; tracks keep it', () => {
      const lanes = {
        ...ROAD,
        'cycleway:both': 'lane',
        'cycleway:left:oneway': '-1',
        'cycleway:right:oneway': 'yes',
      }
      expect(oneway(lanes).map((f) => [f.ruleId, f.keys])).toEqual([
        ['cycleway_oneway_redundant', ['cycleway:left:oneway']],
        ['cycleway_oneway_redundant', ['cycleway:right:oneway']],
      ])
      expect(oneway({ ...lanes, 'cycleway:both': 'track' })).toEqual([])
      const onewayRoad = {
        ...ROAD,
        oneway: 'yes',
        'cycleway:both': 'lane',
        'cycleway:both:oneway': 'yes',
      }
      expect(oneway(onewayRoad).map((f) => f.ruleId)).toEqual(['cycleway_oneway_redundant'])
      expect(oneway({ ...onewayRoad, 'cycleway:both': 'track' })).toEqual([])
    })

    test('oneway=-1 road: yes runs against the traffic; lanes lose it, tracks get -1', () => {
      const lanes = {
        ...ROAD,
        oneway: '-1',
        'cycleway:both': 'lane',
        'cycleway:both:oneway': 'yes',
      }
      const findings = oneway(lanes)
      expect(findings.map((f) => [f.ruleId, f.message.code])).toEqual([
        ['cycleway_oneway_wrong', 'cycleway_oneway_wrong.reverse_road'],
      ])
      expect(oneway(fixed(lanes))).toEqual([])

      const tracks = { ...lanes, 'cycleway:both': 'track' }
      const next = fixed(tracks)
      expect(next['cycleway:both:oneway']).toBe('-1')
      expect(oneway(next)).toEqual([])
      // -1 on lanes repeats the default
      expect(oneway({ ...lanes, 'cycleway:both:oneway': '-1' }).map((f) => f.ruleId)).toEqual([
        'cycleway_oneway_redundant',
      ])
    })

    test('oneway=-1 with contraflow cycling: the contraflow lane is on the right (yes)', () => {
      const road = { ...ROAD, oneway: '-1', 'oneway:bicycle': 'no', 'cycleway:right': 'lane' }
      const missing = oneway(road)
      expect(missing.map((f) => [f.ruleId, f.message.code])).toEqual([
        ['cycleway_oneway_contraflow_missing', 'cycleway_oneway_contraflow_missing.right'],
      ])
      expect(applyTagFix(road, missing[0]!.fixes[0]!)['cycleway:right:oneway']).toBe('yes')
      expect(oneway({ ...road, 'cycleway:right:oneway': 'yes' })).toEqual([])

      const withRoad = { ...road, 'cycleway:right:oneway': '-1' }
      expect(oneway(withRoad).map((f) => f.message.code)).toEqual([
        'cycleway_oneway_wrong.contraflow_right',
      ])
      expect(fixed(withRoad)['cycleway:right:oneway']).toBe('yes')
    })
  })

  test('part widths of a way without separation are one finding, not three', () => {
    const tags = { ...PATH, segregated: 'no', width: '3', 'cycleway:width': '1.5' }
    expect(ids(validateTags(tags, RADNETZ)).filter((id) => id.startsWith('width_part'))).toEqual([
      'width_part_unsegregated',
    ])
    // a part as wide as the whole way: the error alone
    const whole = { ...PATH, segregated: 'no', width: '1.5', 'cycleway:width': '1.5' }
    expect(ids(validateTags(whole, RADNETZ)).filter((id) => id.startsWith('width_part'))).toEqual([
      'width_part_whole',
    ])
  })
})

describe('fixes', () => {
  test('a fix makes its finding go away', () => {
    for (const [id, rule_case] of Object.entries(CASES)) {
      const options: ValidationOptions = { profile: 'radnetz-berlin', ...rule_case.options }
      for (const finding of validateTags(rule_case.trigger, options)) {
        for (const fix of finding.fixes) {
          const next = applyTagFix(rule_case.trigger, fix)
          // a reversed way runs the other way next to its road
          const relation = options.lineRelation
          const after: ValidationOptions =
            fix.reverseWay && relation
              ? {
                  ...options,
                  lineRelation: {
                    ...relation,
                    line: relation.line === 'with_traffic' ? 'against_traffic' : 'with_traffic',
                  },
                }
              : options
          const again = validateTags(next, after).filter(
            (f) => f.ruleId === finding.ruleId && f.keys.join() === finding.keys.join(),
          )
          expect(again, `${id}: ${fix.message.code}`).toEqual([])
        }
      }
    }
  })

  test('there is a fix where the tags say what to do', () => {
    const fixes = (tags: OsmTags, id: string) =>
      validateTags(tags, RADNETZ)
        .filter((finding) => finding.ruleId === id)
        .flatMap((finding) => finding.fixes)
    expect(
      fixes(
        { ...PATH, segregated: 'yes', width: '4', 'cycleway:width': '2', 'footway:width': '1.5' },
        'width_part_sum',
      ),
    ).toEqual([
      {
        message: { code: 'fix.width_part_sum', params: { sum: '3.5' } },
        change: { width: { from: '4', to: '3.5' } },
      },
    ])
    expect(
      fixes(
        {
          ...PATH,
          segregated: 'yes',
          width: '1.5',
          'cycleway:width': '1.5',
          'source:cycleway:width': 'survey',
        },
        'width_part_whole',
      ).map((fix) => fix.remove),
    ).toEqual([['cycleway:width', 'source:cycleway:width'], ['width']])
    expect(
      fixes(
        { ...ROAD, oneway: 'yes', 'oneway:bicycle': 'no', 'cycleway:left:oneway': 'yes' },
        'cycleway_oneway_wrong',
      ).map((fix) => fix.message.code),
    ).toEqual(['fix.set_tag'])
  })

  test('applyTagFix returns new tags and leaves the old ones alone', () => {
    const tags: OsmTags = { highway: 'path', width: '4', 'cycleway:width': '2' }
    const next = applyTagFix(tags, {
      message: { code: 'fix.remove_tags', params: {} },
      remove: ['cycleway:width'],
      add: { surface: 'asphalt' },
      change: { width: { from: '4', to: '3' } },
    })
    expect(next).toEqual({ highway: 'path', width: '3', surface: 'asphalt' })
    expect(tags.width).toBe('4')
  })
})

describe('rule descriptions', () => {
  test('every rule has a plain description in German and English', () => {
    for (const language of ['de', 'en'] as const) {
      for (const rule of RULES) {
        const text = ruleDescription(rule.id, language)
        expect(text, `${language} ${rule.id}`).toBeTruthy()
        // a description is for rules without a finding: no placeholders, no unfinished text
        expect(text, `${language} ${rule.id}`).not.toMatch(/[{}]/)
        expect(text!.length, `${language} ${rule.id}`).toBeGreaterThan(30)
        expect(text, `${language} ${rule.id}`).toMatch(/[.)]$/)
      }
    }
  })

  test('there is no description for a rule that does not exist', () => {
    const ids = new Set(RULES.map((rule) => rule.id))
    for (const language of ['de', 'en'] as const) {
      for (const id of Object.keys(RULE_DESCRIPTIONS[language])) expect(ids.has(id), id).toBe(true)
      expect(Object.keys(RULE_DESCRIPTIONS[language]).length).toBe(RULES.length)
    }
    expect(ruleDescription('nope', 'de')).toBeUndefined()
  })

  test('a description differs from the message of the rule', () => {
    for (const rule of RULES) {
      expect(ruleDescription(rule.id, 'en')).not.toBe(MESSAGES.en[rule.message.code])
    }
  })
})

test('width_part_sum ignores roads: there width is the carriageway', () => {
  const road = { highway: 'residential', width: '9', 'cycleway:width': '1.5', 'footway:width': '2' }
  expect(
    validateTags(road, { profile: 'radnetz-berlin' }).map((finding) => finding.ruleId),
  ).not.toContain('width_part_sum')
})

describe('unexpected_oneway_direction texts', () => {
  test('explains what the tagged value means on its side', () => {
    const code = (tags: Record<string, string>) =>
      validateTags(tags).find((f) => f.ruleId === 'unexpected_oneway_direction')?.message.code
    expect(
      code({ highway: 'residential', 'cycleway:left': 'lane', 'cycleway:left:oneway': 'yes' }),
    ).toBe('unexpected_oneway_direction.left_with')
    expect(
      code({ highway: 'residential', 'cycleway:right': 'lane', 'cycleway:right:oneway': '-1' }),
    ).toBe('unexpected_oneway_direction.right_against')
    expect(
      code({ highway: 'residential', 'cycleway:both': 'lane', 'cycleway:both:oneway': 'yes' }),
    ).toBe('unexpected_oneway_direction.both_with')
    for (const language of ['de', 'en'] as const) {
      for (const variant of ['left_with', 'right_against', 'both_with', 'both_against']) {
        expect(
          renderMessage(
            { code: `unexpected_oneway_direction.${variant}`, params: { key: 'k' } },
            language,
          ),
        ).toStartWith('k=')
      }
    }
  })
})

describe('oneway_reverse_way: reverse a cycle path that runs against its line', () => {
  const find = (tags: OsmTags) =>
    validateTags(tags, RADNETZ).find((f) => f.ruleId === 'oneway_reverse_way')

  test('oneway=-1 on a cycleway: reversing gives oneway=yes', () => {
    const tags = {
      highway: 'cycleway',
      oneway: '-1',
      'traffic_mode:left': 'foot',
      'width:forward': '2',
    }
    const finding = find(tags)!
    expect(finding.scope).toBe('self')
    expect(finding.keys).toEqual(['oneway'])
    const fix = finding.fixes[0]!
    expect(fix.reverseWay).toBe(true)
    expect(fix.change).toEqual({ oneway: { from: '-1', to: 'yes' } })
    expect(renderMessage(fix.message, 'de')).toBe('Weg umdrehen (Richtung dann yes)')
    expect(applyTagFix(tags, fix)).toEqual({
      highway: 'cycleway',
      oneway: 'yes',
      // read in the riding direction, which a reverse keeps
      'traffic_mode:left': 'foot',
      'width:backward': '2',
    })
  })

  test('oneway:bicycle=-1 on a foot and cycle path: both oneway keys flip', () => {
    const tags = {
      highway: 'path',
      bicycle: 'designated',
      foot: 'designated',
      oneway: 'no',
      'oneway:bicycle': '-1',
    }
    const fix = find(tags)!.fixes[0]!
    expect(fix.change).toEqual({ 'oneway:bicycle': { from: '-1', to: 'yes' } })
    expect(applyTagFix(tags, fix)['oneway:bicycle']).toBe('yes')
    expect(renderMessage(find(tags)!.message, 'en')).toContain('oneway:bicycle=-1')

    const both = { highway: 'cycleway', oneway: '-1', 'oneway:bicycle': '-1' }
    expect(find(both)!.fixes[0]!.change).toEqual({
      oneway: { from: '-1', to: 'yes' },
      'oneway:bicycle': { from: '-1', to: 'yes' },
    })
  })

  test('quiet on a road centerline, when bicycles ride with the line or both ways, and for a plain footway', () => {
    expect(find({ highway: 'residential', oneway: '-1' })).toBeUndefined()
    expect(find({ highway: 'cycleway', oneway: '-1', 'oneway:bicycle': 'yes' })).toBeUndefined()
    expect(find({ highway: 'cycleway', oneway: '-1', 'oneway:bicycle': 'no' })).toBeUndefined()
    expect(find({ highway: 'footway', oneway: '-1' })).toBeUndefined()
    expect(find({ highway: 'footway', bicycle: 'yes', oneway: '-1' })).toBeDefined()
    expect(ids(validateTags({ highway: 'cycleway', oneway: '-1' }))).not.toContain(
      'oneway_reverse_way',
    )
  })
})
