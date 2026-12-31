import { areaLine } from './europeDestinations';
import { languageLine } from '../i18n/prompt';
import type { Lang } from '../i18n/lang';
import Anthropic from '@anthropic-ai/sdk';
import dotenv from 'dotenv';
import { prisma } from './prisma';
import { classifyPlannerError, recordClaudeCall } from './plannerHealth';
import { dayPrompt, parseDay, parseSkeleton, type PlannedDay, type Skeleton } from './dayByDay';
import { experiencePrompt, parseExperiences, type Experience } from './experiences';
import { seasonLine } from './seasonalRoads';
import { missedStops, viaLine, type ViaStop } from './viaStops';

dotenv.config();

// The browser gives up after 90 s: one call may take 45 s and is retried once (the SDK default is 10 minutes, 2 retries).
const client = new Anthropic({
  apiKey: process.env.CLAUDE_API_KEY,
  timeout: 45_000,
  maxRetries: 1,
});

const MODEL = process.env.CLAUDE_MODEL || 'claude-sonnet-4-6';

/** Every planner call goes through here: its tokens and cost, or its failure class (credit!), are recorded (24 Dec). */
async function create(params: Anthropic.MessageCreateParamsNonStreaming): Promise<Anthropic.Message> {
  try {
    const message = await client.messages.create(params);
    void recordClaudeCall(prisma, { ok: true, model: params.model, usage: message.usage });
    return message;
  } catch (err) {
    void recordClaudeCall(prisma, { ok: false, reason: classifyPlannerError(err) });
    throw err;
  }
}

export interface PlannerOptions {
  kmPerDay: number;
  gemsPerDay: number;
  gemsEnabled: boolean;
  stayTypes: ('campsite' | 'hotel' | 'holiday_home')[];
  filters: string[];
  vehicle?: 'car' | 'ev' | 'campervan' | 'caravan';
  /** The car or campervan is rented: collected at the start on day 1. */
  rental?: 'car' | 'campervan';
  /** The travel dates: the prompt names the season and the seasonal roads closed then (QA 9 Dec, S11). */
  startDate?: string;
  endDate?: string;
  /** Stops the route goes through (viaStops.ts); only the route's prompt uses them. */
  via?: ViaStop[];
}

const VEHICLE_RULES: Record<NonNullable<PlannerOptions['vehicle']>, string> = {
  car: 'VEHICLE: car.',
  ev: 'VEHICLE: electric car. Overnight towns with public charging; mention a charging stop on long days.',
  campervan:
    'VEHICLE: campervan. Prefer campsites and aires, avoid narrow old centres and low bridges, suggest parking at the edge of old towns.',
  caravan:
    'VEHICLE: car with caravan. Keep days shorter and on main roads, prefer campsites with easy pitches, avoid narrow old centres and steep passes.',
};

const STAY_WORDS: Record<PlannerOptions['stayTypes'][number], string> = {
  campsite: 'campsites',
  hotel: 'hotels',
  holiday_home: 'holiday homes (Airbnb)',
};

/** The RoamGem planner's rules for the itinerary: daily distance, overnight stops, gems on or off. */
export function plannerPrompt(p: PlannerOptions, transportType: string): string {
  const lines: string[] = [];
  if (p.vehicle) lines.push(VEHICLE_RULES[p.vehicle]);
  if (p.rental === 'campervan') lines.push('RENTAL: the campervan is rented; day 1 starts by collecting it in the start town.');
  if (transportType !== 'public') {
    lines.push(
      `DAILY DISTANCE: each driving day ends near ${p.kmPerDay} km from where it started, and never more than ${Math.round(p.kmPerDay * 1.2)} km. ` +
        `If the whole route is shorter than one day's distance, stay at the destination and do NOT add extra driving to fill the days.`,
    );
  }
  lines.push(`OVERNIGHT STOPS: every night is in a town that has ${p.stayTypes.map((s) => STAY_WORDS[s]).join(' and ')} available.`);
  lines.push(
    'DAYS AND STOPS MATCH: stop 1 is the start. Day N drives from stop N to stop N+1, and the evening of day N is in stop N+1 (that is where the traveller sleeps). ' +
      'Never mention sleeping or staying overnight anywhere else. Days after the last stop are spent at the destination without long drives.',
  );
  lines.push('Never call a place a "road gem" or "hidden gem" in the itinerary text: RoamGem adds its own checked gems next to the plan.');
  lines.push(
    p.gemsEnabled
      ? `ROAD GEMS: on each travel day suggest about ${p.gemsPerDay} short stops (old towns, viewpoints, nature) spread along that day's road, each a short detour.`
      : 'NO GEMS: the traveller switched gems off. Do not suggest detours, hidden gems or sightseeing stops on the road; plan only the route, the driving and the overnight stays.',
  );
  if (p.filters.length) lines.push(`TRAVELLER PREFERENCES: ${p.filters.join(', ')}.`);
  const season = seasonLine(p.startDate, p.endDate);
  if (season) lines.push(season);
  return lines.join('\n');
}

