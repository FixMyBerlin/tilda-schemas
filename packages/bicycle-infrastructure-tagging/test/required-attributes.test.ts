import { describe, expect, it } from 'bun:test'
import { processBikelanes } from '@tilda-geo/bicycle-infrastructure'
import {
  attributeLabel,
  attributeNote,
  lookupKeys,
  onewayKey,
  optionMeaningText,
  sideOnewayDefault,
} from '../src/index.ts'
import { requiredAttributes, roadAttributes } from './helpers.ts'

function resultFor(tags: Record<string, string>, side: 'self' | 'left' | 'right') {
  const result = processBikelanes(tags).find((r) => r._side === side)
  if (!result) throw new Error(`no ${side} result`)
  return result
}

function byId(attributes: ReturnType<typeof requiredAttributes>) {
  return Object.fromEntries(attributes.map((a) => [a.id, a]))
}

describe('lookupKeys', () => {
  it('reads sided keys like TILDA: side, both, plain (left only)', () => {
    expect(lookupKeys('separation:left', 'self', null)).toEqual([
      'separation:left',
      'separation:both',
      'separation',
    ])
    expect(lookupKeys('separation:right', 'self', null)).toEqual([
      'separation:right',
      'separation:both',
    ])
    expect(lookupKeys('width', 'right', 'cycleway')).toEqual([
      'cycleway:right:width',
      'cycleway:both:width',
      'cycleway:width',
    ])
  })
})

