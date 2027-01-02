# RoadGem — Agent Context

Read VISION.md for the full product vision. This file covers the technical context agents need to work effectively.

---

## Project Structure

```
roadgem/
├── frontend/          # React 18 + TypeScript + Vite + Tailwind CSS
│   └── src/
│       ├── pages/         # Route-level pages
│       ├── components/    # Shared UI components
│       │   ├── display/   # Cards, images, maps
│       │   ├── forms/     # Search, inputs
│       │   ├── nav/       # Header, Footer
│       │   └── utility/   # Modal, Spinner, ErrorBoundary
│       ├── hooks/         # Data-fetching and state hooks
│       ├── lib/           # API client (apiClient.ts, api.ts)
│       ├── context/       # AuthContext (user, token, refreshUser)
│       ├── styles/        # index.css — Mercury design system
│       └── types/         # Shared TypeScript types
├── backend/           # Node.js + Express + TypeScript
│   └── src/
│       ├── routes/        # Express routers
│       ├── utils/         # claude.ts, places.ts, affiliates.ts, weather.ts, tavily.ts
│       ├── middleware/    # auth.ts (requireAuth, optionalAuth)
│       └── server.ts      # App entry point
├── VISION.md          # Product vision and roadmap
└── CLAUDE.md          # This file
```

---

## Running Locally

**Frontend** (port 5173):
```
cd frontend && npm run dev
```

**Backend** (port 5000):
```
cd backend && npm run dev
```
The backend `npm run dev` script now includes `--project tsconfig.json` — this is required for correct TypeScript resolution with Stripe.

**Important**: Backend must be started from the `backend/` directory so `dotenv` finds `.env`.

**Backend tests**: `cd backend && TEST_DATABASE_URL=postgresql://postgres@localhost:5433/roamgem_test npx vitest run`
(database tests are skipped without it). `vitest.setup-db.ts` first runs `prisma db push` against that database, so it
always has the current schema. Test fixtures for gems need real names: the gem filter drops names made only of generic
words ("Place 1", "Viewpoint").

---

## Backend API Routes

| Method | Path | Auth | Description |
|--------|------|------|-------------|
| POST | /api/auth/signup | — | Create account |
| POST | /api/auth/login | — | Login, returns JWT |
| GET | /api/auth/me | required | Get current user |
| POST | /api/trips/generate | optional | Generate + save trip |
| GET | /api/trips/:id | — | Get trip details |
| GET | /api/user/trips | required | Get user's saved trips |
| GET | /api/subscription/status | required | Get tier + expiry |
| POST | /api/subscription/upgrade | required | Upgrade to premium (direct, no Stripe) |
| POST | /api/subscription/downgrade | required | Downgrade to free |
| POST | /api/stripe/create-checkout-session | required | Start Stripe checkout (requires keys) |
| POST | /api/stripe/webhook | — | Stripe event handler |
| GET | /api/photos | — | Google Places photo URLs |
| GET | /api/accommodations | — | Nearby hotels/hostels/campsites |
| GET | /api/destinations/suggestions | — | Autocomplete |
| GET | /api/community/gem-ratings?placeIds=&tripId= | optional | Gem rating totals (from 3 ratings), own rating, canRate |
| PUT/DELETE | /api/community/gem-ratings/:placeId | required | Rate a gem of your own trip after its day (one per user+gem) / take it back |
| POST | /api/community/gem-ratings/:id/report | — | Report a rating note |
| GET | /api/community/gem-ratings/flagged | stats token | Gems with >=3 ratings and <=40% recommend (Brain) |
| POST | /api/community/gem-ratings/:id/hide | stats token | Take a note down |
| GET | /api/trips/:tripId/kids-book | optional | Activity book (Onderweg-boekje): open for this viewer?, price, pages |
| POST | /api/trips/:tripId/kids-book/preview | optional | Three marked preview pages (PNG data URLs) for { lang, names } |
| POST | /api/trips/:tripId/kids-book/pdf | optional | The PDF (Plus, or `planner.kidsBook` after paying); names never stored |
| POST | /api/stripe/kids-book | optional | Stripe checkout for the book, €3.99 (503 until Stripe keys are set) |
| GET | /api/kids-book/samples[/:key] | — | The ten sample books (PDF, ?lang=) |
| GET | /api/track/go/:partner?to=&trip=&i= | — | A booking/rental link on the trip page: counted as `AffiliateClick`, credited to RoamGem, 302 to the partner (bots and prefetches not counted; `i=1` = our own session) |
| GET | /api/road-costs/calculator?route=\|country=&km=&vehicle=&use=&back=1 | — | The trip cost calculator of /costs/calculator: a cost route or own km per country, from the price tables only (no paid call); the server page also works as a plain form |
| POST | /api/track/visit | — | Visit from a new source { first, touch } (no IP/id; bots ignored) |
| POST | /api/track/funnel | — | Funnel step from the browser { step: paywall_seen \| offer_open \| trip_view \| stay_10s \| stay_30s \| scroll_half \| ad_days_tap, product, signedIn, attribution } (no IP/id; bots ignored) |
| POST | /api/trips/:tripId/email | optional | "Email me this trip" { email, followUps?: true }: the link by mail; the address is kept only with followUps (consent) |
| GET | /api/trip-mail/status | — | { email, followUps }: the feature flag the trip page reads (RESEND_API_KEY; TRIP_FOLLOW_UPS=off) |
| GET/POST | /api/trip-mail/unsubscribe/:token | — | GET shows a button, POST (also one-click List-Unsubscribe) deletes the stored address |
| POST | /api/offer/popup | optional | Discount popup moment { arm: popup \| control }: funnel `offer_popup_seen`; popup arm gets { token, expiresAt } (24 h, signed); 409 for Plus |
| GET | /api/stats | stats token | Numbers for the Brain, incl. `channels` (per-source visits, sign-ups, trips, purchases; 7/30 days) |
| GET | /api/stats/payments | stats token | Paid Stripe checkouts of 90 days for the Brain's customer list (29 Dec): what, amount, own/test, and whether RoamGem stored it, granted it and sent the mail; no names or addresses |

