// 31 Dec: the Zagreb → Split ad trip told people to swim at Krka, and Zurich → Grindelwald to drive over Grosse Scheidegg.
import { describe, expect, it } from 'vitest';
import { PLACE_RULES, allowedText, brokenRules, rulesLine, withoutBroken } from './placeRules';

const slot = (activity: string, location: string, description = '', notes = '') => ({ activity, location, description, notes });
const ids = (s: ReturnType<typeof slot>) => PLACE_RULES.filter((r) => brokenRules([s]).includes(r.says)).map((r) => r.id);

describe('what is not allowed at a place', () => {
  it('every rule has two sources on two different sites', () => {
    for (const r of PLACE_RULES) expect(new Set(r.sources.map((u) => new URL(u).hostname)).size, r.id).toBe(2);
  });
  it('catches the texts as they were written', () => {
    expect(ids(slot('Swim at Krka River canyon near Lozovac', 'Lozovac, Šibenik-Knin County, Croatia', 'Drive 60 km north to enter Krka National Park and swim beneath cascading travertine waterfalls.'))).toEqual(['krka-swim']);
    expect(ids(slot('Drive to Grosse Scheidegg viewpoint and Rosenlaui', 'Grosse Scheidegg / Rosenlaui, Switzerland', 'Drive the scenic road toward Grosse Scheidegg.'))).toEqual(['grosse-scheidegg-drive']);
  });
  it('in all six languages', () => {
    for (const t of ['Zwemmen bij de watervallen', 'Schwimmen unter den Wasserfällen', 'Baignade sous les cascades', 'Nadar bajo las cascadas', 'Un bagno sotto le cascate', 'Take a refreshing dip']) expect(ids(slot(t, 'Krka National Park')), t).toEqual(['krka-swim']);
    for (const t of ['Rijd over de Grosse Scheidegg', 'Fahrt über die Grosse Scheidegg', 'Conduisez par la Grosse Scheidegg', 'Conduce por la Grosse Scheidegg', 'Guida sulla Grosse Scheidegg']) expect(ids(slot(t, 'Grindelwald')), t).toEqual(['grosse-scheidegg-drive']);
  });
  it('leaves what is allowed: walking there, saying the rule, the bus, swimming elsewhere, the other Krka', () => {
    for (const s of [
      slot('Walk the boardwalks at Skradinski Buk', 'Krka National Park', 'See the waterfalls; swimming is not allowed.'),
      slot('Skradinski Buk', 'Krka', 'Zwemmen is er verboden.'),
      slot('Take the bus to Grosse Scheidegg', 'Grosse Scheidegg'),
      slot('Swim at Bačvice beach', 'Split'),
      slot('Swim in the Krka river', 'Žužemberk, Slovenia'),
      slot('Walk the lower lakes', 'Plitvice Lakes', 'Then drive south to the coast.'),
    ]) expect(brokenRules([s]), s.activity).toEqual([]);
  });
  it('takes the forbidden sentence out and keeps the rest', () => {
    expect(withoutBroken(slot('Swim at Krka', 'Lozovac, Croatia', 'Walk the wooden paths. Swim beneath the falls.', 'Park at Lozovac.'))).toEqual(slot('Lozovac, Croatia', 'Lozovac, Croatia', 'Walk the wooden paths.', 'Park at Lozovac.'));
    expect(allowedText('Swim under Krka waterfalls')).toBe(false);
    expect(allowedText('Swim in the lakes', 'Plitvice Lakes, Croatia')).toBe(false);
    expect(allowedText('Bačvice beach and Split\'s Riva promenade.')).toBe(true);
  });
  it('tells the writer only the rules near the day', () => {
    const split = rulesLine([{ lat: 43.5081, lng: 16.4402 }]);
    expect(split).toContain('Krka National Park');
    expect(split).not.toContain('Scheidegg');
    expect(rulesLine([{ lat: 46.62, lng: 8.04 }])).toContain('Grosse Scheidegg');
    expect(rulesLine([{ lat: 51, lng: 3.7 }])).toBe('');
  });
});

describe('the Forth Road Bridge (31 Dec, Edinburgh → Inverness): cars on the M90 take the Queensferry Crossing', () => {
  it('catches the text as it was written, and in the other languages', () => {
    expect(ids(slot('Depart Edinburgh', 'Edinburgh, United Kingdom', 'Head north from Edinburgh on the M90, crossing the Forth Road Bridge for stunning estuary views.'))).toEqual(['forth-road-bridge-drive']);
    for (const t of ['Rijd over de Forth Road Bridge naar Fife.', 'Fahren Sie über die Forth Road Bridge.', 'Traversez le Forth Road Bridge.', 'Cruza el Forth Road Bridge.', 'Attraversa il Forth Road Bridge.', 'Drive north via the Forth Road Bridge.'])
      expect(ids(slot('Vertrek', 'Edinburgh', t)), t).toEqual(['forth-road-bridge-drive']);
  });
  it('leaves seeing, walking and cycling it, and the bridge cars do take', () => {
    for (const t of ['Stop in South Queensferry for views of the Forth Road Bridge.', 'Enjoy the view over the Forth Road Bridge.', 'Walk across the Forth Road Bridge.', 'Cycle over the Forth Road Bridge.', 'Cross the Queensferry Crossing, beside the Forth Road Bridge.', 'Drive to the harbour with the Forth Road Bridge above you.'])
      expect(ids(slot('Stop', 'Edinburgh', t)), t).toEqual([]);
  });
});