describe('requiredAttributes', () => {
  it('traffic_sign: both directions count, a single direction leaves the other one missing', () => {
    const state = (extra: Record<string, string>, base: Record<string, string>) => {
      const tags = { ...base, ...extra }
      return byId(requiredAttributes(resultFor(tags, 'self'), tags)).traffic_sign.state
    }
    const bases = [
      { highway: 'cycleway', bicycle: 'designated', foot: 'no' },
      { highway: 'path', bicycle: 'designated', foot: 'designated' },
    ]
    for (const base of bases) {
      expect(
        state({ 'traffic_sign:forward': 'DE:240', 'traffic_sign:backward': 'DE:240' }, base),
      ).toBe('ok')
      expect(state({ traffic_sign: 'DE:240' }, base)).toBe('ok')
      expect(state({ 'traffic_sign:forward': 'DE:240' }, base)).toBe('missing')
      expect(state({ 'traffic_sign:backward': 'DE:240' }, base)).toBe('missing')
    }
  })

  it('advisory lane on the right: side keys, surface from the road, parking inferred', () => {
    const tags = {
      highway: 'secondary',
      surface: 'asphalt',
      'parking:right': 'lane',
      'cycleway:right': 'lane',
      'cycleway:right:lane': 'advisory',
    }
    const attributes = byId(requiredAttributes(resultFor(tags, 'right'), tags))

    expect(attributes.width.key).toBe('cycleway:right:width')
    expect(attributes.width.state).toBe('missing')
    expect(attributes.surface.state).toBe('inherited')
    expect(attributes.surface.tilda).toBe('asphalt')
    expect(attributes.lane.state).toBe('ok')
    expect(attributes.traffic_mode_right.state).toBe('inherited')
    expect(attributes.traffic_mode_right.tilda).toBe('parking')
    expect(attributes.traffic_mode_right.source).toBe('parking:right=lane')
    // not coloured is the default
    expect(attributes.surface_colour.state).toBe('assumed')
    expect(attributes.surface_colour.tilda).toBe('no')
    // parking on the right → the buffer to it is needed
    expect(attributes.buffer_right.key).toBe('cycleway:right:buffer:right')
    // lanes run with the traffic: TILDA's default is reliable, a notice to check
    expect(attributes.oneway.state).toBe('assumed')
    expect(attributes.oneway.tilda).toBe('yes')
  })

  it('a chosen target category is no source for the tag that makes it', () => {
    const tags = { highway: 'secondary', 'cycleway:both': 'no' }
    const attributes = byId(
      requiredAttributes(resultFor(tags, 'left'), tags, 'cyclewayOnHighway_advisory'),
    )

    expect(attributes.lane.key).toBe('cycleway:left:lane')
    expect(attributes.lane.state).toBe('missing')
  })

  it('separate cycleway needs is_sidepath', () => {
    const without = { highway: 'cycleway', cycleway: 'track' }
    expect(byId(requiredAttributes(resultFor(without, 'self'), without)).is_sidepath.state).toBe(
      'missing',
    )

    const withSidepath = { ...without, is_sidepath: 'yes' }
    expect(
      byId(requiredAttributes(resultFor(withSidepath, 'self'), withSidepath)).is_sidepath.state,
    ).toBe('ok')
  })

  it('shows how TILDA sanitizes values', () => {
    const tags = {
      highway: 'cycleway',
      cycleway: 'track',
      is_sidepath: 'yes',
      surface: 'cobblestone',
      'surface:colour': 'orange',
    }
    const attributes = byId(requiredAttributes(resultFor(tags, 'self'), tags))
    expect(attributes.surface.state).toBe('ok')
    expect(attributes.surface.tilda).toBe('large_sett')
    expect(attributes.surface_colour.tilda).toBe('red')
    expect(attributes.oneway.state).toBe('guess')

    const unknown = { ...tags, surface: 'lava' }
    expect(byId(requiredAttributes(resultFor(unknown, 'self'), unknown)).surface.state).toBe(
      'ignored',
    )
  })

  it('asks for sett:length on sett', () => {
    const tags = { highway: 'cycleway', cycleway: 'track', is_sidepath: 'yes', surface: 'sett' }
    expect(byId(requiredAttributes(resultFor(tags, 'self'), tags)).sett_length.state).toBe(
      'missing',
    )
  })

  it('lists the attributes of the target category', () => {
    const tags = { highway: 'cycleway', cycleway: 'track', is_sidepath: 'yes' }
    const modes = { ...tags, 'traffic_mode:left': 'no', 'traffic_mode:right': 'no' }
    const attributes = byId(
      requiredAttributes(resultFor(modes, 'self'), modes, 'cyclewayOnHighwayProtected'),
    )
    expect(Object.keys(attributes)).toEqual(
      expect.arrayContaining([
        'separation_left',
        'marking_left',
        'traffic_mode_left',
        'traffic_mode_right',
      ]),
    )
    expect(attributes.is_sidepath).toBeUndefined()
  })

  describe('protected lane: delimitation depends on the parking side', () => {
    const base = { highway: 'cycleway', cycleway: 'track', is_sidepath: 'yes' }
    const modes = { 'traffic_mode:left': 'no', 'traffic_mode:right': 'no' }
    const idsFor = (extra: Record<string, string>, withModes = true) => {
      const tags = { ...base, ...(withModes ? modes : {}), ...extra }
      return Object.keys(
        byId(requiredAttributes(resultFor(tags, 'self'), tags, 'cyclewayOnHighwayProtected')),
      )
    }

    // what protects the lane comes first: a barrier or parked cars, one of them is enough
    it('asks what protects the lane: separation:left or traffic_mode:left, before anything else', () => {
      const tags = { ...base }
      const attributes = byId(
        requiredAttributes(resultFor(tags, 'self'), tags, 'cyclewayOnHighwayProtected'),
      )
      const ids = Object.keys(attributes)
      expect(ids.indexOf('separation_left')).toBeLessThan(ids.indexOf('traffic_mode_left'))
      // the other side does not make a protected lane: not asked
      expect(ids).not.toContain('traffic_mode_right')
      expect(attributes.separation_left).toMatchObject({
        state: 'missing',
        optional: false,
        hint: 'protection',
      })
      expect(attributes.traffic_mode_left).toMatchObject({
        state: 'missing',
        optional: false,
        hint: 'protection',
      })
      expect(attributes.separation_left.options.slice(0, 2)).toEqual(['bollard', 'flex_post'])
      expect(attributes.marking_left).toMatchObject({ state: 'missing', optional: false })
      expect(attributes.marking_left.options).not.toContain('no')
    })

    it('a barrier hides traffic_mode:left, parking makes separation:left optional', () => {
      const barrier = { ...base, 'separation:left': 'flex_post' }
      const withBarrier = byId(
        requiredAttributes(resultFor(barrier, 'self'), barrier, 'cyclewayOnHighwayProtected'),
      )
      expect(withBarrier.separation_left.state).toBe('ok')
      expect(withBarrier.traffic_mode_left).toBeUndefined()
      // a traffic mode that is tagged stays visible
      const both = { ...barrier, 'traffic_mode:left': 'parking', 'traffic_mode:right': 'foot' }
      const withBoth = byId(
        requiredAttributes(resultFor(both, 'self'), both, 'cyclewayOnHighwayProtected'),
      )
      expect(withBoth.traffic_mode_left).toMatchObject({ state: 'ok', optional: true })
      expect(withBoth.traffic_mode_right).toMatchObject({ state: 'ok', optional: true })

      const parking = { ...base, 'traffic_mode:left': 'parking', 'separation:left': 'kerb' }
      const withParking = byId(
        requiredAttributes(resultFor(parking, 'self'), parking, 'cyclewayOnHighwayProtected'),
      )
      // the kerb is a decision the mapper made: it shows, and is no longer required
      expect(withParking.separation_left).toMatchObject({
        state: 'ok',
        value: 'kerb',
        optional: true,
      })
      expect(withParking.buffer_left).toBeDefined()
    })

    it('a right delimitation that is tagged shows without parking on the right', () => {
      expect(idsFor({ 'separation:right': 'kerb' }, false)).toContain('separation_right')
      expect(idsFor({}, false)).not.toContain('separation_right')
    })

    it('without parking on the right only the left side is needed', () => {
      for (const extra of <Record<string, string>[]>[
        {},
        { 'traffic_mode:left': 'parking' },
        { 'traffic_mode:left': 'no', 'traffic_mode:right': 'no' },
      ]) {
        const ids = idsFor(extra)
        expect(ids).toEqual(expect.arrayContaining(['separation_left', 'marking_left']))
        expect(ids).not.toEqual(expect.arrayContaining(['separation_right']))
        expect(ids).not.toEqual(expect.arrayContaining(['marking_right']))
        expect(ids).not.toEqual(expect.arrayContaining(['buffer_right']))
      }
    })

    it('with parking on the right both sides are needed, the buffer only on the right', () => {
      const ids = idsFor({ 'traffic_mode:right': 'parking' })
      expect(ids).toEqual(
        expect.arrayContaining([
          'separation_left',
          'marking_left',
          'separation_right',
          'marking_right',
          'buffer_right',
        ]),
      )
      expect(ids).not.toContain('buffer_left')
    })

    it('the buffer is only asked towards parking', () => {
      expect(idsFor({})).not.toContain('buffer_left')
      expect(idsFor({ 'traffic_mode:left': 'parking' })).toContain('buffer_left')
      expect(idsFor({ 'traffic_mode:left': 'parking' })).not.toContain('buffer_right')
    })
  })

  // left/right follow the riding direction (tilda-geo e9dc14583): the carriageway can be on the right
  describe('protected lane with the carriageway on its right', () => {
    const leftLane = {
      highway: 'residential',
      oneway: 'yes',
      'parking:left': 'lane',
      'cycleway:left': 'lane',
      'cycleway:left:separation:right': 'bollard',
    }

    it('a left lane on a one-way road asks for separation:right, traffic_mode:right only without a barrier', () => {
      const attributes = byId(
        requiredAttributes(resultFor(leftLane, 'left'), leftLane, 'cyclewayOnHighwayProtected'),
      )
      const ids = Object.keys(attributes)
      expect(attributes.separation_right).toMatchObject({
        key: 'cycleway:left:separation:right',
        state: 'ok',
        hint: 'protection_road_right',
      })
      expect(attributes.marking_right.key).toBe('cycleway:left:marking:right')
      expect(attributes.traffic_mode_right).toBeUndefined()
      const parked = { ...leftLane, 'cycleway:left:separation:right': 'no' }
      const withoutBarrier = byId(
        requiredAttributes(resultFor(parked, 'left'), parked, 'cyclewayOnHighwayProtected'),
      )
      expect(withoutBarrier.traffic_mode_right).toMatchObject({
        key: 'cycleway:left:traffic_mode:right',
        state: 'missing',
        optional: false,
        hint: 'protection_road_right',
      })
      // the road's parking is on the kerb side, the left of the lane: no traffic mode row there,
      // but the buffer and delimitation
      expect(attributes.traffic_mode_left).toBeUndefined()
      expect(ids).toEqual(expect.arrayContaining(['separation_left', 'buffer_left']))
      expect(ids).not.toContain('buffer_right')
    })

    it('a way of its own with oneway=-1 has the carriageway on its right', () => {
      const tags = {
        highway: 'cycleway',
        is_sidepath: 'yes',
        oneway: '-1',
        'separation:right': 'flex_post',
      }
      const attributes = byId(
        requiredAttributes(resultFor(tags, 'self'), tags, 'cyclewayOnHighwayProtected'),
      )
      expect(attributes.separation_right).toMatchObject({
        state: 'ok',
        hint: 'protection_road_right',
      })
      expect(attributes.traffic_mode_right).toBeUndefined()
      expect(attributes.marking_right.state).toBe('missing')
      expect(attributes.separation_left).toBeUndefined()
    })

    it('a left lane next to parking on a one-way road asks for the buffer on its left', () => {
      const tags = {
        highway: 'residential',
        oneway: 'yes',
        'parking:left': 'lane',
        'cycleway:left': 'lane',
        'cycleway:left:lane': 'exclusive',
      }
      const attributes = byId(requiredAttributes(resultFor(tags, 'left'), tags))
      expect(attributes.traffic_mode_left).toMatchObject({
        state: 'inherited',
        source: 'parking:left=lane',
      })
      expect(attributes.buffer_left.key).toBe('cycleway:left:buffer:left')
      expect(attributes.traffic_mode_right).toBeUndefined()
      expect(attributes.buffer_right).toBeUndefined()
    })
  })
})

