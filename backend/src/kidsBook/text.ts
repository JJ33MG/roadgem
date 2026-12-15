// The words of the Onderweg-boekje in the six languages of RoamGem (15 Dec). Short sentences, for children of 4 to 10
// and the parent who reads along. Country names come from the runtime (Intl), so they are always spelled right.
import { LANGS, type Lang } from '../i18n/lang';

export const BOOK_LANGS: readonly Lang[] = LANGS;

export interface BookText {
  product: string;
  coverTitle: string;
  coverFor: (names: string) => string;
  facts: (days: number, km: number | undefined, countries: number) => string;
  sample: string;
  preview: string;
  belongsTo: string;
  drawFamily: string;
  howTitle: string;
  how: string[];
  privacyNote: string;
  mapTitle: string;
  mapHint: string;
  day: (n: number) => string;
  start: string;
  finish: string;
  bingoTitle: string;
  card: (x: string) => string;
  bingoHint: string;
  player: string;
  flagsTitle: string;
  flagsHint: string;
  vignette: (country: string) => string;
  speed: (country: string, kmh: number) => string;
  noLimit: string;
  ownFlag: string;
  platesTitle: string;
  platesHint: string;
  other: string;
  colourTitle: (stop: string) => string;
  gemsHere: string;
  wordTitle: string;
  wordHint: string;
  mazeTitle: (to: string) => string;
  mazeHint: string;
  quizTitle: string;
  quizHint: string;
  answers: string;
  q: {
    countries: string;
    where: (stop: string) => string;
    first: string;
    start: string;
    end: string;
    days: string;
    gem: (stop: string) => string;
    km: string;
    after: (country: string) => string;
    longest: string;
    stops: string;
  };
  progressTitle: string;
  progressHint: string;
  dayFromTo: (n: number, from: string, to: string) => string;
  dayAt: (n: number, to: string) => string;
  aboutKm: (km: number) => string;
  todaySaw: string;
  feeling: string;
  postcardTitle: string;
  postcardHint: string;
  to: string;
  viewTitle: string;
  viewHint: string;
  certTitle: string;
  certGoesTo: string;
  certRoute: (from: string, to: string) => string;
  certKm: (km: number) => string;
  certCountries: (list: string) => string;
  certSign: string;
  date: string;
  cheer: string;
  colours: Record<'red' | 'white' | 'blue' | 'green' | 'yellow' | 'black', string>;
  and: string;
}

const EN: BookText = {
  product: 'On-the-road book',
  coverTitle: 'Our road trip book',
  coverFor: (n) => `for ${n}`,
  facts: (d, km, c) => [`${d} ${d === 1 ? 'day' : 'days'}`, km ? `${km} km` : '', `${c} ${c === 1 ? 'country' : 'countries'}`].filter(Boolean).join('  ·  '),
  sample: 'Sample route',
  preview: 'PREVIEW',
  belongsTo: 'This book belongs to',
  drawFamily: 'Draw your family in the car!',
  howTitle: 'How it works',
  how: [
    'Tick off every stop on the map.',
    'Play car bingo: cross off what you see out of the window.',
    'Colour a picture of the places we visit.',
    'Colour a bit of the road on the "How far still?" pages as we drive.',
    'Do the quiz and get your certificate at the end!',
  ],
  privacyNote: 'Made with RoamGem from our own route.',
  mapTitle: 'Our route',
  mapHint: 'Tick the box at each stop we reach.',
  day: (n) => `Day ${n}`,
  start: 'Start',
  finish: 'Finish',
  bingoTitle: 'Car bingo',
  card: (x) => `Card ${x}`,
  bingoHint: 'Cross off what you see. A full row or column is BINGO!',
  player: 'Player:',
  flagsTitle: 'Flags and signs on our way',
  flagsHint: 'Colour each flag in its colours. Tick it when we cross the border.',
  vignette: (c) => `In ${c} cars need a vignette sticker on the windscreen. Can you spot one?`,
  speed: (c, k) => `Fastest allowed on the motorway in ${c}: ${k} km/h.`,
  noLimit: 'On many German motorways there is no fixed speed limit: look for the round white sign with black stripes.',
  ownFlag: 'Design a flag for our family trip!',
  platesTitle: 'Number plate hunt',
  platesHint: 'Draw a stripe for every car you see from these countries. European number plates show the country letters on the left.',
  other: 'Other',
  colourTitle: (s) => `Colour ${s}`,
  gemsHere: 'On our list here:',
  wordTitle: 'Word search',
  wordHint: 'Find the names of our stops. They go across → and down ↓.',
  mazeTitle: (t) => `Help the car find the way to ${t}!`,
  mazeHint: 'Start at the car and draw a line to the flag.',
  quizTitle: 'Road trip quiz',
  quizHint: 'Circle the right answer. Look at the map if you need help!',
  answers: 'Answers',
  q: {
    countries: 'How many countries do we drive through?',
    where: (s) => `In which country is ${s}?`,
    first: 'Which of these stops do we reach first?',
    start: 'Where does our trip start?',
    end: 'Where does our trip end?',
    days: 'How many days does our trip last?',
    gem: (s) => `Which gem is on our list at ${s}?`,
    km: 'About how many kilometres do we drive?',
    after: (c) => `Which country comes right after ${c}?`,
    longest: 'On which day do we drive the furthest?',
    stops: 'How many stops are on our map?',
  },
  progressTitle: 'How far still?',
  progressHint: 'Colour a square each time we drive another bit of the road.',
  dayFromTo: (n, f, t) => `Day ${n}: ${f} → ${t}`,
  dayAt: (n, t) => `Day ${n}: ${t}`,
  aboutKm: (k) => `about ${k} km`,
  todaySaw: 'Today I saw:',
  feeling: 'How was today?',
  postcardTitle: 'Send a postcard',
  postcardHint: 'Draw the best thing you saw on the front. Write who it is for on the back.',
  to: 'To:',
  viewTitle: 'The view from my window',
  viewHint: 'Look outside and draw what you see right now.',
  certTitle: 'Road Trip Champion',
  certGoesTo: 'This certificate goes to',
  certRoute: (f, t) => `for the road trip from ${f} to ${t}`,
  certKm: (k) => `${k} km on the road`,
  certCountries: (l) => `through ${l}`,
  certSign: 'Signed by the driver',
  date: 'Date',
  cheer: 'Well travelled!',
  colours: { red: 'red', white: 'white', blue: 'blue', green: 'green', yellow: 'yellow', black: 'black' },
  and: '&',
};

