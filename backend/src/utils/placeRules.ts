// What a visitor may not do at a place (31 Dec: the ad trip Zagreb → Split said "swim beneath cascading travertine
// waterfalls" at Krka, where that has been banned since 2021; the writer knows the old photos, not the rule).
//
// MAINTAINED BY HAND, SHORT ON PURPOSE. Every rule has two independent sources (`sources`, checked on `checked`); a rule
// with one source, or one that only holds in some months, does not belong here.
import { foldName } from './gemFilter';
import { kmBetween, type LatLng } from './routeGems';

export interface PlaceRule {
  id: string;
  at: LatLng;
  /** The place in a text (folded, see foldName), and names that look like it but are somewhere else. */
  place: RegExp;
  notPlace?: RegExp;
  /** What is not allowed there, in our six languages (folded). */
  action: RegExp;
  /** A sentence with this is about the allowed way (the bus, on foot). */
  unless?: RegExp;
  /** The rule as the writer gets it. */
  says: string;
  sources: [string, string];
  checked: string;
}

const SWIM = /\b(swim|swims|swimming|bathe|bathing|(take|for) a [a-z ]{0,12}dip|zwem\w*|gezwommen|schwimm\w*|baden|badestopp|badepause|baign\w*|nager|nage|nuot\w*|bagno|nadar|nada|banarse|banate|bano)\b/;
const DRIVE = /\b(drive|drives|driving|by car|rij|rijd|rijdt|rijden|autorit|met de auto|fahr|fahre|fahren|fahrt|autofahrt|mit dem auto|conduis\w*|conduire|roule\w*|en voiture|conduc\w*|en coche|guida|guidare|guidate|in auto|in macchina)\b/;

export const PLACE_RULES: PlaceRule[] = [
  {
    id: 'krka-swim',
    at: { lat: 43.8053, lng: 15.9644 },
    place: /\bkrka\b|\bskradinski buk\b|\broski slap\b/,
    // Slovenia has a river Krka too, where swimming is fine.
    notPlace: /\b(slovenia|slovenie|slowenien|eslovenia|slovenija|zuzemberk|novo mesto|otocec|kostanjevica)\b/,
    action: SWIM,
    says: 'Visitors may not swim in Krka National Park (Croatia), since 1 January 2021: never suggest swimming at Krka, Skradinski Buk or Roški Slap.',
    sources: ['https://npkrka.hr/en_us/2020/01/17/na-snagu-je-stupio-novi-pravilnik-o-zastiti-i-ocuvanju-nacionalnog-parka-krka/', 'https://www.croatiaweek.com/swimming-ban-announced-at-krka-national-park/'],
    checked: '2026-12-31',
  },
  {
    id: 'plitvice-swim',
    at: { lat: 44.8654, lng: 15.582 },
    place: /\bplitvi\w+/,
    action: SWIM,
    says: 'Swimming is forbidden in all lakes of Plitvice Lakes National Park (Croatia): never suggest it there.',
    sources: ['https://np-plitvicka-jezera.hr/en/faq/', 'https://croatiatraveller.com/blog/?p=303'],
    checked: '2026-12-31',
  },
  {
    id: 'grosse-scheidegg-drive',
    at: { lat: 46.6556, lng: 8.1019 },
    place: /\b(grosse?|great) scheidegg\b/,
    action: DRIVE,
    unless: /\b(bus|buses|postbus|postauto|autobus|hike|walk|cycle|bike|wander\w*|velo|rad|fiets\w*|a pied|a pie|a piedi)\b/,
    says: 'The road over Grosse Scheidegg between Grindelwald and Schwarzwaldalp (Switzerland) is closed to private cars: only the bus, bikes and walkers. Never suggest driving it.',
    sources: ['https://www.alpen-paesse.ch/en/alpenpaesse/grosse-scheidegg', 'https://en.wikipedia.org/wiki/Grosse_Scheidegg'],
    checked: '2026-12-31',
  },
  {
    id: 'forth-road-bridge-drive',
    at: { lat: 56.0014, lng: -3.4036 },
    place: /\bforth road bridge\b/,
    // Going over it: "views over the bridge" and "drive to the harbour with the bridge above you" are fine.
    action: /\b(cross|crosses|crossing|via|take|taking|steek|neem|uberquer\w*|nimm|nehmen sie|travers\w*|franchi\w*|empruntez|prenez|cruz\w*|atravies\w*|toma|attravers\w*|prendi|prendete|(driv\w*|head\w*|rijd\w*|fahr\w*|roulez|conduisez|conduc\w*|guid\w*)\b[^.!?;]{0,30}\b(over|across|uber|sur|par|por|sobre|su|sul|sopra)) ((the|de|die|der|le|la|el|il|lo|sul) )?forth road bridge\b/,
    unless: /\b(bus|buses|taxi|taxis|walk\w*|foot|cycl\w*|bike|bikes|wandel\w*|fiets\w*|te voet|zu fuss|rad|fahrrad|a pied|velo|a pie|bici\w*|a piedi)\b/,
    says: 'Cars may not use the Forth Road Bridge near Edinburgh (Scotland), since February 2018 only buses, taxis, cyclists and walkers: the M90 crosses the Forth over the Queensferry Crossing, so name that bridge for the drive.',
    sources: ['https://en.wikipedia.org/wiki/Forth_Road_Bridge', 'https://www.theforthbridges.org/media/5rgb0w3f/m90_its_leaflet_final_web_v4.pdf'],
    checked: '2026-12-31',
  },
];

