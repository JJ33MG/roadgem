import type { Lang } from '../i18n/lang';

const T: Record<Lang, { subject: string; hi: string; body: string; button: string; ignore: string }> = {
  en: { subject: 'Your new RoamGem password', hi: 'Hi', body: 'Someone asked for a new password for your RoamGem account. The link works for one hour.', button: 'Choose a new password', ignore: 'Did you not ask for this? Then you can ignore this email; your password stays the same.' },
  nl: { subject: 'Je nieuwe RoamGem-wachtwoord', hi: 'Hoi', body: 'Er is een nieuw wachtwoord gevraagd voor je RoamGem-account. De link werkt een uur.', button: 'Kies een nieuw wachtwoord', ignore: 'Heb je dit niet gevraagd? Dan kun je deze e-mail negeren; je wachtwoord blijft hetzelfde.' },
  fr: { subject: 'Ton nouveau mot de passe RoamGem', hi: 'Bonjour', body: 'Un nouveau mot de passe a été demandé pour ton compte RoamGem. Le lien fonctionne pendant une heure.', button: 'Choisir un nouveau mot de passe', ignore: "Tu n'as rien demandé ? Ignore cet e-mail ; ton mot de passe ne change pas." },
  de: { subject: 'Dein neues RoamGem-Passwort', hi: 'Hallo', body: 'Für dein RoamGem-Konto wurde ein neues Passwort angefordert. Der Link gilt eine Stunde.', button: 'Neues Passwort wählen', ignore: 'Du hast das nicht angefordert? Dann ignoriere diese E-Mail; dein Passwort bleibt gleich.' },
  es: { subject: 'Tu nueva contraseña de RoamGem', hi: 'Hola', body: 'Alguien pidió una contraseña nueva para tu cuenta de RoamGem. El enlace funciona durante una hora.', button: 'Elegir una contraseña nueva', ignore: '¿No lo pediste tú? Ignora este email; tu contraseña no cambia.' },
  it: { subject: 'La tua nuova password RoamGem', hi: 'Ciao', body: 'È stata richiesta una nuova password per il tuo account RoamGem. Il link vale per un\'ora.', button: 'Scegli una nuova password', ignore: 'Non l\'hai chiesto tu? Ignora questa email; la tua password resta la stessa.' },
};

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));

/** The password-reset email: plain, one button, in the traveller's language. */
export function resetEmail(lang: Lang, name: string, link: string) {
  const t = T[lang] ?? T.en;
  const html = `<div style="font-family:Arial,sans-serif;font-size:16px;line-height:1.5;color:#1d1d1b;max-width:520px">
<p>${t.hi} ${esc(name)},</p>
<p>${t.body}</p>
<p><a href="${esc(link)}" style="display:inline-block;background:#0f5c4d;color:#fff;padding:12px 20px;border-radius:999px;text-decoration:none">${t.button}</a></p>
<p style="color:#6b6b66;font-size:14px">${t.ignore}</p>
<p style="color:#6b6b66;font-size:14px">RoamGem · roamgem.com</p>
</div>`;
  return { subject: t.subject, html };
}