describe('lanes on the road: the line towards the carriageway', () => {
  const road = { highway: 'secondary', 'cycleway:right': 'lane' }

  it('assumes the line the law sets for the kind of lane', () => {
    for (const [lane, line] of [
      ['exclusive', 'solid_line'],
      ['advisory', 'dashed_line'],
    ]) {
      const tags = { ...road, 'cycleway:right:lane': lane! }
      const attributes = byId(requiredAttributes(resultFor(tags, 'right'), tags))
      expect(attributes.marking_left).toMatchObject({
        key: 'cycleway:right:marking:left',
        state: 'assumed',
        default: `cycleway:right:marking:left=${line}`,
        note: 'lane_marking',
      })
      expect(attributes.marking_left.options).not.toContain(line)
      expect(attributes.marking_right).toBeUndefined()
    }
  })

  it('has no line row while the kind of lane is open', () => {
    const attributes = byId(requiredAttributes(resultFor(road, 'right'), road))
    expect(attributes.marking_left).toBeUndefined()
  })

  it('offers only parking next to the lane, the default is no traffic mode', () => {
    const tags = { ...road, 'cycleway:right:lane': 'exclusive' }
    const attributes = byId(requiredAttributes(resultFor(tags, 'right'), tags))
    expect(attributes.traffic_mode_right).toMatchObject({
      state: 'assumed',
      options: ['parking'],
      note: 'traffic_mode_parking',
    })
  })
})

