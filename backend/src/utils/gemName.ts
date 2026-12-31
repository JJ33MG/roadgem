// A gem's name as the page shows it (31 Dec: "Biokovo - Topnički put - Central Dalmatia Croatia - Theme Trails"). Google's
// owners add a region or an advertisement behind the name; only such a tail goes, a second name ("Biokovo - vrh Vošac",
// "… - Musée d'art") stays.
import { foldName } from './gemFilter';
import { countriesNamed } from './routeGems';

/** Words that only say what kind of place it is or advertise it. */
const KIND = new Set(('viewpoint view point lookout aussichtspunkt uitzichtpunt belvedere mirador miradouro theme trail trails official website web site page tourist attraction must see').split(' '));
const CLAIM = /\b(highest|largest|biggest|oldest|longest|most beautiful|must[- ]see|world heritage|patrimoine mondial|weltkulturerbe|werelderfgoed|patrimonio (de la humanidad|dell.umanita))\b|\bexperience (at|in|near)\b/;
/** "House of Poland" is a name; "Central Dalmatia Croatia" says where it is. */
const LINK = /\b(of|de|du|des|di|della|del|von|van|der|für|for|the)\b/;

const words = (s: string) => foldName(s).split(/[^a-z]+/).filter(Boolean);

/** The tail is a country, or a region closed by its country ("Central Dalmatia Croatia"). With one word in front it may
 * be a name of its own ("Mini Italy"). */
function region(tail: string): boolean {
  if (/^bosnia (and|&) herzegovina$/i.test(tail.trim())) return true;
  const w = words(tail);
  return (w.length === 1 || w.length === 3 || w.length === 4) && !LINK.test(foldName(tail)) && countriesNamed(w[w.length - 1]).length > 0;
}
const tailToCut = (tail: string) => words(tail).length > 0 && (words(tail).every((w) => KIND.has(w)) || CLAIM.test(foldName(tail)) || region(tail));
/** A name must be left: more than "Viewpoint". */
const isName = (s: string) => words(s).some((w) => w.length > 2 && !KIND.has(w)) && !/^\s*(panorama|parking|park)\s*$/i.test(s);

export function cleanGemName(name: string): string {
  let out = name.trim();
  for (;;) {
    const m = /^(.*\S)(?:\s+[-–—|•]\s+|\s*\|\s*)([^|•]*?)$/.exec(out);
    if (m && tailToCut(m[2]) && isName(m[1])) { out = m[1]; continue; }
    const c = /^(.*\S),\s*([^,]+)$/.exec(out);
    if (c && countriesNamed(c[2]).length === 1 && words(c[2]).length === 1 && isName(c[1])) { out = c[1]; continue; }
    return out;
  }
}