const NL: BookText = {
  product: 'Onderweg-boekje',
  coverTitle: 'Ons onderweg-boekje',
  coverFor: (n) => `voor ${n}`,
  facts: (d, km, c) => [`${d} ${d === 1 ? 'dag' : 'dagen'}`, km ? `${km} km` : '', `${c} ${c === 1 ? 'land' : 'landen'}`].filter(Boolean).join('  ·  '),
  sample: 'Voorbeeldroute',
  preview: 'VOORBEELD',
  belongsTo: 'Dit boekje is van',
  drawFamily: 'Teken je familie in de auto!',
  howTitle: 'Zo werkt het',
  how: [
    'Vink elke stop af op de kaart.',
    'Speel autobingo: streep af wat je door het raam ziet.',
    'Kleur een tekening van de plekken waar we komen.',
    'Kleur een stukje weg op de bladzijden "Hoe ver nog?" terwijl we rijden.',
    'Maak de quiz en verdien je diploma op het einde!',
  ],
  privacyNote: 'Gemaakt met RoamGem, van onze eigen route.',
  mapTitle: 'Onze route',
  mapHint: 'Zet een vinkje bij elke stop waar we aankomen.',
  day: (n) => `Dag ${n}`,
  start: 'Start',
  finish: 'Finish',
  bingoTitle: 'Autobingo',
  card: (x) => `Kaart ${x}`,
  bingoHint: 'Streep af wat je ziet. Een volle rij of kolom is BINGO!',
  player: 'Speler:',
  flagsTitle: 'Vlaggen en borden onderweg',
  flagsHint: 'Kleur elke vlag in de juiste kleuren. Vink hem af als we de grens over gaan.',
  vignette: (c) => `In ${c} hebben auto's een vignet op de voorruit nodig. Zie jij er een?`,
  speed: (c, k) => `Hoogste snelheid op de snelweg in ${c}: ${k} km/u.`,
  noLimit: 'Op veel Duitse snelwegen is er geen vaste maximumsnelheid: zoek het ronde witte bord met zwarte strepen.',
  ownFlag: 'Ontwerp een vlag voor onze reis!',
  platesTitle: 'Nummerplaten zoeken',
  platesHint: 'Zet een streepje voor elke auto uit deze landen. Europese nummerplaten tonen links de letters van het land.',
  other: 'Ander',
  colourTitle: (s) => `Kleur ${s}`,
  gemsHere: 'Op ons lijstje hier:',
  wordTitle: 'Woordzoeker',
  wordHint: 'Zoek de namen van onze stops. Ze staan van links naar rechts → en van boven naar onder ↓.',
  mazeTitle: (t) => `Help de auto de weg naar ${t} te vinden!`,
  mazeHint: 'Begin bij de auto en trek een lijn naar de vlag.',
  quizTitle: 'Onderweg-quiz',
  quizHint: 'Omcirkel het juiste antwoord. Kijk op de kaart als je hulp nodig hebt!',
  answers: 'Antwoorden',
  q: {
    countries: 'Door hoeveel landen rijden we?',
    where: (s) => `In welk land ligt ${s}?`,
    first: 'Bij welke van deze stops komen we eerst?',
    start: 'Waar begint onze reis?',
    end: 'Waar eindigt onze reis?',
    days: 'Hoeveel dagen duurt onze reis?',
    gem: (s) => `Welke gem staat op ons lijstje in ${s}?`,
    km: 'Ongeveer hoeveel kilometer rijden we?',
    after: (c) => `Welk land komt direct na ${c}?`,
    longest: 'Op welke dag rijden we het verst?',
    stops: 'Hoeveel stops staan er op onze kaart?',
  },
  progressTitle: 'Hoe ver nog?',
  progressHint: 'Kleur een vakje telkens als we weer een stukje verder zijn.',
  dayFromTo: (n, f, t) => `Dag ${n}: ${f} → ${t}`,
  dayAt: (n, t) => `Dag ${n}: ${t}`,
  aboutKm: (k) => `ongeveer ${k} km`,
  todaySaw: 'Vandaag zag ik:',
  feeling: 'Hoe was vandaag?',
  postcardTitle: 'Stuur een postkaart',
  postcardHint: 'Teken voorop het mooiste wat je zag. Schrijf achterop voor wie hij is.',
  to: 'Aan:',
  viewTitle: 'Het uitzicht uit mijn raam',
  viewHint: 'Kijk naar buiten en teken wat je nu ziet.',
  certTitle: 'Onderweg-kampioen',
  certGoesTo: 'Dit diploma is voor',
  certRoute: (f, t) => `voor de reis van ${f} naar ${t}`,
  certKm: (k) => `${k} km onderweg`,
  certCountries: (l) => `door ${l}`,
  certSign: 'Getekend door de chauffeur',
  date: 'Datum',
  cheer: 'Goed gereisd!',
  colours: { red: 'rood', white: 'wit', blue: 'blauw', green: 'groen', yellow: 'geel', black: 'zwart' },
  and: '&',
};