describe('label of the direction row', () => {
  const label = (attributes: ReturnType<typeof requiredAttributes>) =>
    attributeLabel(
      attributes.find((a) => a.id === 'oneway')!,
      'de',
    )

  it('a cycle track asks for one-way or two-way (ERA 2010), other forms for the riding direction', () => {
    const track = { highway: 'cycleway', is_sidepath: 'yes' }
    expect(label(requiredAttributes(resultFor(track, 'self'), track))).toBe(
      'Einrichtungs- oder Zweirichtungsradweg',
    )
    const shared = { highway: 'path', bicycle: 'designated', foot: 'designated', segregated: 'no' }
    expect(label(requiredAttributes(resultFor(shared, 'self'), shared))).toBe(
      'Einrichtungs- oder Zweirichtungsradweg',
    )
    const lane = {
      highway: 'secondary',
      'cycleway:right': 'lane',
      'cycleway:right:lane': 'exclusive',
    }
    expect(label(requiredAttributes(resultFor(lane, 'right'), lane))).toBe('Fahrtrichtung')
    expect(label(roadAttributes({ highway: 'residential' }))).toBe('Einbahnstraße')
  })
})

describe('defaults (WORKDOC feature 32)', () => {
  it('surface:colour on a segregated way: only cycleway:surface:colour counts (way 951489119)', () => {
    const tags = {
      bicycle: 'designated',
      foot: 'designated',
      highway: 'path',
      is_sidepath: 'yes',
      segregated: 'yes',
      oneway: 'no',
      surface: 'paving_stones',
      traffic_sign: 'none',
      'cycleway:width': '1.5',
      'cycleway:surface:colour': 'red',
    }
    const colour = byId(requiredAttributes(resultFor(tags, 'self'), tags)).surface_colour
    expect(colour.state).toBe('ok')
    expect(colour.value).toBe('red')
    expect(colour.key).toBe('cycleway:surface:colour')

    const { 'cycleway:surface:colour': _, ...rest } = tags
    const plainTags = { ...rest, 'surface:colour': 'green' }
    // a plain `surface:colour` is not the cycleway part: it is still asked for
    expect(
      byId(requiredAttributes(resultFor(plainTags, 'self'), plainTags)).surface_colour.state,
    ).toBe('assumed')

    const missing = byId(requiredAttributes(resultFor(rest, 'self'), rest)).surface_colour
    expect(missing.state).toBe('assumed')
    expect(missing.default).toBe('cycleway:surface:colour=no')
  })

  it('surface:colour: not coloured is the default, only the colours are offered', () => {
    const tags = { highway: 'cycleway', is_sidepath: 'yes' }
    const colour = byId(requiredAttributes(resultFor(tags, 'self'), tags)).surface_colour
    expect(colour.state).toBe('assumed')
    expect(colour.default).toBe('surface:colour=no')
    expect(colour.note).toBe('surface_colour')
    expect(colour.options).toEqual(['red', 'green', 'red;green'])
  })

  it('a tagged default stays a normal row', () => {
    const tags = { highway: 'cycleway', is_sidepath: 'yes', 'surface:colour': 'no' }
    const colour = byId(requiredAttributes(resultFor(tags, 'self'), tags)).surface_colour
    expect(colour.state).toBe('ok')
    expect(colour.default).toBeUndefined()
  })

  it('a track with a lane or track on the other side: runs with its side, like a lane', () => {
    const tags = { highway: 'secondary', 'cycleway:left': 'track', 'cycleway:right': 'track' }
    const left = byId(requiredAttributes(resultFor(tags, 'left'), tags)).oneway
    const right = byId(requiredAttributes(resultFor(tags, 'right'), tags)).oneway
    expect(left.state).toBe('assumed')
    expect(left.key).toBe('cycleway:left:oneway')
    expect(left.default).toBe('cycleway:left:oneway=-1')
    expect(left.note).toBe('oneway_side')
    // a left lane ridden in the line's direction is the one other direction worth tagging
    expect(left.options).toEqual(['no', 'yes'])
    expect(left.optionMeanings).toEqual({ '-1': 'with_traffic', no: 'both', yes: 'left_with_line' })
    expect(right.default).toBe('cycleway:right:oneway=yes')
    expect(right.options).toEqual(['no'])
  })

  it('oneway values by context: no -1 on a way of its own, the contraflow lane on a one-way road', () => {
    const cycleway = { highway: 'cycleway' }
    const own = byId(requiredAttributes(resultFor(cycleway, 'self'), cycleway)).oneway
    expect(own.options).toEqual(['yes', 'no'])
    expect(optionMeaningText(own, 'yes', 'de')?.label).toBe('nur in Linienrichtung')

    const oneWay = { highway: 'residential', oneway: 'yes', 'cycleway:both': 'lane' }
    const left = byId(requiredAttributes(resultFor(oneWay, 'left'), oneWay)).oneway
    expect(left.default).toBe('cycleway:left:oneway=yes')
    expect(left.options).toEqual(['no'])

    const contraflow = { ...oneWay, 'oneway:bicycle': 'no' }
    const lane = byId(requiredAttributes(resultFor(contraflow, 'left'), contraflow)).oneway
    expect(lane.options).toEqual(['no', '-1'])
    expect(optionMeaningText(lane, '-1', 'en')?.label).toBe('against the one-way')
  })

  it('a track with nothing on the other side: TILDA guesses both ways, the mapper confirms', () => {
    const tags = { highway: 'secondary', 'cycleway:left': 'no', 'cycleway:right': 'track' }
    const right = byId(requiredAttributes(resultFor(tags, 'right'), tags)).oneway
    expect(right.tilda).toBe('assumed_no')
    expect(right.state).toBe('guess')
    expect(right.default).toBeUndefined()
    // the buttons follow what TILDA reads: both ways first
    expect(right.options).toEqual(['no', 'yes'])
    const left = { highway: 'secondary', 'cycleway:left': 'track', 'cycleway:right': 'no' }
    expect(byId(requiredAttributes(resultFor(left, 'left'), left)).oneway.options).toEqual([
      'no',
      '-1',
      'yes',
    ])
  })

  it('a lane with nothing on the other side: still runs with its side', () => {
    const tags = { highway: 'secondary', 'cycleway:left': 'no', 'cycleway:right': 'lane' }
    const right = byId(requiredAttributes(resultFor(tags, 'right'), tags)).oneway
    expect(right.state).toBe('assumed')
    expect(right.default).toBe('cycleway:right:oneway=yes')
  })

  it('sideOnewayDefault: both sides of a one-way road run with the road, also with oneway:bicycle=no', () => {
    expect(sideOnewayDefault({ highway: 'residential' }, 'left')).toBe('-1')
    expect(sideOnewayDefault({ highway: 'residential' }, 'right')).toBe('yes')
    expect(sideOnewayDefault({ highway: 'residential', oneway: 'yes' }, 'left')).toBe('yes')
    expect(
      sideOnewayDefault({ highway: 'residential', oneway: 'yes', 'oneway:bicycle': 'no' }, 'left'),
    ).toBe('yes')
    expect(sideOnewayDefault({ highway: 'residential', junction: 'roundabout' }, 'left')).toBe(
      'yes',
    )
  })

  it('a separate cycleway still asks for oneway', () => {
    const tags = { highway: 'cycleway', is_sidepath: 'yes' }
    expect(byId(requiredAttributes(resultFor(tags, 'self'), tags)).oneway.state).toBe('guess')
  })

  it('one-way bicycle road: oneway:bicycle is a default too', () => {
    const tags = { highway: 'residential', bicycle_road: 'yes', oneway: 'yes' }
    const attribute = byId(requiredAttributes(resultFor(tags, 'self'), tags)).oneway_bicycle
    expect(attribute.state).toBe('assumed')
  })
})

