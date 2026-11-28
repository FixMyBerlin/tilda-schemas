import { categorizeBikelane } from './categories/bikelane-categories.ts'
import { deriveBikelaneTodos } from './derive/bikelane-todos.ts'
import {
  bikelaneSurfaceSource,
  deriveBikelaneSurfaceTags,
} from './derive/derive-bikelane-surface-tags.ts'
import { deriveOnewayDirection, laneLeftOfLine } from './derive/derive-oneway.ts'
import { deriveBikelaneSmoothness } from './derive/derive-smoothness.ts'
import { deriveBikelaneSurface } from './derive/derive-surface.ts'
import { deriveTrafficMode } from './derive/derive-traffic-mode.ts'
import { deriveTrafficSigns } from './derive/derive-traffic-signs.ts'
import { parseWidth } from './helpers/parse-length.ts'
import { roadWidth } from './helpers/road-width.ts'
import { separation, marking, buffer, surfaceColor } from './sanitize/sanitize-road-tags.ts'
import { prepareTags } from './transform/prepare-tags.ts'
import { getTransformedObjects, BIKELANE_TRANSFORMATIONS } from './transform/transformations.ts'
/**
 * TypeScript port of Tilda's LUA bicycle-infrastructure processing.
 *
 * `processBikelanes(tags)` mirrors `bikelanes.lua`: it transforms one OSM way into its
 * self + side geometries, categorizes each, and derives the key result fields.
 * Only the category + a focused set of fields (surface, smoothness, oneway, separation,
 * buffer, marking, traffic_mode, traffic_sign, surface_color, width) are produced — these
 * cover the project's focus (Radinfrastrukturkategorie + Oberfläche + Protektion).
 *
 * Input is a plain OSM tag object (e.g. one Overpass `way.tags`). Disallowed sanitizer
 * values are normalized to `null` to match Tilda's exported GeoJSON.
 */
import type { BikelaneResult, OsmTags } from './types.ts'
import { DISALLOWED } from './types.ts'

/** Sanitizer output → exported value: DISALLOWED and undefined both become null. */
function clean<T>(value: T | undefined | typeof DISALLOWED): T | null {
  return value == null || value === DISALLOWED ? null : value
}

export function processBikelanes(objectTags: OsmTags): BikelaneResult[] {
  const results: BikelaneResult[] = []
  // Clone so the caller's tags are never mutated, then run the pre-categorization
  // transforms (lifecycle, cycleway=opposite/no schema fixes) just like roads_bikelanes.lua.
  const tags: OsmTags = { ...objectTags }
  prepareTags(tags)
  const transformed = getTransformedObjects(tags, BIKELANE_TRANSFORMATIONS)

  // Categorize all sides first: the oneway fallback of a track on the road reads the other side
  // (extract_bikelanes.lua, tilda-geo PR 424).
  const sideHasCycling = { left: false, right: false }
  const categories = transformed.map((t) => {
    t._length = tags._length
    const category = categorizeBikelane(t)
    if (
      category != null &&
      (t._side === 'left' || t._side === 'right') &&
      (category.infrastructureExists || category.id === 'separate_geometry')
    ) {
      sideHasCycling[t._side] = true
    }
    return category
  })

  for (const [index, t] of transformed.entries()) {
    const category = categories[index]
    if (category == null) continue

    const result: BikelaneResult = {
      _side: t._side ?? 'self',
      _prefix: t._prefix ?? null,
      _infrastructureExists: category.infrastructureExists,
      category: category.id,
    }

    if (category.infrastructureExists) {
      // Riding direction and line direction (tilda-geo `6ec40d600`, `bac701775`).
      const direction = deriveOnewayDirection(t, category, {
        otherSideHasCycling: sideHasCycling[t._side === 'left' ? 'right' : 'left'],
      })
      result.oneway = direction.oneway
      result._lineReversed = direction.lineReversed
      if (t._side === 'left' || t._side === 'right') {
        // Sideways offset in meters, signed relative to the published line (+ left / - right of its
        // direction). A left lane lies to the right of its line when the line runs against the way,
        // so in right-hand traffic the usual value is negative on both sides of the road.
        result.offset = ((laneLeftOfLine(t) ? 1 : -1) * roadWidth(t._parent ?? tags)) / 2
      }
      // The side's own lifecycle wins, else it gets the lifecycle of its road
      result.lifecycle = t.lifecycle ?? tags.lifecycle ?? null
      result.width = parseWidth(t.width) ?? null
      result.surface_color = clean(surfaceColor(t))
      result.separation_left = clean(separation(t, 'left'))
      result.separation_right = clean(separation(t, 'right'))
      result.buffer_left = clean(buffer(t, 'left'))
      result.buffer_right = clean(buffer(t, 'right'))
      result.marking_left = clean(marking(t, 'left'))
      result.marking_right = clean(marking(t, 'right'))

      const tm = deriveTrafficMode(t, t._parent ?? tags, category.id)
      result.traffic_mode_left = tm.traffic_mode_left ?? null
      result.traffic_mode_right = tm.traffic_mode_right ?? null

      const ts = deriveTrafficSigns(t)
      result.traffic_sign = ts.traffic_sign ?? null

      // `surface:bicycle*` and the directional values first, then the usual derivations
      const surfaceTags = deriveBikelaneSurfaceTags(t, category)
      const surf = deriveBikelaneSurface(surfaceTags.tags, category)
      result.surface = surf.surface ?? null
      result.surface_source = bikelaneSurfaceSource(surfaceTags, surf.surface_source) ?? null
      result.surface_confidence = surf.surface_confidence ?? null

      const smooth = deriveBikelaneSmoothness(surfaceTags.tags, category)
      result.smoothness = smooth.smoothness ?? null
      result.smoothness_source = smooth.smoothness_source ?? null
      result.smoothness_confidence = smooth.smoothness_confidence ?? null

      const todo = deriveBikelaneTodos(t, {
        category: category.id,
        width: result.width,
        surface: result.surface,
        surface_source: result.surface_source,
        oneway: result.oneway,
        implicitOneWayConfidence: category.implicitOneWayConfidence,
      })
      result.todos = todo.todos
      if (todo.todoTagFixes) result.todoTagFixes = todo.todoTagFixes
    }

    results.push(result)
  }

  return results
}

