// Cost pages for the Dutch, Belgian and German markets (10 Dec): ~30 more routes, each in English, Dutch and German,
// per vehicle, and a page per country for vignettes, tolls and low-emission zones. Every number comes from the cost
// engine (src/costs) and every page says it is an estimate with the date of the price tables.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { costsForLegs } from '../costs/costs';
import { TABLES } from '../costs/tables';
import { COST_ROUTES, costRouteView, findCostRoute } from './roadTrips';
import {
  COST_COUNTRIES, COST_LANGS, VEHICLE_SLUGS, costPagePaths, costRouteText, countryText, countryView, findCostCountry, placeName, planName, vehicleFromSlug,
  sitemapCostPaths,
} from './costPages';
import { pageMeta, renderIndex, sitemapXml } from './pages';

const ORIGINS = ['Amsterdam', 'Utrecht', 'Rotterdam', 'Antwerp', 'Brussels', 'Ghent', 'Cologne', 'Düsseldorf', 'Munich', 'Frankfurt', 'Hamburg', 'Berlin'];
const eurNl = (n: number) => new Intl.NumberFormat('nl-NL', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0, minimumFractionDigits: 0 }).format(n);
const eurDe = (n: number) => new Intl.NumberFormat('de-DE', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0, minimumFractionDigits: 0 }).format(n);

describe('the routes', () => {
  it('has the 10 first routes and at least 30 more, every slug unique and lower-case', () => {
    expect(COST_ROUTES.length).toBeGreaterThanOrEqual(40);
    expect(new Set(COST_ROUTES.map((r) => r.slug)).size).toBe(COST_ROUTES.length);
    for (const r of COST_ROUTES) expect(r.slug).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*-to-[a-z0-9-]+$/);
    for (const old of ['brussels-to-barcelona', 'amsterdam-to-lake-garda', 'cologne-to-prague']) expect(findCostRoute(old)).toBeTruthy();
  });

  it('starts from every Dutch, Belgian and German city of the brief', () => {
    const from = new Set(COST_ROUTES.map((r) => r.from));
    for (const o of ORIGINS) expect(from).toContain(o);
  });

  it('reaches the holiday regions of the brief', () => {
    const to = new Set(COST_ROUTES.map((r) => r.to));
    for (const d of ['Lake Garda', 'Tuscany', 'Côte d\'Azur', 'Provence', 'Costa Brava', 'Tyrol', 'Switzerland', 'Istria', 'Brittany', 'Normandy', 'Norway', 'Slovenia']) expect(to).toContain(d);
  });

  it('has legs whose km per country add up and stay within a sane range', () => {
    for (const r of COST_ROUTES) {
      expect(r.leg.countries.reduce((n, c) => n + c.km, 0)).toBe(r.leg.km);
      expect(r.leg.km).toBeGreaterThan(100); // Munich to Neuschwanstein is 123 km (31 Dec)
      expect(r.leg.km).toBeLessThan(2000);
      // Consecutive stretches in one country are one entry.
      r.leg.countries.forEach((c, i) => { if (i > 0) expect(c.code).not.toBe(r.leg.countries[i - 1].code); });
    }
  });

  it('knows a Dutch and German name for every place on a route', () => {
    for (const r of COST_ROUTES) for (const p of [r.from, r.to]) {
      expect(placeName(p, 'nl')).toBeTruthy();
      expect(placeName(p, 'de')).toBeTruthy();
    }
    expect(placeName('Lake Garda', 'nl')).toBe('Gardameer');
    expect(placeName('Lake Garda', 'de')).toBe('Gardasee');
    expect(placeName('Cologne', 'nl')).toBe('Keulen');
    expect(placeName('Munich', 'de')).toBe('München');
  });
});

