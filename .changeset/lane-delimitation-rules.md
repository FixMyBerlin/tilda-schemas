---
'@tilda-geo/bicycle-infrastructure-tagging': minor
---

Fewer traffic mode questions, and the line of a lane:

- Protected cycle lane: `traffic_mode` towards the carriageway is asked only without a barrier (then parked cars must protect it). The traffic mode on the other side shows only when it is tagged. The marking towards the carriageway no longer offers `no`.
- Radfahrstreifen and Schutzstreifen get a row for the line towards the carriageway, with the line the law sets as default (`exclusive` → `solid_line`, `advisory` → `dashed_line`).
- Next to a lane only `parking` is offered as traffic mode; no parking is the default.
- New validations (Radnetz profile): `lane_marking_mismatch` (error: a Radfahrstreifen with a dashed line or a Schutzstreifen with a solid one towards the carriageway), `protected_lane_without_marking` (`marking=no` on a protected lane), `redundant_traffic_mode_parking` (`traffic_mode=parking` that TILDA reads from `parking:*` anyway, with a fix that removes it).
- Planner: a cycleway or protected lane target removes a wrong `segregated` instead of changing other tags (a track tagged `segregated=yes` became `opposite_track`). Two lines no longer add `bicycle=designated` and `foot=designated` to the cycleway line.
