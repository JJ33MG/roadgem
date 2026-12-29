// "Send me this trip" with two follow-ups (24 Dec, marketing point 2, Jarne: "doe alles maar ja"). A visitor without an
// account gets the trip link by email; only when they tick the consent box do we keep the address for two short mails
// about that trip: day 2 "your trip is still saved", day 5 "3 gems on your route you haven't opened".
// GDPR: the purpose is stated next to the box; a row holds only the address, the trip id, the consent time and the
// visit's first-touch source (plus how many follow-ups went out); every mail has an unsubscribe link (and one-click
// List-Unsubscribe headers) that deletes the row; after the second mail, or 9 days, the row is deleted anyway. Never
// stored for our own traffic. Feature flag: nothing shows or runs without RESEND_API_KEY (TRIP_FOLLOW_UPS=off hides
// only the follow-up consent).
import { randomBytes } from 'node:crypto';
import type { PrismaClient } from '@prisma/client';
import { isLang, type Lang } from '../i18n/lang';
import { gemsFor } from './gems';

const DAY = 86_400_000;
export const FOLLOW_UP_DAYS = { first: 2, second: 5 } as const;
/** A row this old gets no more mail (the sweep was down, the trip is stale): it is deleted unsent. */
export const FOLLOW_UP_MAX_AGE_DAYS = 9;

type Env = Record<string, string | undefined>;

/** What the trip page may show: the email field (a mailer is configured) and the follow-up consent box. */
export function mailStatus(env: Env = process.env): { email: boolean; followUps: boolean } {
  const email = !!env.RESEND_API_KEY && env.DRY_RUN !== 'true';
  return { email, followUps: email && env.TRIP_FOLLOW_UPS !== 'off' };
}

/** The row id: random, URL-safe, and the unsubscribe key. */
export const newToken = () => randomBytes(24).toString('base64url');
export const validToken = (t: unknown): t is string => typeof t === 'string' && /^[A-Za-z0-9_-]{32,64}$/.test(t);
export const unsubscribeUrl = (site: string, token: string, lang: Lang) => `${site}/api/trip-mail/unsubscribe/${token}?lang=${lang}`;

/** Which follow-up is due: 1 (day 2), 2 (day 5), 'delete' (done or too old), or null (not yet). */
export function nextFollowUp(row: { consentAt: Date; sent: number }, now: Date): 1 | 2 | 'delete' | null {
  const age = (now.getTime() - row.consentAt.getTime()) / DAY;
  if (row.sent >= 2 || age > FOLLOW_UP_MAX_AGE_DAYS) return 'delete';
  if (age >= FOLLOW_UP_DAYS.second) return 2; // an overdue first mail is skipped: never two mails in one hour
  if (row.sent === 0 && age >= FOLLOW_UP_DAYS.first) return 1;
  return null;
}

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));
/** A place name for a mail. The visitor typed it, and a mail app turns "name.tld", "http://…" and "a@b" into links:
 * those characters go, a dot before a letter gets a space ("St.Moritz" reads "St. Moritz") (29 Dec). */
export const town = (s: string) => s.split(',')[0].replace(/[/\\:@]/g, ' ').replace(/[.。．｡](?=[\p{L}\p{N}])/gu, '. ').replace(/\s+/g, ' ').trim().slice(0, 80);
const plain = (x: string) => x.replace(/[<>\r\n]/g, '');