describe('a route page in English, Dutch and German, per vehicle', () => {
  const utrecht = findCostRoute('utrecht-to-lake-garda')!;
  const munich = findCostRoute('munich-to-lake-garda')!;

  it('has the vehicle slugs and reads them back', () => {
    expect(Object.values(VEHICLE_SLUGS)).toEqual(['car', 'electric-car', 'campervan', 'caravan']);
    expect(vehicleFromSlug('electric-car')).toBe('ev');
    expect(vehicleFromSlug('campervan')).toBe('campervan');
    expect(vehicleFromSlug('bike')).toBeNull();
  });

  it('asks the question the way a Dutch camper owner types it', () => {
    const t = costRouteText(utrecht, 'campervan', 'nl');
    expect(t.h1).toBe('Wat kost de rit van Utrecht naar het Gardameer met de camper?');
    // The title is the short form (17 Dec: at most 65 characters with the brand); the H1 asks the question.
    expect(t.title).toBe('Utrecht naar het Gardameer met de camper: kosten en tol');
    expect(costRouteText(utrecht, null, 'nl').h1).toBe('Wat kost de rit van Utrecht naar het Gardameer?');
    expect(costRouteText(findCostRoute('cologne-to-lake-garda')!, 'caravan', 'nl').h1).toBe('Wat kost de rit van Keulen naar het Gardameer met de caravan?');
  });

  it('and the way a German one does', () => {
    expect(costRouteText(munich, 'campervan', 'de').h1).toBe('Was kostet die Fahrt von München zum Gardasee mit dem Wohnmobil?');
    expect(costRouteText(findCostRoute('frankfurt-to-tuscany')!, 'car', 'de').h1).toBe('Was kostet die Fahrt von Frankfurt in die Toskana mit dem Auto?');
    expect(costRouteText(munich, null, 'de').title).toMatch(/Maut/);
    expect(costRouteText(munich, 'ev', 'en').h1).toBe('What does the drive from Munich to Lake Garda cost by electric car?');
  });

  it('takes every number from the cost engine, in the language\'s own format', () => {
    const v = costRouteView(utrecht);
    const camper = costsForLegs({ vehicle: 'campervan', legs: [utrecht.leg], stayTypes: ['hotel'] }).legs[0];
    expect(v.byVehicle.campervan.total).toBeCloseTo(camper.total, 2);
    const nl = costRouteText(utrecht, 'campervan', 'nl');
    expect(nl.description).toContain(eurNl(camper.total));
    expect(nl.description).toContain(eurNl(camper.fuel));
    expect(nl.description).toContain(new Intl.NumberFormat('nl-NL').format(utrecht.leg.km));
    expect(nl.intro.join(' ')).toContain(eurNl(camper.total));
    const de = costRouteText(munich, 'campervan', 'de');
    expect(de.description).toContain(eurDe(costRouteView(munich).byVehicle.campervan.total));
    const overview = costRouteText(utrecht, null, 'nl');
    // At most 160 characters (17 Dec): the car and the campervan always, the others when they fit; the intro has car and campervan too.
    for (const veh of ['car', 'campervan'] as const) expect(overview.description).toContain(eurNl(v.byVehicle[veh].total));
    for (const veh of ['car', 'campervan'] as const) expect(overview.intro.join(' ')).toContain(eurNl(v.byVehicle[veh].total));
  });

  it('calls every price an estimate and dates it with the price tables', () => {
    const date = { nl: '22 november 2026', de: '22. November 2026', en: '22 November 2026', fr: '22 novembre 2026', es: '22 de noviembre de 2026', it: '22 novembre 2026' };
    expect(TABLES.updated).toBe('2026-11-22');
    for (const lang of COST_LANGS) for (const veh of [null, 'car', 'ev', 'campervan', 'caravan'] as const) {
      const t = costRouteText(utrecht, veh, lang);
      // The date is in the description when it fits within 160 characters, and always in the intro.
      expect(t.description.length).toBeLessThanOrEqual(160);
      expect(t.intro.join(' ')).toContain(date[lang]);
      expect(t.intro.join(' ').toLowerCase()).toMatch(/schatting|schätzung|estimate|estimation|estimación|stima/);
    }
  });

  it('says when tolls are not in the estimate (Norway) rather than showing nothing', () => {
    const oslo = findCostRoute('hamburg-to-norway')!;
    expect(costRouteText(oslo, 'car', 'nl').intro.join(' ')).toMatch(/Noorwegen.*niet meegerekend/);
    expect(costRouteText(oslo, 'car', 'de').intro.join(' ')).toMatch(/Norwegen.*nicht eingerechnet/);
  });

  it('gives route pages the vignettes of the countries they cross, once', () => {
    const v = costRouteView(findCostRoute('munich-to-istria')!);
    expect(v.byVehicle.car.vignettes.map((x) => x.country)).toEqual(['AT', 'SI']);
  });
});

describe('a page per country', () => {
  it('has a page for every country the price tables know a vignette, toll or rule for', () => {
    const codes = new Set([...Object.keys(TABLES.vignettes), ...Object.keys(TABLES.tollPerKm), ...Object.keys(TABLES.warnings), ...Object.keys(TABLES.tollsNotIncluded)]);
    expect(new Set(COST_COUNTRIES.map((c) => c.code))).toEqual(codes);
    expect(findCostCountry('austria')!.code).toBe('AT');
    expect(findCostCountry('atlantis')).toBeUndefined();
  });

  it('shows only the facts of the tables: vignette, toll per km, fuel prices, with their date', () => {
    const at = countryView('AT', 'nl');
    expect(at.vignette).toEqual({ label: 'Oostenrijks vignet 2027 voor 10 dagen', price: TABLES.vignettes.AT.price });
    expect(at.fuel).toEqual(TABLES.fuel.AT);
    expect(at.tollPerKm).toBe(0);
    expect(at.updated).toBe(TABLES.updated);
    const fr = countryView('FR', 'de');
    expect(fr.vignette).toBeNull();
    expect(fr.tollPerKm).toBe(TABLES.tollPerKm.FR);
    expect(fr.warning).toBe(true);
    // 100 km in the country, through the engine.
    expect(fr.per100.campervan.tolls).toBeCloseTo(100 * TABLES.tollPerKm.FR * TABLES.tollFactor.campervan, 2);
    expect(countryView('GR', 'en').fuel).toBeNull(); // no Greek fuel prices in the tables: none shown
    expect(countryView('NO', 'en').tollsNotIncluded).toBe(true);
  });

  it('keeps every vignette\'s duration in its translations', () => {
    for (const code of Object.keys(TABLES.vignettes)) {
      const days = TABLES.vignettes[code].label.match(/\d+/)?.[0];
      for (const lang of ['nl', 'de', 'fr', 'es', 'it'] as const) {
        const label = countryView(code, lang).vignette!.label;
        if (days) expect(label).toContain(days);
        else expect(label).toMatch(/jaar|Jahres|annuel|anual|annuale/);
      }
    }
  });

  it('lists the routes that cross the country', () => {
    expect(countryView('SI', 'en').routes.map((r) => r.slug)).toContain('munich-to-slovenia');
  });

  it('writes its title and description in the language, with the prices and their date', () => {
    expect(countryText('AT', 'nl').h1).toBe('Vignet en brandstofprijzen in Oostenrijk: wat kost rijden?');
    expect(countryText('AT', 'nl').title).toBe('Vignet en brandstofprijzen in Oostenrijk');
    expect(countryText('DE', 'de').title).toBe('Umweltzonen und Spritpreise in Deutschland');
    expect(countryText('FR', 'en').title).toBe('Tolls, low-emission zones and fuel prices in France');
    expect(countryText('AT', 'nl').description.replace(/\s/g, ' ')).toContain('€ 13,00');
    expect(countryText('AT', 'de').description.replace(/\s/g, ' ')).toContain('13,00 €');
    for (const lang of COST_LANGS) expect(countryText('CH', lang).description).toMatch(/2026/);
  });
});

