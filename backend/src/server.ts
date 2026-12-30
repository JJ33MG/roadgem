import { speakLanguage } from './i18n/messages';
import express, { Express, Request, Response, NextFunction } from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import tripsRouter from './routes/trips';
import authRouter from './routes/auth';
import { cacheFor, corsOrigin, securityHeaders } from './middleware/headers';
import usersRouter from './routes/users';
import subscriptionRouter from './routes/subscription';
import photosRouter from './routes/photos';
import accommodationsRouter from './routes/accommodations';
import destinationsRouter from './routes/destinations';
import giftsRouter from './routes/gifts';
import roadTripsRouter from './routes/roadTrips';
import stripeRouter from './routes/stripe';
import communityRouter from './routes/community';
import templatesRouter from './routes/templates';
import { statsRouter } from './routes/stats';
import trackRouter from './routes/track';
import offerRouter from './routes/offer';
import feedbackRouter from './routes/feedback';
import tripMailRouter from './routes/tripMail';
import { alertError } from './utils/brain';
import { prisma } from './utils/prisma';
import { sendEmail } from './utils/email';
import { limit } from './middleware/limits';

const HOUR = 60 * 60_000;
import path from 'path';
import fs from 'fs';
import { sitemapXml } from './seo/pages';
import { prismaSiteDb, siteHandler } from './seo/site';
import { runIndexNow, validKey } from './seo/indexNow';
import { routeRouter } from './routes/route';
import playRouter from './routes/play';
import { gemRatingsRouter } from './routes/gemRatings';
import { kidsBookRouter } from './routes/kidsBook';
import { errorHandler, logLine } from './middleware/errors';
import { readTrip, writingTrips } from './routes/trips';
import { parseAdAssets, type PublicTrip } from './seo/adLanding';

dotenv.config();

import { watchGoogle } from './utils/googleWatch';
watchGoogle();
const app: Express = express();
// Railway puts one proxy in front: req.ip is then the visitor's address.
app.set('trust proxy', 1);
app.disable('x-powered-by');
const PORT = process.env.PORT || 5000;

// Middleware
const ALLOWED_ORIGINS = [
  'http://localhost:5173',
  'https://roamgem.com',
  'https://www.roamgem.com',
  process.env.FRONTEND_URL,
].filter(Boolean) as string[];

app.use(securityHeaders);

// Only the API is cross-origin; the site's own files must load from any address it is served on.
app.use('/api', cors({
  origin: corsOrigin(ALLOWED_ORIGINS),
  credentials: true,
}));

// Stripe webhook needs raw body — must be registered BEFORE express.json()
app.use('/api/stripe/webhook', express.raw({ type: 'application/json' }));
// Community photos arrive as data URLs (shrunk in the browser): a larger limit for those routes only.
app.use(['/api/community/posts', '/api/community/suggest'], express.json({ limit: '8mb' }));
app.use(express.json());
// Answers people in their language (x-lang) and sets req.lang for trips written in it.
app.use(speakLanguage);

// Routes
// Up and the database answers: checked by Railway and by the Brain.
app.get('/api/health', async (_req: Request, res: Response) => {
  try {
    await prisma.$queryRaw`SELECT 1`;
    res.json({ status: 'ok' });
  } catch {
    res.status(503).json({ status: 'database unreachable' });
  }
});


// Against throwaway accounts (invite rewards) and password guessing.
app.use('/api/auth/signup', limit('signup', 5, HOUR, 'Too many new accounts from here. Try again in an hour.'));
app.use('/api/auth/login', limit('login', 20, HOUR, 'Too many attempts. Try again in an hour.'));
app.use(/^\/api\/community\/posts\/[^/]+\/report$/, limit('report', 10, HOUR, 'Too many reports from here. Try again in an hour.'));
app.use('/api/auth/forgot-password', limit('forgot', 5, HOUR, 'Too many requests. Try again in an hour.'));
app.use('/api/auth/reset-password', limit('reset', 10, HOUR, 'Too many requests. Try again in an hour.'));
app.use('/api/auth', authRouter);
app.use('/api/user', usersRouter);
// The Onderweg-boekje (15 Dec): /api/trips/:tripId/kids-book… and /api/kids-book/samples.
app.use('/api', kidsBookRouter());
app.use('/api/trips', tripsRouter);
app.use('/api/subscription', subscriptionRouter);
app.use('/api/photos', limit('photos', 400, HOUR), photosRouter);
app.use('/api/accommodations', limit('stays', 60, HOUR), accommodationsRouter);
app.use('/api/destinations', limit('places', 300, HOUR), destinationsRouter);
app.use('/api/stripe', stripeRouter);
app.use('/api/gifts', limit('gifts', 30, HOUR), giftsRouter);
app.use('/api', roadTripsRouter);
app.use('/api/community', gemRatingsRouter());
app.use('/api/community', playRouter);
app.use('/api/community', communityRouter);
app.use('/api/templates', templatesRouter);
app.use('/api/stats', statsRouter());
app.use('/api/track', trackRouter);
app.use('/api/offer', offerRouter);
app.use('/api/feedback', feedbackRouter);
app.use('/api/trip-mail', limit('trip-mail', 60, HOUR), tripMailRouter);
app.use('/api/route', limit('route', 30, HOUR), routeRouter);

// IndexNow key file (11 Dec): proves to Bing that roamgem.com is ours.
const INDEXNOW_KEY = process.env.INDEXNOW_KEY;
if (validKey(INDEXNOW_KEY)) app.get(`/${INDEXNOW_KEY}.txt`, (_req: Request, res: Response) => { res.type('text/plain').send(INDEXNOW_KEY); });