type Copy = {
  s1: string; b1: string; btn1: string;
  s2three: string; s2: string; b2: string; more: string; btn2: string;
  foot: string; unsub: string;
};
const COPY: Record<Lang, Copy> = {
  en: {
    s1: 'Your trip {from} → {to} is still saved', b1: 'Your road trip {from} → {to} is still waiting for you on RoamGem, with its days, stays and gems. Pick up where you left off:', btn1: 'Open your trip',
    s2three: "3 gems on your route you haven't opened", s2: "Gems on your route you haven't opened", b2: 'On your road from {from} to {to}:', more: 'and {n} more hidden gems on the way.', btn2: 'See the gems',
    foot: 'You get this email because you asked for your trip on roamgem.com and said yes to two short follow-ups about it. This is the {nth} of two.', unsub: 'Unsubscribe and delete my address',
  },
  nl: {
    s1: 'Je reis {from} → {to} is nog bewaard', b1: 'Je roadtrip {from} → {to} wacht nog op je bij RoamGem, met de dagen, de slaapplekken en de gems. Ga verder waar je was:', btn1: 'Open je reis',
    s2three: '3 gems op je route die je nog niet opende', s2: 'Gems op je route die je nog niet opende', b2: 'Op je weg van {from} naar {to}:', more: 'en nog {n} verborgen gems onderweg.', btn2: 'Bekijk de gems',
    foot: 'Je krijgt deze e-mail omdat je je reis opvroeg op roamgem.com en ja zei tegen twee korte opvolgmails erover. Dit is de {nth} van twee.', unsub: 'Uitschrijven en mijn adres wissen',
  },
  fr: {
    s1: 'Ton voyage {from} → {to} est toujours enregistré', b1: 'Ton road trip {from} → {to} t’attend toujours sur RoamGem, avec ses jours, ses hébergements et ses pépites. Reprends là où tu t’es arrêté :', btn1: 'Ouvrir ton voyage',
    s2three: '3 pépites sur ta route que tu n’as pas encore ouvertes', s2: 'Des pépites sur ta route que tu n’as pas encore ouvertes', b2: 'Sur ta route de {from} à {to} :', more: 'et {n} autres pépites cachées en chemin.', btn2: 'Voir les pépites',
    foot: 'Tu reçois cet e-mail parce que tu as demandé ton voyage sur roamgem.com et accepté deux courts e-mails de suivi. Voici le {nth} des deux.', unsub: 'Me désinscrire et effacer mon adresse',
  },
  de: {
    s1: 'Deine Reise {from} → {to} ist noch gespeichert', b1: 'Dein Roadtrip {from} → {to} wartet noch auf RoamGem auf dich, mit den Tagen, Unterkünften und Gems. Mach weiter, wo du warst:', btn1: 'Reise öffnen',
    s2three: '3 Gems auf deiner Route, die du noch nicht geöffnet hast', s2: 'Gems auf deiner Route, die du noch nicht geöffnet hast', b2: 'Auf deinem Weg von {from} nach {to}:', more: 'und {n} weitere versteckte Gems unterwegs.', btn2: 'Gems ansehen',
    foot: 'Du bekommst diese E-Mail, weil du deine Reise auf roamgem.com angefordert und zwei kurzen Folge-E-Mails zugestimmt hast. Dies ist die {nth} von zwei.', unsub: 'Abmelden und meine Adresse löschen',
  },
  es: {
    s1: 'Tu viaje {from} → {to} sigue guardado', b1: 'Tu road trip {from} → {to} te sigue esperando en RoamGem, con sus días, alojamientos y joyas. Sigue donde lo dejaste:', btn1: 'Abrir tu viaje',
    s2three: '3 joyas en tu ruta que aún no has abierto', s2: 'Joyas en tu ruta que aún no has abierto', b2: 'En tu camino de {from} a {to}:', more: 'y {n} joyas escondidas más en el camino.', btn2: 'Ver las joyas',
    foot: 'Recibes este email porque pediste tu viaje en roamgem.com y aceptaste dos emails breves de seguimiento. Este es el {nth} de dos.', unsub: 'Darme de baja y borrar mi dirección',
  },
  it: {
    s1: 'Il tuo viaggio {from} → {to} è ancora salvato', b1: 'Il tuo road trip {from} → {to} ti aspetta ancora su RoamGem, con i giorni, gli alloggi e le gemme. Riprendi da dove eri rimasto:', btn1: 'Apri il tuo viaggio',
    s2three: '3 gemme sul tuo percorso che non hai ancora aperto', s2: 'Gemme sul tuo percorso che non hai ancora aperto', b2: 'Sulla tua strada da {from} a {to}:', more: 'e altre {n} gemme nascoste lungo la strada.', btn2: 'Vedi le gemme',
    foot: 'Ricevi questa email perché hai chiesto il tuo viaggio su roamgem.com e hai accettato due brevi email di follow-up. Questa è la {nth} di due.', unsub: 'Annulla l’iscrizione e cancella il mio indirizzo',
  },
};
const NTH: Record<Lang, [string, string]> = {
  en: ['first', 'second'], nl: ['eerste', 'tweede'], fr: ['premier', 'second'], de: ['erste', 'zweite'], es: ['primero', 'segundo'], it: ['prima', 'seconda'],
};

