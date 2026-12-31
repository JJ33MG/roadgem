// The trip this visitor just looked at, so /pricing can sell its pass instead of sending them back to the planner
// (31 Dec: the Trip pass card said "Plan a trip, then get its pass" to people who came from a planned trip). Kept in the
// page's memory only: nothing is stored in the browser.
let last: { id: string; from: string; to: string } | null = null;

export const rememberTrip = (trip: { id: string; from: string; to: string } | null): void => { last = trip; };
export const lastTrip = () => last;