describe('traffic signs', () => {
  it('bike lane shared with buses: 237 with "Linienverkehr frei" (1026-32)', () => {
    const tags = {
      highway: 'secondary',
      'cycleway:right': 'lane',
      'cycleway:right:traffic_sign': 'DE:237,1026-32',
    }
    const result = resultFor(tags, 'right')
    expect(result.category).toBe('sharedBusLaneBikeWithBus')
    expect(byId(requiredAttributes(result, tags)).traffic_sign.options).toContain('DE:237,1026-32')
    expect(byId(requiredAttributes(result, tags)).traffic_sign.options).not.toContain(
      'DE:237,1024-14',
    )
  })
})

describe('bicycle roads', () => {
  it('width:effective is asked for, but optional', () => {
    const tags = { highway: 'residential', bicycle_road: 'yes', traffic_sign: 'DE:244.1' }
    const attributes = byId(requiredAttributes(resultFor(tags, 'self'), tags))
    expect(attributes.width_effective.key).toBe('width:effective')
    expect(attributes.width_effective.state).toBe('missing')
    expect(attributes.width_effective.optional).toBe(true)

    const tagged = { ...tags, 'width:effective': '3.5' }
    expect(byId(requiredAttributes(resultFor(tagged, 'self'), tagged)).width_effective.state).toBe(
      'ok',
    )
  })

  it('marking=no is valid although TILDA drops it; other unknown values are ignored', () => {
    const tags = { highway: 'residential', bicycle_road: 'yes', traffic_sign: 'DE:244.1' }
    const no = { ...tags, 'marking:both': 'no' }
    const attributes = byId(requiredAttributes(resultFor(no, 'self'), no))
    expect(attributes.marking_left.state).toBe('ok')
    expect(attributes.buffer_left).toBeUndefined()

    const protectedTags = {
      highway: 'cycleway',
      cycleway: 'track',
      is_sidepath: 'yes',
      'traffic_mode:left': 'no',
      'traffic_mode:right': 'no',
      'marking:left': 'no',
    }
    const protectedAttributes = byId(
      requiredAttributes(
        resultFor(protectedTags, 'self'),
        protectedTags,
        'cyclewayOnHighwayProtected',
      ),
    )
    expect(protectedAttributes.marking_left.state).toBe('ok')

    const unknown = { ...tags, 'marking:both': 'foo' }
    expect(byId(requiredAttributes(resultFor(unknown, 'self'), unknown)).marking_left.state).toBe(
      'ignored',
    )
  })

  it('not for other categories', () => {
    const tags = { highway: 'cycleway', is_sidepath: 'yes' }
    expect(byId(requiredAttributes(resultFor(tags, 'self'), tags)).width_effective).toBeUndefined()
  })
})