**Attribution (17 Dec)**: `frontend/src/lib/attribution.ts` keeps the first and latest source in localStorage
(`roamgem_src`) and `apiClient` sends it as `x-rg-src`; signup, trip generation, trip claim and every Stripe checkout
store it (User/Trip `first*`/`last*` columns, Stripe metadata → `Purchase` rows). UTM links per channel:
`docs/roamgem-launch/utm-links.md`.

**Funnel (24 Dec, Jarne: "kan je ook checken of er mensen al dichtbij geweest zijn om iets aan te kopen")**: `FunnelEvent`
rows (`backend/src/utils/funnel.ts`): `paywall_seen` (the #trip-pass block half in view, `FunnelSeen`), `offer_open`
(pass consent ticked, /pricing for non-Plus, the activity-book button, /gift), both as a beacon from
`frontend/src/lib/funnel.ts` (once per page view); `checkout_start` in every Stripe route after the session is created;
`checkout_done` in the webhook's `recordPurchase`, only for a new Purchase. Stored: step, product (plus, trip_pass,
kids_book, gift), signedIn, first-touch source/medium/campaign, internal; never IP, email, user or trip id. Our own
checkouts carry Stripe metadata `rgInternal: '1'` (`withOwnMark`). `/api/stats` `funnel` { since, last7d, last30d
(steps, byProduct, byChannel paid|organic, bySource), ownTraffic }. Nothing was measured before 24 Dec.

**Engagement steps (25 Dec; ~150 ad visits a day land on `/trips/<id>?from_ad=`, 3 planned a trip, 0 bought, and ~75
more ad visits after the Trip pass bar went live moved nothing: paywall_seen 45, offer_open 11, checkout_start 0. We could
not tell whether visitors leave within seconds or read and decide against it)**: four more browser steps in the same
funnel, product `trip_pass`, trip pages only, once per page view each (`trackEngagement(tripId)` in
`frontend/src/lib/funnel.ts`, started by `TripResultsPage` once the trip is on the page; the trip id is only the dedup
key and is never sent): `trip_view` (the denominator, counted by the same bot/internal rules as every other step, so the
ratios are honest; it is NOT a `Visit`), `stay_10s` and `stay_30s` (seconds with `document.visibilityState` "visible"; a
hidden tab does not count), `scroll_half` (after a real scroll the bottom of the screen passed half of the page's
height). Backend: `ENGAGEMENT_STEPS` in `backend/src/utils/funnel.ts`, part of `FUNNEL_STEPS` and `BROWSER_STEPS`; the
beacon route refuses them for any product but `trip_pass`. `/api/stats` `funnel` carries the four keys in every step
count (`steps`, `byProduct.*`, `byChannel.paid|organic`, `bySource.*`, `byArm.*`, `ownTraffic`), 0 when nothing came.
`FunnelEvent.step` is a plain string column: no migration. Nothing visible changes. Nothing was measured before the
deploy of 25 Dec, and `funnel.since` is the first funnel row of all (24 Dec), not the start of these steps.

**Ads land on the trip (24 Dec, marketing points 1+2, Jarne: "doe alles maar ja"; Meta ads 6.4% CTR but ~1% of 224
visits became a trip)**: each ad links to its video's ready trip, `/trips/<id>?from_ad=<slug>` (ai-workflow
`adLandingUrl`; `/go/<slug>` is the short alias, `frontend/src/lib/adTrip.ts` `AD_TRIPS`, utm kept). `?from_ad` shows
`AdTripBanner` on top ("This is the trip from the video", main button "Plan your own version" = the planner with the same
route via `ownVersionLink`/`planFromQuery`, link to `#keep-trip`); paywall, gems and funnel events are unchanged. "Send me
this trip" (`KeepTrip`): an unticked consent box for 2 follow-ups; only then a `TripFollowUp` row (email, tripId,
consentAt, source, sent; id = random unsubscribe key; never for internal traffic), hourly sweep
(`backend/src/utils/tripFollowUps.ts`): day 2 "still saved", day 5 "3 gems on your route" (only gems a free viewer sees),
row deleted after the 2nd mail, after 9 days or on unsubscribe. Funnel step `trip_emailed` (server, product trip_pass).
Nothing shows or runs without `RESEND_API_KEY`.