describe('a cost page in French, Spanish and Italian (12 Dec)', () => {
  const utrecht = findCostRoute('utrecht-to-lake-garda')!;
  const munich = findCostRoute('munich-to-lake-garda')!;
  const fmt = (locale: string, digits: number) => (n: number) => new Intl.NumberFormat(locale, { style: 'currency', currency: 'EUR', minimumFractionDigits: digits, maximumFractionDigits: digits }).format(n);
  const EUR = { fr: fmt('fr-FR', 0), es: fmt('es-ES', 0), it: fmt('it-IT', 0) };
  const EUR2 = { fr: fmt('fr-FR', 2), es: fmt('es-ES', 2), it: fmt('it-IT', 2) };

  it('speaks six languages', () => {
    expect([...COST_LANGS].sort()).toEqual(['de', 'en', 'es', 'fr', 'it', 'nl']);
  });

  it('names every place on a route in French, Spanish and Italian', () => {
    for (const r of COST_ROUTES) for (const p of [r.from, r.to, ...(r.town ? [r.town] : [])]) for (const l of ['fr', 'es', 'it'] as const) expect(placeName(p, l)).toBeTruthy();
    expect(placeName('Antwerp', 'fr')).toBe('Anvers');
    expect(placeName('Cologne', 'es')).toBe('Colonia');
    expect(placeName('Munich', 'it')).toBe('Monaco di Baviera');
    expect(placeName('Lake Garda', 'fr')).toBe('Lac de Garde');
    expect(placeName('Florence', 'it')).toBe('Firenze');
  });

  it('asks the question the way a French driver types it, eliding "de" before a vowel', () => {
    expect(costRouteText(utrecht, 'campervan', 'fr').h1).toBe("Combien coûte le trajet d'Utrecht au lac de Garde en camping-car ?");
    expect(costRouteText(findCostRoute('brussels-to-barcelona')!, 'car', 'fr').h1).toBe('Combien coûte le trajet de Bruxelles à Barcelone en voiture ?');
    expect(costRouteText(findCostRoute('frankfurt-to-tuscany')!, 'caravan', 'fr').h1).toBe('Combien coûte le trajet de Francfort en Toscane avec une caravane ?');
    expect(costRouteText(utrecht, null, 'fr').h1).toBe("Combien coûte le trajet d'Utrecht au lac de Garde ?");
  });

  it('and the way a Spanish and an Italian one do', () => {
    expect(costRouteText(munich, 'campervan', 'es').h1).toBe('¿Cuánto cuesta el trayecto de Múnich al lago de Garda en autocaravana?');
    expect(costRouteText(findCostRoute('frankfurt-to-tuscany')!, 'ev', 'es').h1).toBe('¿Cuánto cuesta el trayecto de Fráncfort a la Toscana en coche eléctrico?');
    expect(costRouteText(munich, 'campervan', 'it').h1).toBe('Quanto costa il viaggio da Monaco di Baviera al lago di Garda in camper?');
    expect(costRouteText(findCostRoute('frankfurt-to-tuscany')!, 'caravan', 'it').h1).toBe('Quanto costa il viaggio da Francoforte in Toscana con la roulotte?');
    expect(costRouteText(utrecht, null, 'it').title).toBe('Da Utrecht al lago di Garda: costi, pedaggi e vignette');
    expect(costRouteText(utrecht, null, 'es').title).toBe('De Utrecht al lago de Garda: coste, peajes y viñetas');
  });

  it('takes every number from the cost engine, in each locale\'s own format', () => {
    const v = costRouteView(utrecht);
    for (const l of ['fr', 'es', 'it'] as const) {
      const t = costRouteText(utrecht, 'campervan', l);
      expect(t.description).toContain(EUR[l](v.byVehicle.campervan.total));
      expect(t.description).toContain(EUR[l](v.byVehicle.campervan.fuel));
      expect(t.description).toContain(new Intl.NumberFormat({ fr: 'fr-FR', es: 'es-ES', it: 'it-IT' }[l]).format(utrecht.leg.km));
      expect(t.intro.join(' ')).toContain(EUR[l](v.byVehicle.campervan.total));
      const overview = costRouteText(utrecht, null, l);
      for (const veh of ['car', 'campervan'] as const) expect(overview.description).toContain(EUR[l](v.byVehicle[veh].total));
    }
    // The vignettes with their cents: Munich to Istria crosses Austria and Slovenia.
    const istria = costRouteView(findCostRoute('munich-to-istria')!).byVehicle.car;
    const it = costRouteText(findCostRoute('munich-to-istria')!, 'car', 'it').intro.join(' ');
    for (const x of istria.vignettes) expect(it).toContain(EUR2.it(x.price));
    expect(it).toMatch(/in Austria/);
    expect(it).toMatch(/in Slovenia/);
  });

  it('says when tolls are not in the estimate (Norway)', () => {
    const oslo = findCostRoute('hamburg-to-norway')!;
    expect(costRouteText(oslo, 'car', 'fr').intro.join(' ')).toMatch(/Les péages au Danemark et en Norvège ne sont pas compris/);
    expect(costRouteText(oslo, 'car', 'es').intro.join(' ')).toMatch(/No se incluyen los peajes de Dinamarca y Noruega/);
    expect(costRouteText(oslo, 'car', 'it').intro.join(' ')).toMatch(/Non sono compresi i pedaggi in Danimarca e in Norvegia/);
  });

  it('never leaves English words or empty bits in the French, Spanish and Italian texts', () => {
    for (const r of COST_ROUTES) for (const veh of [null, 'car', 'ev', 'campervan', 'caravan'] as const) for (const l of ['fr', 'es', 'it'] as const) {
      const t = costRouteText(r, veh, l);
      const all = [t.title, t.h1, t.description, ...t.intro].join(' ');
      expect(all).not.toMatch(/\b(the|and|by|with|tolls|undefined|null|NaN)\b/);
      expect(all).not.toMatch(/ {2}| [,.]/);
      if (l === 'fr') expect(all).not.toMatch(/\bde [AEIOUÉ]/);
    }
    for (const c of COST_COUNTRIES) for (const l of ['fr', 'es', 'it'] as const) {
      const t = countryText(c.code, l);
      expect([t.title, t.description, ...t.intro].join(' ')).not.toMatch(/\b(the|and|tolls|undefined|NaN)\b/);
    }
  });

  it('writes each country page in the language, with the right preposition', () => {
    expect(countryText('AT', 'fr').h1).toBe('Vignette et prix des carburants en Autriche : combien coûte la route ?');
    expect(countryText('AT', 'fr').title).toBe('Vignette et prix des carburants en Autriche');
    expect(countryText('PT', 'fr').title).toMatch(/au Portugal/);
    expect(countryText('NL', 'fr').title).toMatch(/aux Pays-Bas/);
    expect(countryText('DK', 'fr').title).toMatch(/au Danemark/);
    expect(countryText('FR', 'es').h1).toBe('Peajes, zonas de bajas emisiones y precios del combustible en Francia: ¿cuánto cuesta conducir?');
    expect(countryText('FR', 'es').title).toBe('Peajes y zonas de bajas emisiones en Francia');
    expect(countryText('NL', 'es').title).toMatch(/en los Países Bajos/);
    expect(countryText('IT', 'it').h1).toBe('Pedaggi, zone ZTL e prezzi del carburante in Italia: quanto costa guidare?');
    expect(countryText('NL', 'it').title).toMatch(/nei Paesi Bassi/);
    expect(countryView('AT', 'fr').vignette!.label).toBe('Vignette autrichienne 2027, 10 jours');
    expect(countryView('CH', 'it').vignette!.label).toBe('Vignetta svizzera annuale 2027');
    for (const l of ['fr', 'es', 'it'] as const) {
      expect(countryText('AT', l).description).toContain(EUR2[l](TABLES.vignettes.AT.price));
      // The fuel prices and the date are dropped from the meta description first when it passes 160 characters
      // (17 Dec); the page itself always shows them (ssrBody.test.ts).
      expect(countryText('AT', l).description.length).toBeLessThanOrEqual(160);
      expect(countryText('CH', l).intro.join(' ')).toMatch(/2026/);
    }
  });
});

