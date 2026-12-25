// Road numbers in Google's driving steps and in the day texts (25 Dec): the texts must follow the road the route drives.

const PREFIX = 'AP|A|B|CV|DK|DN|DJ|DW|D|Fv|E|I|K|L|M|N|RN|Rv|R|SP|SR|SS|S';
const CODE = `(?:${PREFIX})[ -]?\\d{1,4}[A-Za-z]?`;
export const sameRoad = (code: string) => code.replace(/[ -]/g, '').toUpperCase();
/** "Continue onto DN7/E81", "Head north on A9"; a road only named on a sign ("toward A3") is not driven. */
const DRIVEN = new RegExp(`\\b(?:onto|on)\\s+(${CODE}(?:\\/${CODE})*)(?![\\w])`, 'g');
/** A road number in a text; no space inside, or "a 12 km walk" would be the A12. */
export const NAMED_ROAD = new RegExp(`(?<![\\w-])(?:${PREFIX})-?\\d{1,4}[A-Za-z]?(?![\\w])`, 'g');
/** A road driven for less than this is a link between roads, not part of the day. */
const MIN_ROAD_KM = 2;

/** The numbers of the roads a leg drives (at least 2 km each), in driving order. */
export function roadsFromSteps(steps: { distanceKm: number; instruction: string }[]): string[] {
  const km = new Map<string, number>();
  for (const st of steps) {
    const text = st.instruction.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ');
    const codes = new Set([...text.matchAll(DRIVEN)].flatMap((m) => m[1].split('/')).map(sameRoad));
    for (const c of codes) km.set(c, (km.get(c) ?? 0) + st.distanceKm);
  }
  return [...km].filter(([, n]) => n >= MIN_ROAD_KM).map(([c]) => c).slice(0, 12);
}
