import { deleteAccount, exportAccount } from '../utils/account';
import { getStripe } from './stripe';
import { tellBrain } from '../utils/brain';
import { isLang } from '../i18n/lang';
import { hasPlus } from '../utils/billing';
import { acceptInvite } from '../community/invites';
import { Router, Request, Response, NextFunction } from 'express';
import bcrypt from 'bcrypt';
import { prisma } from '../utils/prisma';
import { signToken } from '../utils/jwt';
import { requireAuth, AuthRequest } from '../middleware/auth';
import { checkSignup, normEmail, makeResetToken, hashResetToken, resetLink } from '../utils/authRules';
import { sendEmail } from '../utils/email';
import { resetEmail } from '../utils/resetEmail';
import { isLang as isLanguage } from '../i18n/lang';
import { attributionFields, readAttribution } from '../utils/attribution';
import { capiInBackground, metaEventId, readMetaContext } from '../utils/metaCapi';

const router = Router();

router.post('/signup', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { invite } = req.body ?? {};
    const check = checkSignup(req.body ?? {});
    if (!check.ok) {
      const error = {
        bad_email: 'Fill in a valid email address.',
        short_password: 'Choose a password of at least 8 characters.',
        bad_name: 'Fill in your name (at most 80 characters).',
      }[check.code];
      return res.status(400).json({ error, code: check.code });
    }
    const { email, password, name } = check;

    const existing = await prisma.user.findFirst({ where: { email: { equals: email, mode: 'insensitive' } } });
    if (existing) {
      return res.status(409).json({ error: 'An account with this email already exists' });
    }

    const hashed = await bcrypt.hash(password, 10);
    let user = await prisma.user.create({
      // The language the site showed at sign-up; null when unknown (then the app sets it on first visit).
      // Where this traveller came from (first and latest outside source), when the site sent it (17 Dec).
      data: { email, password: hashed, name, language: isLang(req.body?.language) ? req.body.language : null, ...attributionFields(readAttribution(req)) },
    });
    // Signed up through a friend's link: both get Plus time (never blocks the sign-up).
    if (typeof invite === 'string' && invite.trim()) {
      const r = await acceptInvite(prisma, { code: invite, inviteeId: user.id }).catch(() => null);
      if (r?.inviteeDays) user = (await prisma.user.findUnique({ where: { id: user.id } })) ?? user;
    }

    const token = signToken({ userId: user.id });
    // Meta Conversions API (22 Dec): the new account, with the browser pixel's event id, only with a marketing yes.
    capiInBackground({ name: 'CompleteRegistration', eventId: metaEventId.registration(user.id), ctx: readMetaContext(req), email: user.email, userId: user.id });
    res.status(201).json({
      token,
      user: {
        id: user.id,
        email: user.email,
        name: user.name,
        createdAt: user.createdAt,
        subscriptionTier: hasPlus(user) ? 'premium' : 'free',
        subscriptionExpires: user.subscriptionExpires,
        language: user.language,
      },
    });
  } catch (err) {
    next(err);
  }
});

/** The hash of a thrown-away random text: no password matches it. */
const NO_ACCOUNT = '$2b$10$Uh.dmc/296claRE7l10a7.kkqlhwRJlVh7jX8X2VeOvcmotCgkkEK';

router.post('/login', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { email, password } = req.body;

    if (!email || !password || typeof email !== 'string' || typeof password !== 'string') {
      return res.status(400).json({ error: 'email and password are required' });
    }

    // Emails are kept lower case since 9 Dec; older accounts may differ in case only.
    const user = await prisma.user.findFirst({ where: { email: { equals: email.trim(), mode: 'insensitive' } } });

    // An unknown address takes as long as a wrong password, so the time says nothing about who has an account (29 Dec).
    const valid = await bcrypt.compare(password, user?.password ?? NO_ACCOUNT);
    if (!user || !valid) {
      return res.status(401).json({ error: 'Invalid email or password' });
    }

    const token = signToken({ userId: user.id });
    res.json({
      token,
      user: {
        id: user.id,
        email: user.email,
        name: user.name,
        createdAt: user.createdAt,
        subscriptionTier: hasPlus(user) ? 'premium' : 'free',
        subscriptionExpires: user.subscriptionExpires,
        language: user.language,
      },
    });
  } catch (err) {
    next(err);
  }
});

