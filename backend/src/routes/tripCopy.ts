import type { PrismaClient } from '@prisma/client';
import { newEditKey } from '../utils/edits';
import { hasPlus } from '../utils/billing';
import { weatherForTrip } from '../utils/weather';

/** "Copy this trip" (10 Dec): someone opens a shared trip and makes it their own, to change it. */
export async function copyTrip(
  db: PrismaClient,
  { tripId, userId, internal = false }: { tripId: string; userId?: string; internal?: boolean },
): Promise<{ tripId: string; editKey: string; notKept?: true }> {
  const src = await db.trip.findUnique({ where: { id: tripId }, include: { itineraryDays: { include: { activities: true } } } });
  if (!src) throw Object.assign(new Error('Trip not found'), { status: 404 });

  // The free plan keeps one trip, as when planning: a copy beyond it is shown but not kept.
  let notKept = false;
  if (userId) {
    const user = await db.user.findUnique({ where: { id: userId } });
    if (user && !hasPlus(user as never)) notKept = (await db.trip.count({ where: { userId } })) >= 1;
  }

  // The owner's edit key never travels with the copy: the copy gets its own.
  const { key, hash } = newEditKey();
  let planner: Record<string, unknown> = {};
  try { planner = JSON.parse(src.planner || '{}'); } catch { /* an unreadable planner starts empty */ }
  // Days still being written would never finish in the copy: copy once the plan is done.
  if (planner.planning === true) throw Object.assign(new Error('Trip is still being planned'), { status: 409 });
  // A Trip pass and a bought activity book belong to the trip they were bought for, never to copies of it.
  const { pass: _pass, kidsBook: _book, editKeyHash: _hash, ...rest } = planner;

  const copy = await db.trip.create({
    data: {
      userId: notKept ? null : (userId ?? null),
      startLocation: src.startLocation,
      destination: src.destination,
      startDate: src.startDate,
      endDate: src.endDate,
      days: src.days,
      budget: src.budget,
      travelStyle: src.travelStyle,
      priorities: src.priorities,
      totalCost: src.totalCost,
      totalDistance: src.totalDistance,
      stops: src.stops,
      highlights: src.highlights,
      tips: src.tips,
      // Dated, so the copy keeps only the days the forecast was for (weatherForTrip).
      weather: JSON.stringify(weatherForTrip(JSON.parse(src.weather || '[]'), src.startDate, src.createdAt)),
      hiddenGems: src.hiddenGems,
      fromTemplate: `copy:${src.id}`,
      // Made by our own scripts (22 Dec): kept, left out of the numbers.
      internal,
      planner: JSON.stringify({ ...rest, editKeyHash: hash }),
      itineraryDays: {
        create: src.itineraryDays.map((d) => ({
          day: d.day,
          activities: {
            create: d.activities.map(({ slot, time, activity, location, description, estimatedCost, notes }) => ({ slot, time, activity, location, description, estimatedCost, notes })),
          },
        })),
      },
    },
  });
  return { tripId: copy.id, editKey: key, ...(notKept ? { notKept: true as const } : {}) };
}
