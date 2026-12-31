// The calculator page's own title, question and intro in the six languages (costPages.ts hands them to the server's
// title, the page and the sitemap like those of every cost page).
import type { CostLang, PageText } from './costPages';

const NB = '\u00a0';
export const CALC_PATH = '/costs/calculator';
export const CALC_TEXT: Record<CostLang, PageText> = {
  en: {
    title: 'Trip cost calculator for Europe: gas, tolls & vignettes',
    h1: 'Road trip cost calculator for Europe',
    description: 'What will the drive cost? Free gas and trip cost calculator for Europe: fuel, tolls and vignettes per country, by car, electric car, campervan or caravan.',
    intro: ['Pick a route, or enter the kilometres you drive in each country. The calculator adds up the gas (petrol, diesel or charging), the motorway tolls and the vignettes for your kind of vehicle.', 'It is made for road trips in Europe, where every country has its own fuel price and its own tolls. The outcome is an estimate in euros.'],
  },
  nl: {
    title: 'Reiskosten auto berekenen: brandstof, tol en vignet',
    h1: 'Bereken de kosten van je roadtrip door Europa',
    description: 'Wat kost de rit? Bereken gratis brandstof, tol en vignetten per land in Europa, met de auto, elektrisch, met de camper of met de caravan.',
    intro: ['Kies een route, of vul in hoeveel kilometer je in elk land rijdt. De calculator telt brandstof of laden, tol en vignetten op voor jouw soort voertuig.', 'Hij is gemaakt voor roadtrips in Europa, waar elk land zijn eigen brandstofprijs en tol heeft. De uitkomst is een schatting in euro.'],
  },
  de: {
    title: 'Fahrtkosten-Rechner Europa: Sprit, Maut und Vignette',
    h1: 'Fahrtkosten-Rechner für Roadtrips in Europa',
    description: 'Was kostet die Fahrt? Kostenloser Rechner für Sprit, Maut und Vignetten pro Land in Europa, mit Auto, Elektroauto, Wohnmobil oder Wohnwagen.',
    intro: ['Wähle eine Route oder gib ein, wie viele Kilometer du in jedem Land fährst. Der Rechner zählt Sprit oder Strom, Maut und Vignetten für dein Fahrzeug zusammen.', 'Er ist für Roadtrips in Europa gemacht, wo jedes Land eigene Spritpreise und eine eigene Maut hat. Das Ergebnis ist eine Schätzung in Euro.'],
  },
  fr: {
    title: `Calcul du coût d'un trajet${NB}: carburant, péages, vignettes`,
    h1: "Calcule le coût de ton road trip en Europe",
    description: "Combien coûte le trajet en voiture\u00a0? Calcul gratuit du carburant, des péages et des vignettes par pays en Europe, en voiture, électrique ou camping-car.",
    intro: [`Choisis un itinéraire, ou indique les kilomètres parcourus dans chaque pays. Le calculateur additionne le carburant ou la recharge, les péages et les vignettes pour ton type de véhicule.`, `Il est fait pour les road trips en Europe, où chaque pays a son prix du carburant et ses péages. Le résultat est une estimation en euros.`],
  },
  es: {
    title: 'Calculadora de gastos de viaje: gasolina, peajes y viñetas',
    h1: 'Calculadora de costes para un road trip por Europa',
    description: '¿Cuánto cuesta el viaje? Calcula gratis combustible, peajes y viñetas por país en Europa, en coche, coche eléctrico, autocaravana o con caravana.',
    intro: ['Elige una ruta o indica los kilómetros que haces en cada país. La calculadora suma el combustible o la recarga, los peajes y las viñetas para tu tipo de vehículo.', 'Está hecha para road trips por Europa, donde cada país tiene su precio del combustible y sus peajes. El resultado es una estimación en euros.'],
  },
  it: {
    title: 'Calcolo costo viaggio in auto: benzina, pedaggi, vignette',
    h1: 'Calcola il costo del tuo road trip in Europa',
    description: 'Quanto costa il viaggio? Calcola gratis carburante, pedaggi e vignette per paese in Europa, in auto, in auto elettrica, in camper o con la roulotte.',
    intro: ['Scegli un percorso o indica i chilometri che fai in ogni paese. Il calcolatore somma carburante o ricarica, pedaggi e vignette per il tuo tipo di veicolo.', 'È fatto per i road trip in Europa, dove ogni paese ha i suoi prezzi del carburante e i suoi pedaggi. Il risultato è una stima in euro.'],
  },
};