describe('what Google sees', () => {
  const HTML = '<html lang="en"><head><title>x</title><meta name="description" content="old" /><link rel="canonical" href="https://roamgem.com/" /></head><body></body></html>';

  it('serves each route, vehicle and country page with its own title per language', () => {
    const nl = pageMeta('/costs/utrecht-to-lake-garda/campervan', 'nl')!;
    expect(nl.title).toBe('Utrecht naar het Gardameer met de camper: kosten en tol | RoamGem');
    expect(nl.canonical).toBe('https://roamgem.com/costs/utrecht-to-lake-garda/campervan?lang=nl');
    expect(nl.index).toBe(true);
    expect(pageMeta('/costs/munich-to-lake-garda/campervan', 'de')!.title).toBe('München zum Gardasee mit dem Wohnmobil: Kosten und Maut | RoamGem');
    expect(pageMeta('/costs/utrecht-to-lake-garda/campervan')!.title).toBe('Utrecht – Lake Garda by campervan: drive cost and tolls | RoamGem');
    expect(pageMeta('/costs/country/austria', 'de')!.title).toMatch(/Vignette/);
    expect(pageMeta('/costs/utrecht-to-lake-garda', 'nl')!.title).toBe('Utrecht naar het Gardameer: kosten, tol en vignetten | RoamGem');
  });

  it('404s an unknown route, vehicle or country', () => {
    expect(pageMeta('/costs/utrecht-to-mars')).toBeNull();
    expect(pageMeta('/costs/utrecht-to-lake-garda/bike')).toBeNull();
    expect(pageMeta('/costs/country/atlantis')).toBeNull();
  });

  it('lists all six languages as alternates of a cost page, the plain address as x-default', () => {
    const out = renderIndex(HTML, pageMeta('/costs/utrecht-to-lake-garda/campervan', 'nl')!);
    const base = 'https://roamgem.com/costs/utrecht-to-lake-garda/campervan';
    expect(out).toContain(`<link rel="alternate" hreflang="x-default" href="${base}" />`);
    for (const l of ['en', 'nl', 'de', 'fr', 'es', 'it']) expect(out).toContain(`<link rel="alternate" hreflang="${l}" href="${base}${l === 'en' ? '' : `?lang=${l}`}" />`);
    expect(out.match(/rel="alternate" hreflang=/g)).toHaveLength(7);
    expect(out).toContain('<html lang="nl">');
  });

  it('gives a French, Spanish and Italian cost page its own title and canonical', () => {
    const fr = pageMeta('/costs/utrecht-to-lake-garda', 'fr')!;
    expect(fr.canonical).toBe('https://roamgem.com/costs/utrecht-to-lake-garda?lang=fr');
    expect(fr.title).toBe('D\'Utrecht au lac de Garde\u00a0: coût, péages et vignettes | RoamGem');
    expect(pageMeta('/costs/brussels-to-barcelona/car', 'es')!.title).toBe('Bruselas – Barcelona en coche: coste, peajes y viñetas | RoamGem');
    expect(pageMeta('/costs/munich-to-lake-garda/campervan', 'it')!.title).toBe('Da Monaco di Baviera al lago di Garda in camper: costi | RoamGem');
    expect(pageMeta('/costs/country/austria', 'it')!.title).toMatch(/^Vignetta e prezzi del carburante in Austria/);
    const out = renderIndex(HTML, pageMeta('/costs/country/austria', 'es')!);
    expect(out).toContain('<html lang="es">');
    expect(out).toContain('<link rel="canonical" href="https://roamgem.com/costs/country/austria?lang=es" />');
  });

  it('writes the /costs overview\'s meta in every language', () => {
    expect(pageMeta('/costs', 'fr')!.title).toMatch(/^Combien coûte le trajet\u00a0\? Péages, vignettes et carburant/);
    expect(pageMeta('/costs', 'es')!.title).toMatch(/^¿Cuánto cuesta el trayecto\? Peajes, viñetas y combustible/);
    expect(pageMeta('/costs', 'it')!.title).toMatch(/^Quanto costa il viaggio\? Pedaggi, vignette e carburante/);
    for (const l of ['fr', 'es', 'it']) expect(pageMeta('/costs', l)!.canonical).toBe(`https://roamgem.com/costs?lang=${l}`);
    // English, Dutch and German stay as they were.
    expect(pageMeta('/costs')!.title).toBe('What does the drive cost? Tolls, vignettes and fuel | RoamGem');
    expect(pageMeta('/costs', 'nl')!.title).toBe('Wat kost de rit? Tol, vignetten en brandstof | RoamGem');
  });

  it('puts one page per route, country and the calculator in the sitemap in each language, English at the plain address', () => {
    const paths = sitemapCostPaths();
    expect(paths.length).toBe(COST_ROUTES.length + COST_COUNTRIES.length + 1); // + the calculator
    const xml = sitemapXml([]);
    expect(xml).toContain('xmlns:xhtml="http://www.w3.org/1999/xhtml"');
    for (const p of paths) {
      expect(xml).toContain(`<loc>https://roamgem.com${p}</loc>`);
      for (const l of ['nl', 'de', 'fr', 'es', 'it']) expect(xml).toContain(`<loc>https://roamgem.com${p}?lang=${l}</loc>`);
    }
    expect(xml).not.toContain('?lang=en');
    expect(xml).not.toMatch(/\/(car|campervan|caravan|electric-car)(\?lang=..)?<\/loc>/);
    expect(xml).toContain('<xhtml:link rel="alternate" hreflang="x-default" href="https://roamgem.com/costs/country/austria" />');
    expect(xml).toContain('<xhtml:link rel="alternate" hreflang="en" href="https://roamgem.com/costs/utrecht-to-lake-garda" />');
    expect(xml).toContain('<xhtml:link rel="alternate" hreflang="it" href="https://roamgem.com/costs/utrecht-to-lake-garda?lang=it" />');
    // Each entry carries its 7 alternates (x-default and six languages); every address appears once.
    const entry = xml.split('<url>').find((u) => u.includes('<loc>https://roamgem.com/costs/country/austria?lang=fr</loc>'))!;
    expect(entry.match(/xhtml:link/g)).toHaveLength(7);
    const costLocs = [...xml.matchAll(/<loc>(https:\/\/roamgem\.com\/costs\/[^<]+)<\/loc>/g)].map((m) => m[1]);
    expect(costLocs).toHaveLength(paths.length * 6);
    expect(new Set(costLocs).size).toBe(costLocs.length);
  });

  it('has one original per page: ?lang=en points at the plain address, a vehicle page stays its own (1 Jan)', () => {
    expect(pageMeta('/costs/zagreb-to-split', 'en')!.canonical).toBe('https://roamgem.com/costs/zagreb-to-split');
    expect(pageMeta('/', 'en')!.canonical).toBe('https://roamgem.com/');
    expect(pageMeta('/costs/zagreb-to-split', 'de')!.canonical).toBe('https://roamgem.com/costs/zagreb-to-split?lang=de');
    expect(pageMeta('/costs/zagreb-to-split/campervan')!).toMatchObject({ canonical: 'https://roamgem.com/costs/zagreb-to-split/campervan', index: true });
  });
});

