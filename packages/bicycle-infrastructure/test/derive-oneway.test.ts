/**
 * Ported from tilda-geo `derive_oneway.test.lua` and `side_line_reversed.test.lua` (tilda-geo
 * `6ec40d600`, `bac701775`). The same cases on whole ways are fixtures in
 * `schemas/bicycle-infrastructure-attributes/fixtures/oneway`; this file tests the function on
 * hand-made transformed tags, like the LUA test does.
 */
import { describe, expect, test } from 'bun:test'
import { deriveOnewayDirection } from '../src/derive/derive-oneway.ts'
import { normalizeOnewayTags } from '../src/transform/prepare-tags.ts'
import type { BikelaneCategory, OsmTags } from '../src/types.ts'

const category = (implicitOneWay: boolean) => ({ implicitOneWay }) as BikelaneCategory
const noImplicit = category(false)
const implicit = category(true)

function derive(tags: OsmTags, cat: BikelaneCategory = noImplicit) {
  normalizeOnewayTags(tags)
  const { oneway, lineReversed } = deriveOnewayDirection(tags, cat)
  return { oneway, lineReversed }
}

/** @param sideOneway value of `cycleway:<side>:oneway` */
function sideTags(side: 'left' | 'right', sideOneway?: string, parent?: OsmTags): OsmTags {
  const tags: OsmTags = { highway: 'cycleway', _side: side, oneway: sideOneway }
  tags._parent = parent ?? { highway: 'secondary' }
  return tags
}

/** A lane: a category with `implicitOneWay`. */
const sideLane = (tags: OsmTags) => derive(tags, implicit)

const roadTrack = { implicitOneWay: true, position: 'adjoining' } as BikelaneCategory