// Forgot password: always the same answer, so nobody can find out which emails have an account.
router.post('/forgot-password', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const email = typeof req.body?.email === 'string' ? normEmail(req.body.email) : '';
    const user = email ? await prisma.user.findFirst({ where: { email: { equals: email, mode: 'insensitive' } } }) : null;
    // One email per two minutes per account (a fresh link replaces the old one).
    const recent = user?.resetTokenExpires && user.resetTokenExpires.getTime() - Date.now() > 58 * 60_000;
    if (user && !recent) {
      const { token, hash } = makeResetToken();
      await prisma.user.update({ where: { id: user.id }, data: { resetTokenHash: hash, resetTokenExpires: new Date(Date.now() + 60 * 60_000) } });
      const lang = isLanguage(user.language) ? user.language : isLanguage(req.headers['x-lang']) ? (req.headers['x-lang'] as string) : 'en';
      const site = process.env.FRONTEND_URL || 'https://roamgem.com';
      const mail = resetEmail(lang as Parameters<typeof resetEmail>[0], user.name, resetLink(site, token));
      const sent = await sendEmail({ to: user.email, subject: mail.subject, html: mail.html, from: 'RoamGem <hello@roamgem.com>' });
      if (!sent) {
        // Not sent: forget the link so the traveller can try again at once.
        await prisma.user.update({ where: { id: user.id }, data: { resetTokenHash: null, resetTokenExpires: null } });
        return res.status(503).json({ error: 'Sending the link did not work. Please try again in a few minutes.' });
      }
    }
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

router.post('/reset-password', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { token, password } = req.body ?? {};
    if (typeof password !== 'string' || password.length < 8 || password.length > 200) {
      return res.status(400).json({ error: 'Choose a password of at least 8 characters.' });
    }
    const user = typeof token === 'string' && token
      ? await prisma.user.findUnique({ where: { resetTokenHash: hashResetToken(token) } })
      : null;
    if (!user || !user.resetTokenExpires || user.resetTokenExpires < new Date()) {
      return res.status(400).json({ error: 'This link has expired or was already used. Ask for a new one.' });
    }
    await prisma.user.update({
      where: { id: user.id },
      data: { password: await bcrypt.hash(password, 10), resetTokenHash: null, resetTokenExpires: null },
    });
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

// The language the traveller picked (used for their trips and the site on other devices).
router.patch('/me/language', requireAuth, async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const language = req.body?.language;
    if (!isLang(language)) return res.status(400).json({ error: 'Unknown language.' });
    await prisma.user.update({ where: { id: req.userId }, data: { language } });
    res.json({ language });
  } catch (error) {
    next(error);
  }
});

router.get('/me', requireAuth, async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const user = await prisma.user.findUnique({ where: { id: req.userId } });
    if (!user) {
      return res.status(404).json({ error: 'User not found' });
    }

    res.json({
      id: user.id,
      email: user.email,
      name: user.name,
      createdAt: user.createdAt,
      subscriptionTier: hasPlus(user) ? 'premium' : 'free',
      subscriptionExpires: user.subscriptionExpires,
      language: user.language,
      tripPassCredits: user.tripPassCredits,
      plusCancelled: user.plusCancelled,
      hasSubscription: Boolean(user.stripeSubscriptionId),
    });
  } catch (err) {
    next(err);
  }
});

// GDPR (30 Nov): download everything we keep about you, as a JSON file.
router.get('/me/export', requireAuth, async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const data = await exportAccount(prisma, req.userId!);
    res.setHeader('Content-Disposition', 'attachment; filename="roamgem-my-data.json"');
    res.json(data);
  } catch (err) {
    next(err);
  }
});

// GDPR (30 Nov): delete your account yourself. The email address must be typed again, so it never happens by accident.
router.delete('/me', requireAuth, async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const user = await prisma.user.findUnique({ where: { id: req.userId } });
    if (!user) return res.status(404).json({ error: 'User not found' });
    const confirm = String((req.body as { confirm?: unknown } | undefined)?.confirm ?? '').trim().toLowerCase();
    if (confirm !== user.email.toLowerCase()) return res.status(400).json({ error: 'Type your email address to confirm' });
    const r = await deleteAccount(prisma, user.id, {
      cancelSubscription: async (id) => { await getStripe().subscriptions.cancel(id); },
    });
    // A subscription Stripe would not stop must be stopped by hand: the team hears it at once.
    if (r.subscriptionNote) void tellBrain({ kind: 'error', message: `Account deleted, but stop this Stripe subscription by hand: ${r.subscriptionNote}` });
    res.json({ deleted: true });
  } catch (err) {
    next(err);
  }
});

export default router;
