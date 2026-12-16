/**
 * Every value the package offers for tagging is an OSM value that TILDA reads, never a value that only
 * TILDA writes (`surface=mosaic_sett`: in OSM that is `surface=sett` with `sett:length`).
 */
import { describe, expect, test } from 'bun:test'
import {
  MARKING_ALLOWED,
  SEPARATION_ALLOWED,
  SURFACE_ALLOWED,
  SURFACE_COLOR_ALLOWED,
  TRAFFIC_MODE_ALLOWED,
  analyzeCategoryGaps,
  listTargetCategories,
  parseLength,
  processBikelanes,
  type BikelaneResult,
} from '@tilda-geo/bicycle-infrastructure'
import outputSchema from '../../../schemas/bicycle-infrastructure-attributes/schema/output.schema.json' with { type: 'json' }
import categoryFixtures from '../../../schemas/bicycle-infrastructure-category/fixtures/categories.json' with { type: 'json' }
import {
  allMappingChoices,
  gapTags,
  planCategoryChange,
  planForMappingChoice,
  requiredAttributes,
  roadAttributes,
  validateTags,
  type OsmTags,
  type RequiredAttribute,
} from '../src/index.ts'
import { radnetzBerlin } from '../src/profiles/radnetz-berlin.ts'
import { tildaGeo } from '../src/profiles/tilda-geo.ts'

const PROFILES = [tildaGeo, radnetzBerlin]

/** `surface` values TILDA writes but does not read */
const TILDA_ONLY_SURFACES = outputSchema.properties.surface.enum.filter(
  (value): value is string =>
    value !== null && !(SURFACE_ALLOWED as readonly string[]).includes(value),
)

const inList = (list: readonly string[]) => (value: string) => list.includes(value)

/** What TILDA accepts, per key without its side prefix (`cycleway:right:marking:left` → `marking`) */
const ACCEPTS: [RegExp, (value: string) => boolean][] = [
  [/(^|:)surface:colour$/, inList(SURFACE_COLOR_ALLOWED)],
  [/(^|:)surface$/, inList(SURFACE_ALLOWED)],
  [/(^|:)sett:length$/, (value) => parseLength(value) !== undefined],
  [/(^|:)separation:(left|right|both)$/, inList(SEPARATION_ALLOWED)],
  // `no` is dropped, which reads the same as untagged (see `MARKING_OPTIONS`)
  [/(^|:)marking:(left|right|both)$/, inList(['no', ...MARKING_ALLOWED])],
  [/(^|:)traffic_mode:(left|right|both)$/, inList(TRAFFIC_MODE_ALLOWED)],
  [/(^|:)buffer:(left|right|both)$/, (value) => value === 'no' || parseLength(value) !== undefined],
  [/(^|:)oneway(:bicycle)?$/, inList(['yes', 'no', '-1'])],
  [/(^|:)(is_sidepath|segregated|dual_carriageway)$/, inList(['yes', 'no'])],
  // `share_busway`: a cycle lane open to buses (`sharedBusLaneBikeWithBus`)
  [/(^|:)lane$/, inList(['advisory', 'exclusive', 'share_busway'])],
]

/** `undefined`: free text or a key without a value list */
const accepts = (key: string, value: string) =>
  ACCEPTS.find(([pattern]) => pattern.test(key))?.[1](value)

const FIELDS: Record<string, keyof BikelaneResult> = {
  surface: 'surface',
  surface_colour: 'surface_color',
  separation_left: 'separation_left',
  separation_right: 'separation_right',
  marking_left: 'marking_left',
  marking_right: 'marking_right',
  traffic_mode_left: 'traffic_mode_left',
  traffic_mode_right: 'traffic_mode_right',
  buffer_left: 'buffer_left',
  buffer_right: 'buffer_right',
}

/** One way per category of the fixtures, also with `sett`, so the row `sett:length` is there */
const WAYS: OsmTags[] = (categoryFixtures as { input: OsmTags }[]).flatMap(({ input }) => [
  input,
  { ...input, surface: 'sett' },
])

interface Offer {
  tags: OsmTags
  result: BikelaneResult | undefined
  attribute: RequiredAttribute
}

function offers(withTargets: boolean): Offer[] {
  return PROFILES.flatMap((profile) =>
    WAYS.flatMap((tags) => [
      ...roadAttributes(tags, { profile }).map((attribute) => ({
        tags,
        result: undefined,
        attribute,
      })),
      ...processBikelanes(tags).flatMap((result) =>
        (withTargets ? [undefined, ...listTargetCategories()] : [undefined]).flatMap(
          (targetCategory) =>
            requiredAttributes(result, tags, { profile, targetCategory }).map((attribute) => ({
              tags,
              result,
              attribute,
            })),
        ),
      ),
    ]),
  )
}

