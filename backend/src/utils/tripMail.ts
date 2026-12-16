// Mails that keep a traveller's trip within reach (launch review, 16 Dec): the confirmation after a purchase,
// and "Email me this trip". Both go through sendEmail (Resend, RESEND_API_KEY); nothing is ever stored.
import type { Lang } from '../i18n/lang';
import { sendEmail } from './email';

export type GrantKind = 'trip_pass' | 'kids_book' | 'gift' | 'plus';
/** What a Stripe checkout granted the first time, and where its confirmation goes. */
export interface Grant { kind: GrantKind; email: string; tripId?: string; giftCode?: string; lang: Lang }

export type Send = (m: { to: string; subject: string; html: string; from?: string }) => Promise<boolean>;

const FROM = 'RoamGem <hello@roamgem.com>';
const site = () => process.env.FRONTEND_URL || 'https://roamgem.com';

/** No mail from tests or dry runs. */
export const mailingOff = () => process.env.VITEST === 'true' || process.env.NODE_ENV === 'test' || process.env.DRY_RUN === 'true';

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));

/** A plain, lowercased address, or null. One address only: no commas, spaces or line breaks. */
export function validEmail(x: unknown): string | null {
  if (typeof x !== 'string') return null;
  const e = x.trim().toLowerCase();
  if (e.length > 254 || !/^[a-z0-9._%+-]+@[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z]{2,}$/.test(e)) return null;
  return e;
}

function layout(lines: string[], button: string, link: string, foot: string) {
  return `<div style="font-family:Arial,sans-serif;font-size:16px;line-height:1.5;color:#1d1d1b;max-width:520px">
${lines.map((l) => `<p>${l}</p>`).join('\n')}
<p><a href="${esc(link)}" style="display:inline-block;background:#0f5c4d;color:#fff;padding:12px 20px;border-radius:999px;text-decoration:none">${button}</a></p>
<p style="color:#6b6b66;font-size:14px">${esc(link)}</p>
<p style="color:#6b6b66;font-size:14px">${foot}</p>
<p style="color:#6b6b66;font-size:14px">RoamGem · roamgem.com</p>
</div>`;
}