// 19 Dec: 56 more routes for the drives people search most: the Dolomites, Lake Como, the Black Forest, Split and the
// Norwegian fjords from the Netherlands, Belgium and Germany, more origins for the first regions, and Britain (London
// over the Channel, and the Scottish Highlands).
describe('the routes of 19 Dec', () => {
  const NEW = [
    'brussels-to-lake-garda', 'ghent-to-lake-garda', 'amsterdam-to-tuscany', 'antwerp-to-tuscany', 'hamburg-to-tuscany',
    'antwerp-to-tyrol', 'rotterdam-to-tyrol', 'cologne-to-tyrol', 'frankfurt-to-tyrol', 'antwerp-to-provence', 'brussels-to-provence',
    'ghent-to-provence', 'utrecht-to-cote-d-azur', 'ghent-to-cote-d-azur', 'antwerp-to-costa-brava', 'brussels-to-costa-brava',
    ...['amsterdam', 'utrecht', 'antwerp', 'brussels', 'cologne', 'frankfurt', 'hamburg', 'berlin'].map((o) => `${o}-to-dolomites`),
    ...['amsterdam', 'utrecht', 'antwerp', 'brussels', 'cologne', 'frankfurt', 'hamburg'].map((o) => `${o}-to-lake-como`),
    ...['amsterdam', 'utrecht', 'rotterdam', 'antwerp', 'brussels', 'hamburg', 'berlin'].map((o) => `${o}-to-black-forest`),
    ...['utrecht', 'antwerp', 'cologne', 'munich', 'frankfurt', 'hamburg'].map((o) => `${o}-to-split`),
    'hamburg-to-norwegian-fjords', 'berlin-to-norwegian-fjords',
    ...['lake-garda', 'lake-como', 'tuscany', 'switzerland', 'black-forest', 'provence', 'cote-d-azur'].map((d) => `london-to-${d}`),
    'london-to-scottish-highlands', 'manchester-to-scottish-highlands', 'birmingham-to-scottish-highlands',
  ];
  const routes = NEW.map((s) => findCostRoute(s)!);

  it('has all 56, each with real data: km per country, no empty stretch, a known place at both ends', () => {
    expect(NEW).toHaveLength(56);
    expect(routes.every(Boolean)).toBe(true);
    expect(COST_ROUTES.length).toBe(103 + 12 + 1 + 2 + 3); // + the 12 city routes of 21 Dec, Zagreb to Split of 29 Dec, Hallstatt of 30 Dec, the three of 31 Dec
    for (const r of routes) {
      expect(r.leg.km).toBeGreaterThan(300);
      expect(r.leg.hours).toBeGreaterThan(0);
      expect(r.leg.countries.length).toBeGreaterThan(0);
      for (const c of r.leg.countries) { expect(c.code).toMatch(/^[A-Z]{2}$/); expect(c.km).toBeGreaterThan(0); }
      for (const p of [r.from, r.to, ...(r.town ? [r.town] : [])]) expect(planName(p)).toMatch(/, /);
      const v = costRouteView(r);
      for (const veh of ['car', 'ev', 'campervan', 'caravan'] as const) { expect(v.byVehicle[veh].fuel).toBeGreaterThan(0); expect(v.byVehicle[veh].total).toBeGreaterThan(0); }
    }
  });

  it('crosses the right countries and names what it leaves out', () => {
    const codes = (s: string) => findCostRoute(s)!.leg.countries.map((c) => c.code);
    expect(codes('amsterdam-to-dolomites')).toEqual(['NL', 'DE', 'AT', 'IT']);
    expect(findCostRoute('amsterdam-to-dolomites')!.extraTolls).toEqual(['brenner']);
    expect(codes('cologne-to-lake-como')).toEqual(['DE', 'CH', 'IT']);
    expect(codes('munich-to-split')).toEqual(['DE', 'AT', 'SI', 'HR']);
    expect(codes('hamburg-to-norwegian-fjords')).toEqual(['DE', 'DK', 'SE', 'NO']);
    expect(codes('london-to-lake-garda')).toEqual(['GB', 'FR', 'CH', 'IT']);
    expect(codes('london-to-scottish-highlands')).toEqual(['GB']);
    // Over the Channel: the crossing is named as not included; Britain's own drives have no crossing.
    for (const r of routes.filter((x) => x.from === 'London' && x.to !== 'Scottish Highlands')) expect(r.extraTolls).toEqual(['channel']);
    expect(findCostRoute('london-to-scottish-highlands')!.extraTolls).toBeUndefined();
    // A vignette where the route needs one: Switzerland on the Gotthard routes, Austria and Slovenia on the way to Split.
    expect(costRouteView(findCostRoute('london-to-lake-como')!).byVehicle.car.vignettes.map((x) => x.country)).toEqual(['CH']);
    expect(costRouteView(findCostRoute('utrecht-to-split')!).byVehicle.car.vignettes.map((x) => x.country)).toEqual(['AT', 'SI']);
  });

  it('keeps the first routes\' numbers (the shared stretches only gained origins)', () => {
    expect(findCostRoute('amsterdam-to-switzerland')!.leg.km).toBe(880);
    expect(findCostRoute('cologne-to-switzerland')!.leg.km).toBe(620);
    expect(findCostRoute('utrecht-to-lake-garda')!.leg.km).toBe(1215);
  });

  it('says on every page which countries the route crosses, in the page\'s language', () => {
    expect(costRouteText(findCostRoute('amsterdam-to-dolomites')!, null, 'en').intro.join(' ')).toContain('On the usual route: 130 km in the Netherlands, 805 km in Germany, 110 km in Austria and 85 km in Italy.');
    expect(costRouteText(findCostRoute('amsterdam-to-dolomites')!, 'campervan', 'nl').intro.join(' ')).toContain('Over de gebruikelijke route: 130 km in Nederland, 805 km in Duitsland, 110 km in Oostenrijk en 85 km in Italië.');
    expect(costRouteText(findCostRoute('london-to-provence')!, null, 'fr').intro.join(' ')).toContain('115 km au Royaume-Uni et 980 km en France');
    expect(costRouteText(findCostRoute('london-to-tuscany')!, 'car', 'de').h1).toBe('Was kostet die Fahrt von London in die Toskana mit dem Auto?');
    expect(costRouteText(findCostRoute('brussels-to-black-forest')!, null, 'nl').h1).toBe('Wat kost de rit van Brussel naar het Zwarte Woud?');
    expect(costRouteText(findCostRoute('cologne-to-lake-como')!, null, 'de').h1).toBe('Was kostet die Fahrt von Köln an den Comer See?');
  });

  it('gives every page its own title (with the brand at most 65 characters) and description (70-160), in every language', () => {
    const titles = new Set<string>();
    const descs = new Set<string>();
    for (const r of COST_ROUTES) for (const veh of ['', '/car', '/electric-car', '/campervan', '/caravan']) for (const l of COST_LANGS) {
      const m = pageMeta(`/costs/${r.slug}${veh}`, l)!;
      expect(m.title.length).toBeLessThanOrEqual(65);
      expect(m.description.length).toBeGreaterThanOrEqual(70);
      expect(m.description.length).toBeLessThanOrEqual(160);
      expect(titles.has(m.title)).toBe(false);
      expect(descs.has(m.description)).toBe(false);
      titles.add(m.title);
      descs.add(m.description);
    }
  });

  it('puts the new pages in the sitemap', () => {
    const xml = sitemapXml([]);
    for (const s of NEW) for (const v of ['']) {
      expect(xml).toContain(`<loc>https://roamgem.com/costs/${s}${v}</loc>`);
      expect(xml).toContain(`<loc>https://roamgem.com/costs/${s}${v}?lang=de</loc>`);
    }
  });
});


