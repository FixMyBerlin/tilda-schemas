---
'@tilda-geo/bicycle-infrastructure': minor
'@tilda-geo/bicycle-infrastructure-tagging': minor
---

A way of its own with foot traffic right next to it on the side away from the road (`traffic_mode:right=foot`, no separation there) is no longer a protected cycle lane but the cycle half of a segregated foot and cycle path, also with bollards or parking towards the road. So two lines need only `traffic_mode:right=foot`: the planner no longer suggests `segregated=yes` for them, and for a protected lane it removes the footway tag. Road sides (`cycleway:<side>=*`) keep their reading. New validation `protected_lane_foot_next_to_it` (Radnetz Berlin): a protected lane with `traffic_mode=foot` on the far side, with a fix that removes it.
