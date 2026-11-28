---
'@tilda-geo/bicycle-infrastructure-tagging': minor
---

The direction row is labelled „Einrichtungs- oder Zweirichtungsradweg“ on cycle tracks (separate or next to the road, shared foot and cycle paths included), as ERA 2010 names them; „Fahrtrichtung“ on lanes and other forms; „Einbahnstraße“ stays on roads. New `RequiredAttribute.label` (text id of an own label); `attributeLabel` takes the attribute to read it. Apps that pass `attribute.id` keep the plain label.
