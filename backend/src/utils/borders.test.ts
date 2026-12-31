// 31 Dec: Split → Dubrovnik told people to cross into Bosnia and lunch in Neum, while its road takes the Pelješac bridge.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import type { PlannedDay } from './dayByDay';
import { dayPrompt } from './dayByDay';
import { dropAbroad, goesAbroad, routeCountries } from './borders';
import { dayProblems, tidyPlan } from './dayRoute';
import { decodePolyline } from './routeGems';

const HR = new Set(['HR']);
const slot = (activity: string, location = '', description = '', notes = '') => ({ time: '13:00', activity, location, description, estimatedCost: 0, notes });
const dubrovnik = JSON.parse(readFileSync(join(__dirname, '../costs/fixtures/tollRoutes.json'), 'utf8'))['split-dubrovnik'] as { route: string; legs: { km: number; hours: number; countries: { code: string; km: number }[] }[] };
const line = decodePolyline(dubrovnik.route);
const road = { km: 235, hours: 3.2, roads: [], line };
/** The day as it stood on the trip page. */
const DAY: PlannedDay = {
  day: 2, overnight: 'Dubrovnik, Croatia',
  morning: slot('Depart Makarska', 'Makarska, Croatia', 'Head south along the Dalmatian coast.'),
  afternoon: slot('Lunch stop in Ploče or Neum', 'Neum, Bosnia and Herzegovina', 'Cross briefly into Bosnia and Herzegovina at Neum, a unique coastal town with a seafront promenade.', 'Keep passport handy for the short Neum border crossing.'),
  evening: slot('Arrive and explore Dubrovnik Old Town', 'Dubrovnik, Croatia', 'Walk into the Old Town.'),
};

describe('routeCountries', () => {
  it('reads them from the road itself: over the Pelješac bridge only Croatia', () => {
    expect([...routeCountries(line, dubrovnik.legs)]).toEqual(['HR']);
  });
  it('a leg without a known country does not matter, the line does', () => {
    expect([...routeCountries([{ lat: 46.05, lng: 14.5 }, { lat: 45.53, lng: 13.57 }], [{ countries: [{ code: 'XX' }] }])]).toEqual(['SI']);
    expect(routeCountries([], []).size).toBe(0);
  });
});

describe('goesAbroad: a text that sends the traveller through a country the road does not pass', () => {
  it('in all six languages', () => {
    for (const t of [
      'Cross briefly into Bosnia and Herzegovina at Neum.', 'Drive through Bosnia for lunch.', 'Stop for lunch in Neum, in Bosnia and Herzegovina.', 'Enter Montenegro near Herceg Novi.', 'A short border crossing at Neum.',
      'Steek kort de grens over naar Bosnië.', 'Rijd door Bosnië en Herzegovina naar het zuiden.', 'Lunch in Neum, in Bosnië-Herzegovina.', 'Houd je paspoort klaar voor de grensovergang.',
      'Fahren Sie durch Bosnien und Herzegowina.', 'Überqueren Sie kurz die Grenze nach Bosnien.', 'Halten Sie den Pass für den Grenzübergang bereit.',
      'Traversez brièvement la Bosnie-Herzégovine.', 'Entrez en Bosnie pour le déjeuner.', 'Passage de la frontière à Neum.',
      'Cruza brevemente a Bosnia y Herzegovina.', 'Atraviesa Bosnia hacia el sur.', 'Prepara el pasaporte para el paso fronterizo.',
      'Attraversa brevemente la Bosnia ed Erzegovina.', 'Entra in Bosnia per il pranzo.', 'Tieni pronto il passaporto per il valico di frontiera.',
    ]) expect(goesAbroad(t, HR), t).toBe(true);
  });
  it('leaves views, neighbours, history and what the road does pass', () => {
    for (const t of [
      'Stop at the viewpoint with views towards Bosnia.', 'Drive up for a view over the hills into Bosnia.', 'The town lies close to the border with Bosnia and Herzegovina.', 'Take the Pelješac bridge, so you drive south without crossing into Bosnia.',
      'Cross the bridge that avoids the border crossing at Neum.', 'The old border crossing is a museum now.', 'Trade routes once led from Bosnia to the sea.', 'Drive south through Croatia.', 'Stop in Split for lunch.',
      'Stop bij het uitzicht op Bosnië.', 'Je rijdt zonder grensovergang naar het zuiden.', 'Halt mit Blick nach Bosnien.', 'Arrêtez-vous pour la vue sur la Bosnie.', 'Parada con vistas a Bosnia.', 'Sosta con vista sulla Bosnia.',
    ]) expect(goesAbroad(t, HR), t).toBe(false);
    expect(goesAbroad('Cross into Bosnia at Neum.', new Set(['HR', 'BA']))).toBe(false);
    expect(goesAbroad('A quick border crossing at Neum.', new Set(['HR', 'BA']))).toBe(false);
    expect(goesAbroad('Cross into Bosnia at Neum.', new Set())).toBe(false);
  });
  it('is not fooled by places that carry a country in their name', () => {
    const FR = new Set(['FR']), DE = new Set(['DE']);
    expect(goesAbroad('Walk through the Luxembourg Gardens, then stop in Luxembourg Gardens café.', FR)).toBe(false);
    expect(goesAbroad('Traversez la Suisse normande jusqu\'à Clécy.', FR)).toBe(false);
    expect(goesAbroad('Fahren Sie durch die Sächsische Schweiz.', DE)).toBe(false);
    expect(goesAbroad('Drive through Franconian Switzerland.', DE)).toBe(false);
    expect(goesAbroad('Guida verso sud, poi sosta in Monaco di Baviera.', DE)).toBe(false);
    expect(goesAbroad('Continue to Northern Ireland and the coast.', new Set(['GB']))).toBe(false);
    expect(goesAbroad('Fahren Sie entlang der Küste, Mittagessen in Island-Atmosphäre.', DE)).toBe(false);
  });
});

