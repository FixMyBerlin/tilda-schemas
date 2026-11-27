import { describe, expect, it } from 'bun:test'
import { highwayClass, isUnderConstruction, processBikelanes } from '../src/index.ts'
import { transformAccessValues, transformLifecycleTags } from '../src/transform/prepare-tags.ts'

describe('highwayClass', () => {
  it('is the class a way under construction will have, as transform_lifecycle_tags.lua reads it', () => {
    const tags = { highway: 'construction', construction: 'tertiary' }
    expect(isUnderConstruction(tags)).toBe(true)
    expect(highwayClass(tags)).toBe('tertiary')
    expect(highwayClass({ highway: 'construction', construction: 'cycleway' })).toBe('cycleway')
  })

  it('is highway otherwise', () => {
    expect(highwayClass({ highway: 'tertiary' })).toBe('tertiary')
    // `construction=yes` names no class: TILDA leaves the way as it is
    const unknown = { highway: 'construction', construction: 'yes' }
    expect(isUnderConstruction(unknown)).toBe(false)
    expect(highwayClass(unknown)).toBe('construction')
    expect(highwayClass({})).toBeUndefined()
  })
})

describe('transformAccessValues (transform_access_values.lua)', () => {
  const access = (tags: Record<string, string>) => {
    const copy: Record<string, string | undefined> = { ...tags }
    transformAccessValues(copy)
    return Object.fromEntries(Object.entries(copy).filter(([, v]) => v !== undefined))
  }

  it('reads unknown and optional_sidepath like no tag, official as designated', () => {
    expect(access({ highway: 'track', access: 'unknown', bicycle: 'unknown' })).toEqual({
      highway: 'track',
    })
    expect(
      access({ highway: 'secondary', bicycle: 'optional_sidepath', foot: 'official' }),
    ).toEqual({ highway: 'secondary', foot: 'designated' })
  })

  it('reads values only for others as no, values with permission as private', () => {
    expect(
      access({
        highway: 'service',
        access: 'emergency',
        vehicle: 'psv',
        motor_vehicle: 'military',
        foot: 'employees',
        bicycle: 'residents',
      }),
    ).toEqual({
      highway: 'service',
      access: 'no',
      vehicle: 'no',
      motor_vehicle: 'no',
      foot: 'private',
      bicycle: 'private',
    })
  })

  it('leaves other keys alone', () => {
    const tags = { highway: 'service', 'access:conditional': 'military', note: 'unknown' }
    expect(access(tags)).toEqual(tags)
  })

  it('reads a list as its most open value', () => {
    const cases: Record<string, string> = {
      'agricultural;destination': 'destination',
      'destination;agricultural;forestry': 'destination',
      'private;delivery': 'delivery',
      'agricultural;private': 'agricultural_or_forestry',
      'psv;emergency': 'no',
      'unknown;yes': 'yes',
      ' delivery ; destination ': 'destination',
      'forestry;agricultural': 'agricultural_or_forestry',
      'foo;bar': 'foo;bar',
    }
    for (const [value, expected] of Object.entries(cases)) {
      expect(access({ highway: 'track', vehicle: value }).vehicle, value).toBe(expected)
    }
  })
})

describe('transformLifecycleTags reads fixme (tilda-geo 752a4ec35)', () => {
  it('construction and closure reasons kept only in fixme', () => {
    const construction: Record<string, string | undefined> = {
      highway: 'cycleway',
      access: 'no',
      fixme: 'access=no und bicycle=no wegen Baustelle',
    }
    transformLifecycleTags(construction)
    expect(construction.lifecycle).toBe('construction_no_access')
    expect(construction.access).toBeUndefined()

    const blocked: Record<string, string | undefined> = {
      highway: 'footway',
      foot: 'no',
      fixme: 'Weg gesperrt',
    }
    transformLifecycleTags(blocked)
    expect(blocked.lifecycle).toBe('blocked')
  })

  it('side keys like cycleway:right:fixme are not read', () => {
    const tags: Record<string, string | undefined> = {
      highway: 'cycleway',
      access: 'no',
      'cycleway:right:fixme': 'Baustelle',
    }
    transformLifecycleTags(tags)
    expect(tags.lifecycle).toBeUndefined()
  })
})

describe('prepareTags order (roads_bikelanes_ways.lua, tilda-geo d2d1b209f)', () => {
  it('the construction prefix runs before the cycleway=opposite schema', () => {
    const results = processBikelanes({
      highway: 'residential',
      oneway: 'yes',
      'construction:cycleway': 'opposite_lane',
    })
    const left = results.find((r) => r._side === 'left' && r._prefix === 'cycleway')
    const right = results.find((r) => r._side === 'right' && r._prefix === 'cycleway')
    expect(left?.category).toBe('cyclewayOnHighway_advisoryOrExclusive')
    expect(left?.lifecycle).toBe('construction')
    expect(right?.category).toBe('data_no')
  })
})