describe('offered values are OSM values', () => {
  test('the sett sizes are values only TILDA writes, and it drops them as input', () => {
    expect(TILDA_ONLY_SURFACES).toEqual(['mosaic_sett', 'small_sett', 'large_sett'])
    for (const surface of TILDA_ONLY_SURFACES)
      expect(processBikelanes({ highway: 'cycleway', surface })[0]!.surface).toBeNull()
  })

  test('every option and default of the checklist is a value TILDA accepts', () => {
    const wrong = new Set<string>()
    const unchecked = new Set<string>()
    const seen = new Set<string>()
    for (const { attribute } of offers(true)) {
      const values = [...attribute.options]
      if (attribute.default) values.push(attribute.default.slice(attribute.key.length + 1))
      for (const value of values) {
        const ok = accepts(attribute.key, value)
        if (ok === undefined) unchecked.add(attribute.id)
        else if (!ok) wrong.add(`${attribute.key}=${value}`)
        else seen.add(attribute.id)
      }
    }
    expect([...wrong]).toEqual([])
    // A new attribute with options needs a line in `ACCEPTS`. The sign is free text in TILDA, and
    // `cycleway` of a road decides which sides exist.
    expect([...unchecked].sort()).toEqual(['cycleway', 'traffic_sign'])
    for (const id of Object.keys(FIELDS)) expect(seen.has(id), id).toBe(true)
  })

  test('TILDA reads every option back from the key it is offered for', () => {
    const wrong = new Set<string>()
    const read = new Set<string>()
    for (const { tags, result, attribute } of offers(false)) {
      const field = FIELDS[attribute.id]
      if (!field || !result) continue
      for (const option of attribute.options) {
        if (field.startsWith('marking') && option === 'no') continue
        const next = processBikelanes({ ...tags, [attribute.key]: option }).find(
          (r) => r._side === result._side && r._prefix === result._prefix,
        )
        // the value decides the category and the side has no infrastructure any more
        if (!next?._infrastructureExists) continue
        const expected = field.startsWith('buffer')
          ? option === 'no'
            ? 0
            : parseLength(option)
          : option
        if (next[field] !== expected)
          wrong.add(`${attribute.key}=${option} → ${String(next[field])}`)
        else read.add(attribute.id)
      }
    }
    expect([...wrong]).toEqual([])
    expect([...read].sort()).toEqual(Object.keys(FIELDS).sort())
  })

  test('surface=sett with the offered sett:length values gives the three sett sizes', () => {
    for (const profile of PROFILES) {
      for (const [tags, side] of [
        [{ highway: 'cycleway', surface: 'sett' }, 'self'],
        [
          { highway: 'residential', 'cycleway:right': 'track', 'cycleway:right:surface': 'sett' },
          'right',
        ],
      ] as [OsmTags, string][]) {
        const result = processBikelanes(tags).find((r) => r._side === side)!
        const row = requiredAttributes(result, tags, { profile }).find(
          (a) => a.id === 'sett_length',
        )!
        const surfaces = row.options.map(
          (option) =>
            processBikelanes({ ...tags, [row.key]: option }).find((r) => r._side === side)!.surface,
        )
        expect(surfaces).toEqual(['mosaic_sett', 'small_sett', 'large_sett'])
      }
    }
  })

  test('category questions, plans and fixes write only values TILDA accepts', () => {
    const wrong = new Set<string>()
    let checked = 0
    const check = (key: string, value: string) => {
      const ok = accepts(key, value)
      if (ok !== undefined) checked++
      if (ok === false) wrong.add(`${key}=${value}`)
    }
    const starts = WAYS.filter((tags) => tags.surface !== 'sett').flatMap((tags) =>
      processBikelanes(tags).map((result) => ({ tags, side: result._side })),
    )
    for (const { tags, side } of starts) {
      const results = processBikelanes(tags)
      analyzeCategoryGaps(tags, results).forEach(({ missing }, i) => {
        for (const gap of missing)
          for (const value of gap.values)
            for (const [k, v] of Object.entries(gapTags(gap, results[i]!, value))) check(k, v!)
      })
      for (const finding of validateTags(tags))
        for (const fix of finding.fixes) {
          for (const [k, v] of Object.entries(fix.add ?? {})) check(k, v)
          for (const [k, { to }] of Object.entries(fix.change ?? {})) check(k, to)
        }
      const plans = [
        ...listTargetCategories().map((target) => planCategoryChange(tags, target, side)),
        ...allMappingChoices().map(({ choice }) => planForMappingChoice(tags, choice, side)),
      ]
      for (const plan of plans) {
        for (const { key, value, choices } of plan.add)
          for (const v of [value, ...(choices ?? [])]) check(key, v)
        for (const { key, to, choices } of plan.change)
          for (const v of [to, ...(choices ?? [])]) check(key, v)
      }
    }
    expect([...wrong]).toEqual([])
    expect(checked).toBeGreaterThan(0)
  }, 30_000)
})