describe('roadAttributes', () => {
  it('lane without parking tags: nothing next to it is assumed', () => {
    const tags = {
      highway: 'secondary',
      'cycleway:right': 'lane',
      'cycleway:right:lane': 'exclusive',
    }
    const attributes = byId(requiredAttributes(resultFor(tags, 'right'), tags))
    expect(attributes.traffic_mode_right.state).toBe('assumed')

    const noParking = { ...tags, 'parking:both': 'no' }
    const derived = byId(requiredAttributes(resultFor(noParking, 'right'), noParking))
    // parking=no gives no traffic mode, like the LUA processing: nothing is inferred
    expect(derived.traffic_mode_right.state).toBe('assumed')
    expect(derived.traffic_mode_right.source).toBeUndefined()
  })

  it('Radinfra FAQ: lanes need no marking, a missing buffer is no buffer', () => {
    const tags = {
      highway: 'secondary',
      'parking:right': 'lane',
      'cycleway:right': 'lane',
      'cycleway:right:lane': 'advisory',
    }
    const attributes = byId(requiredAttributes(resultFor(tags, 'right'), tags))
    expect(attributes.marking_right).toBeUndefined()
    expect(attributes.buffer_right.state).toBe('assumed')
  })

  it('Radinfra FAQ: the width source is asked only for a width tagged now, as source:cycleway:<side>:width', () => {
    const tags = {
      highway: 'secondary',
      'cycleway:right': 'lane',
      'cycleway:right:lane': 'advisory',
      'cycleway:right:width': '1.5',
    }
    expect(byId(requiredAttributes(resultFor(tags, 'right'), tags)).source_width).toBeUndefined()

    const attributes = byId(
      requiredAttributes(
        resultFor(tags, 'right'),
        tags,
        undefined,
        new Set(['cycleway:right:width']),
      ),
    )
    expect(attributes.source_width.key).toBe('source:cycleway:right:width')
    expect(attributes.source_width.state).toBe('missing')
    expect(attributes.source_width.optional).toBe(false)

    const withSource = { ...tags, 'source:cycleway:right:width': 'Luftbild 2026' }
    expect(
      byId(
        requiredAttributes(
          resultFor(withSource, 'right'),
          withSource,
          undefined,
          new Set(['cycleway:right:width']),
        ),
      ).source_width.state,
    ).toBe('ok')
  })

  it('oneway=no with oneway:bicycle=yes: shows oneway:bicycle, oneway only as not used', () => {
    const tags = { highway: 'cycleway', oneway: 'no', 'oneway:bicycle': 'yes' }
    const oneway = byId(requiredAttributes(resultFor(tags, 'self'), tags)).oneway
    expect(oneway.key).toBe('oneway:bicycle')
    expect(oneway.value).toBe('yes')
    expect(oneway.tagged).toEqual([{ key: 'oneway:bicycle', value: 'yes' }])
    expect(oneway.tilda).toBe('yes')
    expect(oneway.state).toBe('ok')
    expect(oneway.unused).toBe('oneway=no')
    expect(attributeNote(oneway, 'de')).toBe('oneway=no ist auch getaggt, wird aber nicht beachtet')
    // oneway:bicycle alone: TILDA reads it, nothing unused
    const alone = { highway: 'path', bicycle: 'designated', 'oneway:bicycle': 'yes' }
    const onlyBicycle = byId(requiredAttributes(resultFor(alone, 'self'), alone)).oneway
    expect(onlyBicycle.key).toBe('oneway:bicycle')
    expect(onlyBicycle.state).toBe('ok')
    expect(onlyBicycle.unused).toBeUndefined()
    // footway or path with only oneway: TILDA reads it, the row writes oneway:bicycle
    for (const highway of ['footway', 'path']) {
      const onlyOneway = { highway, bicycle: 'yes', oneway: 'yes' }
      const row = byId(requiredAttributes(resultFor(onlyOneway, 'self'), onlyOneway)).oneway
      expect(row.key).toBe('oneway:bicycle')
      expect(row.value).toBe('yes')
      expect(row.tagged).toEqual([{ key: 'oneway', value: 'yes' }])
      expect(row.state).toBe('ok')
      expect(row.unused).toBeUndefined()
    }
    // a cycleway that pedestrians use too: the row writes oneway:bicycle
    for (const extra of <Record<string, string>[]>[
      { foot: 'designated' },
      { foot: 'yes' },
      { segregated: 'yes' },
    ]) {
      const shared = { highway: 'cycleway', oneway: 'yes', ...extra }
      const row = byId(requiredAttributes(resultFor(shared, 'self'), shared)).oneway
      expect(row.key).toBe('oneway:bicycle')
      expect(row.tagged).toEqual([{ key: 'oneway', value: 'yes' }])
      expect(row.state).toBe('ok')
    }
    expect(onewayKey({ highway: 'cycleway', foot: 'designated' })).toBe('oneway:bicycle')
    expect(onewayKey({ highway: 'construction', construction: 'path' })).toBe('oneway:bicycle')
    expect(onewayKey({ highway: 'cycleway' })).toBe('oneway')
    // without oneway:bicycle a cycleway without foot traffic keeps oneway
    for (const plain of <Record<string, string>[]>[
      { highway: 'cycleway', oneway: 'yes' },
      { highway: 'cycleway', oneway: 'yes', foot: 'no' },
    ]) {
      const row = byId(requiredAttributes(resultFor(plain, 'self'), plain)).oneway
      expect(row.key).toBe('oneway')
      expect(row.unused).toBeUndefined()
    }
  })

  it('Radinfra FAQ: bicycle roads always need the marking, the buffer only with a line', () => {
    const tags = { highway: 'residential', bicycle_road: 'yes', traffic_sign: 'DE:244.1' }
    const attributes = byId(requiredAttributes(resultFor(tags, 'self'), tags))
    expect(attributes.marking_left.state).toBe('missing')
    // on the road itself, never as `cycleway:<side>:…`; there is no separation
    expect(attributes.separation_left).toBeUndefined()
    expect(attributes.separation_right).toBeUndefined()
    expect(attributes.marking_left.key).toBe('marking:left')
    expect(attributes.marking_right.key).toBe('marking:right')
    expect(attributes.buffer_left).toBeUndefined()

    const dashed = { ...tags, 'marking:both': 'dashed_line' }
    expect(byId(requiredAttributes(resultFor(dashed, 'self'), dashed)).buffer_left.state).toBe(
      'missing',
    )
  })

  it('road without oneway: two-way is assumed, not asked for', () => {
    const attributes = byId(roadAttributes({ highway: 'residential' }))
    expect(attributes.oneway.state).toBe('assumed')
    expect(attributes.oneway.tilda).toBe('no')
  })

  it('roundabout implies oneway=yes: no check, TILDA reads it from junction', () => {
    const attributes = byId(roadAttributes({ highway: 'residential', junction: 'roundabout' }))
    expect(attributes.oneway.state).toBe('inherited')
    expect(attributes.oneway.tilda).toBe('yes')
    expect(attributes.oneway.source).toBe('junction=roundabout')
  })

  it('circular junction requires oneway: TILDA guesses yes and asks for the tag', () => {
    const attributes = byId(roadAttributes({ highway: 'residential', junction: 'circular' }))
    expect(attributes.oneway.state).toBe('guess')
    expect(attributes.oneway.tilda).toBe('yes')
    expect(attributes.oneway.options).toEqual(['yes', 'no', '-1'])
  })

  it('roundabout and circular junction: oneway=no overrides, no oneway:bicycle unless tagged', () => {
    for (const junction of ['roundabout', 'circular']) {
      // bicycles ride with the roundabout: nothing to confirm, also with an explicit oneway=yes
      expect(
        byId(roadAttributes({ highway: 'residential', junction })).oneway_bicycle,
      ).toBeUndefined()
      const oneway = byId(roadAttributes({ highway: 'residential', junction, oneway: 'yes' }))
      expect(oneway.oneway.state).toBe('ok')
      expect(oneway.oneway_bicycle).toBeUndefined()
      // the rare tagged exception still shows
      expect(
        byId(roadAttributes({ highway: 'residential', junction, 'oneway:bicycle': 'no' }))
          .oneway_bicycle.state,
      ).toBe('ok')
      const twoWay = byId(roadAttributes({ highway: 'residential', junction, oneway: 'no' }))
      expect(twoWay.oneway.state).toBe('ok')
      expect(twoWay.oneway.value).toBe('no')
      expect(twoWay.oneway_bicycle).toBeUndefined()
    }
  })

  it('one-way road: oneway:bicycle and dual_carriageway, cycleway presence from any side key', () => {
    const attributes = byId(
      roadAttributes({ highway: 'residential', oneway: 'yes', 'cycleway:left': 'no' }),
    )
    // bicycles follow the one-way: a default to confirm, only `no` is offered
    expect(attributes.oneway_bicycle.state).toBe('assumed')
    expect(attributes.oneway_bicycle.default).toBe('oneway:bicycle=yes')
    expect(attributes.oneway_bicycle.options).toEqual(['no'])
    expect(attributes.dual_carriageway.state).toBe('assumed')
    expect(attributes.dual_carriageway.optional).toBe(true)
    expect(attributes.cycleway.state).toBe('ok')
    expect(attributes.cycleway.value).toBe('no')
    expect(
      byId(
        roadAttributes({ highway: 'residential', 'cycleway:left': 'no', 'cycleway:right': 'lane' }),
      ).cycleway.value,
    ).toBe('left=no, right=lane')
  })

  it('segregated foot and cycleway: the width of the cycleway part, an existing width is the whole way', () => {
    const tags = {
      highway: 'path',
      bicycle: 'designated',
      foot: 'designated',
      segregated: 'yes',
      is_sidepath: 'yes',
      width: '4',
    }
    const attributes = byId(requiredAttributes(resultFor(tags, 'self'), tags))
    expect(attributes.width).toBeUndefined()
    expect(attributes.cycleway_width.key).toBe('cycleway:width')
    expect(attributes.cycleway_width.state).toBe('missing')

    const tagged = { ...tags, 'cycleway:width': '2' }
    const edited = byId(
      requiredAttributes(resultFor(tagged, 'self'), tagged, undefined, new Set(['cycleway:width'])),
    )
    expect(edited.cycleway_width.state).toBe('ok')
    expect(edited.source_cycleway_width.key).toBe('source:cycleway:width')
    expect(edited.source_cycleway_width.state).toBe('missing')
  })

  it('segregated, but a highway=cycleway without foot access: the way is the cycleway part, so width (way 1304329604)', () => {
    const tags = {
      highway: 'cycleway',
      is_sidepath: 'yes',
      oneway: 'yes',
      segregated: 'yes',
      surface: 'paving_stones',
      traffic_sign: 'DE:241-30',
      width: '1.7',
      'source:width': 'Messung aus Punktwolke (Infra3DViewer)',
    }
    const result = resultFor(tags, 'self')
    expect(result.category).toMatch(/^footAndCyclewaySegregated/)
    const attributes = byId(requiredAttributes(result, tags))
    expect(attributes.cycleway_width).toBeUndefined()
    expect(attributes.width.key).toBe('width')
    expect(attributes.width.state).toBe('ok')
  })

  it('cycleway line of a segregated path mapped as two lines: no segregated, traffic_mode:right=foot offered with its framing', () => {
    const tags = {
      highway: 'cycleway',
      is_sidepath: 'yes',
      oneway: 'yes',
      segregated: 'yes',
      traffic_sign: 'DE:241-30',
      width: '1.7',
    }
    const attributes = byId(requiredAttributes(resultFor(tags, 'self'), tags))
    expect(attributes.segregated).toBeUndefined()
    expect(attributes.traffic_mode_foot.key).toBe('traffic_mode:right')
    expect(attributes.traffic_mode_foot.options).toEqual(['foot'])
    expect(attributes.traffic_mode_foot.optional).toBe(true)
    expect(attributes.traffic_mode_foot.hint).toBe('traffic_mode_foot')
  })

  it('cycleway line with the footway tagged on its left: the row is about traffic_mode:left', () => {
    const tags = {
      highway: 'cycleway',
      is_sidepath: 'yes',
      oneway: 'yes',
      traffic_sign: 'none',
      'traffic_mode:left': 'foot',
    }
    const row = byId(requiredAttributes(resultFor(tags, 'self'), tags)).traffic_mode_foot
    expect(row.key).toBe('traffic_mode:left')
    expect(row.value).toBe('foot')
    expect(row.state).toBe('ok')
  })

  it('one way for both modes: segregated asked, no traffic_mode', () => {
    const tags = {
      highway: 'path',
      bicycle: 'designated',
      foot: 'designated',
      is_sidepath: 'yes',
      traffic_sign: 'DE:241-30',
    }
    const attributes = byId(requiredAttributes(resultFor(tags, 'self'), tags))
    expect(attributes.segregated.state).toBe('missing')
    expect(attributes.traffic_mode_foot).toBeUndefined()
  })

  it('segregated highway=cycleway with foot=designated: both parts on this way, so cycleway:width', () => {
    const tags = {
      highway: 'cycleway',
      foot: 'designated',
      segregated: 'yes',
      is_sidepath: 'yes',
      traffic_sign: 'DE:241-30',
      width: '3',
    }
    const attributes = byId(requiredAttributes(resultFor(tags, 'self'), tags))
    expect(attributes.width).toBeUndefined()
    expect(attributes.cycleway_width.state).toBe('missing')
  })

  it('shared foot and cycle path (segregated=no): one width for both, no part width', () => {
    const tags = {
      highway: 'path',
      bicycle: 'designated',
      foot: 'designated',
      segregated: 'no',
      is_sidepath: 'yes',
      traffic_sign: 'DE:240',
    }
    const attributes = byId(requiredAttributes(resultFor(tags, 'self'), tags))
    expect(attributes.cycleway_width).toBeUndefined()
    expect(attributes.width.state).toBe('missing')
  })

  it('segregated decides over the category: DE:241 sign, but segregated=no tagged: no part width', () => {
    const tags = {
      highway: 'path',
      segregated: 'no',
      is_sidepath: 'yes',
      traffic_sign: 'DE:241-30',
      width: '3',
    }
    const attributes = byId(
      requiredAttributes(resultFor(tags, 'self'), tags, 'footAndCyclewaySegregated_adjoining'),
    )
    expect(attributes.cycleway_width).toBeUndefined()
  })

  it('footway with bicycle=designated and segregated=yes: part width', () => {
    const tags = {
      highway: 'footway',
      bicycle: 'designated',
      foot: 'designated',
      segregated: 'yes',
      is_sidepath: 'yes',
    }
    const attributes = byId(requiredAttributes(resultFor(tags, 'self'), tags))
    expect(attributes.cycleway_width.state).toBe('missing')
  })

  it('mixed traffic: no width and no width source (Leistungsbeschreibung, attribute 15)', () => {
    const attributes = byId(
      roadAttributes({ highway: 'residential', width: '7.5' }, new Set(['width'])),
    )
    expect(attributes.width).toBeUndefined()
    expect(attributes.source_width).toBeUndefined()
  })

  it('not for paths', () => {
    expect(roadAttributes({ highway: 'cycleway' })).toEqual([])
  })
})
