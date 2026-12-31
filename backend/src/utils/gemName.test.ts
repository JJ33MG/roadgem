import { describe, expect, it } from 'vitest';
import { cleanGemName } from './gemName';

describe('cleanGemName', () => {
  it('cuts the region and marketing tail', () => {
    for (const [was, now] of [
      ['Biokovo - Topnički put - Central Dalmatia Croatia - Theme Trails', 'Biokovo - Topnički put'],
      ['Belvédère de la Chapelle - Viewpoint', 'Belvédère de la Chapelle'],
      ["Ben Nevis - SCOTLAND's and Britains highest mountain", 'Ben Nevis'],
      ['Zipline Dolinka Bled – Zipline Experience at Lake Bled', 'Zipline Dolinka Bled'],
      ['Stari Grad Plain | UNESCO World Heritage Site', 'Stari Grad Plain'],
      ['Vidova Gora, Croatia', 'Vidova Gora'],
      ['Skocjan Caves - Official Website', 'Skocjan Caves'],
      ['Kravica Waterfall - Bosnia and Herzegovina', 'Kravica Waterfall'],
    ]) expect(cleanGemName(was), was).toBe(now);
  });
  it('leaves real names whole', () => {
    // Names of gems on real trips (31 Dec), and a few that look like a tail.
    for (const n of [
      'Biokovo - vrh Vošac', 'Coire Lagan, Isle of Skye', 'Jarun -veliko jezero', 'Le Suquet, quartier historique de Cannes', 'Little Tilde by Thomas Dambo - Troll #16',
      "La Piscine - Musée d'art et d'industrie André Diligent de Roubaix", "MAUSA Vauban - Musée d'Art Urbain et du Street Art", 'Manoir de Verzy - Veuve Clicquot Ponsardin',
      'Olive Oil Interactive Museum - Monte San Savino', 'Prijevoj Malačka, Kozjak', 'Puerto de Las Palomas (1357m)', 'Slovenian National shrine – Basilica of Our Lady Help of Christians',
      'Tata, Öreg-tó', 'Tofana di Rozes (3225 mt)', 'Tre Cime di Lavaredo - partenza del sentiero', 'ÖTK - Donauwarte', 'Grand Tour of Switzerland - Foto Spot Furka', 'Basilique Saint-Remi',
      'Château de Saint-Ulrich', 'Mundenhof Tier-Natur-Erlebnispark', 'Salzburg Open-Air Museum', 'Canoë-Cure', 'Il Borgo del Tartufo - Truffle Hunting Experience',
      'Viewpoint - Croatia', 'Swissminiatur', 'Museum of Slovenia', 'Mini-Europe', 'Pavilion - House of Poland', 'Glen Coe Viewpoint', 'Panorama Point Biokovo', 'Stara Baška - Vidikovac',
    ]) expect(cleanGemName(n), n).toBe(n);
  });
});