export function transportNoteFor(transportType: string): string {
  return (
    transportType === 'rental_car'
      ? 'The traveler will RENT a car — include car rental pickup/dropoff considerations and mention rental-friendly stops. For each stop include "transit": null.'
      : transportType === 'public'
      ? `The traveler uses PUBLIC TRANSPORT (trains and buses ONLY) — do NOT mention driving, parking, or car rental anywhere.

CRITICAL RULES for public transport trips:
1. Choose stops that are major rail hubs with direct or 1-transfer connections between them (e.g. Amsterdam, Brussels, Paris, Cologne, Vienna, Prague, Barcelona — NOT small villages unreachable by train).
2. For every stop after the first, you MUST include a "transit" object with: the real train/bus operator (Eurostar, Thalys/Izy, TGV, ICE, Intercity, Flixbus, etc.), realistic journey duration, the exact departure and arrival station names, and frequency or booking tip.
3. In the itinerary, the first activity of each day should be arriving/settling in — mention the train arrival.
4. Suggest buying tickets in advance for high-speed trains.
Example transit object: { "mode": "train", "operator": "ICE / Deutsche Bahn", "duration": "1h 55min", "from": "Cologne Hbf", "to": "Frankfurt Hbf", "notes": "Runs every 30 min, book 2+ weeks ahead for best fares" }`
      : 'The traveler uses their OWN CAR — focus on road trip routes and parking tips. For each stop include "transit": null.'
  );
}

export async function generateTripItinerary(
  startLocation: string,
  destination: string,
  days: number,
  budget: number,
  travelStyle: string,
  priorities: string[],
  transportType: string = 'own_car',
  planner: PlannerOptions = { kmPerDay: 350, gemsPerDay: 3, gemsEnabled: true, stayTypes: ['campsite', 'hotel'], filters: [] }
) {
  const plannerRules = plannerPrompt(planner, transportType);
  const transportNote = transportNoteFor(transportType);

  const prompt = `You are a travel planning assistant. Create a road trip itinerary starting from "${startLocation}" and traveling to/around "${destination}", lasting ${days} days, with a total budget of €${budget}. The traveler's style is "${travelStyle}" and their priorities are: ${priorities.join(', ')}.

Transport: ${transportNote}

IMPORTANT: Every activity, location, and attraction in the itinerary MUST be physically located in or near "${destination}" and along the route from "${startLocation}" to "${destination}". Do NOT suggest activities from other cities or countries.

The "stops" array MUST begin with "${startLocation}" as the first stop (the departure point), followed by the route stops leading to and through "${destination}", in the order the traveler will visit them. Limit to a maximum of ${Math.min(15, days + 1)} stops total.

${plannerRules}

Keep all text fields SHORT and scannable:
- "reason" and "description": max 1 short sentence (under 20 words)
- "activities": max 3 items, each a short phrase (under 8 words)
- "localSpecialties": max 3 items, each 1-3 words
- itinerary slot "description": max 1 short sentence (under 25 words)
- itinerary slot "notes": max 1 short sentence (under 15 words), or empty string if nothing important
- "highlights" and "tips": max 5 items each, each under 15 words

Respond with ONLY a single JSON object (no markdown, no commentary) matching this exact structure:

{
  "stops": [
    {
      "location": "string",
      "reason": "string",
      "description": "string",
      "latitude": number,
      "longitude": number,
      "activities": ["string"],
      "bestTimeOfDay": "string",
      "estimatedDuration": "string",
      "localSpecialties": ["string"],
      "transit": { "mode": "string", "operator": "string", "duration": "string", "from": "string", "to": "string", "notes": "string" } | null
    }
  ],
  "itinerary": [
    {
      "day": number,
      "overnight": "string (the stop where the traveller sleeps after this day, written exactly as in stops[].location)",
      "morning": { "time": "string", "activity": "string", "location": "string", "description": "string", "estimatedCost": number, "notes": "string" },
      "afternoon": { "time": "string", "activity": "string", "location": "string", "description": "string", "estimatedCost": number, "notes": "string" },
      "evening": { "time": "string", "activity": "string", "location": "string", "description": "string", "estimatedCost": number, "notes": "string" }
    }
  ],
  "totalCost": number,
  "highlights": ["string"],
  "tips": ["string"]
}`;

  const message = await create({
    model: MODEL,
    max_tokens: 8000,
    messages: [{ role: 'user', content: prompt }],
  });

  const content = message.content[0];
  const text = content.type === 'text' ? content.text : '';

  const jsonMatch = text.match(/\{[\s\S]*\}/);
  if (!jsonMatch) {
    throw new Error('Failed to parse trip data from Claude response');
  }

  return JSON.parse(jsonMatch[0]);
}