export type { BikelaneResult, OsmTags } from './types.ts'
export { BIKELANE_TODOS, deriveBikelaneTodos, isUnusualWidth } from './derive/bikelane-todos.ts'
export type {
  BikelaneTodoDefinition,
  BikelaneTodoResult,
  BikelaneTodos,
  TodoTagFix,
} from './derive/bikelane-todos.ts'
export { ROAD_TODOS, deriveRoadTodos } from './derive/road-todos.ts'
export type { RoadTodoDefinition, RoadTodoResult } from './derive/road-todos.ts'
export { parseLength, parseWidth } from './helpers/parse-length.ts'
// Value lists of the sanitizers, so tools offer exactly the values the processing accepts.
export {
  MARKING_ALLOWED,
  PROTECTIVE_SEPARATION,
  SEPARATION_ALLOWED,
  SURFACE_COLOR_ALLOWED,
  TRAFFIC_MODE_ALLOWED,
} from './sanitize/sanitize-road-tags.ts'
export { SURFACE_ALLOWED } from './sanitize/sanitize-surface.ts'
export {
  DIRECTIONAL_PARKING_INFERENCE_CATEGORIES,
  PARKING_ALLOWED,
} from './derive/derive-traffic-mode.ts'
// The side default of the processing (tilda-geo `6ec40d600`) and the carriageway side of a lane
// (tilda-geo e9dc14583), for editors
export { carriagewaySide, defaultSideRunsAgainstWay } from './derive/derive-oneway.ts'
export { categorizeBikelane, CATEGORY_DEFINITIONS } from './categories/bikelane-categories.ts'
export { analyzeCategoryGaps } from './categories/analyze-category-gaps.ts'
export type { CategoryGap, CategoryGapResult } from './categories/analyze-category-gaps.ts'
export {
  categorySignOptions,
  listTargetCategories,
  categorySidePrefix,
  planTagsForCategory,
  planTagVariantsForCategory,
  TAG_REASON_CODES,
  writeKeyForSide,
  UnknownTargetCategoryError,
} from './categories/plan-tags-for-category.ts'
export type {
  CategorySignOptions,
  CategoryTagPlan,
  CategoryTagPlanVariant,
  CategoryTagPlanVariantId,
  ListTargetCategoriesOptions,
  PlanTagsForCategoryOptions,
  PlanLifecycle,
  TagChangeEntry,
  TagConflictEntry,
  TagPlanEntry,
  TagReason,
  TagReasonCode,
} from './categories/plan-tags-for-category.ts'
export {
  CATEGORY_SPECS,
  isIncompleteCategoryId,
  specsWithGapDiscriminators,
} from './categories/category-specs.ts'
export type { CategorySpec, GapDiscriminator } from './categories/category-specs.ts'
export {
  getTransformedObjects,
  BIKELANE_TRANSFORMATIONS,
  SIDE_OBJECT_TRANSFORMATIONS,
} from './transform/transformations.ts'
export { highwayClass, isUnderConstruction, prepareTags } from './transform/prepare-tags.ts'
// The highway taxonomy is part of the public domain model (ported from highway_classes.lua).
// Re-exported so downstream tools (e.g. the Overpass query builder) use one source of truth.
export {
  TRUNK_MOTORWAY_CLASSES,
  MAJOR_ROAD_CLASSES,
  MINOR_ROAD_CLASSES,
  PATH_CLASSES,
  SIDEPATH_HIGHWAY_CLASSES,
  ALLOWED_HIGHWAYS,
} from './helpers/highway-classes.ts'
