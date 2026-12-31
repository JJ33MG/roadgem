// The day texts of the trips our ads open, corrected (31 Dec). They were planned before 25 Dec, when the writer knew
// neither the road nor the other days, so they carry mistakes a trip planned now is checked for (dayRoute.ts,
// placeRules.ts): a stop behind the start of the day, swimming where it is banned, driving a closed road.
//
// Run at every start: a correction applies only while the stored text is still exactly the old one, so it runs once,
// touches no other trip, and never overwrites a text that was changed since.
import type { PrismaClient } from '@prisma/client';
import { AD_SCENES } from '../seo/adLanding';

type Text = { activity: string; location: string; description: string; notes: string };
interface Fix { trip: string; day: number; slot: 'morning' | 'afternoon' | 'evening'; why: string; was: Pick<Text, 'activity' | 'description'>; now: Text }

const trip = (slug: string) => AD_SCENES[slug].trip;

export const AD_TEXT_FIXES: Fix[] = [
  {
    trip: trip('story-split'), day: 2, slot: 'morning', why: 'Rastoke lies 32 km before Plitvice, and day 1 stops there already',
    was: {
      activity: 'Drive south from Plitvice Lakes via D1 toward Knin, stopping at Rastoke village watermill hamlet',
      description: 'Tiny village where Slunjčica river cascades over old watermills, often overlooked by crowds heading to Plitvice.',
    },
    now: {
      activity: 'Walk the lower lakes at Plitvice, then drive south', location: 'Plitvice Lakes, Croatia',
      description: 'See the lower lakes and the Great Waterfall early in the morning, then leave for the coast.',
      notes: 'Entrance 1 is the closest to the lower lakes; book tickets online in advance.',
    },
  },
  {
    trip: trip('story-split'), day: 3, slot: 'afternoon', why: 'swimming in Krka National Park is banned since 1 January 2021 (placeRules.ts)',
    was: {
      activity: 'Swim at Krka River canyon near Lozovac',
      description: 'Drive 60 km north to enter Krka National Park and swim beneath cascading travertine waterfalls.',
    },
    now: { activity: 'Swim at Bačvice beach', location: 'Bačvice, Split, Croatia', description: 'Cool off in the shallow sea of Split\'s own sandy beach, close to the old town.', notes: '' },
  },
  {
    trip: trip('story-grindelwald'), day: 3, slot: 'afternoon', why: 'the road over Grosse Scheidegg is closed to private cars (placeRules.ts)',
    was: {
      activity: 'Drive to Grosse Scheidegg viewpoint and Rosenlaui',
      description: 'Drive the scenic road toward Grosse Scheidegg, stopping at Rosenlaui gorge for a short dramatic walkway.',
    },
    now: {
      activity: 'Take the bus up to Grosse Scheidegg', location: 'Grosse Scheidegg, Switzerland',
      description: 'Ride up to the pass below the Wetterhorn; the road over it is closed to private cars.',
      notes: 'The bus from Grindelwald runs in summer; check the timetable first.',
    },
  },
  {
    trip: trip('story-hallstatt'), day: 2, slot: 'afternoon', why: 'Ebensee lies 15 km north of Bad Ischl, away from Hallstatt',
    was: {
      activity: 'Explore Bad Ischl and Ebensee lakeside viewpoint',
      description: 'Stroll the charming imperial spa town of Bad Ischl, then enjoy a roadside viewpoint over Lake Traunsee near Ebensee.',
    },
    now: {
      activity: 'Explore Bad Ischl', location: 'Bad Ischl, Austria',
      description: 'Stroll the charming imperial spa town of Bad Ischl, then follow the Traun valley south to Hallstatt.',
      notes: 'Parking available in Bad Ischl town centre.',
    },
  },
  {
    trip: trip('story-gordes'), day: 1, slot: 'afternoon', why: 'Viviers lies 9 km beyond Montélimar, where day 1 ends',
    was: { activity: 'Stop at Viviers medieval village', description: 'Stroll through this beautifully preserved medieval village perched above the Rhône River.' },
    now: {
      activity: 'Short detour past Montélimar to medieval Viviers', location: 'Viviers, France',
      description: 'Stroll through this beautifully preserved medieval village above the Rhône, then turn back to Montélimar for the night.',
      notes: 'Free street parking near the old town gate.',
    },
  },
];

/** Tips that say the same kind of thing: Entrance 1, not 2, is the one at the lower lakes. */
export const AD_TIP_FIXES = [
  { trip: trip('story-split'), was: 'Park at Plitvice Entrance 2 for easier lower-lakes access.', now: 'Park at Plitvice Entrance 1 for the lower lakes and the Great Waterfall.' },
];

type Db = Pick<PrismaClient, 'trip' | 'tripActivity'>;

/** Writes the corrections that are still needed; returns how many texts changed. */
export async function fixAdTripTexts(db: Db): Promise<number> {
  let changed = 0;
  for (const f of AD_TEXT_FIXES) {
    const { count } = await db.tripActivity.updateMany({ where: { slot: f.slot, ...f.was, tripDay: { tripId: f.trip, day: f.day } }, data: f.now });
    changed += count;
  }
  for (const f of AD_TIP_FIXES) {
    const row = await db.trip.findUnique({ where: { id: f.trip }, select: { tips: true } });
    const tips = row ? (JSON.parse(row.tips) as unknown) : null;
    if (!row || !Array.isArray(tips) || !tips.includes(f.was)) continue;
    // Only while the tips are still the ones just read.
    const { count } = await db.trip.updateMany({ where: { id: f.trip, tips: row.tips }, data: { tips: JSON.stringify(tips.map((t) => (t === f.was ? f.now : t))) } });
    changed += count;
  }
  return changed;
}