export interface FollowUpInput { link: string; unsubscribe: string; from: string; to: string; gems: string[]; locked: number }

/** The day-2 (n=1) or day-5 (n=2) mail, with an HTML and a plain-text body. */
export function followUpEmail(n: 1 | 2, lang: Lang, i: FollowUpInput): { subject: string; html: string; text: string } {
  const t = COPY[lang] ?? COPY.en;
  const fill = (s: string, e: (x: string) => string) => s.replace('{from}', () => e(town(i.from))).replace('{to}', () => e(town(i.to)));
  const gems = i.gems.slice(0, 3);
  const foot = t.foot.replace('{nth}', NTH[lang]?.[n - 1] ?? NTH.en[n - 1]);
  const subject = n === 1 ? fill(t.s1, plain) : plain(gems.length >= 3 ? t.s2three : t.s2);
  const lines = n === 1 ? [`<p>${fill(t.b1, esc)}</p>`] : [
    `<p>${fill(t.b2, esc)}</p>`,
    gems.length ? `<ul>${gems.map((g) => `<li><strong>${esc(g)}</strong></li>`).join('')}</ul>` : '',
    i.locked > 0 ? `<p>${esc(t.more.replace('{n}', String(i.locked)))}</p>` : '',
  ];
  const button = n === 1 ? t.btn1 : t.btn2;
  const html = `<div style="font-family:Arial,sans-serif;font-size:16px;line-height:1.5;color:#1d1d1b;max-width:520px">
${lines.filter(Boolean).join('\n')}
<p><a href="${esc(i.link)}" style="display:inline-block;background:#0f5c4d;color:#fff;padding:12px 20px;border-radius:999px;text-decoration:none">${esc(button)}</a></p>
<p style="color:#6b6b66;font-size:14px">${esc(i.link)}</p>
<p style="color:#6b6b66;font-size:13px">${esc(foot)} <a href="${esc(i.unsubscribe)}" style="color:#6b6b66">${esc(t.unsub)}</a></p>
<p style="color:#6b6b66;font-size:13px">RoamGem · roamgem.com</p>
</div>`;
  const text = [
    n === 1 ? fill(t.b1, plain) : fill(t.b2, plain),
    ...(n === 2 ? gems.map((g) => `- ${plain(g)}`) : []),
    ...(n === 2 && i.locked > 0 ? [t.more.replace('{n}', String(i.locked))] : []),
    '',
    `${button}: ${i.link}`,
    '',
    foot,
    `${t.unsub}: ${i.unsubscribe}`,
  ].join('\n');
  return { subject, html, text };
}

/** One-click unsubscribe (RFC 8058) for mail apps. */
export const unsubscribeHeaders = (url: string) => ({ 'List-Unsubscribe': `<${url}>`, 'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click' });

export type FollowUpSend = (m: { to: string; subject: string; html: string; text?: string; from?: string; headers?: Record<string, string> }) => Promise<boolean>;
type Row = { id: string; email: string; tripId: string; consentAt: Date; sent: number };
type Db = {
  tripFollowUp: {
    findMany: (a: unknown) => Promise<Row[]>;
    updateMany: (a: { where: { id: string; sent: number }; data: { sent: number } }) => Promise<{ count: number }>;
    deleteMany: (a: { where: { id: string } }) => Promise<{ count: number }>;
  };
  trip: { findUnique: (a: { where: { id: string }; select: Record<string, true> }) => Promise<{ startLocation: string; destination: string; hiddenGems: string | null; planner: string; internal: boolean } | null> };
};