const DE: BookText = {
  product: 'Unterwegs-Heft',
  coverTitle: 'Unser Unterwegs-Heft',
  coverFor: (n) => `für ${n}`,
  facts: (d, km, c) => [`${d} ${d === 1 ? 'Tag' : 'Tage'}`, km ? `${km} km` : '', `${c} ${c === 1 ? 'Land' : 'Länder'}`].filter(Boolean).join('  ·  '),
  sample: 'Beispielroute',
  preview: 'VORSCHAU',
  belongsTo: 'Dieses Heft gehört',
  drawFamily: 'Mal deine Familie im Auto!',
  howTitle: 'So geht es',
  how: [
    'Hake auf der Karte jeden Halt ab.',
    'Spiel Auto-Bingo: Streich ab, was du aus dem Fenster siehst.',
    'Mal ein Bild von den Orten aus, an die wir kommen.',
    'Mal auf den Seiten „Wie weit noch?“ ein Stück Straße aus, während wir fahren.',
    'Mach das Quiz und hol dir am Ende deine Urkunde!',
  ],
  privacyNote: 'Mit RoamGem aus unserer eigenen Route gemacht.',
  mapTitle: 'Unsere Route',
  mapHint: 'Mach ein Häkchen bei jedem Halt, den wir erreichen.',
  day: (n) => `Tag ${n}`,
  start: 'Start',
  finish: 'Ziel',
  bingoTitle: 'Auto-Bingo',
  card: (x) => `Karte ${x}`,
  bingoHint: 'Streich ab, was du siehst. Eine volle Reihe oder Spalte ist BINGO!',
  player: 'Spieler:',
  flagsTitle: 'Flaggen und Schilder unterwegs',
  flagsHint: 'Mal jede Flagge in ihren Farben aus. Hak sie ab, wenn wir über die Grenze fahren.',
  vignette: (c) => `${c}: Autos brauchen eine Vignette an der Windschutzscheibe. Siehst du eine?`,
  speed: (c, k) => `${c}: auf der Autobahn höchstens ${k} km/h.`,
  noLimit: 'Auf vielen deutschen Autobahnen gibt es kein festes Tempolimit: Such das runde weiße Schild mit schwarzen Streifen.',
  ownFlag: 'Entwirf eine Flagge für unsere Reise!',
  platesTitle: 'Kennzeichen-Jagd',
  platesHint: 'Mach einen Strich für jedes Auto aus diesen Ländern. Europäische Kennzeichen zeigen links die Buchstaben des Landes.',
  other: 'Andere',
  colourTitle: (s) => `Mal ${s} aus`,
  gemsHere: 'Auf unserer Liste hier:',
  wordTitle: 'Suchsel',
  wordHint: 'Finde die Namen unserer Halte. Sie stehen von links nach rechts → und von oben nach unten ↓.',
  mazeTitle: (t) => `Hilf dem Auto, den Weg nach ${t} zu finden!`,
  mazeHint: 'Fang beim Auto an und zieh eine Linie bis zur Flagge.',
  quizTitle: 'Reise-Quiz',
  quizHint: 'Kreis die richtige Antwort ein. Schau auf die Karte, wenn du Hilfe brauchst!',
  answers: 'Lösungen',
  q: {
    countries: 'Durch wie viele Länder fahren wir?',
    where: (s) => `In welchem Land liegt ${s}?`,
    first: 'Welchen dieser Halte erreichen wir zuerst?',
    start: 'Wo beginnt unsere Reise?',
    end: 'Wo endet unsere Reise?',
    days: 'Wie viele Tage dauert unsere Reise?',
    gem: (s) => `Welches Juwel steht in ${s} auf unserer Liste?`,
    km: 'Ungefähr wie viele Kilometer fahren wir?',
    after: (c) => `Welches Land kommt direkt nach ${c}?`,
    longest: 'An welchem Tag fahren wir am weitesten?',
    stops: 'Wie viele Halte sind auf unserer Karte?',
  },
  progressTitle: 'Wie weit noch?',
  progressHint: 'Mal ein Kästchen aus, jedes Mal wenn wir ein Stück weiter sind.',
  dayFromTo: (n, f, t) => `Tag ${n}: ${f} → ${t}`,
  dayAt: (n, t) => `Tag ${n}: ${t}`,
  aboutKm: (k) => `etwa ${k} km`,
  todaySaw: 'Heute habe ich gesehen:',
  feeling: 'Wie war der Tag?',
  postcardTitle: 'Schick eine Postkarte',
  postcardHint: 'Mal vorne das Schönste, was du gesehen hast. Schreib hinten, für wen sie ist.',
  to: 'An:',
  viewTitle: 'Der Blick aus meinem Fenster',
  viewHint: 'Schau hinaus und mal, was du gerade siehst.',
  certTitle: 'Reise-Champion',
  certGoesTo: 'Diese Urkunde bekommt',
  certRoute: (f, t) => `für die Reise von ${f} nach ${t}`,
  certKm: (k) => `${k} km unterwegs`,
  certCountries: (l) => `durch ${l}`,
  certSign: 'Unterschrift des Fahrers',
  date: 'Datum',
  cheer: 'Gut gereist!',
  colours: { red: 'rot', white: 'weiß', blue: 'blau', green: 'grün', yellow: 'gelb', black: 'schwarz' },
  and: '&',
};

