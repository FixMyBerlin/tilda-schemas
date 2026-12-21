# @tilda-geo/bicycle-infrastructure-tagging

## 0.11.0

### Minor Changes

- 1685118: Cycle lanes mapped as a line of their own (`highway=cycleway`), as in tilda-geo 716fe57fc.

  - `highway=cycleway` with `cycleway:lane` or `lane` = `advisory|exclusive` and no `cycleway=*` is `cyclewayOnHighway_advisory` / `_exclusive`. Any other `cycleway=*` value wins (crossing, link, track). A road side still needs `cycleway:<side>=lane`.
  - The planner, the category questions, the extraction of a lane as a line and `planLaneFromSegregatedPath` write `cycleway=lane` + `cycleway:lane=*` (before: `lane=*`). A type that is tagged as `lane` is changed in place.
  - Required attributes: `lane` and `cycleway:lane` both count on a line of its own; the row writes `cycleway:lane`.
  - Planner: a lane on a `highway=cycleway` is no conflict (`geometry_lane_needs_road`) any more but a plan with a warning. New: `CategoryChangePlan.warnings`, `PLAN_WARNING_CODES`, `renderPlanWarning`. Show `warnings` next to the plan; they do not block it. `path` and `footway` keep the conflict.

- a333dd6: Profiles say only which attributes are required, never how they are tagged.

  - A segregated foot and cycle path (`segregated=yes`, one line) asks for `cycleway:width` and `cycleway:surface:colour` in every profile, `tilda-geo` included: TILDA reads `cycleway:width` before `width`, and the colour only from `cycleway:surface:colour`. Before, the `tilda-geo` profile asked for `width` and `surface:colour`, so a red cycleway part was tagged as a red whole way. The profile field `partWidths` is gone; a profile that needs the whole width asks for `width` in addition.
  - Every validation rule runs in every profile. The rules of source `radnetz` check how a way is mapped, not what a dataset needs; `source` only says where a rule comes from. The option `profile` of `validateTags` has no effect any more and is deprecated.

### Patch Changes

- 7340264: Docs: `RequiredAttribute.tilda` is only to show. It can be a value that does not exist in OSM (`mosaic_sett` for `surface=sett` with `sett:length=0.05`); values to write are in `options`.
- Updated dependencies [1685118]
  - @tilda-geo/bicycle-infrastructure@0.8.0

## 0.10.0

### Minor Changes

- 3ddff69: Fewer traffic mode questions, and the line of a lane:

  - Protected cycle lane: `traffic_mode` towards the carriageway is asked only without a barrier (then parked cars must protect it). The traffic mode on the other side shows only when it is tagged. The marking towards the carriageway no longer offers `no`.
  - Radfahrstreifen and Schutzstreifen get a row for the line towards the carriageway, with the line the law sets as default (`exclusive` → `solid_line`, `advisory` → `dashed_line`).
  - Next to a lane only `parking` is offered as traffic mode; no parking is the default.
  - New validations (Radnetz profile): `lane_marking_mismatch` (error: a Radfahrstreifen with a dashed line or a Schutzstreifen with a solid one towards the carriageway), `protected_lane_without_marking` (`marking=no` on a protected lane), `redundant_traffic_mode_parking` (`traffic_mode=parking` that TILDA reads from `parking:*` anyway, with a fix that removes it).
  - Planner: a cycleway or protected lane target removes a wrong `segregated` instead of changing other tags (a track tagged `segregated=yes` became `opposite_track`). Two lines no longer add `bicycle=designated` and `foot=designated` to the cycleway line.

- ea8507b: - `@tilda-geo/bicycle-infrastructure`: follows tilda-geo `develop` of 2026-11-27.
  - A separate `highway=cycleway` with `cycleway=sidepath` (or `footway=sidewalk`) is `cycleway_adjoining`.
  - `bicycle_road=no` wins over a `DE:244` sign.
  - `cyclewayOnHighwayProtected` reads the separation and the parking towards the carriageway in the riding direction of the lane. It is only a `highway=cycleway` or a `highway=path` + `bicycle=designated`.
  - Parking of the road goes to the kerb side of a lane (`traffic_mode_left` for the left lane of a one-way road).
  - A sidewalk on the road is a bikelane only with bicycle tags or a traffic sign.
  - Access values are read as in TILDA (`bicycle=official` is `designated`, lists as their most open value).
  - `fixme` can make a closed way `construction_no_access` or `blocked`.
  - New export `SIDE_OBJECT_TRANSFORMATIONS`: every side object of a road, for code that writes the tags of a side.
  - New export `carriagewaySide`: on which side of a lane the carriageway lies, in the left/right of its tags.
  - `@tilda-geo/bicycle-infrastructure-tagging`: follows the carriageway side of a lane.
    - The tag plan for a protected lane writes the separation on the carriageway side.
    - The requirement rows of a protected lane ask on the carriageway side what protects it: `separation:right` / `traffic_mode:right` where the carriageway is on the right of the lane (the left lane of a one-way road, a way of its own with `oneway=-1`). The parking, buffer and delimitation rows go to the other side. New hint `protection_road_right`.
    - A lane next to parking asks for `traffic_mode` and `buffer` on its kerb side, the left on the left lane of a one-way road. The Radnetz Berlin profile maps `nextToParking:traffic_mode_left` and `nextToParking:buffer_left`.
    - The sidepath extraction keeps every side object.
