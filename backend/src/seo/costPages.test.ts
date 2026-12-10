// Cost pages for the Dutch, Belgian and German markets (10 Dec): ~30 more routes, each in English, Dutch and German,
// per vehicle, and a page per country for vignettes, tolls and low-emission zones. Every number comes from the cost
// engine (src/costs) and every page says it is an estimate with the date of the price tables.
import { describe, expect, it } from 'vitest';
import { costsForLegs } from '../costs/costs';
import { TABLES } from '../costs/tables';
import { COST_ROUTES, costRouteView, findCostRoute } from './roadTrips';
import {
  COST_COUNTRIES, COST_LANGS, VEHICLE_SLUGS, costPagePaths, costRouteText, countryText, countryView, findCostCountry, placeName, vehicleFromSlug,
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
      expect(r.leg.km).toBeGreaterThan(300);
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
    expect(t.title).toBe(t.h1);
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
    for (const veh of ['car', 'ev', 'campervan', 'caravan'] as const) expect(overview.description).toContain(eurNl(v.byVehicle[veh].total));
  });

  it('calls every price an estimate and dates it with the price tables', () => {
    const date = { nl: '22 november 2026', de: '22. November 2026', en: '22 November 2026' };
    expect(TABLES.updated).toBe('2026-11-22');
    for (const lang of COST_LANGS) for (const veh of [null, 'car', 'ev', 'campervan', 'caravan'] as const) {
      const t = costRouteText(utrecht, veh, lang);
      expect(t.description).toContain(date[lang]);
      expect(t.intro.join(' ')).toContain(date[lang]);
      expect(t.intro.join(' ').toLowerCase()).toMatch(/schatting|schätzung|estimate/);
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
    expect(at.vignette).toEqual({ label: 'Oostenrijks vignet voor 10 dagen', price: TABLES.vignettes.AT.price });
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
      for (const lang of ['nl', 'de'] as const) {
        const label = countryView(code, lang).vignette!.label;
        if (days) expect(label).toContain(days);
        else expect(label).toMatch(/jaar|Jahres/);
      }
    }
  });

  it('lists the routes that cross the country', () => {
    expect(countryView('SI', 'en').routes.map((r) => r.slug)).toContain('munich-to-slovenia');
  });

  it('writes its title and description in the language, with the prices and their date', () => {
    expect(countryText('AT', 'nl').title).toBe('Vignet en brandstofprijzen in Oostenrijk: wat kost rijden?');
    expect(countryText('DE', 'de').title).toBe('Umweltzonen und Spritpreise in Deutschland: was kostet das Autofahren?');
    expect(countryText('FR', 'en').title).toBe('Tolls, low-emission zones and fuel prices in France: what driving costs');
    expect(countryText('AT', 'nl').description.replace(/\s/g, ' ')).toContain('€ 12,80');
    expect(countryText('AT', 'de').description.replace(/\s/g, ' ')).toContain('12,80 €');
    for (const lang of COST_LANGS) expect(countryText('CH', lang).description).toMatch(/2026/);
  });
});

describe('what Google sees', () => {
  const HTML = '<html lang="en"><head><title>x</title><meta name="description" content="old" /><link rel="canonical" href="https://roamgem.com/" /></head><body></body></html>';

  it('serves each route, vehicle and country page with its own title per language', () => {
    const nl = pageMeta('/costs/utrecht-to-lake-garda/campervan', 'nl')!;
    expect(nl.title).toBe('Wat kost de rit van Utrecht naar het Gardameer met de camper? | RoamGem');
    expect(nl.canonical).toBe('https://roamgem.com/costs/utrecht-to-lake-garda/campervan?lang=nl');
    expect(nl.index).toBe(true);
    expect(pageMeta('/costs/munich-to-lake-garda/campervan', 'de')!.title).toMatch(/^Was kostet die Fahrt von München zum Gardasee mit dem Wohnmobil\?/);
    expect(pageMeta('/costs/utrecht-to-lake-garda/campervan')!.title).toMatch(/^What does the drive from Utrecht to Lake Garda cost by campervan\?/);
    expect(pageMeta('/costs/country/austria', 'de')!.title).toMatch(/Vignette/);
    expect(pageMeta('/costs/utrecht-to-lake-garda', 'nl')!.title).toMatch(/^Wat kost de rit van Utrecht naar het Gardameer\?/);
  });

  it('404s an unknown route, vehicle or country', () => {
    expect(pageMeta('/costs/utrecht-to-mars')).toBeNull();
    expect(pageMeta('/costs/utrecht-to-lake-garda/bike')).toBeNull();
    expect(pageMeta('/costs/country/atlantis')).toBeNull();
  });

  it('lists only English, Dutch and German as alternates of a cost page, the plain address as x-default', () => {
    const out = renderIndex(HTML, pageMeta('/costs/utrecht-to-lake-garda/campervan', 'nl')!);
    const base = 'https://roamgem.com/costs/utrecht-to-lake-garda/campervan';
    expect(out).toContain(`<link rel="alternate" hreflang="x-default" href="${base}" />`);
    for (const l of ['en', 'nl', 'de']) expect(out).toContain(`<link rel="alternate" hreflang="${l}" href="${base}?lang=${l}" />`);
    expect(out.match(/rel="alternate" hreflang=/g)).toHaveLength(4);
    expect(out).toContain('<html lang="nl">');
  });

  it('points a cost page in a language it is not written in to the English page', () => {
    const fr = pageMeta('/costs/utrecht-to-lake-garda', 'fr')!;
    expect(fr.canonical).toBe('https://roamgem.com/costs/utrecht-to-lake-garda');
    expect(fr.title).toMatch(/^What does the drive/);
  });

  it('puts every cost page in the sitemap in each language, with its alternates', () => {
    const paths = costPagePaths();
    expect(paths.length).toBe(COST_ROUTES.length * 5 + COST_COUNTRIES.length);
    const xml = sitemapXml([]);
    expect(xml).toContain('xmlns:xhtml="http://www.w3.org/1999/xhtml"');
    for (const p of paths) {
      expect(xml).toContain(`<loc>https://roamgem.com${p}</loc>`);
      expect(xml).toContain(`<loc>https://roamgem.com${p}?lang=nl</loc>`);
      expect(xml).toContain(`<loc>https://roamgem.com${p}?lang=de</loc>`);
    }
    expect(xml).toContain('<xhtml:link rel="alternate" hreflang="de" href="https://roamgem.com/costs/munich-to-lake-garda/campervan?lang=de" />');
    expect(xml).toContain('<xhtml:link rel="alternate" hreflang="x-default" href="https://roamgem.com/costs/country/austria" />');
    expect(xml).not.toContain('/costs/utrecht-to-lake-garda?lang=fr');
    // Each cost-page entry carries its 4 alternates.
    const entry = xml.split('<url>').find((u) => u.includes('<loc>https://roamgem.com/costs/country/austria?lang=nl</loc>'))!;
    expect(entry.match(/xhtml:link/g)).toHaveLength(4);
  });
});
