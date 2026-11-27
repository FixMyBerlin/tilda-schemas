/**
 * Smoke tests ported from the LUA `__tests__/bikelane_categories.test.lua`.
 * Verifies the category id of the first infrastructure feature for a given tag set.
 */
import { describe, expect, test } from 'bun:test'
import { categorizeBikelane } from '../src/categories/bikelane-categories.ts'
import { processBikelanes } from '../src/index.ts'

/** Category id from categorizing the way directly (self object), or null. */
function selfCategory(tags: Record<string, string>): string | null {
  return categorizeBikelane({ ...tags })?.id ?? null
}

test('hw=cycleway + DE:241 → footAndCyclewaySegregated_adjoiningOrIsolated', () => {
  expect(selfCategory({ highway: 'cycleway', traffic_sign: 'DE:241' })).toBe(
    'footAndCyclewaySegregated_adjoiningOrIsolated',
  )
})

test('hw=footway + DE:241 → no category', () => {
  expect(selfCategory({ highway: 'footway', traffic_sign: 'DE:241' })).toBeNull()
})

test('bicycle_road=no wins over the DE:244 sign (tilda-geo bb450ac2a)', () => {
  expect(selfCategory({ highway: 'residential', traffic_sign: 'DE:244' })).toBe('bicycleRoad')
  expect(
    selfCategory({ highway: 'residential', traffic_sign: 'DE:244', bicycle_road: 'no' }),
  ).toBeNull()
})

test('hw=cycleway + DE:237 → cycleway_adjoiningOrIsolated', () => {
  expect(selfCategory({ highway: 'cycleway', traffic_sign: 'DE:237' })).toBe(
    'cycleway_adjoiningOrIsolated',
  )
})

test('service road shared (bicycle/foot designated, segregated=no) → footAndCyclewayShared_isolated', () => {
  expect(
    selfCategory({
      bicycle: 'designated',
      foot: 'designated',
      highway: 'service',
      motor_vehicle: 'no',
      segregated: 'no',
      service: 'emergency_access',
    }),
  ).toBe('footAndCyclewayShared_isolated')
})

test('hw=cycleway + is_sidepath=yes + DE:237 → cycleway_adjoining', () => {
  expect(selfCategory({ highway: 'cycleway', is_sidepath: 'yes', traffic_sign: 'DE:237' })).toBe(
    'cycleway_adjoining',
  )
})

test('hw=cycleway + is_sidepath=no + DE:237 → cycleway_isolated', () => {
  expect(selfCategory({ highway: 'cycleway', is_sidepath: 'no', traffic_sign: 'DE:237' })).toBe(
    'cycleway_isolated',
  )
})

test('bicycle road via traffic_sign DE:244', () => {
  expect(selfCategory({ highway: 'residential', traffic_sign: 'DE:244' })).toBe('bicycleRoad')
})

test('cycleway=no → no infrastructure feature emitted', () => {
  const features = processBikelanes({ highway: 'residential', cycleway: 'no' }).filter(
    (f) => f._infrastructureExists,
  )
  expect(features).toHaveLength(0)
})

test('road with cycleway:right=lane,lane=exclusive → right side cyclewayOnHighway_exclusive', () => {
  const features = processBikelanes({
    highway: 'secondary',
    'cycleway:right': 'lane',
    'cycleway:right:lane': 'exclusive',
  }).filter((f) => f._infrastructureExists)
  const right = features.find((f) => f._side === 'right')
  expect(right?.category).toBe('cyclewayOnHighway_exclusive')
})

test('protected bike lane: cycleway:right=track + separation:right=bollard + is_sidepath proxy via parent', () => {
  // A separately-tagged cycleway with physical separation on the left and motor traffic right.
  const cat = selfCategory({
    highway: 'cycleway',
    is_sidepath: 'yes',
    'separation:left': 'bollard',
  })
  expect(cat).toBe('cyclewayOnHighwayProtected')
})

describe('lane between the car lanes, also tagged on the road side', () => {
  test('the side object is no unsigned cycleway (tilda-geo 34fb8457d)', () => {
    // Berlin way 529891428
    const results = processBikelanes({
      highway: 'secondary',
      oneway: 'yes',
      lanes: '3',
      'cycleway:lanes': 'no|no|lane|no',
      'bicycle:lanes': 'yes|no|designated|yes',
      'cycleway:left': 'no',
      'cycleway:right:lane': 'advisory',
      'cycleway:right:traffic_sign': 'none',
      traffic_sign: 'none',
    })
    expect(results.find((r) => r._side === 'right')?.category).toBeUndefined()
    expect(results.find((r) => r._side === 'self')?.category).toBe('cyclewayOnHighwayBetweenLanes')
  })
})

describe('sidewalks on the road need bicycle tags (tilda-geo 94dce50da)', () => {
  const sidewalkResults = (tags: Record<string, string>) =>
    processBikelanes(tags).filter((r) => r._prefix === 'sidewalk')

  test('no bikelane without bicycle access or a sign, also with a separation or parking', () => {
    expect(sidewalkResults({ highway: 'residential', 'sidewalk:right': 'lane' })).toEqual([])
    expect(
      sidewalkResults({
        highway: 'residential',
        'sidewalk:right': 'lane',
        'sidewalk:right:separation:left': 'bump',
        'sidewalk:right:traffic_mode:left': 'parking',
      }),
    ).toEqual([])
  })

  test('a pedestrian-only sign matches no category', () => {
    const results = sidewalkResults({
      highway: 'residential',
      'sidewalk:right': 'lane',
      'sidewalk:right:traffic_sign': 'DE:239',
      'sidewalk:right:separation:left': 'bump',
    })
    expect(results.map((r) => r.category)).toEqual([])
  })

  test('no bikelane when the sidewalk is mapped separately', () => {
    expect(
      sidewalkResults({
        highway: 'residential',
        'sidewalk:right': 'separate',
        'sidewalk:right:bicycle': 'yes',
      }),
    ).toEqual([])
  })

  test('a separate highway=service with bicycle=yes and a bollard is no PBL', () => {
    expect(
      selfCategory({
        highway: 'service',
        bicycle: 'yes',
        is_sidepath: 'yes',
        'separation:left': 'bollard',
      }),
    ).not.toBe('cyclewayOnHighwayProtected')
  })
})