/** The quick first answer: stops and where each night is (no day texts), so the trip page opens in seconds. */
export async function generateTripSkeleton(
  startLocation: string,
  destination: string,
  days: number,
  budget: number,
  travelStyle: string,
  priorities: string[],
  transportType: string,
  planner: PlannerOptions,
  lang: Lang = 'en',
): Promise<Skeleton> {
  const prompt = (missed: string[]) => `You are a travel planning assistant. Plan the ROUTE of a road trip from "${startLocation}" to/around "${destination}", ${days} days, total budget €${budget}, style "${travelStyle}", priorities: ${priorities.join(', ')}.

Transport: ${transportNoteFor(transportType)}

Every place must be in or near "${destination}" or on the way from "${startLocation}". The "stops" array begins with "${startLocation}" and lists the stops in travel order, at most ${Math.min(15, Math.max(days + 1, (planner.via?.length ?? 0) + 2))} stops.
${planner.via?.length ? `${viaLine(planner.via, missed)}\n` : ''}${areaLine(destination) ? `${areaLine(destination)}\n` : ''}
${plannerPrompt(planner, transportType)}

Give ONLY the route now (the day-by-day texts are written later). Keep text short: "reason" and "description" under 20 words, at most 3 "activities" and 3 "localSpecialties", "highlights" and "tips" at most 5 items under 15 words. Never write distances, driving times or road numbers, no scenic road or pass that is not on the shortest way between two stops, and never that a place is "on the route", "on the way" or "no detour" unless it is one of the stops: the real road is calculated afterwards.

Respond with ONLY one JSON object:
{
  "stops": [{ "location": string, "reason": string, "description": string, "latitude": number, "longitude": number, "activities": [string], "bestTimeOfDay": string, "estimatedDuration": string, "localSpecialties": [string], "transit": object | null }],
  "overnights": [string],  // exactly ${days} entries: where the traveller sleeps after day 1, 2, ... written exactly as in stops[].location
  "totalCost": number,
  "highlights": [string],
  "tips": [string]
}${lang === 'en' ? '' : `\n${languageLine(lang).trim()} Exception: stops[].location and overnights stay in English, as Google Maps names them.`}`;
  const ask = async (missed: string[]) => {
    const message = await create({ model: MODEL, max_tokens: 4000, messages: [{ role: 'user', content: prompt(missed) }] });
    const content = message.content[0];
    return parseSkeleton(content.type === 'text' ? content.text : '', days);
  };
  const plan = await ask([]);
  const missed = missedStops(plan, planner.via);
  if (!missed.length) return plan;
  // Once more, naming what it forgot; the plan that forgot less stays.
  const again = await ask(missed).catch(() => null);
  return again && missedStops(again, planner.via).length < missed.length ? again : plan;
}

/** One day's morning, afternoon and evening. */
export async function generateTripDay(i: {
  day: number;
  from: string;
  to: string;
  destination: string;
  travelStyle: string;
  priorities: string[];
  transportType: string;
  planner: PlannerOptions;
  lang?: Lang;
  /** The day's routed road, what other days already do, and why an earlier version was refused (dayRoute.ts). */
  road?: { km: number; hours: number; roads: string[]; countries?: string[] } | null;
  already?: string[];
  localRules?: string;
  fix?: string[];
}): Promise<PlannedDay> {
  const rules = `${transportNoteFor(i.transportType)}\n${plannerPrompt(i.planner, i.transportType)}`;
  const message = await create({
    model: MODEL,
    max_tokens: 1500,
    messages: [{ role: 'user', content: dayPrompt({ day: i.day, from: i.from, to: i.to, destination: i.destination, rules, style: i.travelStyle, priorities: i.priorities, lang: i.lang, road: i.road, already: i.already, localRules: i.localRules, fix: i.fix }) }],
  });
  const content = message.content[0];
  return parseDay(content.type === 'text' ? content.text : '', i.day, i.to);
}

/** Experiences in one town, by exact name (checked on Google before they show). */
export async function generateExperiences(town: string, travelStyle: string, lang?: Lang): Promise<Experience[]> {
  const message = await create({ model: MODEL, max_tokens: 1200, messages: [{ role: 'user', content: experiencePrompt(town, travelStyle, lang) }] });
  const content = message.content[0];
  return parseExperiences(content.type === 'text' ? content.text : '');
}