type Copy = { subject: string; body: string; button: string };
const BUY: Record<Lang, Record<GrantKind, Copy> & { thanks: string; foot: string }> = {
  en: {
    thanks: 'Thank you for your purchase.', foot: 'Keep this email: the link always brings you back. Your receipt comes from Stripe in a separate email.',
    trip_pass: { subject: 'Your RoamGem Trip pass is open', body: 'Every gem, the cheapest route and the PDF are now open on your trip.', button: 'View your trip' },
    kids_book: { subject: 'Your RoamGem activity book is ready', body: 'The activity book for your route is ready to download and print.', button: 'Open the activity book' },
    gift: { subject: 'Your RoamGem gift voucher', body: 'Your gift voucher is paid. Print it or send the link to whoever gets it.', button: 'Open the voucher' },
    plus: { subject: 'Welcome to RoamGem Plus', body: 'Plus is on: unlimited trips, every gem, filters, the cheapest route and the PDF.', button: 'Go to your account' },
  },
  nl: {
    thanks: 'Bedankt voor je aankoop.', foot: 'Bewaar deze e-mail: met de link kom je altijd terug. Je betaalbewijs komt van Stripe in een aparte e-mail.',
    trip_pass: { subject: 'Je RoamGem Trip pass staat open', body: 'Elke gem, de goedkoopste route en de pdf staan nu open op je reis.', button: 'Bekijk je reis' },
    kids_book: { subject: 'Je RoamGem-doeboekje is klaar', body: 'Het doeboekje voor je route staat klaar om te downloaden en te printen.', button: 'Open het doeboekje' },
    gift: { subject: 'Je RoamGem-cadeaubon', body: 'Je cadeaubon is betaald. Print hem of stuur de link naar wie hem krijgt.', button: 'Open de cadeaubon' },
    plus: { subject: 'Welkom bij RoamGem Plus', body: 'Plus staat aan: onbeperkt reizen, elke gem, filters, de goedkoopste route en de pdf.', button: 'Naar je account' },
  },
  fr: {
    thanks: 'Merci pour ton achat.', foot: 'Garde cet e-mail : le lien te ramène toujours ici. Ton reçu arrive de Stripe dans un e-mail séparé.',
    trip_pass: { subject: 'Ton Trip pass RoamGem est ouvert', body: 'Toutes les pépites, l’itinéraire le moins cher et le PDF sont ouverts sur ton voyage.', button: 'Voir ton voyage' },
    kids_book: { subject: 'Ton cahier d’activités RoamGem est prêt', body: 'Le cahier d’activités de ton itinéraire est prêt à télécharger et à imprimer.', button: 'Ouvrir le cahier' },
    gift: { subject: 'Ton bon cadeau RoamGem', body: 'Ton bon cadeau est payé. Imprime-le ou envoie le lien à qui le reçoit.', button: 'Ouvrir le bon' },
    plus: { subject: 'Bienvenue dans RoamGem Plus', body: 'Plus est activé : voyages illimités, toutes les pépites, les filtres, l’itinéraire le moins cher et le PDF.', button: 'Aller à ton compte' },
  },
  de: {
    thanks: 'Danke für deinen Kauf.', foot: 'Bewahre diese E-Mail auf: Der Link bringt dich immer zurück. Deine Quittung kommt von Stripe in einer eigenen E-Mail.',
    trip_pass: { subject: 'Dein RoamGem Trip pass ist offen', body: 'Alle Gems, die günstigste Route und das PDF sind jetzt auf deiner Reise offen.', button: 'Deine Reise ansehen' },
    kids_book: { subject: 'Dein RoamGem-Beschäftigungsheft ist fertig', body: 'Das Heft zu deiner Route ist fertig zum Herunterladen und Drucken.', button: 'Heft öffnen' },
    gift: { subject: 'Dein RoamGem-Gutschein', body: 'Dein Gutschein ist bezahlt. Drucke ihn aus oder schicke den Link an die beschenkte Person.', button: 'Gutschein öffnen' },
    plus: { subject: 'Willkommen bei RoamGem Plus', body: 'Plus ist an: unbegrenzt Reisen, alle Gems, Filter, die günstigste Route und das PDF.', button: 'Zu deinem Konto' },
  },
  es: {
    thanks: 'Gracias por tu compra.', foot: 'Guarda este email: el enlace siempre te trae de vuelta. Tu recibo llega de Stripe en otro email.',
    trip_pass: { subject: 'Tu Trip pass de RoamGem está abierto', body: 'Todas las joyas, la ruta más barata y el PDF ya están abiertos en tu viaje.', button: 'Ver tu viaje' },
    kids_book: { subject: 'Tu cuaderno de actividades RoamGem está listo', body: 'El cuaderno de actividades de tu ruta está listo para descargar e imprimir.', button: 'Abrir el cuaderno' },
    gift: { subject: 'Tu vale regalo de RoamGem', body: 'Tu vale regalo está pagado. Imprímelo o envía el enlace a quien lo recibe.', button: 'Abrir el vale' },
    plus: { subject: 'Bienvenido a RoamGem Plus', body: 'Plus está activo: viajes ilimitados, todas las joyas, filtros, la ruta más barata y el PDF.', button: 'Ir a tu cuenta' },
  },
  it: {
    thanks: 'Grazie per il tuo acquisto.', foot: 'Conserva questa email: il link ti riporta sempre qui. La ricevuta arriva da Stripe in un\'altra email.',
    trip_pass: { subject: 'Il tuo Trip pass RoamGem è aperto', body: 'Tutte le gemme, il percorso più economico e il PDF sono ora aperti sul tuo viaggio.', button: 'Vedi il tuo viaggio' },
    kids_book: { subject: 'Il tuo quaderno attività RoamGem è pronto', body: 'Il quaderno attività del tuo percorso è pronto da scaricare e stampare.', button: 'Apri il quaderno' },
    gift: { subject: 'Il tuo buono regalo RoamGem', body: 'Il buono regalo è pagato. Stampalo o invia il link a chi lo riceve.', button: 'Apri il buono' },
    plus: { subject: 'Benvenuto in RoamGem Plus', body: 'Plus è attivo: viaggi illimitati, tutte le gemme, filtri, il percorso più economico e il PDF.', button: 'Vai al tuo account' },
  },
};

function linkOf(g: Grant, base: string): string {
  if (g.kind === 'trip_pass') return `${base}/trips/${encodeURIComponent(g.tripId ?? '')}`;
  if (g.kind === 'kids_book') return `${base}/trips/${encodeURIComponent(g.tripId ?? '')}#kids-book`;
  if (g.kind === 'gift') return `${base}/gift/${encodeURIComponent(g.giftCode ?? '')}`;
  return `${base}/dashboard`;
}

/** The one confirmation mail after a purchase, with the link back to what was bought. */
export function purchaseEmail(g: Grant, base = site()) {
  const t = BUY[g.lang] ?? BUY.en;
  const c = t[g.kind];
  return { subject: c.subject, html: layout([t.thanks, c.body], c.button, linkOf(g, base), t.foot) };
}

