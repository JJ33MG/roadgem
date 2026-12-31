// Prices RoamGem uses to estimate a trip's costs. Averages, rounded; the trip page labels them as an
// estimate with this date. Update `updated` whenever a number changes.

export const TABLES = {
  updated: '2026-11-22',
  /** € per litre (petrol, diesel) and € per kWh at public chargers, per country. */
  fuel: {
    default: { petrol: 1.75, diesel: 1.68, kwh: 0.5 },
    NL: { petrol: 1.95, diesel: 1.72, kwh: 0.55 },
    BE: { petrol: 1.72, diesel: 1.78, kwh: 0.55 },
    LU: { petrol: 1.55, diesel: 1.48, kwh: 0.5 },
    DE: { petrol: 1.78, diesel: 1.66, kwh: 0.6 },
    FR: { petrol: 1.8, diesel: 1.7, kwh: 0.5 },
    ES: { petrol: 1.55, diesel: 1.48, kwh: 0.45 },
    PT: { petrol: 1.75, diesel: 1.6, kwh: 0.45 },
    IT: { petrol: 1.8, diesel: 1.72, kwh: 0.6 },
    AT: { petrol: 1.62, diesel: 1.6, kwh: 0.55 },
    CH: { petrol: 1.85, diesel: 1.9, kwh: 0.6 },
    CZ: { petrol: 1.5, diesel: 1.45, kwh: 0.45 },
    SK: { petrol: 1.6, diesel: 1.52, kwh: 0.45 },
    SI: { petrol: 1.5, diesel: 1.48, kwh: 0.45 },
    HU: { petrol: 1.55, diesel: 1.58, kwh: 0.45 },
    PL: { petrol: 1.45, diesel: 1.45, kwh: 0.45 },
    HR: { petrol: 1.5, diesel: 1.45, kwh: 0.45 },
    DK: { petrol: 1.9, diesel: 1.72, kwh: 0.55 },
    // 19 Dec, for the drives from Britain: the pound prices of November 2026 in euros, rounded.
    // GB (19 Dec): RAC UK averages 14 Dec 2026, petrol 149.4p and diesel 183.0p a litre, at about €1.20 per pound.
    GB: { petrol: 1.79, diesel: 2.19, kwh: 0.65 },
  } as Record<string, { petrol: number; diesel: number; kwh: number }>,
  /** Average motorway toll per km driven in the country (part of the km is toll-free; class 1 car). */
  tollPerKm: { FR: 0.07, IT: 0.06, ES: 0.02, PT: 0.07, HR: 0.06, PL: 0.01, GR: 0.04 } as Record<string, number>,
  /** Toll per kilometre that is really tolled (class 1 car), for trips where the toll-free road is known (tollKm.ts).
   * 31 Dec, from published tolls over the routed kilometres: FR Paris-Lyon 41.30, Aix-Nice 21.20 (selectra.info, mondial.paris);
   * IT Milan-Florence 24.40, Bologna-Florence 8.90 (unipolmove, Altroconsumo); PT Lisbon-Algarve 23.80 (Brisa 2026);
   * HR Zagreb-Dugopolje 24.00, 26.40 from July to September (HAC); ES AP-9 A Coruña-Vigo 21.40, C-32 Garraf 8.42;
   * PL A2 Świecko-Konin 138 zł, A4 Kraków-Katowice 36 zł; GR Patras-Elefsina 13.80 (Olympia Odos 2026). */
  tollPerTollKm: { FR: 0.1, IT: 0.075, ES: 0.13, PT: 0.095, HR: 0.065, PL: 0.13, GR: 0.065 } as Record<string, number>,
  /** Campervans and cars with a caravan pay a higher class. */
  tollFactor: { car: 1, ev: 1, campervan: 1.5, caravan: 1.5 },
  /** The shortest vignette a road-tripper buys (bought once per trip). */
  vignettes: {
    // 31 Dec: the 2027 prices. AT 13.00 from 1 January 2027 (ÖAMTC's table; the National Council held the rise to 2%);
    // CH CHF 40, valid 1 December 2026 to 31 January 2028 (ch.ch), about €43 at the rate of December. The other prices
    // here and the fuel prices are those of `updated`, so these two carry their year in the label.
    AT: { label: 'Austrian 10-day vignette 2027', price: 13 },
    CH: { label: 'Swiss yearly vignette 2027', price: 43 },
    CZ: { label: 'Czech 10-day vignette', price: 12.5 },
    SK: { label: 'Slovak 10-day vignette', price: 10.8 }, // 31 Dec: ADAC; unchanged for 2027 (eznamka)
    SI: { label: 'Slovenian 7-day vignette', price: 16 },
    HU: { label: 'Hungarian 10-day vignette', price: 16 },
  } as Record<string, { label: string; price: number }>,
  /** Things drivers must arrange before entering a country. */
  warnings: {
    DE: 'Germany: cities have low-emission zones; you need an Umweltplakette sticker.',
    FR: 'France: many cities need a Crit’Air sticker.',
    BE: 'Belgium: Brussels, Antwerp and Ghent have low-emission zones; register foreign cars online first.',
    NL: 'Netherlands: some cities close their centres to older diesel vans.',
    IT: 'Italy: old town centres are ZTL zones; driving in brings a fine.',
    AT: 'Austria: vehicles over 3.5 t pay by kilometre with a GO-Box instead of the vignette.',
    CH: 'Switzerland: vehicles over 3.5 t pay a heavy-vehicle charge instead of the vignette.',
  } as Record<string, string>,
  /** Countries whose tolls cannot be averaged per km (8 Dec): the trip says they are not included, never €0. */
  ferryNote: 'This day takes a ferry. The ferry fare is not included in this estimate; on longer crossings, book ahead in summer.',
  tollsNotIncluded: {
    NO: 'Norway: road tolls (AutoPASS, charged to your number plate) and fjord ferries are not included in this estimate.',
    DK: 'Denmark: the Great Belt and Øresund bridges are tolled; if your route uses one, that toll is not included in this estimate.',
  } as Record<string, string>,
  /** Countries that need a vignette whose price is not in these tables: named as not included, never €0 (25 Dec: trips in
   * Romania showed no vignette at all). TODO: the price, only from the official shop (https://www.roviniete.ro, of CNAIR);
   * it could not be read on 25 Dec, and newspapers contradict each other since the change of 1 October 2026. */
  vignetteNotIncluded: {
    RO: 'Romania: you need a rovinieta (electronic road vignette) for motorways and national roads. Its price is not included in this estimate.',
  } as Record<string, string>,
  /** Average price for one night, by kind of stay. */
  overnight: { campsite: 35, hotel: 110, holiday_home: 95 } as Record<string, number>,
  /** Use per 100 km: litres (petrol car, diesel campervan and car with caravan) or kWh (electric). */
  use: { car: 6.5, ev: 18, campervan: 11, caravan: 10 },
};