const FR: BookText = {
  product: 'Carnet de route',
  coverTitle: 'Notre carnet de route',
  coverFor: (n) => `pour ${n}`,
  facts: (d, km, c) => [`${d} ${d === 1 ? 'jour' : 'jours'}`, km ? `${km} km` : '', `${c} ${c === 1 ? 'pays' : 'pays'}`].filter(Boolean).join('  ·  '),
  sample: 'Exemple de route',
  preview: 'APERÇU',
  belongsTo: 'Ce carnet appartient à',
  drawFamily: 'Dessine ta famille dans la voiture !',
  howTitle: 'Comment ça marche',
  how: [
    'Coche chaque étape sur la carte.',
    'Joue au bingo de la route : barre ce que tu vois par la fenêtre.',
    'Colorie un dessin des endroits où nous allons.',
    'Colorie un bout de route sur les pages « Encore loin ? » pendant le trajet.',
    'Réponds au quiz et gagne ton diplôme à la fin !',
  ],
  privacyNote: 'Fait avec RoamGem, à partir de notre propre route.',
  mapTitle: 'Notre route',
  mapHint: 'Coche la case de chaque étape quand nous y arrivons.',
  day: (n) => `Jour ${n}`,
  start: 'Départ',
  finish: 'Arrivée',
  bingoTitle: 'Bingo de la route',
  card: (x) => `Carte ${x}`,
  bingoHint: 'Barre ce que tu vois. Une ligne ou une colonne complète, c\'est BINGO !',
  player: 'Joueur :',
  flagsTitle: 'Drapeaux et panneaux en route',
  flagsHint: 'Colorie chaque drapeau dans ses couleurs. Coche-le quand nous passons la frontière.',
  vignette: (c) => `${c} : les voitures ont besoin d'une vignette sur le pare-brise. Tu en vois une ?`,
  speed: (c, k) => `${c} : sur l'autoroute, ${k} km/h au maximum.`,
  noLimit: 'Sur beaucoup d\'autoroutes allemandes, il n\'y a pas de limite fixe : cherche le panneau rond blanc à rayures noires.',
  ownFlag: 'Dessine un drapeau pour notre voyage !',
  platesTitle: 'Chasse aux plaques',
  platesHint: 'Fais un trait pour chaque voiture de ces pays. Les plaques européennes montrent les lettres du pays à gauche.',
  other: 'Autre',
  colourTitle: (s) => `Colorie ${s}`,
  gemsHere: 'Sur notre liste ici :',
  wordTitle: 'Mots mêlés',
  wordHint: 'Trouve les noms de nos étapes. Ils vont de gauche à droite → et de haut en bas ↓.',
  mazeTitle: (t) => `Aide la voiture à trouver le chemin vers ${t} !`,
  mazeHint: 'Pars de la voiture et trace une ligne jusqu\'au drapeau.',
  quizTitle: 'Quiz de la route',
  quizHint: 'Entoure la bonne réponse. Regarde la carte si tu as besoin d\'aide !',
  answers: 'Réponses',
  q: {
    countries: 'Dans combien de pays roulons-nous ?',
    where: (s) => `Dans quel pays se trouve ${s} ?`,
    first: 'Quelle étape atteignons-nous en premier ?',
    start: 'Où commence notre voyage ?',
    end: 'Où finit notre voyage ?',
    days: 'Combien de jours dure notre voyage ?',
    gem: (s) => `Quelle pépite est sur notre liste à ${s} ?`,
    km: 'Environ combien de kilomètres roulons-nous ?',
    after: (c) => `Quel pays vient juste après : ${c} ?`,
    longest: 'Quel jour roulons-nous le plus loin ?',
    stops: 'Combien d\'étapes y a-t-il sur notre carte ?',
  },
  progressTitle: 'Encore loin ?',
  progressHint: 'Colorie une case chaque fois que nous avons fait un bout de route.',
  dayFromTo: (n, f, t) => `Jour ${n} : ${f} → ${t}`,
  dayAt: (n, t) => `Jour ${n} : ${t}`,
  aboutKm: (k) => `environ ${k} km`,
  todaySaw: 'Aujourd\'hui, j\'ai vu :',
  feeling: 'C\'était comment aujourd\'hui ?',
  postcardTitle: 'Envoie une carte postale',
  postcardHint: 'Dessine devant la plus belle chose que tu as vue. Écris derrière à qui tu l\'envoies.',
  to: 'À :',
  viewTitle: 'La vue de ma fenêtre',
  viewHint: 'Regarde dehors et dessine ce que tu vois maintenant.',
  certTitle: 'Champion du voyage',
  certGoesTo: 'Ce diplôme est décerné à',
  certRoute: (f, t) => `pour le voyage de ${f} à ${t}`,
  certKm: (k) => `${k} km sur la route`,
  certCountries: (l) => `à travers : ${l}`,
  certSign: 'Signé par le conducteur',
  date: 'Date',
  cheer: 'Bravo, bon voyageur !',
  colours: { red: 'rouge', white: 'blanc', blue: 'bleu', green: 'vert', yellow: 'jaune', black: 'noir' },
  and: '&',
};

