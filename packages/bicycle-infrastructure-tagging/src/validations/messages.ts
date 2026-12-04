import type { MessageParams, MessageRef } from './types.ts'

export type MessageLanguage = 'de' | 'en'

/**
 * The texts of all findings and fixes, by language and code. A `{name}` is replaced by the value of the
 * parameter of the message (`renderMessage`). The apps own their typography; these are plain sentences.
 */
export const MESSAGES: Record<MessageLanguage, Record<string, string>> = {
  de: {
    // tilda-geo: bikelane todos
    crossing_too_long:
      'Querung länger als 100 m, die Führungsform ist unklar. Bitte prüfen und korrigieren.',
    needs_clarification: 'Die Tags reichen nicht aus, um die Radinfrastruktur einzuordnen.',
    adjoining_or_isolated: 'Fehlt: is_sidepath=yes oder is_sidepath=no.',
    advisory_or_exclusive: 'Fehlt: Schutzstreifen (advisory) oder Radfahrstreifen (exclusive).',
    needs_clarification_track:
      'cycleway=track reicht nicht, um die Radinfrastruktur einzuordnen. Fehlt: segregated=yes oder segregated=no, oder ein Verkehrszeichen (DE:237, DE:240, DE:241).',
    mixed_cycleway_both:
      'cycleway=* oder cycleway:both=* ist mit cycleway:left / cycleway:right gemischt.',
    unexpected_highway_path:
      'Erwartet wird highway=cycleway (beschildert mit DE:237 oder unbeschildert) statt highway=path.',
    missing_traffic_sign_vehicle_destination:
      'Fehlt: traffic_sign mit „Anlieger frei“ (DE:244.1,1020-30 oder ähnlich).',
    missing_traffic_sign_244: 'Fehlt: traffic_sign=DE:244.1 oder ähnlich.',
    missing_access_tag_bicycle_road:
      'Fehlt: bicycle=designated an der Fahrradstraße (wird für das Routing gebraucht).',
    missing_traffic_sign: 'Fehlt: traffic_sign=DE:* oder traffic_sign=none.',
    malformed_traffic_sign: 'Das Verkehrszeichen-Tag muss bereinigt werden.',
    missing_access_tag_240: 'Fehlt: bicycle=designated und foot=designated.',
    missing_segregated: 'Fehlt: segregated=yes oder segregated=no.',
    unexpected_bicycle_access_on_footway:
      'Erwartet wird highway=path + bicycle=designated (DE:240) oder highway=footway + bicycle=yes (DE:239,1022-10). traffic_sign=none markiert einen unbeschilderten Weg.',
    missing_width: 'Fehlt: width.',
    unusual_width:
      'width={width} ist nicht lesbar oder ungewöhnlich groß. Wert korrigieren oder mit check_date:width=* bestätigen.',
    missing_surface: 'Fehlt: surface.',
    missing_oneway: 'Fehlt: ein ausdrückliches oneway.',
    unexpected_oneway_direction:
      '{key}={value} lässt den Radweg gegen den Verkehr seiner Seite fahren.',
    'unexpected_oneway_direction.left_with':
      '{key}=yes heißt: Links fahren Räder in Richtung des gezeichneten Weges, also gegen die Autos daneben. Ohne Tag gilt links -1, mit dem Verkehr dieser Seite. Ist das gemeint, entferne das Tag; fahren Räder dort in beide Richtungen, setze no. Nur wenn der Radweg wirklich links liegt und in Wegrichtung führt, bleibt yes.',
    'unexpected_oneway_direction.right_against':
      '{key}=-1 heißt: Rechts fahren Räder gegen die Richtung des gezeichneten Weges, also gegen die Autos daneben. Ohne Tag gilt rechts yes, mit dem Verkehr dieser Seite. Ist das gemeint, entferne das Tag; fahren Räder dort in beide Richtungen, setze no. Nur wenn der Radweg rechts wirklich gegen die Wegrichtung führt, bleibt -1.',
    'unexpected_oneway_direction.both_with':
      '{key}=yes heißt: Auf beiden Seiten fahren Räder in Richtung des gezeichneten Weges, links also gegen die Autos daneben. Ohne Tag gilt rechts yes und links -1, jeweils mit dem Verkehr. Ist das gemeint, entferne das Tag bei Radfahrstreifen; bei Radwegen im Seitenraum (track) ersetze es durch cycleway:left:oneway=-1 und cycleway:right:oneway=yes. Nur wenn beide Radwege wirklich in dieselbe Richtung führen, bleibt yes, mit einer Erklärung in note.',
    'unexpected_oneway_direction.both_against':
      '{key}=-1 heißt: Auf beiden Seiten fahren Räder gegen die Richtung des gezeichneten Weges, rechts also gegen die Autos daneben. Ohne Tag gilt rechts yes und links -1, jeweils mit dem Verkehr. Ist das gemeint, entferne das Tag. Nur wenn beide Radwege wirklich gegen die Wegrichtung führen, bleibt -1.',
    deprecated_cycleway_shared:
      '{key}=shared ist veraltet und sollte ersetzt oder entfernt werden.',
    // radnetz: widths
    width_part_sum:
      'width={width} ist nicht die Summe der Teilbreiten (cycleway:width + footway:width = {sum}).',
    width_part_whole:
      'Eine Teilbreite (cycleway:width oder footway:width) ist so breit wie der ganze Weg.',
    'width_part_whole.cycleway':
      'cycleway:width={meters} ist so breit wie der ganze Weg (width={width}). Für den Fußweg bleibt nichts.',
    'width_part_whole.footway':
      'footway:width={meters} ist so breit wie der ganze Weg (width={width}). Für den Radweg bleibt nichts.',
    width_part_unsegregated:
      'Teilbreiten ({keys}) an einem Weg mit segregated=no. Ohne Trennung gibt es nur width.',
    // radnetz: oneway
    cycleway_oneway_wrong:
      'Einbahnstraße mit Radverkehr in Gegenrichtung: Fährt man links wirklich in Richtung der Einbahnstraße (cycleway:left:oneway=yes)? Meist ist es der Gegenrichtungsstreifen, also -1.',
    'cycleway_oneway_wrong.contraflow':
      '{key}={value}: Radverkehr links in Richtung der Einbahnstraße. Ist das wirklich so? Wird links entgegen der Einbahnstraße gefahren, ist es cycleway:left:oneway=-1. Fährt man links tatsächlich in Richtung der Einbahnstraße (selten), mit OK bestätigen.',
    cycleway_oneway_contraflow_missing:
      'Einbahnstraße mit Radverkehr in Gegenrichtung (oneway:bicycle=no), links {key}={value} ohne Richtung. Ohne Angabe gilt die Richtung der Einbahnstraße. In welche Richtung wird links gefahren? Entgegen der Einbahnstraße: cycleway:left:oneway=-1.',
    'cycleway_oneway_wrong.contraflow_right':
      '{key}={value}: Radverkehr rechts in Richtung der Einbahnstraße (oneway=-1, die Straße ist gegen ihre Fahrtrichtung gezeichnet). Ist das wirklich so? Wird rechts entgegen der Einbahnstraße gefahren, ist es cycleway:right:oneway=yes. Fährt man rechts tatsächlich in Richtung der Einbahnstraße (selten), mit OK bestätigen.',
    'cycleway_oneway_wrong.reverse_road':
      '{key}=yes an einer Straße mit oneway=-1 heißt: Räder fahren in Richtung des gezeichneten Weges, also gegen die Einbahnstraße und die Autos daneben. Ohne Tag gilt auf beiden Seiten -1, mit dem Verkehr. Ist das gemeint, entferne das Tag. Ein echter Gegenrichtungsradweg braucht oneway:bicycle=no an der Straße.',
    'cycleway_oneway_contraflow_missing.right':
      'Einbahnstraße mit oneway=-1 und Radverkehr in Gegenrichtung (oneway:bicycle=no), rechts {key}={value} ohne Richtung. Ohne Angabe gilt die Richtung der Einbahnstraße. In welche Richtung wird rechts gefahren? Entgegen der Einbahnstraße: cycleway:right:oneway=yes.',
    sidewalk_shared_path:
      'Gehweg mit bicycle=designated und foot=designated: Das ist ein gemeinsamer oder getrennter Geh- und Radweg, also highway=path mit is_sidepath=yes.',
    cycleway_oneway_redundant:
      '{key}={value} ist die Richtung, in der der Radfahrstreifen dieser Seite ohnehin fährt. Bei Streifen auf der Fahrbahn ist das Tag überflüssig.',
    oneway_reverse_way:
      '{key}=-1: Radverkehr fährt gegen die Linienrichtung. Besser den Weg umdrehen, dann gilt {key}=yes und die Linie zeigt in Fahrtrichtung.',
    sidepath_line_against_traffic:
      '{key}=yes: Radverkehr fährt nur in Linienrichtung, aber die Linie läuft gegen den Verkehr auf der Straßenseite daneben. Meist ist der Weg falsch herum gezeichnet.',
    'sidepath_line_against_traffic.left':
      '{key}=yes: Radverkehr fährt nur in Linienrichtung, aber die Linie läuft gegen den Verkehr auf der linken Straßenseite daneben. Meist ist der Weg falsch herum gezeichnet.',
    'sidepath_line_against_traffic.right':
      '{key}=yes: Radverkehr fährt nur in Linienrichtung, aber die Linie läuft gegen den Verkehr auf der rechten Straßenseite daneben. Meist ist der Weg falsch herum gezeichnet.',
    // fixes
    // radnetz: lanes
    protected_lane_foot_next_to_it:
      '{key}=foot: Ein geschützter Radfahrstreifen liegt auf der Fahrbahn; auf der anderen Seite ist der Bordstein und dahinter der Gehweg. Das braucht kein Tag. Liegt der Weg im Seitenraum direkt neben dem Gehweg, ist es ein getrennter Geh- und Radweg.',
    protected_lane_without_marking:
      '{key}=no: Ein geschützter Radfahrstreifen hat fast immer eine Linie zur Fahrbahn. Bitte prüfen; die Trennung (Poller, Leitboys) gehört in separation:*.',
    lane_marking_mismatch: 'Die Linie zur Fahrbahn passt nicht zur Art des Streifens.',
    'lane_marking_mismatch.exclusive':
      '{key}={value}: Ein Radfahrstreifen (lane=exclusive) hat eine durchgezogene Linie. Gestrichelt ist ein Schutzstreifen (lane=advisory).',
    'lane_marking_mismatch.advisory':
      '{key}={value}: Ein Schutzstreifen (lane=advisory) hat eine gestrichelte Linie. Durchgezogen ist ein Radfahrstreifen (lane=exclusive).',
    redundant_traffic_mode_parking:
      '{key}=parking ist überflüssig: TILDA liest das Parken schon aus parking:* der Straße.',
    redundant_lane_tags:
      'Überflüssige Tags am Radstreifen: {keys}. Sie wiederholen nur den Standard (keine Markierung, die Linie der StVO, kein Puffer; ein Radstreifen hat keine separation).',
    lane_with_path_tags:
      'Radstreifen (lane) mit {keys}: Das sind Tags eines Radwegs im Seitenraum, TILDA liest dann keinen Radstreifen. Tags entfernen, oder ist es ein Radweg (track)?',
    'fix.remove_tags': '{keys} entfernen',
    'fix.reverse_way': 'Weg umdrehen (Richtung dann yes)',
    'fix.reverse_way_line': 'Weg umdrehen (yes bleibt)',
    'lane_from_path.traffic_sign':
      'Das Verkehrszeichen „{sign}“ galt für den Geh- und Radweg. Bitte prüfen, welches Zeichen jetzt für Gehweg und Radfahrstreifen gilt.',
    'lane_from_path.footway_width':
      'Die Breite {width} galt für den ganzen Weg und wurde entfernt. Bitte die Breite des Gehwegs erfassen.',
    'lane_from_path.road_use_sidepath':
      'An der Straße steht {keys}=use_sidepath. Mit dem Radfahrstreifen auf der Fahrbahn passt das wohl nicht mehr: bitte prüfen.',
    'fix.sidewalk_shared_path': 'Als highway=path mit is_sidepath=yes taggen',
    'fix.set_tag': '{key}={value} setzen',
    'fix.contraflow_left': '{key} entfernen und cycleway:left:oneway=-1 setzen',
    'fix.contraflow_right': '{key} entfernen und cycleway:right:oneway=yes setzen',
    'fix.split_oneway':
      '{key} durch cycleway:left:oneway=-1 und cycleway:right:oneway=yes ersetzen',
    'fix.width_part_sum': 'width={sum} setzen',
  },
  en: {
    crossing_too_long:
      'Crossing longer than 100 m, guidance form unclear. Please review and correct.',
    needs_clarification: 'The tags are not enough to categorize the bike infrastructure.',
    adjoining_or_isolated: 'Missing: is_sidepath=yes or is_sidepath=no.',
    advisory_or_exclusive: 'Missing: advisory lane or exclusive lane (cycleway:*:lane).',
    needs_clarification_track:
      'cycleway=track is not enough to categorize the bike infrastructure. Missing: segregated=yes or segregated=no, or a traffic sign (DE:237, DE:240, DE:241).',
    mixed_cycleway_both:
      'cycleway=* or cycleway:both=* is mixed with cycleway:left / cycleway:right.',
    unexpected_highway_path:
      'Expected highway=cycleway (signed DE:237 or unsigned) instead of highway=path.',
    missing_traffic_sign_vehicle_destination:
      'Missing: traffic_sign for "Anlieger frei" (DE:244.1,1020-30 or similar).',
    missing_traffic_sign_244: 'Missing: traffic_sign=DE:244.1 or similar.',
    missing_access_tag_bicycle_road:
      'Missing: bicycle=designated on the bicycle road (routing needs it).',
    missing_traffic_sign: 'Missing: traffic_sign=DE:* or traffic_sign=none.',
    malformed_traffic_sign: 'The traffic sign tag needs cleaning up.',
    missing_access_tag_240: 'Missing: bicycle=designated and foot=designated.',
    missing_segregated: 'Missing: segregated=yes or segregated=no.',
    unexpected_bicycle_access_on_footway:
      'Expected highway=path + bicycle=designated (DE:240) or highway=footway + bicycle=yes (DE:239,1022-10). traffic_sign=none marks an unsigned path.',
    missing_width: 'Missing: width.',
    unusual_width:
      'width={width} cannot be read or is unusually high. Fix the value or confirm it with check_date:width=*.',
    missing_surface: 'Missing: surface.',
    missing_oneway: 'Missing: an explicit oneway.',
    unexpected_oneway_direction:
      '{key}={value} makes the cycle path run against the traffic of its side.',
    'unexpected_oneway_direction.left_with':
      '{key}=yes means: on the left, bicycles ride in the direction of the drawn way, so against the cars next to them. Without the tag the left side is -1, with the traffic of its side. If that is what you mean, remove the tag; if bicycles ride both ways there, set no. Keep yes only if the cycle path really is on the left and runs in the direction of the way.',
    'unexpected_oneway_direction.right_against':
      '{key}=-1 means: on the right, bicycles ride against the direction of the drawn way, so against the cars next to them. Without the tag the right side is yes, with the traffic of its side. If that is what you mean, remove the tag; if bicycles ride both ways there, set no. Keep -1 only if the cycle path on the right really runs against the direction of the way.',
    'unexpected_oneway_direction.both_with':
      '{key}=yes means: on both sides, bicycles ride in the direction of the drawn way, so on the left against the cars next to them. Without the tag the right side is yes and the left side -1, each with the traffic. If that is what you mean, remove the tag on bike lanes; on cycle tracks (track) replace it with cycleway:left:oneway=-1 and cycleway:right:oneway=yes. Keep yes only if both cycle paths really run in the same direction, with an explanation in note.',
    'unexpected_oneway_direction.both_against':
      '{key}=-1 means: on both sides, bicycles ride against the direction of the drawn way, so on the right against the cars next to them. Without the tag the right side is yes and the left side -1, each with the traffic. If that is what you mean, remove the tag. Keep -1 only if both cycle paths really run against the direction of the way.',
    deprecated_cycleway_shared: '{key}=shared is deprecated and should be replaced or removed.',
    width_part_sum:
      'width={width} is not the sum of the part widths (cycleway:width + footway:width = {sum}).',
    width_part_whole:
      'A part width (cycleway:width or footway:width) is as wide as the whole path.',
    'width_part_whole.cycleway':
      'cycleway:width={meters} is as wide as the whole path (width={width}). Nothing is left for the footway.',
    'width_part_whole.footway':
      'footway:width={meters} is as wide as the whole path (width={width}). Nothing is left for the cycleway.',
    width_part_unsegregated:
      'Part widths ({keys}) on a way with segregated=no. Without a separation there is only width.',
    cycleway_oneway_wrong:
      'One-way road with contraflow cycling: do bicycles on the left really ride with the one-way (cycleway:left:oneway=yes)? Mostly it is the contraflow lane, so -1.',
    'cycleway_oneway_wrong.contraflow':
      '{key}={value}: bicycles on the left ride in the direction of the one-way road. Is that right? If they ride against the one-way on the left, it is cycleway:left:oneway=-1. If they really ride with the one-way on the left (rare), confirm with OK.',
    cycleway_oneway_contraflow_missing:
      'One-way road with contraflow cycling (oneway:bicycle=no), {key}={value} on the left without a direction. Without one, the direction of the one-way applies. Which way do bicycles ride on the left? Against the one-way: cycleway:left:oneway=-1.',
    'cycleway_oneway_wrong.contraflow_right':
      '{key}={value}: bicycles on the right ride in the direction of the one-way road (oneway=-1, the road is drawn against its direction). Is that right? If they ride against the one-way on the right, it is cycleway:right:oneway=yes. If they really ride with the one-way on the right (rare), confirm with OK.',
    'cycleway_oneway_wrong.reverse_road':
      '{key}=yes on a road with oneway=-1 means: bicycles ride in the direction of the drawn way, so against the one-way and the cars next to them. Without the tag both sides are -1, with the traffic. If that is what you mean, remove the tag. A real contraflow cycle path needs oneway:bicycle=no on the road.',
    'cycleway_oneway_contraflow_missing.right':
      'One-way road with oneway=-1 and contraflow cycling (oneway:bicycle=no), {key}={value} on the right without a direction. Without one, the direction of the one-way applies. Which way do bicycles ride on the right? Against the one-way: cycleway:right:oneway=yes.',
    sidewalk_shared_path:
      'Sidewalk with bicycle=designated and foot=designated: this is a shared or segregated foot and cycle path, so highway=path with is_sidepath=yes.',
    cycleway_oneway_redundant:
      '{key}={value} is the direction the bike lane on this side runs in anyway. For lanes on the road the tag is not needed.',
    oneway_reverse_way:
      '{key}=-1: bicycles ride against the line. Better reverse the way: then {key}=yes holds and the line points in the riding direction.',
    sidepath_line_against_traffic:
      '{key}=yes: bicycles ride only in the line’s direction, but the line runs against the traffic on the road side next to it. Most likely the way is drawn the wrong way round.',
    'sidepath_line_against_traffic.left':
      '{key}=yes: bicycles ride only in the line’s direction, but the line runs against the traffic on the left side of the road next to it. Most likely the way is drawn the wrong way round.',
    'sidepath_line_against_traffic.right':
      '{key}=yes: bicycles ride only in the line’s direction, but the line runs against the traffic on the right side of the road next to it. Most likely the way is drawn the wrong way round.',
    // radnetz: lanes
    protected_lane_foot_next_to_it:
      '{key}=foot: a protected cycle lane lies on the carriageway; on the other side is the kerb and then the footway. That needs no tag. If the way lies in the side space right next to the footway, it is a segregated foot and cycle path.',
    protected_lane_without_marking:
      '{key}=no: a protected cycle lane nearly always has a line towards the carriageway. Please check; the barrier (bollards, posts) belongs in separation:*.',
    lane_marking_mismatch: 'The line towards the carriageway does not fit the kind of lane.',
    'lane_marking_mismatch.exclusive':
      '{key}={value}: a mandatory cycle lane (lane=exclusive) has a solid line. A dashed line is an advisory lane (lane=advisory).',
    'lane_marking_mismatch.advisory':
      '{key}={value}: an advisory cycle lane (lane=advisory) has a dashed line. A solid line is a mandatory lane (lane=exclusive).',
    redundant_traffic_mode_parking:
      '{key}=parking is redundant: TILDA already reads the parking from parking:* of the road.',
    redundant_lane_tags:
      'Redundant tags on the cycle lane: {keys}. They only repeat the default (no marking, the line set by the traffic rules, no buffer; a lane has no separation).',
    lane_with_path_tags:
      'Cycle lane (lane) with {keys}: these are tags of a track beside the road, TILDA then reads no lane. Remove the tags, or is it a track?',
    'fix.remove_tags': 'Remove {keys}',
    'fix.reverse_way': 'Reverse the way (direction then yes)',
    'fix.reverse_way_line': 'Reverse the way (yes stays)',
    'lane_from_path.traffic_sign':
      'The traffic sign “{sign}” was for the foot and cycle path. Please check which signs now apply to the sidewalk and the bike lane.',
    'lane_from_path.footway_width':
      'The width {width} was for the whole path and was removed. Please map the width of the sidewalk.',
    'lane_from_path.road_use_sidepath':
      'The road has {keys}=use_sidepath. With the bike lane on the carriageway that likely no longer fits: please check.',
    'fix.sidewalk_shared_path': 'Tag as highway=path with is_sidepath=yes',
    'fix.set_tag': 'Set {key}={value}',
    'fix.contraflow_left': 'Remove {key} and set cycleway:left:oneway=-1',
    'fix.contraflow_right': 'Remove {key} and set cycleway:right:oneway=yes',
    'fix.split_oneway': 'Replace {key} with cycleway:left:oneway=-1 and cycleway:right:oneway=yes',
    'fix.width_part_sum': 'Set width={sum}',
  },
}

export function isMessageLanguage(value: string): value is MessageLanguage {
  return value === 'de' || value === 'en'
}

/** Fills the `{name}` placeholders of a text; a placeholder without a parameter stays as it is. */
export function fillTemplate(template: string, params: MessageParams | undefined): string {
  return template.replace(/\{(\w+)\}/g, (placeholder, name: string) => {
    const value = params?.[name]
    return value === undefined ? placeholder : String(value)
  })
}

/** The text of a message in a language, with its parameters filled in. An unknown code returns the code. */
export function renderMessage(message: MessageRef, language: MessageLanguage): string {
  const template = MESSAGES[language][message.code]
  if (template === undefined) return message.code
  return fillTemplate(template, message.params)
}