**First screen of an ad's trip (26 Dec; of 265 paid visitors on `/trips/<id>?from_ad=` 22 stayed 10 s, 2 stayed 30 s, 1
scrolled halfway; on a slow phone the page was blank for 2-3 s, then a text card and an empty map)**: for the 8 known ads
the server's own HTML holds the first screen: a photo of the video's place, "Zurich to Grindelwald, 3 days", the trip's
own cost, km and number of gems, the button "See the 3 days" (scrolls to the day tabs, no history entry) and two links,
"Plan your own version" and "Email it to me". `backend/src/seo/adLanding.ts` (scenes, markup, loader) and
`frontend/src/components/trip/AdHero.tsx` draw the same markup: change both together (`adHero.test.tsx` compares them in 6
languages). Order: photo and inline CSS first, then a small inline loader starts the app's CSS and JS once the photo is
there (1.2 s at most); without JavaScript the page shows the photo, numbers and days as text. The inline CSS and the list
of files come from `ad-landing.json`, written by the frontend's build (`frontend/adLanding.plugin.ts`,
`FIRST_SCREEN_CLASSES`); without that file, or for an unknown slug, the page works as before (`AdTripBanner`).
- **Trip in the page**: every `/trips/:id` page carries `<script id="trip-data">`, exactly what `GET /api/trips/:id` gives
  an anonymous viewer (`readTrip(id)`; locked gems stay a number). Signed-in viewers and planners still ask the API.
- **Lighter for everyone**: only English is in the main bundle, the other languages load on their own (`languageReady`);
  the map's code loads when the map is near or the page is quiet (`MapWhenNear`); on a first visit the service worker
  waits until 10 s after load. The worker never answers a `from_ad` address.
- **`/go/<slug>`** is a 302 by the server for the known ads, every parameter kept.
- **Cookie banner** on ad landings: with the first scroll or 5 s after opening, whichever is first; until the choice no
  pixel loads, texts and the two equal buttons are unchanged, other pages ask at once.
- **Measuring**: new funnel step `ad_days_tap` (the main button, also when tapped before the app had started; trip_pass
  only). A scroll by our own button never counts as `scroll_half`; the visitor's own scroll after it does. `trip_view` and
  the stay clocks keep their meaning but start 2-3 s earlier on a slow phone (the app is ready sooner), so visitors who
  used to leave before `trip_view` are now counted: numbers before and after this deploy are NOT comparable one to one.
- **A new ad**: photo from the video's own opening shot with `frontend/scripts/ad-photos.py` (files at most 120 KB in
  `frontend/public/ads`; Pexels or Mixkit clips, no text in the picture, never upscaled), then the slug in `AD_TRIPS` and
  `AD_PLACES` (`frontend/src/lib/adTrip.ts`) and in `AD_SCENES` (`adLanding.ts`); a test fails while one is missing.