/** "Swimming is not allowed": a text that states the rule breaks nothing. */
const DENIED = /\b(no|not|never|banned|prohibited|forbidden|niet|geen|verboden|nicht|kein\w*|verboten|untersagt|interdit\w*|pas|prohibid\w*|vietat\w*|divieto|non|closed|gesloten|gesperrt|ferme\w*|cerrad\w*|chius\w*)\b/;
const NEAR_KM = 60;

/** The rules a writer needs around these points, as one prompt line ('' when there are none). */
export function rulesLine(points: LatLng[]): string {
  const near = PLACE_RULES.filter((r) => points.some((p) => kmBetween(p, r.at) <= NEAR_KM));
  return near.length ? `LOCAL RULES: ${near.map((r) => r.says).join(' ')}` : '';
}

const sentences = (text: string) => text.split(/(?<=[.!?;])\s+/);
const about = (text: string) => {
  const t = foldName(text);
  return PLACE_RULES.filter((r) => r.place.test(t) && !r.notPlace?.test(t));
};
const breaks = (r: PlaceRule, sentence: string) => {
  const t = foldName(sentence);
  return r.action.test(t) && !DENIED.test(t) && !r.unless?.test(t);
};

type Slot = { activity: string; location: string; description: string; notes: string };
const slotText = (s: Slot) => [s.activity, s.location, s.description, s.notes].filter(Boolean).join('. ');
const broken = (s: Slot) => about(slotText(s)).filter((r) => [s.activity, ...sentences(s.description ?? ''), ...sentences(s.notes ?? '')].some((x) => breaks(r, x ?? '')));

/** The rules a day's texts break, in the words the writer gets. */
export const brokenRules = (slots: Slot[]): string[] => [...new Set(slots.flatMap(broken).map((r) => r.says))];

/** A slot without what is not allowed: such sentences go, and such a title becomes just the place. */
export function withoutBroken<S extends Slot>(s: S): S {
  const rules = broken(s);
  if (!rules.length) return s;
  const clean = (text: string) => sentences(text ?? '').filter((x) => !rules.some((r) => breaks(r, x))).join(' ');
  return { ...s, activity: rules.some((r) => breaks(r, s.activity)) ? s.location || '' : s.activity, description: clean(s.description), notes: clean(s.notes) };
}

/** Highlights, tips and a stop's phrases: whole lines go. */
export const allowedText = (text: string, place = ''): boolean => !about(`${place}. ${text}`).some((r) => sentences(text).some((x) => breaks(r, x)));