/** Sends the purchase confirmation. Never throws: a failed mail must never fail the Stripe webhook. */
export async function sendPurchaseMail(g: Grant, send: Send = sendEmail): Promise<boolean> {
  if (mailingOff()) return false;
  try {
    const m = purchaseEmail(g);
    return await send({ to: g.email, subject: m.subject, html: m.html, from: FROM });
  } catch (err) {
    console.error('[mail] purchase confirmation failed:', (err as Error).message);
    return false;
  }
}

const TRIP: Record<Lang, { subject: string; body: string; button: string; foot: string }> = {
  en: { subject: 'Your road trip: {from} → {to}', body: 'Here is the trip you planned on RoamGem: {from} → {to}.', button: 'Open your trip', foot: 'You asked for this email on roamgem.com. We did not keep your address.' },
  nl: { subject: 'Je roadtrip: {from} → {to}', body: 'Hier is de reis die je op RoamGem plande: {from} → {to}.', button: 'Open je reis', foot: 'Je vroeg deze e-mail aan op roamgem.com. We hebben je adres niet bewaard.' },
  fr: { subject: 'Ton road trip : {from} → {to}', body: 'Voici le voyage que tu as préparé sur RoamGem : {from} → {to}.', button: 'Ouvrir ton voyage', foot: 'Tu as demandé cet e-mail sur roamgem.com. Nous n’avons pas gardé ton adresse.' },
  de: { subject: 'Dein Roadtrip: {from} → {to}', body: 'Hier ist die Reise, die du auf RoamGem geplant hast: {from} → {to}.', button: 'Reise öffnen', foot: 'Du hast diese E-Mail auf roamgem.com angefordert. Wir haben deine Adresse nicht gespeichert.' },
  es: { subject: 'Tu road trip: {from} → {to}', body: 'Aquí está el viaje que planeaste en RoamGem: {from} → {to}.', button: 'Abrir tu viaje', foot: 'Pediste este email en roamgem.com. No hemos guardado tu dirección.' },
  it: { subject: 'Il tuo road trip: {from} → {to}', body: 'Ecco il viaggio che hai pianificato su RoamGem: {from} → {to}.', button: 'Apri il tuo viaggio', foot: 'Hai chiesto questa email su roamgem.com. Non abbiamo conservato il tuo indirizzo.' },
};

const town = (s: string) => s.split(',')[0].trim().slice(0, 80);

export function tripLinkEmail(lang: Lang, link: string, from: string, to: string) {
  const t = TRIP[lang] ?? TRIP.en;
  const fill = (s: string, e: (x: string) => string) => s.replace('{from}', e(town(from))).replace('{to}', e(town(to)));
  // The subject is plain text (no HTML); strip angle brackets so a crafted place name cannot look like markup.
  const plain = (x: string) => x.replace(/[<>\r\n]/g, '');
  return { subject: fill(t.subject, plain), html: layout([fill(t.body, esc)], t.button, link, t.foot) };
}

type TripDb = { trip: { findUnique: (a: { where: { id: string }; select: { id: true; startLocation: true; destination: true } }) => Promise<{ id: string; startLocation: string; destination: string } | null> } };
/** Rate checks: true when allowed (and counted). */
export type TripMailLimits = { ip: (k: string) => boolean; trip: (k: string) => boolean; to: (k: string) => boolean };

/** "Email me this trip": the link to the trip goes to the given address. The address is not stored. */
export async function emailTrip(
  db: TripDb,
  i: { tripId: string; to: unknown; lang: Lang; ip: string; site: string },
  send: Send,
  limits: TripMailLimits,
): Promise<{ status: number; body: Record<string, unknown> }> {
  const to = validEmail(i.to);
  if (!to) return { status: 400, body: { error: 'Enter a valid email address.' } };
  const trip = await db.trip.findUnique({ where: { id: i.tripId }, select: { id: true, startLocation: true, destination: true } });
  if (!trip) return { status: 404, body: { error: 'Trip not found' } };
  if (!limits.ip(i.ip) || !limits.trip(trip.id) || !limits.to(to)) {
    return { status: 429, body: { error: 'Too many emails. Please try again later.', code: 'RATE_LIMITED' } };
  }
  const m = tripLinkEmail(i.lang, `${i.site}/trips/${encodeURIComponent(trip.id)}`, trip.startLocation, trip.destination);
  let sent = false;
  try {
    sent = await send({ to, subject: m.subject, html: m.html, from: FROM });
  } catch {
    sent = false;
  }
  if (!sent) return { status: 503, body: { error: 'Sending did not work. Please try again in a few minutes.' } };
  return { status: 200, body: { ok: true } };
}
