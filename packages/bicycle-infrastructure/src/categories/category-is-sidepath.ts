/** Port of bikelanes/categories/category_is_sidepath.lua */
import type { OsmTags } from '../types.ts'

/** Only the OSM tags that mark a way as running next to a road (`is_tagged_as_sidepath`). */
export function isTaggedAsSidepath(tags: OsmTags): boolean {
  return (
    tags.is_sidepath === 'yes' ||
    tags.footway === 'sidewalk' ||
    tags.path === 'sidewalk' ||
    tags.path === 'sidepath' ||
    tags.cycleway === 'sidepath' ||
    tags.steps === 'sidewalk'
  )
}

/** The tags of `isTaggedAsSidepath`, plus the ways split off a road centerline. */
export function categoryIsSidepath(tags: OsmTags): boolean {
  return isTaggedAsSidepath(tags) || Boolean(tags._parent_highway)
}