**An ad's first screen plans again (28 Dec; all 3 trips from ads date from before 24 Dec 14:10, mostly while the ads opened the
planner; of the ~750 clicks after they opened the ready trip 0 planned one, and `ad_days_tap` stayed 0)**: `AdHero` / `adHeroHtml`
now carry a form `#ad-plan`: "Starting from" (the trip's start, editable) and the main button "Plan my trip to <place>", which opens
/plan with the ad's end, days and vehicle and starts planning at once (`autoStart`); before the app has started the plain form opens
the planner filled in, with utm_* kept. Since the evening of 28 Dec the form also carries the shown trip's stay types, km a
day and start date (`stay`, `km`, `start`; a past date is dropped): before that a tap on the June hotel trip planned one in
January at campsites. "See the 3 days" is a link (still `ad_days_tap`). New funnel step `ad_plan_tap` (trip_pass
only). `PassBar` waits while that form is in view.

**Four barriers before paying (31 Dec; ~536 trip views a week, 0 payments)**: (1) `#trip-pass` shows one tile per locked
gem (`LockedGems.tsx`); the API sends only `lockedTeasers` { category, day, rating } (`gems.ts`), never a name, place id,
position or photo. (2) An ad's form and /plan carry the shown trip's stops and nights (`via`, `nights`; `viaStops.ts`), and
the planner keeps them; the visitor can leave them out. (3) `dayProblems` also refuses stops against the drive's direction
and what a place forbids (`placeRules.ts`: Krka, Plitvice, Grosse Scheidegg; a new rule needs two sources); the stored ad
trips are corrected once at start-up (`adTripTexts.ts`). (4) The toll card names the Trip pass first, Plus second. A pass
bought on someone else's trip is for the buyer's own copy, so they can switch the route.

**Source kept in the page (27 Dec)**: some browsers empty their storage while a trip page is open; `trip_view` then carried
its source and `stay_10s` none (12 of 48 in 7 days fell under "unknown"/organic). `attribution.ts` now also keeps the
sources in memory (`thisPage`). For numbers before 27 Dec 09:30 UTC count `unknown` stay/scroll steps with the ads.

**Discount popup (24 Dec, Jarne: "een pop-up dat als ze een tijdje, zoveel minuten op mijn website zitten, ze voor
vandaag een ganse maand zoveel % korting krijgen"; approved as 50% off the FIRST month of Plus, €4.50 instead of €9,
honest and measured)**: `frontend/src/components/trip/OfferPopup.tsx` + `frontend/src/lib/offer.ts`: after 2 minutes of
visible time on a trip page whose paywall was seen (`FunnelSeen onSeen`), a visitor (not Plus, not internal) gets a
random A/B arm kept in localStorage (`roamgem_offer`): popup (ONE modal, never again) or control (nothing). Both call
`POST /api/offer/popup` (funnel step `offer_popup_seen` with `arm`); only popup gets a token from
`backend/src/utils/offer.ts` (HMAC with JWT_SECRET: offer id, expiry = shown + 24 h, random nonce; nothing personal). A
real 24-hour countdown; after it the offer is gone (no fake urgency, UCPD); €9 struck next to €4.50 (Omnibus), "then €9
a month". Signed out: signup → `/pricing?plan=monthly&offer=popup50`, which shows the kept offer. `create-checkout-session`
applies Stripe coupon `rg_plus_first50` (50%, duration once; found or created at checkout, refused if that id is not 50%
once) ONLY with a valid unexpired token, monthly plan, no earlier `stripeSubscriptionId` (410 `offer_ended`, 409
`monthly_only`/`first_month_only`), metadata `offer: popup50`. The arm rides along as `x-rg-arm` (apiClient) / beacon
`arm`, on every funnel row from then on (`FunnelEvent.arm`), Stripe metadata `offerArm` (all checkouts) → checkout_done.
`/api/stats` `funnel.last7d|last30d.byArm.{popup,control}` per step.

**Trip pass in reach (25 Dec, Jarne: "Oké, is goed. Doe die veranderingen"; in 7 days ~890 visits, 45 saw #trip-pass, 11
opened an offer, 0 reached Stripe)**: (1) `frontend/src/components/trip/PassBar.tsx`: a sticky bar on the trip page
("11 more gems on this route" + "Trip pass · €4.99", the real `lockedGems` and price) for a viewer without Plus or a
pass, with gems on and > 0 locked, not while a payment is on its way; a tap scrolls to #trip-pass (never a checkout)
and counts `offer_open` trip_pass (same key as the consent tick, so once per page view); hidden while the block is in
view, while the cookie banner is open (`CONSENT_EVENT`/`CONSENT_OPEN_EVENT`) and under every dialog (z 45); phones:
bottom centre, from 1024px under the right column (the map's attribution stays free); the footer keeps room
(`.has-pass-bar`), the feedback button moves up (`.pass-bar-on`). It is NOT `paywall_seen`. (2) Buy buttons always
active, consent after the click: `frontend/src/components/checkout/ConsentStep.tsx` (dialog, focus kept inside, Esc)
shows the same `checkout.consent` sentence with the same unticked box and Terms link; "Continue to payment" is off
until the tick, and `buyPass` / `startPlus` refuse without it (tests prove no checkout request without the tick). Used
by the trip page's Trip pass and /pricing's "Start Plus" (back from signup the step opens by itself, unticked); the
discount popup and the activity book keep their own inline box. The discount popup waits while the step is open.
(3) Cookie banner on phones: one short line naming both pixels (`consent.short`) + "More" (the full text) + Privacy,
the same two equal buttons; desktop unchanged.

**Booking clicks of real visitors only (25 Dec, Jarne on the Brain tile "Boekingskliks 101": "Of wat betekent dat?"; every
click was stored with no bot or own-traffic rule while ~11 visitors planned a trip that week)**: `storeClick` in
`backend/src/routes/track.ts` (GET `/go/:partner` and the POST `/click` beacon): a crawler, headless browser or link
prefetch is sent on but not stored; a click with our marker (`i=1` in the link, added by `goLink` when
`?rg_internal=1` was set, since a page change carries no header; `internal: true` in the beacon), from a script, or by a
team/test account (`kindOf`) is stored with `internal: true`; every row stored since carries `checked: true`. A trip our
scripts planned (`Trip.internal`) does NOT make a click ours: ads land real visitors on exactly those trips. `/api/stats`
`affiliateClicks` (`backend/src/routes/clickStats.ts`): `last7d`/`byPartner` = checked clicks of real visitors only;
`since` (first checked click); `unclassified7d`/`unclassifiedByPartner`/`unclassifiedOnOwnTrips7d` = older rows of unknown
origin (never customers); `own7d`, also `ownTraffic.clicks7d`.

**Own traffic (22 Dec)**: trips and visits from our own scripts are kept but marked `internal` (Trip/Visit) and left
out of `/api/stats` (trips, channels, campaigns; shown apart as `ownTraffic`). Internal = header `x-rg-internal: 1`
(the site sends it, and `internal: true` in the visit beacon, after a page was opened once with `?rg_internal=1`;
`?rg_internal=0` clears it, `frontend/src/lib/internal.ts`) or a user agent that is no person's browser
(HeadlessChrome, Playwright, curl, Python, Node, ...: `backend/src/utils/internalTraffic.ts`). Headless visits are still
dropped as bots. Own trips send no Lead to Meta. Every script that uses the live site opens it with `?rg_internal=1`.

---

## Environment Variables (backend/.env)

```
PORT=5000
FRONTEND_URL=http://localhost:5173
CLAUDE_API_KEY=...           # Anthropic API key
CLAUDE_MODEL=claude-sonnet-4-6
GOOGLE_MAPS_API_KEY=...      # Google Places + Maps JS API
OPENWEATHER_API_KEY=...      # OpenWeatherMap
TAVILY_API_KEY=...           # Tavily web search (hidden gems)
DATABASE_URL="file:./dev.db"
JWT_SECRET=...
STRIPE_SECRET_KEY=sk_test_YOUR_KEY_HERE       # Add when Stripe verified
STRIPE_WEBHOOK_SECRET=whsec_YOUR_KEY_HERE     # Add when Stripe verified
STRIPE_PRICE_ID=price_YOUR_ID_HERE            # Add when Stripe verified
BOOKING_AFFILIATE_ID=        # Add when registered
AIRBNB_AFFILIATE_ID=         # Add when registered
```

---

## Design System (Mercury)

All styles are in `frontend/src/styles/index.css`.

**Colors**:
- `mercury-blue`: #af50ff (primary accent, CTAs, icons)
- `deep-space`: #090909 (hero backgrounds)
- `midnight-slate`: #0c0c10 (page background)
- `starlight`: #f7f9fa (primary text)
- `silver`: #828384 (secondary text)
- `graphite`: #454545 (borders, surfaces)
- `plum`: #7f56d9 (secondary accent)

**Key CSS classes**:
- `.btn-primary` — filled purple button
- `.btn-header` — ghost button
- `.card` — standard content card
- `.glass-panel` — glassmorphic panel
- `.section` — max-width container with padding
- `.text-gradient-accent` — starlight→mercury-blue gradient text
- `.text-serif-accent` — italic accent text

**Typography**:
- `font-display` — headings
- `font-body` — body text
- `font-mono` — labels, badges, monospace

---

## Subscription Model

- **Free**: 1 saved trip, no hidden gems
- **Premium**: €9/month, unlimited trips, hidden gems, PDF export, 5+ stops
- Tier stored on `User.subscriptionTier` ("free" | "premium")
- Stripe integration ready — awaiting company verification
- Direct upgrade fallback at `POST /api/subscription/upgrade` for dev/testing

---

## Affiliate Revenue Streams

Currently integrated:
- **Booking.com** — hotel search links (set `BOOKING_AFFILIATE_ID` in .env)
- **Airbnb** — home rental links (set `AIRBNB_AFFILIATE_ID` in .env)
- **Viator** — activity booking links (injected per activity in trip results)

Planned:
- **GetYourGuide** — tours and experiences
- **TheFork** — restaurant reservations
- **Auto Europe / Rentalcars.com** — car rental
- **TravelInsurance.com** — travel insurance

---

## Key Conventions

- **Never cache empty results** — photo and nearby-place caches only store successful responses
- **Always use `VITE_BACKEND_URL`** (not `baseURL`) for constructing image URLs in frontend — baseURL already contains `/api`, photo paths start with `/api/...`, combining them creates double `/api/api/`
- **Claude prompt location constraint** — every itinerary prompt explicitly states activities must be in the destination city, not mixed from other locations
- **Gem truth (18 Dec)** — `backend/src/utils/gemTruth.ts` + `gemFilter.ts`: a restaurant/café/bar/hotel/shop is no road gem unless it is first a sight; nor (19 Dec, "Řehenický Dvorek" glamping garden as "nature") a stay, spa/sauna, farmstead, venue for hire or (23 Dec, a "Dog Kennels & Cattery" as nature near Dublin) animal boarding or care, by its Google types (campground, rv_park, cottage, spa, sauna, event_venue, farm, ...) or name words in many languages (glamping, penzion, Ferienwohnung, dvorek, statek, Erlebnishof, agriturismo, retreat, ...; `stayRatherThanSight`), unless it is a sight (castle, museum, national park; a French "Hôtel de ..." mansion is no hotel); a gem's category comes only from its own Google types (plain `tourist_attraction` is "viewpoint" only when its name says view); a gem must lie in a country the trip passes through (legs + stops, `countryAt`, address, and no name about another country); hidden places (outside 1.5 km of a stop centre, under the area's review ceiling of 1,000-2,500, not an old town or named after the stop town) rank before famous sights, which only fill up. Commons photos: the town's name never counts as a match, handprints/portraits/posters are refused, file categories (same API call) count.
- **Cost pages (31 Dec)**: a new route goes in `backend/src/seo/costRoutes.ts` (names in `PLACES`); a stretch with a known toll gets `toll` instead of the average per km; what a driver must know is `facts` (texts `cp.fact.*` in 6 languages, two sources each, `checked` = the day read). AT and CH vignettes carry their year in the label: change price, year and the three label places together (`tables.ts`, `VIGNETTE_LABELS`, `vignette.*`). After changing texts run `node scripts/sync-ssr-text.js` in backend. `CalculatorPage.tsx` and `calculatorPage` in `ssrBody.ts` show the same page.
- **Premium gates** — hidden gems are blurred/locked for free users in `TripResultsPage.tsx`
- **Backend CWD matters** — start backend from `roadgem/backend/` directory for dotenv to load `.env`

---

## Known Pending Items

Updated 22 Dec (checked against the code):
- Done: Stripe keys live since 27 Nov; deployed on Railway; PostgreSQL in production; 6 languages (EN, NL, FR, DE, ES, IT).
- Airbnb: its affiliate programme is closed. Dropped as an earning partner; `airbnb` in `backend/src/utils/partners.ts`
  stays a plain (unpaid) link.
- [ ] Booking.com through CJ: links go through Stay22 until `BOOKING_DEEPLINK` (CJ) or `BOOKING_AFFILIATE_ID` is set in
  Railway (`backend/src/utils/partners.ts`).
- [ ] GetYourGuide: integrated in code (trip page "things to do" link, `partner_id`), earns only once
  `GETYOURGUIDE_AFFILIATE_ID` is set in Railway (not verifiable from the repo).
- [ ] TheFork: `buildTheForkUrl` exists in `backend/src/utils/affiliates.ts` but nothing links to it yet.
- [ ] Legal pages: operator "Mignon" (Jarne, 22 Dec), Prague, Czech Republic, hello@roamgem.com; the street address of a virtual office in Prague and the IČO (after the živnost) still to add in `frontend/src/pages/legal/LegalLayout.tsx` and the `legal.address` translations.
- [ ] Mobile app (React Native): not started (the site installs as a PWA).
- SEO content runs as the ready-made road trips (/road-trips) and drive-cost pages (/costs).

- **Daily distance (live check 22 Dec)**: the planner prompt's cap (1.2x the daily km) is checked on the routed road
  in `backend/src/utils/dayDistance.ts` (`rebalanceTrip`): a too-long day moves its night along the road (a plan stop
  near the right kilometre, or a town on the road), otherwise it is flagged in `planner.longDays`. A stop's `reason`
  is never kept (it carried the model's scratch notes).

- **Day texts follow the road (25 Dec, found on real trips)**: `backend/src/utils/dayRoute.ts` gives every driving day its
  routed km, hours and road numbers (`legs[].roads`, from Google's steps, `roadNumbers.ts`) and every day what the other
  days already do; days ending in the same town are written one after the other (`stayChains`). `dayProblems` checks the
  answer (a road number not driven, a place in `places` > 10 km from the road, a repeated morning/afternoon, a distance
  >= 40 km that is not the day's) and `fillDays` asks once more with the reasons, keeping the better version; a wrong
  distance still left is cut. `tidyPlan` drops highlights/tips over a mountain pass the route does not take or with wrong
  kilometres. A ferry = Google's `FERRY` maneuver or "Take the … ferry", never a street name. Romania's rovinieta is
  named as not included (`TABLES.vignetteNotIncluded`) until its price is read from the official shop.

- **Day texts, two more guards (2 Jan, found on a planned Lofoten trip)**: an answer that is not valid JSON is asked once more in
  `fillDays` (any other error, such as no credit, is not); a driving day that names a ferry while Google's route has none
  (`DayRoad.ferries`) is written again. "Fahre nach Split" is no ferry: the umlaut counts.

- **Pricing knows the trip (31 Dec)**: whoever comes to /pricing from a trip gets "Get the pass for Zagreb to Split" →
  `/trips/<id>#trip-pass` instead of "Plan a trip, then get its pass" (`lib/lastTrip.ts`, in the page's memory only).

- **Planner truth (31 Dec, found on real trips)**: `utils/borders.ts`: a day text, highlight or tip never sends the
  traveller through a country the routed road does not pass (countries from the road line, no API call; asked again once,
  then cut). `costs/tollKm.ts`: toll = the km where the road differs from the toll-free road (already fetched), minus
  ordinary roads, x `TABLES.tollPerTollKm`; without the toll-free road the old average per km stays. `utils/gemName.ts`
  cuts marketing tails from gem names; a playground is no gem. Stored trips keep what they had. Not solved: gems on
  islands that need a ferry.

- **Real customers only (Jarne, 23 Dec, on the Brain's RoamGem tiles: "deze cijfers kloppen toch niet?")**: a number shown as users, trips or Plus never counts team, test or our own traffic. `/api/stats` `users.total` and `plus` include team/test accounts (split in `people.counts`), and `trips` still holds trips without a source (`channels.*.unknown`: rows from before attribution/the internal marking); the Brain's `src/dashboard/js/roamgemReal.js` derives the real numbers. `gems.seedSearches` is all seed searches so far, `seedBudget` is per month.
- **Planner health (Jarne, 24 Dec, after the Anthropic credit ran out at ~23:00 UTC 23 Dec and planning failed ~13 hours while paid ads ran: "dit mag echt niet nog eens gebeuren… er zijn redelijk wat bezoekers bijgekomen die gewoon geen trip konden plannen; zo kunnen we ook niks meten")**: every trip generation leaves one `PlannerEvent` row (ok/failed, reason class, paid-ads visitor from `x-rg-src` utm_medium, internal; no personal data; pruned after 30 days) and every `utils/claude.ts` call goes through `create()`, which adds tokens and an estimated cost to `ClaudeUsageDay` or records the failure class (`classifyPlannerError`: a 400 "credit balance is too low", 402 or billing_error is `credit_exhausted`; `backend/src/utils/plannerHealth.ts`). `/api/stats` `planner` { lastOkAt, lastFailAt, failReason, failed24h, failedPaid24h, failedCredit30m, creditExhausted, creditExhaustedSince, usage } feeds the Brain, which alerts Jarne once, pauses the ads and resumes them only after recovery (ai-workflow `src/lib/plannerWatch.ts`). The agents' own Anthropic calls are not counted in `usage`. The real fix is Anthropic auto-reload (console.anthropic.com/settings/billing).
- **Google costs (2 Jan, after a first Google Cloud bill of €41.47 for December that Jarne only saw at the bank)**: the
  free use is per key, so only the live service fills the gem library (`GEM_SEED_MONTHLY=0` on the preview). Every
  billed Google call is counted per day (`GoogleUsageDay`, `backend/src/utils/googleUsage.ts`, list prices in there);
  `/api/stats` `google` { month, since, costUsd, kinds } and the Brain warns early. Not counted: map loads in the browser.
- **RoamGem videos (Jarne, 21 Dec)**: show and explain concretely (how, not only that), put the real app/page on screen, make it feel interesting; a new video format is a pilot for Jarne first, daily only after his yes.
- **Ad videos first (Jarne, 22 Dec, after pressing Start: "je moet mij wel eerst de video's tonen die je gaat uploaden")**: before a paid campaign starts or gets new ads, Jarne gets the exact videos that will run (the files themselves in the chat, with the ad text), and the campaign stays paused until he says yes to them.
- **Daily format = story style (Jarne, 22 Dec:** "je mocht voor roadgem overschakelen naar de nieuwe verhaallijn"): the nightly RoamGem videos are first-person story reels made with productions/roamgem_reels/storykit.py (real footage of the place, the app ~8-10 s, A with voice for YouTube, B with captions for Instagram/Facebook), replacing mix v4.
- **RoamGem video format (Jarne, 21 Dec)**: a mix of the three approved pilot concepts (app plans my trip / how to skip the tolls / famous place → nearby gem); A with voice for YouTube, B without voice for Instagram/Facebook; paid ads only after Jarne's approval.
- **RoamGem kids series** (Jarne, 23 Dec, on the first pilot "Bumble & the Gem Team": "het moet er echt uitzien als een korte tv-serie op YouTube; professioneel; kinderlijk, cartoonachtig, maar dit was iets te slecht"; "in het begin een leuk deuntje of een kleine intro-song die aanstekelijk is, maar daarna geen muziek meer, dan is het gewoon de aflevering en wordt er gesproken; wat special effects mogen"; "met AI zou het veel professioneler gemaakt kunnen worden"): an ORIGINAL series in the genre of Little Einsteins (a team of 4 on a mission per episode, the child helps; never a copy of that show), every episode one real RoamGem trip with a task at each gem, aged 4-8, episodes 10-15 min later; TV-quality animation (AI-made where it looks better than our own drawing code), a short catchy intro song at the start only, then dialogue with sound effects and no music bed; RoamGem only for the parents (description, end card); a new look goes to Jarne as a short pilot first. Cost (Jarne, 23 Dec, on pilot v2 at ~$9-13 per 12-min episode: "ik ben niet bereid om zoveel geld te geven per video; dat is gek"): AI spend per episode stays around $1 at most: a reusable asset library made once (characters in poses and expressions, the van, recurring scenes like intro, driving, cheer, goodbye) and per episode only new location backgrounds as stills; animation is done locally, no per-episode AI video shots. Parked (Jarne, 23 Dec: "als het zoveel kost, ben ik niet overtuigd dat dit gaat opleveren"): no further work or AI spend on the series unless Jarne brings it back; the pilots and code stay in productions/roamgem_kids/.
- **Visible changes (Jarne, 22 Dec)**: big visible RoamGem changes no longer need his screenshot approval, on one condition: executed "perfect, tot in de puntjes" and everything keeps working (all tests green, before/after screenshots checked by Claude, live check right after deploy, immediate rollback on any break). Paid ads only after RoamGem is really live and optimised for them, within a budget Jarne sets.
- **Ads on again with only the new video (Jarne, 29 Dec: "Ja, zet de reclame dingen weer aan met de nieuwe video")**: ad `story-split-sorted` lands on the Zagreb to Split trip (same trip and photo as `story-split`); €8 a day, €168 in total, unchanged. This ends the pause of 28 Dec below.
- RoamGem ads and videos show every reason to use it (Jarne, 28 Dec, on the toll ad pilot: "dat is niet het enige; er zijn nog andere pluspunten voor RoamGem; die moeten ook aangehaald worden, niet alleen de tolls"): the whole trip planned day by day, hidden gems near the route, the cost per day, places to sleep, help on the road; tolls are one detail among them, never the only story of a set of ads.
- **Ads on pause until better (Jarne, 28 Dec: "laat ze nog even op pauze, want ik denk dat er een paar aanpassingen moeten gebeuren om het beter te maken")**: the paid campaign stays paused until the improved version (video, audience, landing page) is ready and Jarne says yes.
- **Visitor to euro (Jarne, 29 Dec: "Ik wil geen nieuwe features. Ik wil dat de bestaande agents, bots, SEO en kanalen op één doel aansluiten: bezoeker naar euro")**: only the RoamGem YouTube channel links to roamgem.com (utm per video); What If, The Sticks and Black Box never do. YouTube and SEO share topics: a route that scores on YouTube gets a cost page (first: Zagreb to Split, `/costs/zagreb-to-split`, 29 Dec), a cost page people search for gets a Short; the open ones stand on the Brain's Verbeterlijst as `topic:…`.
- **RoamGem Shorts must improve (Jarne, 29 Dec: "1000 views, dat het hoogste is, niet goed genoeg"; "geef mij de goede punten en niet alleen naar de tools kijken, maar gewoon alles"; "zoveel mogelijk tractie naar onze website te trekken")**: every Short shows at least two reasons to use RoamGem, at most one in four is about tolls or costs, the first line is a famous name plus a concrete surprise (that is what worked: Zagreb to Split 1,066 views, Hallstatt 630), and it gives viewers a reason to visit the site; uploads stay consistent.
- **A message for every customer (Jarne, 29 Dec: "vanaf het moment dat ik een abonnee heb op roadgem … moet ik een soort van melding krijgen op het agency brain … zeker bij de eerste, zodat ik kan nakijken of dat alles correct verloopt")**: after a paid checkout the webhook tells the Brain (`tellBrain` kind `payment`), which reads `/api/stats/payments` and shows and checks every step (stored, access, mail: `Purchase.mailedAt`). A subscription without `metadata.userId` (PlotFlight's plan in the same Stripe account) is never booked as RoamGem Plus.
- RoamGem videos = Tom and Nina, "31 tabs vs 1 plan" (Jarne, 29 Dec, on the proof "Tom has 31 tabs open for Lake Bled. Nina has one.": "vind ik eigenlijk echt wel iets goed. In deze aard moeten we blijven verder maken. En gewoon altijd onze positieve kanten tonen"; "zorg er ook altijd in dat in de bio van de short de link naar roadgem staat"): this replaces the story style and every earlier daily format; the 13 waiting old videos left the queue the same evening (kept in productions/roamgem_reels/geschrapt_29dec.json). Every episode shows at least two real benefits from a really planned trip; every description starts with "Plan yours free: roamgem.com/plan" and the link to the trip in the video. Code productions/roamgem_reels/tabs/, method TOM_EN_NINA.md. New ad videos still go to Jarne first.
- **No paid ads for now (Jarne, 1 Jan: "Oké, nee, houd voor nu dan nog uit. Maar ja, dan moeten we wel andere manieren vinden om zoveel mogelijk klanten te lokken")**: the new Meta campaign stays off until ordinary visitors reach checkout and Jarne says yes again; growth comes from free ways first (Google, YouTube, camper rental firms and campsites).
