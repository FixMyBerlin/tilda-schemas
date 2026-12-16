---
'@tilda-geo/bicycle-infrastructure': minor
'@tilda-geo/bicycle-infrastructure-tagging': minor
---

Cycle lanes mapped as a line of their own (`highway=cycleway`), as in tilda-geo 716fe57fc.

- `highway=cycleway` with `cycleway:lane` or `lane` = `advisory|exclusive` and no `cycleway=*` is `cyclewayOnHighway_advisory` / `_exclusive`. Any other `cycleway=*` value wins (crossing, link, track). A road side still needs `cycleway:<side>=lane`.
- The planner, the category questions, the extraction of a lane as a line and `planLaneFromSegregatedPath` write `cycleway=lane` + `cycleway:lane=*` (before: `lane=*`). A type that is tagged as `lane` is changed in place.
- Required attributes: `lane` and `cycleway:lane` both count on a line of its own; the row writes `cycleway:lane`.
- Planner: a lane on a `highway=cycleway` is no conflict (`geometry_lane_needs_road`) any more but a plan with a warning. New: `CategoryChangePlan.warnings`, `PLAN_WARNING_CODES`, `renderPlanWarning`. Show `warnings` next to the plan; they do not block it. `path` and `footway` keep the conflict.