const ES: BookText = {
  product: 'Cuaderno de viaje',
  coverTitle: 'Nuestro cuaderno de viaje',
  coverFor: (n) => `para ${n}`,
  facts: (d, km, c) => [`${d} ${d === 1 ? 'día' : 'días'}`, km ? `${km} km` : '', `${c} ${c === 1 ? 'país' : 'países'}`].filter(Boolean).join('  ·  '),
  sample: 'Ruta de ejemplo',
  preview: 'VISTA PREVIA',
  belongsTo: 'Este cuaderno es de',
  drawFamily: '¡Dibuja a tu familia en el coche!',
  howTitle: 'Cómo funciona',
  how: [
    'Marca cada parada en el mapa.',
    'Juega al bingo del coche: tacha lo que ves por la ventana.',
    'Colorea un dibujo de los lugares que visitamos.',
    'Colorea un trozo de carretera en las páginas «¿Falta mucho?» mientras viajamos.',
    '¡Haz el quiz y gana tu diploma al final!',
  ],
  privacyNote: 'Hecho con RoamGem a partir de nuestra propia ruta.',
  mapTitle: 'Nuestra ruta',
  mapHint: 'Marca la casilla de cada parada a la que llegamos.',
  day: (n) => `Día ${n}`,
  start: 'Salida',
  finish: 'Llegada',
  bingoTitle: 'Bingo del coche',
  card: (x) => `Cartón ${x}`,
  bingoHint: 'Tacha lo que veas. ¡Una fila o columna completa es BINGO!',
  player: 'Jugador:',
  flagsTitle: 'Banderas y señales del camino',
  flagsHint: 'Colorea cada bandera con sus colores. Márcala cuando crucemos la frontera.',
  vignette: (c) => `En ${c} los coches necesitan una viñeta en el parabrisas. ¿Ves alguna?`,
  speed: (c, k) => `Velocidad máxima en la autopista en ${c}: ${k} km/h.`,
  noLimit: 'En muchas autopistas alemanas no hay un límite fijo: busca la señal redonda blanca con rayas negras.',
  ownFlag: '¡Diseña una bandera para nuestro viaje!',
  platesTitle: 'A la caza de matrículas',
  platesHint: 'Haz una raya por cada coche de estos países. Las matrículas europeas muestran las letras del país a la izquierda.',
  other: 'Otro',
  colourTitle: (s) => `Colorea ${s}`,
  gemsHere: 'En nuestra lista aquí:',
  wordTitle: 'Sopa de letras',
  wordHint: 'Busca los nombres de nuestras paradas. Van de izquierda a derecha → y de arriba abajo ↓.',
  mazeTitle: (t) => `¡Ayuda al coche a encontrar el camino a ${t}!`,
  mazeHint: 'Empieza en el coche y traza una línea hasta la bandera.',
  quizTitle: 'Quiz del viaje',
  quizHint: 'Rodea la respuesta correcta. ¡Mira el mapa si necesitas ayuda!',
  answers: 'Respuestas',
  q: {
    countries: '¿Por cuántos países pasamos?',
    where: (s) => `¿En qué país está ${s}?`,
    first: '¿A cuál de estas paradas llegamos primero?',
    start: '¿Dónde empieza nuestro viaje?',
    end: '¿Dónde termina nuestro viaje?',
    days: '¿Cuántos días dura nuestro viaje?',
    gem: (s) => `¿Qué joya está en nuestra lista en ${s}?`,
    km: '¿Unos cuántos kilómetros conducimos?',
    after: (c) => `¿Qué país viene justo después de ${c}?`,
    longest: '¿Qué día conducimos más lejos?',
    stops: '¿Cuántas paradas hay en nuestro mapa?',
  },
  progressTitle: '¿Falta mucho?',
  progressHint: 'Colorea una casilla cada vez que avancemos otro trozo.',
  dayFromTo: (n, f, t) => `Día ${n}: ${f} → ${t}`,
  dayAt: (n, t) => `Día ${n}: ${t}`,
  aboutKm: (k) => `unos ${k} km`,
  todaySaw: 'Hoy he visto:',
  feeling: '¿Qué tal ha ido hoy?',
  postcardTitle: 'Envía una postal',
  postcardHint: 'Dibuja delante lo más bonito que has visto. Escribe detrás para quién es.',
  to: 'Para:',
  viewTitle: 'La vista desde mi ventana',
  viewHint: 'Mira por la ventana y dibuja lo que ves ahora.',
  certTitle: 'Campeón del viaje',
  certGoesTo: 'Este diploma es para',
  certRoute: (f, t) => `por el viaje de ${f} a ${t}`,
  certKm: (k) => `${k} km en la carretera`,
  certCountries: (l) => `por ${l}`,
  certSign: 'Firmado por el conductor',
  date: 'Fecha',
  cheer: '¡Buen viaje!',
  colours: { red: 'rojo', white: 'blanco', blue: 'azul', green: 'verde', yellow: 'amarillo', black: 'negro' },
  and: 'y',
};