// Sitemap for Google: the public pages and every destination page, on roamgem.com.
app.get('/sitemap.xml', async (_req: Request, res: Response, next) => {
  try {
    const destinations = await prisma.destinationSeo.findMany({ select: { slug: true, updatedAt: true } });
    res.type('application/xml').send(sitemapXml(destinations));
  } catch (err) {
    next(err);
  }
});

// Unknown API paths answer in JSON, never with the website.
app.use('/api', (_req: Request, res: Response) => res.status(404).json({ error: 'Not found' }));

// Preview and single-service deploys: the built website is served from here (Dockerfile copies it to public/).
if (process.env.SERVE_FRONTEND === 'true') {
  const site = path.resolve(__dirname, '../public');
  app.use(express.static(site, { index: false, setHeaders: (res, file) => res.setHeader('Cache-Control', cacheFor('/' + path.relative(site, file).split(path.sep).join('/'))) }));
  // Each page gets its own title, description, canonical and server-written content (seo/site.ts); unknown addresses get a real 404.
  const indexHtml = fs.readFileSync(path.join(site, 'index.html'), 'utf8');
  const adFile = path.join(site, 'ad-landing.json');
  const adAssets = parseAdAssets(fs.existsSync(adFile) ? fs.readFileSync(adFile, 'utf8') : null);
  app.get(/^\/(?!api\/).*/, siteHandler(indexHtml, prismaSiteDb(prisma, async (id) => (await readTrip(id)) as PublicTrip | null), adAssets));
}

// Error handling middleware (must be registered after routes)
app.use(errorHandler);

// Start server
const server = app.listen(PORT, () => {
  console.log(`Server running at http://localhost:${PORT}`);

  // New pages to Bing and the other IndexNow engines, once per deploy, a minute after start (only new addresses).
  if (validKey(INDEXNOW_KEY)) {
    setTimeout(() => {
      prisma.destinationSeo.findMany({ select: { slug: true, updatedAt: true } })
        .then((d) => runIndexNow(prisma, { key: INDEXNOW_KEY, xml: sitemapXml(d) }))
        .then((r) => console.log(`[indexnow] ${r.sent} new addresses sent`))
        .catch((err) => console.error('[indexnow] failed:', logLine(err)));
    }, 60_000).unref();
  }

  // Trips with a rest day from before 30 Dec: their gems back on the right day (once per trip).
  import('./routes/tripEdits')
    .then((m) => m.repairRestDayGems(prisma))
    .then((n) => n && console.log(`[rest days] gems moved to the right day in ${n} trips`))
    .catch((err) => console.error('[rest days] repair failed:', logLine(err)));

  // PlotFlight's payment links also get their euro amount (30 Dec; does nothing once it is there).
  if (process.env.RAILWAY_ENVIRONMENT_NAME === 'production') {
    Promise.all([import('./routes/stripe'), import('./utils/plotflightEuro')])
      .then(([s, m]) => m.addEuroPrices(s.getStripe()))
      .then((r) => console.log(`[plotflight euro] ok ${r.ok.length} (${r.ok.join(' ')}), changed ${r.changed}, skipped: ${r.skipped.join('; ') || 'none'}`))
      .catch((err) => console.error('[plotflight euro] failed:', logLine(err)));
  }

  // Fill the gem library a little every day, within Google's free monthly usage (GEM_SEED_MONTHLY, default 600).
  import('./gems/seedRun').then((m) => m.startGemSeed()).catch((err) => console.error('[gems] seed failed:', logLine(err)));

  // Community photos: the AI check publishes or rejects them; posts whose check failed are tried again.
  import('./community/autoReview').then((m) => m.startReviewSweep(prisma)).catch((err) => console.error('[community] sweep failed:', logLine(err)));

  // "Send me this trip" follow-ups (24 Dec): day 2 and day 5, only with consent; hourly, only with RESEND_API_KEY.
  import('./utils/tripFollowUps')
    .then((m) => m.startFollowUpSweep(prisma, sendEmail, process.env.FRONTEND_URL || 'https://roamgem.com'))
    .catch((err) => console.error('[follow-ups] start failed:', logLine(err)));

  // Before launch: fill the community feed with moments by the RoamGem team (COMMUNITY_SEED=true; safe to repeat).
  if (process.env.COMMUNITY_SEED === 'true') {
    import('./community/seed')
      .then((m) => m.seedTeamMoments(prisma))
      .then((r) => console.log(`[community] team moments added: ${r.created}`))
      .catch((err) => console.error('[community] seed failed:', logLine(err)));
  }

  // Start agent scheduler (only when Redis is available)
  if (process.env.REDIS_URL) {
    // Loaded lazily: importing the queues opens Redis connections.
    import('./queue/scheduler').then((m) => m.startScheduler());
  } else {
    console.log('[scheduler] REDIS_URL not set — skipping scheduler (set in Railway to enable)');
  }
});

// An update stops this server with SIGTERM (Railway waits RAILWAY_DEPLOYMENT_DRAINING_SECONDS before killing it).
// Stop taking new requests, let running requests and day-writing finish (at most 50 s), then exit.
process.once('SIGTERM', () => {
  console.log('[shutdown] finishing running requests and trips');
  server.close();
  const deadline = new Promise((r) => setTimeout(r, 50_000));
  void Promise.race([Promise.allSettled([...writingTrips]), deadline]).then(() => process.exit(0));
});

// Anything that escapes a request still reaches Jarne (through the Brain), at most once per kind every 10 minutes.
process.on('unhandledRejection', (err) => {
  console.error('[unhandled]', logLine(err));
  alertError(`Unhandled: ${logLine(err)}`);
});
