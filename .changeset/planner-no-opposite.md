---
'@tilda-geo/bicycle-infrastructure': patch
---

The planner no longer suggests `cycleway=opposite_*` or `cycleway=sidepath` (it writes `is_sidepath=yes` for a sidepath). TILDA still reads the old contraflow schema, but a plan never writes it. Splitting `cycleway=opposite_track` puts `track` on the left side only, and `cycleway=opposite` becomes `oneway:bicycle=no`.