const IT: BookText = {
  product: 'Quaderno di viaggio',
  coverTitle: 'Il nostro quaderno di viaggio',
  coverFor: (n) => `per ${n}`,
  facts: (d, km, c) => [`${d} ${d === 1 ? 'giorno' : 'giorni'}`, km ? `${km} km` : '', `${c} ${c === 1 ? 'paese' : 'paesi'}`].filter(Boolean).join('  ·  '),
  sample: 'Percorso di esempio',
  preview: 'ANTEPRIMA',
  belongsTo: 'Questo quaderno è di',
  drawFamily: 'Disegna la tua famiglia in macchina!',
  howTitle: 'Come funziona',
  how: [
    'Spunta ogni tappa sulla mappa.',
    'Gioca alla tombola della strada: cancella quello che vedi dal finestrino.',
    'Colora un disegno dei posti che visitiamo.',
    'Colora un pezzo di strada nelle pagine «Quanto manca?» mentre viaggiamo.',
    'Fai il quiz e vinci il tuo diploma alla fine!',
  ],
  privacyNote: 'Fatto con RoamGem dal nostro percorso.',
  mapTitle: 'Il nostro percorso',
  mapHint: 'Spunta la casella di ogni tappa che raggiungiamo.',
  day: (n) => `Giorno ${n}`,
  start: 'Partenza',
  finish: 'Arrivo',
  bingoTitle: 'Tombola della strada',
  card: (x) => `Cartella ${x}`,
  bingoHint: 'Cancella quello che vedi. Una riga o una colonna piena è TOMBOLA!',
  player: 'Giocatore:',
  flagsTitle: 'Bandiere e cartelli lungo la strada',
  flagsHint: 'Colora ogni bandiera con i suoi colori. Spuntala quando passiamo il confine.',
  vignette: (c) => `In ${c} le auto hanno bisogno di una vignetta sul parabrezza. Ne vedi una?`,
  speed: (c, k) => `Velocità massima in autostrada in ${c}: ${k} km/h.`,
  noLimit: 'Su molte autostrade tedesche non c\'è un limite fisso: cerca il cartello rotondo bianco con le strisce nere.',
  ownFlag: 'Disegna una bandiera per il nostro viaggio!',
  platesTitle: 'Caccia alle targhe',
  platesHint: 'Fai una lineetta per ogni auto di questi paesi. Le targhe europee mostrano le lettere del paese a sinistra.',
  other: 'Altro',
  colourTitle: (s) => `Colora ${s}`,
  gemsHere: 'Nella nostra lista qui:',
  wordTitle: 'Cerca parole',
  wordHint: 'Trova i nomi delle nostre tappe. Vanno da sinistra a destra → e dall\'alto in basso ↓.',
  mazeTitle: (t) => `Aiuta la macchina a trovare la strada per ${t}!`,
  mazeHint: 'Parti dalla macchina e traccia una linea fino alla bandiera.',
  quizTitle: 'Quiz del viaggio',
  quizHint: 'Cerchia la risposta giusta. Guarda la mappa se ti serve aiuto!',
  answers: 'Soluzioni',
  q: {
    countries: 'Attraverso quanti paesi guidiamo?',
    where: (s) => `In quale paese si trova ${s}?`,
    first: 'Quale di queste tappe raggiungiamo per prima?',
    start: 'Dove comincia il nostro viaggio?',
    end: 'Dove finisce il nostro viaggio?',
    days: 'Quanti giorni dura il nostro viaggio?',
    gem: (s) => `Quale gemma è nella nostra lista a ${s}?`,
    km: 'Circa quanti chilometri guidiamo?',
    after: (c) => `Quale paese viene subito dopo: ${c}?`,
    longest: 'In quale giorno guidiamo più lontano?',
    stops: 'Quante tappe ci sono sulla nostra mappa?',
  },
  progressTitle: 'Quanto manca?',
  progressHint: 'Colora un quadratino ogni volta che facciamo un altro pezzo di strada.',
  dayFromTo: (n, f, t) => `Giorno ${n}: ${f} → ${t}`,
  dayAt: (n, t) => `Giorno ${n}: ${t}`,
  aboutKm: (k) => `circa ${k} km`,
  todaySaw: 'Oggi ho visto:',
  feeling: 'Com\'è andata oggi?',
  postcardTitle: 'Manda una cartolina',
  postcardHint: 'Disegna davanti la cosa più bella che hai visto. Scrivi dietro per chi è.',
  to: 'A:',
  viewTitle: 'La vista dal mio finestrino',
  viewHint: 'Guarda fuori e disegna quello che vedi adesso.',
  certTitle: 'Campione del viaggio',
  certGoesTo: 'Questo diploma va a',
  certRoute: (f, t) => `per il viaggio da ${f} a ${t}`,
  certKm: (k) => `${k} km di strada`,
  certCountries: (l) => `attraverso: ${l}`,
  certSign: 'Firmato dal guidatore',
  date: 'Data',
  cheer: 'Bel viaggio!',
  colours: { red: 'rosso', white: 'bianco', blue: 'blu', green: 'verde', yellow: 'giallo', black: 'nero' },
  and: 'e',
};