- 375d82d: The direction row is labelled „Einrichtungs- oder Zweirichtungsradweg“ on cycle tracks (separate or next to the road, shared foot and cycle paths included), as ERA 2010 names them; „Fahrtrichtung“ on lanes and other forms; „Einbahnstraße“ stays on roads. New `RequiredAttribute.label` (text id of an own label); `attributeLabel` takes the attribute to read it. Apps that pass `attribute.id` keep the plain label.
- 115dd9c: Two validations (Radnetz profile) from the Berlin cleanup of 2026-11, so mappers clean these tags when they touch a way:

  - `redundant_lane_tags` (info): sub keys of a lane or track on the road line that only repeat the default: `marking=no`, the line the law sets for the kind of lane, `buffer=no`, `separation` on a lane, `separation=no` on a track. Not on protected lanes. The fix removes them.
  - `lane_with_path_tags` (warning): `cycleway:<side>=lane` with `segregated` or `traffic_mode:*=foot`. Fixes: remove those tags, or make it a track.

- f3e80a6: A way of its own with foot traffic right next to it on the side away from the road (`traffic_mode:right=foot`, no separation there) is no longer a protected cycle lane but the cycle half of a segregated foot and cycle path, also with bollards or parking towards the road. So two lines need only `traffic_mode:right=foot`: the planner no longer suggests `segregated=yes` for them, and for a protected lane it removes the footway tag. Road sides (`cycleway:<side>=*`) keep their reading. New validation `protected_lane_foot_next_to_it` (Radnetz Berlin): a protected lane with `traffic_mode=foot` on the far side, with a fix that removes it.

### Patch Changes

- Updated dependencies [ea8507b]
- Updated dependencies [f9086d3]
- Updated dependencies [f3e80a6]
  - @tilda-geo/bicycle-infrastructure@0.7.0

## 0.9.2

### Patch Changes

- d49b36c: - `reverseTags` keeps the second side of a key. It already turned the `oneway` values (the line is redrawn, the riding direction stays), but it also swapped every `left`/`right`, so `cycleway:both:marking:left` became `…:marking:right` and `cycleway:right:separation:left` became `cycleway:left:separation:right`. Now only the side of the road swaps (`cycleway:<side>`, `sidewalk:<side>`, `parking:<side>`); a second side is read in the lane's riding direction, as in the TILDA processing, and stays, also on a lane in both directions. On a way of its own, `separation`, `marking`, `buffer` and `traffic_mode` sides stay when the way is one-way for bicycles and swap when it is two-way. This also changes `applyTagFix` for fixes with `reverseWay`.

## 0.9.1

### Patch Changes

- 7854e98: Splitting a road side (`splitSides`, used by `planExtraction`, `separateSide` and `planLaneFromSegregatedPath`) leaves keys that name their own side further in as they are: `sidewalk:bicycle:right=separate` and `sidewalk:bicycle:both=separate` no longer become broken keys like `sidewalk:left:bicycle:right`.

## 0.9.0

### Minor Changes

- 97f9c89: New: extract the bike lane from a segregated foot and cycle path that is really a sidewalk next to a bike lane on the carriageway. `canPlanLaneFromSegregatedPath(tags)` says when it fits; `planLaneFromSegregatedPath(path, road, { roadSide, pathAlongRoad, target: 'line' | 'centerline', lane })` gives the tags of the sidewalk, of the lane (as a line of its own or on the road) and of the road, plus `review` messages for what is not guessed (traffic sign, width of the whole path, `bicycle=use_sidepath`). `wayPlacement(way, road)` gives the side and drawing direction of a way next to a road.

  Fix: a plain bike lane extracted from the road as a line (`planExtraction`) keeps `cycleway=lane` and its `lane=*`, so TILDA reads it as a lane, not as a cycle track.

