---
'@tilda-geo/bicycle-infrastructure-tagging': minor
---

Two validations (Radnetz profile) from the Berlin cleanup of 2026-11, so mappers clean these tags when they touch a way:

- `redundant_lane_tags` (info): sub keys of a lane or track on the road line that only repeat the default: `marking=no`, the line the law sets for the kind of lane, `buffer=no`, `separation` on a lane, `separation=no` on a track. Not on protected lanes. The fix removes them.
- `lane_with_path_tags` (warning): `cycleway:<side>=lane` with `segregated` or `traffic_mode:*=foot`. Fixes: remove those tags, or make it a track.