describe('deriveOnewayDirection', () => {
  // tilda-geo PR 424
  describe('a track tagged on the road follows the other side', () => {
    const track = (side: 'left' | 'right', tags: OsmTags = {}) => ({
      ...sideTags(side),
      _prefix: 'cycleway',
      ...tags,
    })

    test('implicit_yes with cycling infrastructure on the other side', () => {
      expect(
        deriveOnewayDirection(track('right'), roadTrack, { otherSideHasCycling: true }).oneway,
      ).toBe('implicit_yes')
    })

    test('assumed_no without cycling infrastructure on the other side', () => {
      expect(
        deriveOnewayDirection(track('right'), roadTrack, { otherSideHasCycling: false }).oneway,
      ).toBe('assumed_no')
    })

    test('an explicit direction wins', () => {
      expect(
        deriveOnewayDirection(track('right', { oneway: 'no' }), roadTrack, {
          otherSideHasCycling: true,
        }).oneway,
      ).toBe('no')
    })

    test('not for a sidewalk or the way itself', () => {
      const context = { otherSideHasCycling: false }
      expect(
        deriveOnewayDirection(track('right', { _prefix: 'sidewalk' }), roadTrack, context).oneway,
      ).toBe('implicit_yes')
      expect(
        deriveOnewayDirection({ highway: 'cycleway', _side: 'self' }, roadTrack, context).oneway,
      ).toBe('implicit_yes')
    })
  })

  test('car_not_bike when oneway:bicycle=no and oneway=yes', () => {
    expect(derive({ oneway: 'yes', 'oneway:bicycle': 'no' }).oneway).toBe('car_not_bike')
  })

  test('car_not_bike when oneway:bicycle=no and oneway=-1', () => {
    expect(derive({ oneway: '-1', 'oneway:bicycle': 'no' }).oneway).toBe('car_not_bike')
  })

  test('assumed_no for bidirectional residential roads', () => {
    expect(derive({ highway: 'residential' }).oneway).toBe('assumed_no')
  })

  test('yes when oneway:bicycle=yes', () => {
    expect(derive({ oneway: 'no', 'oneway:bicycle': 'yes' }).oneway).toBe('yes')
  })

  describe('own geometry (`_side=self`)', () => {
    test('oneway=yes runs with the way', () => {
      expect(derive({ highway: 'cycleway', _side: 'self', oneway: 'yes' })).toEqual({
        oneway: 'yes',
        lineReversed: false,
      })
    })

    // The line points in the riding direction (`way_reversed`, tilda-geo f752a49a6)
    test('oneway=-1 is an explicit oneway, the line runs against the way', () => {
      expect(derive({ highway: 'cycleway', _side: 'self', oneway: '-1' })).toEqual({
        oneway: 'yes',
        lineReversed: true,
      })
    })

    test('oneway=1 and oneway=true are the same as yes (normalizeOnewayTags)', () => {
      expect(derive({ highway: 'cycleway', _side: 'self', oneway: 'true' })).toEqual({
        oneway: 'yes',
        lineReversed: false,
      })
      expect(derive({ highway: 'cycleway', _side: 'self', oneway: '1' })).toEqual({
        oneway: 'yes',
        lineReversed: false,
      })
    })

    test('oneway:bicycle=-1 is an explicit oneway, the line runs against the way', () => {
      expect(derive({ highway: 'cycleway', 'oneway:bicycle': '-1' })).toEqual({
        oneway: 'yes',
        lineReversed: true,
      })
    })

    test('car_not_bike: the line follows the motor vehicles', () => {
      expect(derive({ highway: 'residential', oneway: '-1', 'oneway:bicycle': 'no' })).toEqual({
        oneway: 'car_not_bike',
        lineReversed: true,
      })
      expect(derive({ highway: 'residential', oneway: 'yes', 'oneway:bicycle': 'no' })).toEqual({
        oneway: 'car_not_bike',
        lineReversed: false,
      })
    })

    test('missing oneway keeps the category default and runs with the way', () => {
      expect(derive({ highway: 'cycleway', _side: 'self' }, implicit)).toEqual({
        oneway: 'implicit_yes',
        lineReversed: false,
      })
      expect(derive({ highway: 'cycleway', _side: 'self' }, noImplicit)).toEqual({
        oneway: 'assumed_no',
        lineReversed: false,
      })
      expect(derive({ highway: 'service', _side: 'self' }, implicit)).toEqual({
        oneway: 'assumed_no',
        lineReversed: false,
      })
    })
  })

  describe('lanes tagged on the road (`_side=left|right`)', () => {
    test('default on a two-way road: right with the way, left against it', () => {
      expect(sideLane(sideTags('right'))).toEqual({ oneway: 'implicit_yes', lineReversed: false })
      expect(sideLane(sideTags('left'))).toEqual({ oneway: 'implicit_yes', lineReversed: true })
    })

    test('the documented defaults tagged explicitly give the same direction', () => {
      expect(sideLane(sideTags('right', 'yes'))).toEqual({ oneway: 'yes', lineReversed: false })
      expect(sideLane(sideTags('left', '-1'))).toEqual({ oneway: 'yes', lineReversed: true })
    })

    test('explicit tags against the default are followed literally', () => {
      expect(sideLane(sideTags('left', 'yes'))).toEqual({ oneway: 'yes', lineReversed: false })
      expect(sideLane(sideTags('right', '-1'))).toEqual({ oneway: 'yes', lineReversed: true })
    })

    test('default on a oneway=yes road: both sides with the way', () => {
      const parent = { highway: 'secondary', oneway: 'yes' }
      expect(sideLane(sideTags('right', undefined, parent))).toEqual({
        oneway: 'implicit_yes',
        lineReversed: false,
      })
      expect(sideLane(sideTags('left', undefined, parent))).toEqual({
        oneway: 'implicit_yes',
        lineReversed: false,
      })
    })

    // The wiki default on a one-way road is the direction of the road on both sides, also with
    // `oneway:bicycle=no`: a contraflow lane needs `cycleway:left:oneway=-1` (or `cycleway=opposite_lane`).
    test('oneway=yes road with oneway:bicycle=no: both sides follow the road unless tagged', () => {
      const parent = { highway: 'residential', oneway: 'yes', 'oneway:bicycle': 'no' }
      expect(sideLane(sideTags('left', undefined, parent))).toEqual({
        oneway: 'implicit_yes',
        lineReversed: false,
      })
      expect(sideLane(sideTags('left', '-1', parent))).toEqual({
        oneway: 'yes',
        lineReversed: true,
      })
      expect(sideLane(sideTags('right', undefined, parent))).toEqual({
        oneway: 'implicit_yes',
        lineReversed: false,
      })
    })

    test('oneway=-1 road with oneway:bicycle=no: both sides against the way unless tagged', () => {
      const parent = { highway: 'residential', oneway: '-1', 'oneway:bicycle': 'no' }
      expect(sideLane(sideTags('right', undefined, parent))).toEqual({
        oneway: 'implicit_yes',
        lineReversed: true,
      })
      expect(sideLane(sideTags('right', 'yes', parent))).toEqual({
        oneway: 'yes',
        lineReversed: false,
      })
    })

    test('a roundabout is a one-way road: both sides follow it', () => {
      const parent = { highway: 'secondary', junction: 'roundabout' }
      expect(sideLane(sideTags('left', undefined, parent)).lineReversed).toBe(false)
    })

    test('without a tag and context the category decides, the line still follows the side', () => {
      expect(derive(sideTags('left'), noImplicit)).toEqual({
        oneway: 'assumed_no',
        lineReversed: true,
      })
      expect(derive(sideTags('right'), noImplicit)).toEqual({
        oneway: 'assumed_no',
        lineReversed: false,
      })
    })

    test('default on a oneway=-1 road: both sides against the way', () => {
      const parent = { highway: 'secondary', oneway: '-1' }
      expect(sideLane(sideTags('right', undefined, parent))).toEqual({
        oneway: 'implicit_yes',
        lineReversed: true,
      })
      expect(sideLane(sideTags('left', undefined, parent))).toEqual({
        oneway: 'implicit_yes',
        lineReversed: true,
      })
    })

    test('two-way lanes keep the side convention', () => {
      expect(sideLane(sideTags('left', 'no'))).toEqual({ oneway: 'no', lineReversed: true })
      expect(sideLane(sideTags('right', 'no'))).toEqual({ oneway: 'no', lineReversed: false })
      const parent = { highway: 'secondary', oneway: 'yes' }
      expect(sideLane(sideTags('left', 'no', parent))).toEqual({
        oneway: 'no',
        lineReversed: true,
      })
    })

    test('does not read the oneway of the road as the oneway of the lane', () => {
      const parent = { highway: 'secondary', oneway: 'yes', 'oneway:bicycle': 'no' }
      expect(sideLane(sideTags('right', undefined, parent)).oneway).toBe('implicit_yes')
    })
  })
})