- 6bb9049: Line direction of cycle paths next to a road. `lineRelationToRoad` says whether the line of a way of its own runs with or against the traffic on the road side next to it, `pickSidepathRoad` picks the right road out of the roads near the way (a road that maps the side as separate before the nearest one), and the new rule `sidepath_line_against_traffic` (Radnetz profile, via `sidepathDirectionFindings` or `ValidationOptions.lineRelation`) finds `oneway=yes` / `oneway:bicycle=yes` whose line runs against the traffic; its fix reverses the way and keeps `yes`. With `RequirementOptions.lineRelation` the meaning of `yes` says "with the traffic alongside" or "against the traffic alongside". The texts of the oneway meanings speak of the line's direction ("Linienrichtung") and say to check it in the editor first.

### Patch Changes

- f5e10b1: Planning a crossing keeps the class of the way: a `highway=path` gets `path=crossing` (with `bicycle=designated` if cycling is not allowed yet), a `highway=footway` gets `footway=crossing` (with `bicycle=yes`). Only other ways become `highway=cycleway` + `cycleway=crossing`. Before, every crossing became a cycleway, also where people walk.
- bbb6980: On a road side that TILDA reads as both ways (a track with no cycling infrastructure on the other side), the oneway row offers "both ways" (`no`) first, then the direction of the side, so the buttons follow what TILDA reads.
- Updated dependencies [f5e10b1]
  - @tilda-geo/bicycle-infrastructure@0.6.1

## 0.8.0

### Minor Changes