describe('the day checks', () => {
  it('refuses the day as it was written, and keeps a day in the countries of the trip', () => {
    const p = dayProblems(DAY, { road, earlier: [], base: 'Dubrovnik, Croatia', countries: HR }).join(' | ');
    expect(p).toContain('Bosnia');
    expect(p).toContain('Croatia');
    expect(dayProblems(DAY, { road, earlier: [], base: 'Dubrovnik, Croatia', countries: new Set(['HR', 'BA']) })).toEqual([]);
    expect(dayProblems({ ...DAY, afternoon: slot('Lunch in Ploče', 'Ploče, Croatia', 'Eat by the harbour.') }, { road, earlier: [], base: 'Dubrovnik, Croatia', countries: HR })).toEqual([]);
  });
  it('finds a town abroad by its place when the text names no country', () => {
    const d = { ...DAY, afternoon: slot('Lunch in Neum', 'Neum', 'Eat by the sea.'), places: [{ name: 'Neum', latitude: 42.9226, longitude: 17.6156 }] };
    expect(dayProblems(d, { road, earlier: [], base: 'Dubrovnik, Croatia', countries: HR }).join()).toContain('Neum');
  });
  it('a day trip on a day that stays is the traveller\'s own choice', () => {
    expect(dayProblems(DAY, { road: null, earlier: [], base: 'Dubrovnik, Croatia', countries: HR })).toEqual([]);
  });
  it('cuts what a second attempt still gets wrong, and leaves the rest', () => {
    const d = dropAbroad(DAY, HR);
    expect(d.morning).toEqual(DAY.morning);
    expect(d.evening).toEqual(DAY.evening);
    expect(d.afternoon).toMatchObject({ activity: 'Dubrovnik', location: 'Dubrovnik, Croatia', description: '', notes: '' });
    const e = dropAbroad({ ...DAY, afternoon: slot('Lunch in Ploče', 'Ploče, Croatia', 'Eat by the harbour. Then cross into Bosnia at Neum.', 'Mind the border crossing.') }, HR);
    expect(e.afternoon).toMatchObject({ activity: 'Lunch in Ploče', location: 'Ploče, Croatia', description: 'Eat by the harbour.', notes: '' });
  });
  it('tidies highlights and tips, but keeps the idea of a day trip', () => {
    const t = tidyPlan({ stops: [{ location: 'Split, Croatia' }], highlights: ['Crossing into Bosnia at Neum', 'City walls'], tips: ['Bring a passport for the border crossing at Neum.', 'From Dubrovnik a day trip to Mostar in Bosnia is popular.', 'Carry cash.'] }, { points: line, legKm: [235] });
    expect(t.highlights).toEqual(['City walls']);
    expect(t.tips).toEqual(['From Dubrovnik a day trip to Mostar in Bosnia is popular.', 'Carry cash.']);
  });
  it('tells the writer which countries the road passes', () => {
    expect(dayPrompt({ day: 2, from: 'Makarska', to: 'Dubrovnik', destination: 'Dubrovnik', rules: '', style: 'balanced', priorities: [], road: { km: 187, hours: 2.6, roads: ['A1'], countries: ['HR'] } })).toContain('passes only through Croatia');
  });
});
