---
'@tilda-geo/bicycle-infrastructure-tagging': minor
---

Profiles say only which attributes are required, never how they are tagged.

- A segregated foot and cycle path (`segregated=yes`, one line) asks for `cycleway:width` and `cycleway:surface:colour` in every profile, `tilda-geo` included: TILDA reads `cycleway:width` before `width`, and the colour only from `cycleway:surface:colour`. Before, the `tilda-geo` profile asked for `width` and `surface:colour`, so a red cycleway part was tagged as a red whole way. The profile field `partWidths` is gone; a profile that needs the whole width asks for `width` in addition.
- Every validation rule runs in every profile. The rules of source `radnetz` check how a way is mapped, not what a dataset needs; `source` only says where a rule comes from. The option `profile` of `validateTags` has no effect any more and is deprecated.