- cd28439: The oneway row offers its values by context, and says what each one means (`RequiredAttribute.optionMeanings`, texts in `OPTION_MEANING_TEXTS` via `optionMeaningText`):

  - A way of its own offers `yes` and `no`, no longer `-1`: a way ridden against its line is reversed instead. A tagged `-1` still counts.
  - A road side offers its default and `no`. On the left of a two-way road it also offers `yes` (a left lane ridden in the line's direction), and on a one-way road open to bicycles the contraflow value.

- 429d0e7: New Radnetz rule `oneway_reverse_way`: a way of its own for cycling (not a road centerline) with `oneway:bicycle=-1`, or `oneway=-1` without `oneway:bicycle`, gets a warning to reverse the way instead. Its fix has the new flag `TagFix.reverseWay`: the app reverses the way with its own function, then `change` flips the `oneway` keys from `-1` to `yes`. `applyTagFix` reverses the tags itself (`reverseTags`).
- 1193f3a: - A road side can now be set to "Separat geführt (eigene Linie)" / "Drawn as a separate way" (`SEPARATE_KIND`, offered by `groupMappingKinds(side)` for `left` and `right`). `planForMappingChoice` plans `cycleway:<side>=separate` and removes the side's sub keys, as the extraction does. A side tagged `separate` shows it as its current state.
  - Extraction: a side marked as a crossing (`cycleway:<side>:track=crossing`, `…:lane=crossing`) gives a crossing way (`cycleway=crossing`, `path=crossing`) without `is_sidepath`. The new option `asCrossing` forces one.
  - `extractOptions(tags, { plainLanes: true })` also offers plain bike lanes, as a line and as a crossing. `ExtractOption` has the new fields `lane` and `crossing`.
  - `extractAndMergeSides` and `isCrossingSide` are new.
  - `combinedPathTags` merges a foot crossing and a bike crossing into `path=crossing` (or `path=traffic_island`).
- 0f51c11: - The `tilda-geo` profile asks for `dual_carriageway` on one-way roads too, as an optional attribute ("good to know"), like the Radnetz profile. Before, it left it out.

### Patch Changes

- 7adb7fb: A track tagged on the road with no cycling infrastructure on the other side no longer shows "one direction" as its default: TILDA reads it as both ways (`assumed_no`, tilda-geo PR 424), so the oneway row is now a guess the mapper confirms. Lanes keep their default. `cycleway_oneway_redundant` still leaves the direction of a track alone.
- Updated dependencies [518069f]
  - @tilda-geo/bicycle-infrastructure@0.6.0

## 0.7.1

### Patch Changes

- Updated dependencies [4c6aec2]
  - @tilda-geo/bicycle-infrastructure@0.5.0

## 0.7.0

### Minor Changes

- b6f2153: `mergeSelection` refuses a cycleway and a footway where only one is under construction (`different_lifecycle`): they stay two lines. `planExtraction` takes `segregatedTrack: 'twoLines'` for a segregated track whose sidewalk stays a way of its own: the new way is the cycleway line (`traffic_mode:<side>=foot` towards the sidewalk) instead of a foot and cycle path, e.g. under construction next to an open sidewalk.
- 0109207: Extracting a cycle track that is segregated from the sidewalk (`cycleway:<side>:segregated=yes`) gives a segregated foot and cycle path (`highway=path`, `bicycle=designated`, `foot=designated`, `segregated=yes`, part keys as `cycleway:*`), the same tags as `combinedPathTags`; the editor can merge an existing sidewalk into it. The new way's direction uses the key `onewayKey` asks for: on a way with foot traffic `oneway=no` + `oneway:bicycle`, as the oneway row expects, instead of `oneway`.

## 0.6.0

### Minor Changes

- 3b53138: Roads and paths under construction (`highway=construction` + `construction=<class>`) count as that class, as TILDA reads them (`transform_lifecycle_tags.lua`). The core exports `highwayClass` and `isUnderConstruction` for this. In the tagging package such a road is a road again: `isRoad`, `extractOptions`, `roadAttributes`, the category planner, road widths and the path checks use the class. A way extracted from a road under construction is under construction too (`highway=construction` + `construction=cycleway|path|footway`), and so is a foot and cycle path merged from a part under construction. `withConstruction` turns a way's tags into that form.
- 679d986: New export `onewayKey(tags)`: the key for the bicycle direction of a way of its own (`oneway:bicycle` on a way that pedestrians use too, `oneway` on a cycleway without foot traffic). The oneway row uses it, so editors need not rebuild the condition.

### Patch Changes

- Updated dependencies [3b53138]
  - @tilda-geo/bicycle-infrastructure@0.4.0

## 0.5.0

### Minor Changes

- 7bc3217: The oneway row writes `oneway:bicycle` on a `highway=cycleway` that pedestrians use too (`foot=yes|designated` or `segregated=yes`), as on footways and paths: `oneway` there would also apply to pedestrians. A cycleway without foot traffic keeps `oneway`, as StreetComplete's cycleway direction quest does. TILDA reads both keys the same.

## 0.4.0

### Minor Changes

- 58306bd: - `cycleway_oneway_redundant` only reports lanes on the road. A track may keep `cycleway:<side>:oneway`: there it also says "not in both directions".
  - `cycleway:both:oneway=yes` (or `cycleway:oneway=yes`) against the traffic of a side (`unexpected_oneway_direction`): on tracks the first fix splits it into `cycleway:left:oneway=-1` and `cycleway:right:oneway=yes`; lanes keep the fix that removes the key.
  - Roads with `oneway=-1` are checked now: `yes` on a side runs against the traffic (`cycleway_oneway_wrong.reverse_road`; lanes lose the key, tracks get `-1`), `-1` on lanes repeats the default, and with `oneway:bicycle=no` the contraflow lane is on the right (`yes`), also in `cycleway_oneway_contraflow_missing`.
  - A key that covers both sides is only checked for the sides without their own key.
  - Extracting a side reads a misread `cycleway:both:oneway=yes` as the direction of each side (`resolveSharedOneway`): the new way gets the direction of its side and the side that stays gets its own value instead of the wrong one.

## 0.3.2

### Patch Changes

- a2a6ebc: The road requirement `oneway` on roundabouts follows the wiki. Before, every road without `oneway` was assumed two-way ("Nicht getaggt = Straße mit Gegenverkehr"), also roundabouts.

  - `junction=roundabout` implies `oneway=yes` and should not be tagged: the attribute is `inherited` from `junction=roundabout`, with no check to confirm.
  - `junction=circular` requires `oneway`: the attribute is a `guess` ("TILDA nimmt yes an; bitte tagge es"), because TILDA reads it as one-way until it is tagged.
  - `oneway=no` overrides both.
  - `oneway:bicycle` is not asked for on either (also with `oneway=yes`): bicycles ride with the roundabout. A tagged `oneway:bicycle` still shows.
  - `roadWidthFromTags` uses the one-way default width for `junction=circular` too, not only for `roundabout`.

## 0.3.1

### Patch Changes

- 1c1cb52: Segregated foot and cycle path with part values (Radnetz profile): the requirement `surface_colour` only counts `cycleway:surface:colour`. A plain `surface:colour` no longer satisfies it, because only the cycleway part is of interest.

## 0.3.0

### Minor Changes

- 811846e: Radnetz rules for one-way roads with contraflow cycling (`oneway=yes` + `oneway:bicycle=no`):

  - `cycleway_oneway_wrong` asks whether `cycleway:left:oneway=yes` (or `:both:`, or without a side) is really meant, and offers `-1` for the left side as its only fix. A real `yes` is confirmed with the editor's OK, stored outside of OSM. The fixes "remove" and "set `no`" are gone: under the wiki default both kept the wrong direction or changed the meaning.
  - New `cycleway_oneway_contraflow_missing`: bicycle infrastructure on the left (`lane`, `track`, `shared_lane`, `share_busway`) without any direction. Without a tag the direction of the one-way applies, but there the left lane is usually the contraflow lane. Fixes: `-1` or `no`.

- aa5a038: `footAndCyclewaySegregated` now also accepts a cycleway with the footway on its left: `traffic_mode:left=foot` with no separation on the left. Before, only `traffic_mode:right=foot` counted. Ways are drawn in the riding direction, so a one-way cycleway cannot be reversed to put the footway on its right.

  In the tagging package:

  - When the footway is tagged on the left, the requirements row `traffic_mode_foot` is about `traffic_mode:left`.
  - `planForMappingChoice` (two lines) keeps the footway on the left and does not add `traffic_mode:right=foot`.

  tilda-geo has the same change (`d1caae60d`).

- ee76387: The riding direction follows tilda-geo `develop` (`6ec40d600`, `bac701775`) instead of the branch of tilda-geo-private#34:

  - `1` and `true` are read as `yes` for `oneway`, `oneway:bicycle` and `cycleway|sidewalk:<side>:oneway` (`normalizeOnewayTags`). A roundabout is a one-way road: both sides follow it, the left side is `not_expected`.
  - A lane or track tagged on the road without `cycleway:<side>:oneway`: the category decides its `oneway`. Lanes and `shared_lane` are `implicit_yes` (`sharedMotorVehicleLane` has `implicitOneWay` now, tilda-geo `0927094ca`); tracks and shared paths are `assumed_no`. The line direction still follows the side.
  - On a one-way road with `oneway:bicycle=no` an untagged left lane follows the road. A contraflow lane needs `cycleway:left:oneway=-1` (or `cycleway=opposite_lane`). `defaultSideRunsAgainstWay` follows, so extracting such a side writes `oneway=yes`.
  - `_lineReversed` is `false` for lines of the way itself, also with `oneway=-1`.
  - `unexpected_oneway_direction` (still on the branch) skips `sidewalk:*` and lanes with a check date (`cycleway:<side>:check_date:oneway`, `cycleway:<side>:check_date`).

  In the tagging package the Radnetz rule `cycleway_oneway_wrong` keeps reporting `cycleway:left:oneway=yes` on a one-way road with `oneway:bicycle=no`, now as an explicit heuristic.

- dfd4939: A plan entry can carry `choices`: values the mapper can pick instead of the planned one. The separation of a protected cycle lane (`separation:left`, also `cycleway:<side>:separation:left`) uses it: `bollard` stays the default, then `flex_post`, `vertical_panel`, `bump`, `fence`, `guard_rail`, `planter`, `studs` and `jersey_barrier`, ordered by use in Berlin. Every choice reaches `cyclewayOnHighwayProtected`. `PROTECTIVE_SEPARATION` has the same order now.

  In the tagging package `PlannedAdd` and `PlannedChange` pass `choices` on, so an editor can show a selection instead of writing `bollard` without asking.

- b0e9825: Protected cycle lane: the requirements ask first what protects the lane, as `cyclewayOnHighwayProtected` reads it: a barrier (`separation:left`, protective values first, `bollard` as the first one) or parked cars (`traffic_mode:left=parking`). Both rows are always shown with the hint `protection`; each is optional once the other one protects. `traffic_mode:right` is optional, and the delimitation no longer waits for `traffic_mode` on both sides. The right separation and marking and the buffers still follow parking, but a row whose key is tagged always shows (`showWhenTagged`), so a decision like `separation:left=kerb` next to parking stays visible.
- 3952d19: New rule `sidewalk_shared_path` (source `radnetz`, warning). It fires on a sidewalk (`highway=footway` + `footway=sidewalk`) with `bicycle=designated` and `foot=designated` or no `foot` tag, because that is a foot and cycle path.

  The fix sets `highway=path` and removes `footway=sidewalk`. It also adds `foot=designated` and `is_sidepath=yes` when they are missing. All other tags stay.

  `bicycle=yes|permissive` stays a sidewalk where bicycles are allowed.

### Patch Changes

- 2d7b14e: `width_part_whole` now offers two fixes: remove the part width (as before), or remove `width` and `source:width`. A path with only part widths is fine. TILDA takes its width from the part widths, and no rule complains.
- Updated dependencies [aa5a038]
- Updated dependencies [ee76387]
- Updated dependencies [dfd4939]
  - @tilda-geo/bicycle-infrastructure@0.3.0

## 0.2.0

### Minor Changes

- 883ccb4: A sidewalk where bicycles are only allowed ("Radfahrer frei": `highway=footway` + `bicycle=yes|permissive`, or `highway=path` + `foot=designated` + `bicycle=yes`, TILDA `footwayBicycleYes`) is now the foot line in `pathRole` (`part: 'foot'`), not one line for both modes. `partKind` finds it as the foot part for merging again, and `partWidthMode` offers no part widths on it.
- a86f0ff: `oneway:bicycle` in the editor helpers:

  - `reverseTags` now flips every `oneway` value that refers to the drawing direction (`oneway:bicycle`, `cycleway:<side>:oneway`, …), not only `oneway`.
  - On a way of its own, the oneway attribute is about `oneway:bicycle` when that tag is there, because TILDA reads it first. A tagged `oneway` next to it shows up in the new field `RequiredAttribute.unused`, and `attributeNote` says "… ist auch getaggt, wird aber nicht beachtet".

- 1568c56: - On `highway=footway|path`, the oneway attribute now always writes `oneway:bicycle`. Pedestrians are never one-way, but `oneway:bicycle` says that explicitly. A plain `oneway` is still read, as TILDA does.
  - `unexpected_oneway_direction` now has a message per case: `.left_with`, `.right_against`, `.both_with` and `.both_against`. Each says what the tagged value means for that side, what the default is, and when the tag is still right. Source: [Key:cycleway:right:oneway](https://wiki.openstreetmap.org/wiki/Key:cycleway:right:oneway) and its German page.

## 0.1.1

### Patch Changes

- 503c8c3: 0.1.0 was published with `"@tilda-geo/bicycle-infrastructure": "workspace:*"` and could not be installed with npm. 0.1.1 depends on `@tilda-geo/bicycle-infrastructure` 0.2.0.

## 0.1.0

### Minor Changes

- 442a95f: New package with the pure tagging logic of the iD Radnetz Berlin editor, built on `@tilda-geo/bicycle-infrastructure`:

  - `pathRole(tags)`: one definition of foot and bicycle paths (centerline, one line, two lines). Part widths only with `segregated=yes`; a cycleway whose footway is a line of its own has no part widths.
  - `planCategoryChange` / `planCategoryVariants` / `applyCategoryPlan` / `splitBothSides` / `categoryGeometryMismatch`: the category planner wrapper. Messages are codes with parameters.
  - `requiredAttributes`, `roadAttributes`, `tildaQaState`, `reminders`: the requirement engine; the data of one dataset is a profile (`@tilda-geo/bicycle-infrastructure-tagging/profiles/radnetz-berlin`).
  - Widths with the parser of the core (`width=150cm` is 1.5 m), part widths, `extractOptions` / `planExtraction` / `mergeSelection` with configurable offsets and tolerances, `cyclewayOnewayFindings`, labels and category groups as data.
  - Differences to the iD fork, because the LUA processing wins: `parking=no` gives no traffic mode, a lane is protected only by the separation values of the core, and the riding direction on a road side is the one the core derives (the left side of a one-way road runs with the road).

- b9e2960: `gapWriteKey(gap, result)` and `gapTags(gap, result, value)` give the OSM key and the tag that answer a gap of `analyzeCategoryGaps` for one road side (`lane` → `cycleway:right:lane`, and the gap `cycleway` → `cycleway:right`, which the core's `writeKeyForSide` alone would write as `cycleway:right:cycleway`). `TILDA_LABELS.de` now also has the base categories that the gaps unlock without a suffix (`category=footAndCyclewaySegregated`, `footAndCyclewayShared`, `cycleway`, `footwayBicycleYes`), taken from the legend of tilda-geo.
- 3cfdb4d: The packages are now licensed under ISC (before AGPL-3.0-or-later), and the tarballs contain the license text and a notice: the logic is ported from the LUA processing of tilda-geo (AGPL-3.0), whose rights holder FixMyCity GmbH publishes it here under ISC. Text and schemas of the repository are CC BY 4.0.
- da0b384: The results of `processBikelanes` have `lifecycle` (`construction`, `construction_no_access`, `blocked`, `temporary`): the side's own, else the one of its road, as in tilda-geo. `temporary=yes` and `cycleway|sidewalk[:<side>]:temporary=yes` are read as `lifecycle=temporary` (tilda-geo `08b1428b5`), and `construction:cycleway=*` without a side counts for the cycleway, not the road (`4138bc51f`).

  `planTagsForCategory` takes the option `lifecycle` (`construction` or `temporary`). The tagging package has mapping targets `<category>:construction` for every category and `<category>:temporary` for lanes, the protected lane, foot and cycle paths and footways with bicycles allowed, the helpers `lifecycleForSide` and `isPlainMappingTarget`, and the conflict `lifecycle_not_reached`.

- 15a895c: Mapping targets become mapping choices: a kind of infrastructure (`MAPPING_KINDS`; the paths are one kind each instead of `_adjoining` and `_isolated`) plus options that do not exclude each other: `position`, `sign`, `lines`, `lifecycle`. `mappingChoiceOptions(choice, side)` says which options a kind offers (no sign under construction, no position and no second line on a road side, `temporary` only for some kinds); `mappingOptionRows` (the rows a form shows, with labels), `resolveMappingChoice`, `normalizeMappingChoice`, `mappingChoiceId`, `mappingChoiceLabel`, `mappingKindLabel`, `mappingChoiceForCategory`, `groupMappingKinds`, `allMappingChoices` and `MAPPING_OPTION_LABELS` go with it. `planForMappingChoice(tags, choice, side)` replaces `planForMappingTarget`; plans carry `choiceId` instead of `variantId` / `mappingTargetId`. Removed: `MAPPING_TARGETS`, `MAPPING_TARGET_LABELS`, `mappingTargetById`, `mappingTargetLabel`, `mappingTargetsForCategory`, `groupMappingTargets`, `isPlainMappingTarget`, `planCategoryVariants`, the types `MappingTarget` and `MappingTargetVariant`, and the conflict `unknown_mapping_target` (now `unknown_mapping_kind`).
- dba9f01: Mapping targets: what a mapper picks in a "Change to" select.

  - `MappingTarget` = TILDA category id (unchanged) + fixed tags + label code (de/en) + group. `MAPPING_TARGETS` is derived from the category specs: shared and segregated foot and cycle paths, cycleways and footways with bicycles allowed get a `signed` (DE:240 / DE:241 / DE:237 / DE:239,1022-10) and an `unsigned` target (`traffic_sign=none` + `segregated=no|yes` / `bicycle=yes`); the two-line cycleway (`highway=cycleway` + `traffic_mode:right=foot`) is a target of `footAndCyclewaySegregated_*`, as the LUA classifies it; every other category gets one target. Full list: `docs/mapping-targets.md`.
  - Groups follow tilda-geo's map legend "Führungsform einfach": `MAPPING_TARGET_GROUPS`, `MAPPING_TARGET_GROUP_LABELS`, `groupMappingTargets`, `categoryMappingGroup`. `CATEGORY_GROUPS` of the iD fork stay.
  - `planForMappingTarget(tags, targetId, side)` plans one target. `planCategoryVariants` returns the default plan first, then one plan per mapping target of the category; plans carry `mappingTargetId`, fixed tags have the code `mapping_target`.
  - The planner follows the new core planner: no traffic sign is forced, `traffic_sign=none` is kept, `*_adjoining` sets `is_sidepath=yes`.
  - `planCategoryChange` / `planCategoryVariants` now pass the side to `categoryGeometryMismatch`, which then also reports a path or lane category on a road's centerline, a bicycle road, link, crossing or between lanes on a road side, `*_isolated` on a road side and a two-line target on a road side. `categoryGeometryMismatch(tags, target)` without a side behaves as before.
  - On a road side, foot and cycle paths get `cycleway:<side>=track`, footways with bicycles `sidewalk:<side>=yes`, `sharedBusLaneBikeWithBus` `cycleway:<side>=lane` when missing.

- 3621d9c: German and English texts for the planner: `PLAN_MESSAGES` holds a text for every plan conflict code (`PLAN_CONFLICT_CODES`) and every reason code (`PLAN_REASON_CODES`, and the stable `reasonCode` of the core for `category_requirement`). `renderPlanReason(entry, lang)` and `renderPlanConflict(conflict, lang)` fill the placeholders, and name categories by their label when you pass `categoryLabels: TILDA_LABELS.de`. Plan entries now carry the core's `reasonCode`; the `tags_not_enough` and `no_suggestion` conflicts carry `params.target` and `params.result`.
- 7ec6d4c: `planTagsForCategory` plans a road side completely, also when the side has no tags yet. Before, it wrote bare keys on the road (`cycleway=lane`, `lane=exclusive`) and even suggested `highway=cycleway`; only the tagging package's wrapper hid this.

  - The plan has a new field `remove`: `cycleway:both` (or `cycleway`) when it is split into `cycleway:left` and `cycleway:right`.
  - `cycleway:<side>` gets the value the category needs, a footway category sets `sidewalk:<side>`. New reason codes `split_both_sides` and `side_presence`.
  - On a road side the planner never changes `highway`. Of the two objects of a side (`cycleway:right`, `sidewalk:right`) it works on the one the category lives on.
  - `writeKeyForSide` without a prefix writes under `cycleway:<side>`.

  Tagging package: the wrapper uses this and drops its own side handling. `splitBothSides` is removed. `categoryForSide` takes the target category as an optional third argument to read the right object of a side.

- 408a3d6: A protected cycle lane (`cyclewayOnHighwayProtected`) can be planned on a line of its own: on `highway=cycleway` the planner adds `is_sidepath=yes` (new reason code `protected_lane_sidepath`) and the protection towards the road. `categoryGeometryMismatch` no longer reports `geometry_lane_needs_road` for it on `highway=cycleway`. On a road side the planner keeps `cycleway:<side>=lane` for a protected cycle lane instead of changing it to `track`.
- 517187e: German and English texts for the required attributes, copied from the iD Radnetz Berlin editor: `ATTRIBUTE_LABELS` (a label for every attribute id, `ATTRIBUTE_IDS` lists them), the notes and hints (`ATTRIBUTE_NOTES`, `ATTRIBUTE_HINTS`), the reminders (`REMINDER_TEXTS`, title and text), the QA states (`QA_STATE_LABELS`) and the attribute states (`ATTRIBUTE_STATE_LABELS`, `ATTRIBUTE_STATE_TEXTS`). Helpers: `attributeLabel`, `attributeNote` (the sentence below an attribute: what TILDA makes of the tag, what a missing tag means), `attributeHint`, `attributeFeedsText`, `reminderText`, `qaStateLabel`, `attributeStateLabel`.
- fc97852: `RULE_DESCRIPTIONS` and `ruleDescription(ruleId, lang)` give a plain description of every validation rule in German and English, without placeholders. For a catalogue of all rules, where most rules have no finding and so no message with values.
- 7ccdced: `deprecated_cycleway_shared` also reports `cycleway:both=shared`, `cycleway:left=shared` and `cycleway:right=shared`, as the tilda-geo processing does now. In the tagging package the finding names the key that is `shared`; the message has the new parameter `{key}`.
- 03d0fcc: New profile `@tilda-geo/bicycle-infrastructure-tagging/profiles/tilda-geo` (`tildaGeo`): the required attributes TILDA itself reads, without a dataset (no infraVelo feeds, no reminders, one width for the whole of a segregated path). `RequirementsProfile` gets the optional fields `skipAttributes` and `partWidths` (default `true`, the Radnetz behaviour).
- 2de4437: Validation rules for editors, in the subpath `@tilda-geo/bicycle-infrastructure-tagging/validation` (and the root): `validateTags(tags, options)` returns findings, `RULES` is the catalogue, `MESSAGES` and `renderMessage` give the texts in German and English, `applyTagFix` applies a fix. A rule has an id, severity, source, scope, keys and a message code with parameters; a finding adds its fixes as tag changes. 21 rules wrap the todos of tilda-geo (`processBikelanes` and `deriveRoadTodos`), 5 come from the iD Radnetz Berlin editor (part widths that do not add up, are as wide as the whole way or exist on `segregated=no`, and `cycleway:*:oneway` findings) and run with `profile: 'radnetz-berlin'`. See docs/validation-rules.md.
- d9d9351: `width_part_whole` is an `error` now and also applies with `segregated=no`: a part width as wide as the whole path (`highway=path` + `width=1` + `cycleway:width=1`) never makes sense. With `segregated=no` it replaces `width_part_unsegregated` for that way, so there is still one finding.

### Patch Changes

- ad544b0: When the planner splits `cycleway:both` (or `cycleway`) into the two sides, it moves the sub-keys too (`cycleway:both:lane=advisory` → `cycleway:left:lane=advisory` and `cycleway:right:lane=advisory`), so the way keeps one scheme. A footway with bicycles allowed on a road side no longer splits the cycleway of the road. New export `categorySidePrefix(categoryId)`: the prefix of the road side object a category lives on (`sidewalk` or `cycleway`); the tagging package uses it.
- 74c9759: Merged foot and cycle paths get the exact sum of the part widths, so they no longer trigger `width_part_sum`. `width_part_sum` no longer checks roads, where `width` is the carriageway. `pathRole` counts an untagged mode on a `highway=path` whose category is for both modes.
- 6ac4d17: `writeKeyForSide('cycleway', 'right', 'cycleway')` now returns `cycleway:right` (the road side itself) instead of `cycleway:right:cycleway`. The same holds for `sidewalk`. The planner and the gap keys use it, so plans for lanes and bus lanes no longer write `cycleway:right:cycleway`.

  `gapWriteKey` of the tagging package now simply calls it.

- Updated dependencies [cc60760]
- Updated dependencies [163ed67]
- Updated dependencies [be35255]
- Updated dependencies [0815bef]
- Updated dependencies [3cfdb4d]
- Updated dependencies [da0b384]
- Updated dependencies [f45a2fa]
- Updated dependencies [7d1aad9]
- Updated dependencies [7ec6d4c]
- Updated dependencies [ad544b0]
- Updated dependencies [ca9be72]
- Updated dependencies [408a3d6]
- Updated dependencies [bdc668b]
- Updated dependencies [529a9ce]
- Updated dependencies [009ce1c]
- Updated dependencies [7ccdced]
- Updated dependencies [c2c7cb3]
- Updated dependencies [6ac4d17]
  - @tilda-geo/bicycle-infrastructure@0.2.0