// 21 Dec: twelve city-to-city drives that travellers from Britain, the Benelux, Germany, France and the US search for
// ("London to Paris drive", "Munich to Venice by car", "Amsterdam to Prague drive", "München Wien Vignette"), with
// km per country checked against a routing service's totals (within 3%).
describe('the routes of 21 Dec', () => {
  const NEW: [string, string[], number][] = [
    ['london-to-paris', ['GB', 'FR'], 459],
    ['amsterdam-to-paris', ['NL', 'BE', 'FR'], 503],
    ['brussels-to-paris', ['BE', 'FR'], 308],
    ['paris-to-barcelona', ['FR', 'ES'], 1036],
    ['munich-to-venice', ['DE', 'AT', 'IT'], 543],
    ['munich-to-rome', ['DE', 'AT', 'IT'], 917],
    ['munich-to-vienna', ['DE', 'AT'], 433],
    ['munich-to-prague', ['DE', 'CZ'], 381],
    ['berlin-to-prague', ['DE', 'CZ'], 347],
    ['amsterdam-to-prague', ['NL', 'DE', 'CZ'], 883],
    ['munich-to-dubrovnik', ['DE', 'AT', 'SI', 'HR'], 1053],
    ['london-to-edinburgh', ['GB'], 648],
  ];

  it('has all twelve, crossing the right countries, each within 10% of the routed distance', () => {
    for (const [slug, codes, routed] of NEW) {
      const r = findCostRoute(slug);
      expect(r, slug).toBeTruthy();
      expect(r!.leg.countries.map((c) => c.code), slug).toEqual(codes);
      // London's routed distance includes the 50 km of the Channel Tunnel, which is not driven.
      const driven = slug === 'london-to-paris' ? routed - 50 : routed;
      expect(Math.abs(r!.leg.km - driven) / driven, slug).toBeLessThan(0.1);
      for (const p of [r!.from, r!.to, ...(r!.town ? [r!.town] : [])]) expect(planName(p)).toMatch(/, /);
      const v = costRouteView(r!);
      for (const veh of ['car', 'ev', 'campervan', 'caravan'] as const) expect(v.byVehicle[veh].total).toBeGreaterThan(0);
    }
  });

  it('names the tunnels and the Channel it leaves out, and the vignettes it needs', () => {
    expect(findCostRoute('london-to-paris')!.extraTolls).toEqual(['channel']);
    expect(findCostRoute('london-to-edinburgh')!.extraTolls).toBeUndefined();
    expect(findCostRoute('munich-to-venice')!.extraTolls).toEqual(['brenner']);
    expect(findCostRoute('munich-to-rome')!.extraTolls).toEqual(['brenner']);
    expect(findCostRoute('munich-to-dubrovnik')!.extraTolls).toEqual(['tauern', 'karawanken']);
    const vig = (s: string) => costRouteView(findCostRoute(s)!).byVehicle.car.vignettes.map((x) => x.country);
    expect(vig('munich-to-vienna')).toEqual(['AT']);
    expect(vig('berlin-to-prague')).toEqual(['CZ']);
    expect(vig('munich-to-dubrovnik')).toEqual(['AT', 'SI']);
    expect(costRouteView(findCostRoute('paris-to-barcelona')!).byVehicle.car.tolls).toBeGreaterThan(0);
  });

  it('shares the road with the older routes: Munich to Venice is Munich to Lake Garda over the Brenner, then on', () => {
    const at = (s: string) => findCostRoute(s)!.leg.countries.slice(0, 2);
    expect(at('munich-to-venice')).toEqual(at('munich-to-lake-garda'));
    expect(at('munich-to-rome')).toEqual(at('munich-to-lake-garda'));
    expect(findCostRoute('munich-to-dubrovnik')!.leg.countries.slice(0, 3)).toEqual(findCostRoute('munich-to-split')!.leg.countries.slice(0, 3));
    // Both Prague drives from the north end on the same Dresden–Prague stretch.
    expect(findCostRoute('amsterdam-to-prague')!.leg.countries.at(-1)).toEqual(findCostRoute('berlin-to-prague')!.leg.countries.at(-1));
  });

  it('asks the question in each language', () => {
    expect(costRouteText(findCostRoute('munich-to-venice')!, 'car', 'de').h1).toBe('Was kostet die Fahrt von München nach Venedig mit dem Auto?');
    expect(costRouteText(findCostRoute('amsterdam-to-paris')!, null, 'nl').h1).toBe('Wat kost de rit van Amsterdam naar Parijs?');
    expect(costRouteText(findCostRoute('amsterdam-to-paris')!, null, 'fr').h1).toBe("Combien coûte le trajet d'Amsterdam à Paris\u00a0?");
    expect(costRouteText(findCostRoute('munich-to-vienna')!, 'campervan', 'it').h1).toBe('Quanto costa il viaggio da Monaco di Baviera a Vienna in camper?');
    expect(costRouteText(findCostRoute('paris-to-barcelona')!, 'car', 'es').h1).toBe('¿Cuánto cuesta el trayecto de París a Barcelona en coche?');
    expect(costRouteText(findCostRoute('london-to-edinburgh')!, null, 'fr').h1).toBe('Combien coûte le trajet de Londres à Édimbourg\u00a0?');
    expect(costRouteText(findCostRoute('london-to-paris')!, null, 'en').intro.join(' ')).toContain('115 km in the United Kingdom and 295 km in France');
  });

  it('puts the new pages in the sitemap', () => {
    const xml = sitemapXml([]);
    for (const [s] of NEW) for (const v of ['']) {
      expect(xml).toContain(`<loc>https://roamgem.com/costs/${s}${v}</loc>`);
      expect(xml).toContain(`<loc>https://roamgem.com/costs/${s}${v}?lang=fr</loc>`);
    }
  });
});