const ALL: Record<Lang, BookText> = { en: EN, nl: NL, de: DE, fr: FR, es: ES, it: IT };
export const bookText = (lang: Lang): BookText => ALL[lang] ?? EN;

/** A country's name in the book's language, from the runtime's own list. */
export function countryLabel(code: string, lang: Lang): string {
  try {
    return new Intl.DisplayNames([lang], { type: 'region' }).of(code) ?? code;
  } catch {
    return code;
  }
}

/** "Emma & Lars", "Emma, Lars & Mia". */
export function joinNames(names: string[], lang: Lang): string {
  const and = bookText(lang).and;
  if (names.length <= 1) return names[0] ?? '';
  return `${names.slice(0, -1).join(', ')} ${and} ${names[names.length - 1]}`;
}

/** What each car-bingo square shows, in each language. */
export const BINGO_LABELS: Record<string, Record<Lang, string>> = {
  cow: { en: 'Cow', nl: 'Koe', de: 'Kuh', fr: 'Vache', es: 'Vaca', it: 'Mucca' },
  sheep: { en: 'Sheep', nl: 'Schaap', de: 'Schaf', fr: 'Mouton', es: 'Oveja', it: 'Pecora' },
  horse: { en: 'Horse', nl: 'Paard', de: 'Pferd', fr: 'Cheval', es: 'Caballo', it: 'Cavallo' },
  tractor: { en: 'Tractor', nl: 'Tractor', de: 'Traktor', fr: 'Tracteur', es: 'Tractor', it: 'Trattore' },
  truck: { en: 'Lorry', nl: 'Vrachtwagen', de: 'Lastwagen', fr: 'Camion', es: 'Camión', it: 'Camion' },
  motorbike: { en: 'Motorbike', nl: 'Motor', de: 'Motorrad', fr: 'Moto', es: 'Moto', it: 'Moto' },
  caravan: { en: 'Caravan', nl: 'Caravan', de: 'Wohnwagen', fr: 'Caravane', es: 'Caravana', it: 'Roulotte' },
  camper: { en: 'Camper van', nl: 'Camper', de: 'Wohnmobil', fr: 'Camping-car', es: 'Autocaravana', it: 'Camper' },
  bikeRack: { en: 'Bikes on a car', nl: 'Fietsen op een auto', de: 'Räder am Auto', fr: 'Vélos sur une voiture', es: 'Bicis en un coche', it: 'Bici su un\'auto' },
  bridge: { en: 'Bridge', nl: 'Brug', de: 'Brücke', fr: 'Pont', es: 'Puente', it: 'Ponte' },
  church: { en: 'Church tower', nl: 'Kerktoren', de: 'Kirchturm', fr: 'Clocher', es: 'Campanario', it: 'Campanile' },
  windTurbine: { en: 'Wind turbine', nl: 'Windmolen', de: 'Windrad', fr: 'Éolienne', es: 'Aerogenerador', it: 'Pala eolica' },
  fuel: { en: 'Petrol station', nl: 'Tankstation', de: 'Tankstelle', fr: 'Station-service', es: 'Gasolinera', it: 'Distributore' },
  river: { en: 'River', nl: 'Rivier', de: 'Fluss', fr: 'Rivière', es: 'Río', it: 'Fiume' },
  train: { en: 'Train', nl: 'Trein', de: 'Zug', fr: 'Train', es: 'Tren', it: 'Treno' },
  bus: { en: 'Bus', nl: 'Bus', de: 'Bus', fr: 'Bus', es: 'Autobús', it: 'Autobus' },
  plane: { en: 'Aeroplane', nl: 'Vliegtuig', de: 'Flugzeug', fr: 'Avion', es: 'Avión', it: 'Aereo' },
  trafficLight: { en: 'Traffic light', nl: 'Verkeerslicht', de: 'Ampel', fr: 'Feu rouge', es: 'Semáforo', it: 'Semaforo' },
  redCar: { en: 'Red car', nl: 'Rode auto', de: 'Rotes Auto', fr: 'Voiture rouge', es: 'Coche rojo', it: 'Auto rossa' },
  yellowCar: { en: 'Yellow car', nl: 'Gele auto', de: 'Gelbes Auto', fr: 'Voiture jaune', es: 'Coche amarillo', it: 'Auto gialla' },
  tree: { en: 'Forest', nl: 'Bos', de: 'Wald', fr: 'Forêt', es: 'Bosque', it: 'Bosco' },
  border: { en: 'Border sign', nl: 'Grensbord', de: 'Grenzschild', fr: 'Panneau frontière', es: 'Señal de frontera', it: 'Cartello di confine' },
  vignette: { en: 'Vignette sticker', nl: 'Vignet', de: 'Vignette', fr: 'Vignette', es: 'Viñeta', it: 'Vignetta' },
  tollBooth: { en: 'Toll booth', nl: 'Tolpoort', de: 'Mautstelle', fr: 'Péage', es: 'Peaje', it: 'Casello' },
  signBlue: { en: 'Blue motorway sign', nl: 'Blauw snelwegbord', de: 'Blaues Autobahnschild', fr: 'Panneau d\'autoroute bleu', es: 'Señal azul de autopista', it: 'Cartello blu' },
  signGreen: { en: 'Green motorway sign', nl: 'Groen snelwegbord', de: 'Grünes Autobahnschild', fr: 'Panneau d\'autoroute vert', es: 'Señal verde de autopista', it: 'Cartello verde dell\'autostrada' },
  noLimit: { en: 'No-limit sign', nl: 'Einde-snelheidsbord', de: 'Aufhebungsschild', fr: 'Fin de limitation', es: 'Fin de limitación', it: 'Fine limite' },
  windmill: { en: 'Old windmill', nl: 'Oude molen', de: 'Alte Windmühle', fr: 'Vieux moulin', es: 'Molino antiguo', it: 'Vecchio mulino' },
  onionChurch: { en: 'Onion-dome church', nl: 'Kerk met uientoren', de: 'Zwiebelturm', fr: 'Clocher à bulbe', es: 'Torre de cebolla', it: 'Campanile a cipolla' },
  snowPeak: { en: 'Snowy mountain', nl: 'Besneeuwde berg', de: 'Schneeberg', fr: 'Montagne enneigée', es: 'Montaña nevada', it: 'Montagna innevata' },
  tunnel: { en: 'Tunnel', nl: 'Tunnel', de: 'Tunnel', fr: 'Tunnel', es: 'Túnel', it: 'Galleria' },
  cableCar: { en: 'Cable car', nl: 'Kabelbaan', de: 'Seilbahn', fr: 'Téléphérique', es: 'Teleférico', it: 'Funivia' },
  ferry: { en: 'Ferry', nl: 'Veerboot', de: 'Fähre', fr: 'Ferry', es: 'Ferri', it: 'Traghetto' },
  waterfall: { en: 'Waterfall', nl: 'Waterval', de: 'Wasserfall', fr: 'Cascade', es: 'Cascada', it: 'Cascata' },
  turfRoof: { en: 'Grass roof', nl: 'Grasdak', de: 'Grasdach', fr: 'Toit d\'herbe', es: 'Tejado de hierba', it: 'Tetto d\'erba' },
  sailboat: { en: 'Sailing boat', nl: 'Zeilboot', de: 'Segelboot', fr: 'Voilier', es: 'Velero', it: 'Barca a vela' },
  sea: { en: 'The sea', nl: 'De zee', de: 'Das Meer', fr: 'La mer', es: 'El mar', it: 'Il mare' },
  lake: { en: 'Lake', nl: 'Meer', de: 'See', fr: 'Lac', es: 'Lago', it: 'Lago' },
  castle: { en: 'Castle', nl: 'Kasteel', de: 'Burg', fr: 'Château', es: 'Castillo', it: 'Castello' },
  vineyard: { en: 'Vineyard', nl: 'Wijngaard', de: 'Weinberg', fr: 'Vignes', es: 'Viñedo', it: 'Vigneto' },
  cypress: { en: 'Cypress trees', nl: 'Cipressen', de: 'Zypressen', fr: 'Cyprès', es: 'Cipreses', it: 'Cipressi' },
  scooter: { en: 'Scooter', nl: 'Scooter', de: 'Motorroller', fr: 'Scooter', es: 'Escúter', it: 'Scooter' },
  bakery: { en: 'Bakery', nl: 'Bakker', de: 'Bäckerei', fr: 'Boulangerie', es: 'Panadería', it: 'Panetteria' },
  palm: { en: 'Palm tree', nl: 'Palmboom', de: 'Palme', fr: 'Palmier', es: 'Palmera', it: 'Palma' },
  lighthouse: { en: 'Lighthouse', nl: 'Vuurtoren', de: 'Leuchtturm', fr: 'Phare', es: 'Faro', it: 'Faro' },
};
