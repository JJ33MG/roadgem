// "Send me this trip" (24 Dec): what the trip page may show (the feature flag) and the unsubscribe link of the
// follow-up mails. Unsubscribing deletes the stored address at once (tripFollowUps.ts).
import { Router, type Request, type Response } from 'express';
import { prisma } from '../utils/prisma';
import { langOf, type Lang } from '../i18n/lang';
import { mailStatus, validToken } from '../utils/tripFollowUps';

const router = Router();

router.get('/status', (_req: Request, res: Response) => {
  res.set('Cache-Control', 'no-store');
  res.json(mailStatus());
});

const PAGE: Record<Lang, { title: string; ask: string; button: string; done: string; bad: string; back: string }> = {
  en: { title: 'Unsubscribe', ask: 'Stop the follow-up emails about this trip and delete your address?', button: 'Unsubscribe and delete my address', done: 'You are unsubscribed. Your address is deleted.', bad: 'This link is not valid.', back: 'Back to RoamGem' },
  nl: { title: 'Uitschrijven', ask: 'De opvolgmails over deze reis stoppen en je adres wissen?', button: 'Uitschrijven en mijn adres wissen', done: 'Je bent uitgeschreven. Je adres is gewist.', bad: 'Deze link is niet geldig.', back: 'Terug naar RoamGem' },
  fr: { title: 'Se désinscrire', ask: 'Arrêter les e-mails de suivi sur ce voyage et effacer ton adresse ?', button: 'Me désinscrire et effacer mon adresse', done: 'Tu es désinscrit. Ton adresse est effacée.', bad: 'Ce lien n’est pas valide.', back: 'Retour à RoamGem' },
  de: { title: 'Abmelden', ask: 'Die Folge-E-Mails zu dieser Reise stoppen und deine Adresse löschen?', button: 'Abmelden und meine Adresse löschen', done: 'Du bist abgemeldet. Deine Adresse ist gelöscht.', bad: 'Dieser Link ist nicht gültig.', back: 'Zurück zu RoamGem' },
  es: { title: 'Darse de baja', ask: '¿Dejar de recibir los emails de seguimiento sobre este viaje y borrar tu dirección?', button: 'Darme de baja y borrar mi dirección', done: 'Te has dado de baja. Tu dirección está borrada.', bad: 'Este enlace no es válido.', back: 'Volver a RoamGem' },
  it: { title: 'Annulla iscrizione', ask: 'Interrompere le email di follow-up su questo viaggio e cancellare il tuo indirizzo?', button: 'Annulla l’iscrizione e cancella il mio indirizzo', done: 'Iscrizione annullata. Il tuo indirizzo è cancellato.', bad: 'Questo link non è valido.', back: 'Torna a RoamGem' },
};

const page = (lang: Lang, body: string) => `<!doctype html><html lang="${lang}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>RoamGem · ${PAGE[lang].title}</title></head>
<body style="margin:0;font-family:Arial,sans-serif;background:#fcf9f3;color:#1d1d1b"><main style="max-width:480px;margin:15vh auto;padding:0 20px;font-size:17px;line-height:1.5">${body}
<p style="margin-top:28px"><a href="/" style="color:#035f5c">${PAGE[lang].back}</a></p></main></body></html>`;

const button = 'display:inline-block;border:0;background:#035f5c;color:#fff;padding:14px 22px;border-radius:999px;font-size:16px;cursor:pointer';

router.get('/unsubscribe/:token', (req: Request, res: Response) => {
  const lang = langOf(req.query.lang);
  const t = PAGE[lang];
  res.set('Cache-Control', 'no-store');
  if (!validToken(req.params.token)) return res.status(400).type('html').send(page(lang, `<p>${t.bad}</p>`));
  // A GET never deletes: mail scanners open every link. The button posts back here.
  res.type('html').send(page(lang, `<h1 style="font-size:26px">${t.title}</h1><p>${t.ask}</p>
<form method="post" action="/api/trip-mail/unsubscribe/${req.params.token}?lang=${lang}"><button type="submit" style="${button}">${t.button}</button></form>`));
});

router.post('/unsubscribe/:token', async (req: Request, res: Response) => {
  const lang = langOf(req.query.lang);
  const t = PAGE[lang];
  res.set('Cache-Control', 'no-store');
  if (!validToken(req.params.token)) return res.status(400).type('html').send(page(lang, `<p>${t.bad}</p>`));
  try {
    await prisma.tripFollowUp.deleteMany({ where: { id: req.params.token } });
  } catch {
    return res.status(503).type('html').send(page(lang, `<p>${PAGE.en.bad}</p>`));
  }
  res.type('html').send(page(lang, `<h1 style="font-size:26px">${t.title}</h1><p>${t.done}</p>`));
});

export default router;