// 29 Dec: YouTube and SEO share topics; a Short about this drive passed 1,000 views, so the page exists too.
describe('Zagreb to Split', () => {
  const r = findCostRoute('zagreb-to-split')!;
  it('stays in Croatia, pays the known toll of Lučko to Dugopolje and needs no vignette', () => {
    expect(r.leg.countries).toEqual([{ code: 'HR', km: 410, toll: 26.4 }]);
    const car = costRouteView(r).byVehicle.car;
    expect(car.vignettes).toEqual([]);
    expect(car.tolls).toBeCloseTo(26.4, 2);
    expect(r.extraTolls).toBeUndefined();
    expect(costRouteText(r, 'car', 'en').intro.join(' ')).toContain('some 4.2 hours at the wheel');
  });
  // 2 Jan: what a driver asks on this very road: the toll, the road without it, and how the toll changes in March.
  it('tells the toll, the toll-free road and the change of 2027, and links the trip we planned', () => {
    expect(r.facts).toEqual(['zagrebToll', 'zagrebFree', 'croatia2027']);
    expect(r.checked).toBe('2027-01-02');
    expect(r.trip).toBe('cmxxgbyzl0004jjh8e0vmgscx');
  });
  // HAC kept the summer price of 2024 for the whole year: no text may still promise a cheaper winter.
  it('names no summer surcharge on the A1, in any language', () => {
    for (const lang of ['en', 'nl', 'de', 'fr', 'es', 'it']) {
      const { fact } = JSON.parse(readFileSync(path.join(__dirname, `../../../frontend/src/i18n/${lang}.json`), 'utf8')).cp;
      expect(fact.splitToll, lang).not.toMatch(/10\s?%/);
      expect(fact.zagrebToll, lang).toMatch(/26[.,]40/);
      expect(fact.zagrebFree, lang).toMatch(/D1/);
    }
  });
  it('asks the question in each language and stands in the sitemap', () => {
    expect(costRouteText(r, null, 'en').h1).toMatch(/Zagreb to Split/);
    expect(costRouteText(r, null, 'nl').h1).toBe('Wat kost de rit van Zagreb naar Split?');
    expect(costRouteText(r, 'car', 'it').h1).toBe('Quanto costa il viaggio da Zagabria a Spalato in auto?');
    expect(sitemapXml([])).toContain('<loc>https://roamgem.com/costs/zagreb-to-split</loc>');
  });
});