const FROM = 'RoamGem <hello@roamgem.com>';

/** Gem names everyone sees on the trip (never a locked one), and how many more are locked. */
export function visibleGems(hiddenGems: string | null): { names: string[]; locked: number } {
  let gems: { name?: unknown }[] = [];
  try {
    const parsed = JSON.parse(hiddenGems || '[]');
    if (Array.isArray(parsed)) gems = parsed;
  } catch {
    gems = [];
  }
  const { hiddenGems: free, lockedGems } = gemsFor(gems, false);
  return { names: free.map((g) => (typeof g.name === 'string' ? g.name.trim() : '')).filter(Boolean), locked: lockedGems };
}

/** Sends the follow-ups that are due (claimed first, so a second instance never sends the same mail). */
export async function sweepFollowUps(db: Db, send: FollowUpSend, now: Date, site: string): Promise<{ sent: number; deleted: number; failed: number }> {
  const out = { sent: 0, deleted: 0, failed: 0 };
  const rows = await db.tripFollowUp.findMany({ where: { consentAt: { lte: new Date(now.getTime() - FOLLOW_UP_DAYS.first * DAY) } }, orderBy: { consentAt: 'asc' }, take: 200 });
  for (const row of rows) {
    const next = nextFollowUp(row, now);
    if (next === null) continue;
    const drop = async () => { out.deleted += (await db.tripFollowUp.deleteMany({ where: { id: row.id } })).count; };
    if (next === 'delete') { await drop(); continue; }
    const trip = await db.trip.findUnique({ where: { id: row.tripId }, select: { startLocation: true, destination: true, hiddenGems: true, planner: true, internal: true } });
    if (!trip || trip.internal) { await drop(); continue; }
    const prev = row.sent;
    const claimed = await db.tripFollowUp.updateMany({ where: { id: row.id, sent: prev }, data: { sent: next } });
    if (claimed.count === 0) continue;
    let lang: Lang = 'en';
    try {
      const l = (JSON.parse(trip.planner || '{}') as { language?: unknown }).language;
      if (isLang(l)) lang = l;
    } catch { /* English */ }
    const gems = visibleGems(trip.hiddenGems);
    const unsubscribe = unsubscribeUrl(site, row.id, lang);
    const m = followUpEmail(next, lang, { link: `${site}/trips/${encodeURIComponent(row.tripId)}`, unsubscribe, from: trip.startLocation, to: trip.destination, gems: gems.names, locked: gems.locked });
    let ok = false;
    try {
      ok = await send({ to: row.email, subject: m.subject, html: m.html, text: m.text, from: FROM, headers: unsubscribeHeaders(unsubscribe) });
    } catch {
      ok = false;
    }
    if (!ok) {
      out.failed += 1;
      await db.tripFollowUp.updateMany({ where: { id: row.id, sent: next }, data: { sent: prev } });
      continue;
    }
    out.sent += 1;
    if (next === 2) await drop();
  }
  return out;
}

/** Every hour, only with a mailer configured (and never in tests or dry runs). */
export function startFollowUpSweep(db: PrismaClient, send: FollowUpSend, site: string): NodeJS.Timeout | null {
  if (!mailStatus().followUps || process.env.VITEST === 'true') return null;
  const run = () => void sweepFollowUps(db as unknown as Db, send, new Date(), site)
    .then((r) => { if (r.sent || r.failed) console.log(`[follow-ups] sent ${r.sent}, failed ${r.failed}, deleted ${r.deleted}`); })
    .catch((err) => console.error('[follow-ups] sweep failed:', (err as Error).message));
  const t = setInterval(run, 60 * 60_000);
  t.unref?.();
  setTimeout(run, 5 * 60_000).unref?.();
  return t;
}