// 30 Dec: "Everyone goes to Hallstatt. 11 km away is this." passed 600 views, so the drives there have a page.
describe('to Hallstatt', () => {
  it('from Munich: Germany, then Austria with its vignette and no toll tunnel', () => {
    const r = findCostRoute('munich-to-hallstatt')!;
    expect(r.leg).toEqual({ km: 210, hours: 2.7, countries: [{ code: 'DE', km: 135 }, { code: 'AT', km: 75 }] });
    expect(costRouteView(r).byVehicle.car.vignettes.map((v) => v.country)).toEqual(['AT']);
    expect(r.extraTolls).toBeUndefined();
  });
  it('from Vienna: Austria all the way', () => {
    const r = findCostRoute('vienna-to-hallstatt')!;
    expect(r.leg).toEqual({ km: 290, hours: 3.4, countries: [{ code: 'AT', km: 290 }] });
    expect(costRouteText(r, null, 'nl').h1).toBe('Wat kost de rit van Wenen naar Hallstatt?');
    expect(costRouteText(r, 'car', 'de').h1).toMatch(/Wien nach Hallstatt/);
    for (const slug of ['munich-to-hallstatt', 'vienna-to-hallstatt']) expect(sitemapXml([])).toContain(`<loc>https://roamgem.com/costs/${slug}</loc>`);
  });
});
