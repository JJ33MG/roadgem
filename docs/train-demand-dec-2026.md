# Train trips: search demand and the answer gap (22 Dec 2026)

Jarne asked (22 Dec) how hard a "train" trip mode would be. Before building anything, this is the cheap test he
approved: (1) measure the search demand for train trips in Europe, (2) put 3-5 English test pages on roamgem.com and see
whether Google picks them up. No train mode is built in the planner.

## How this was measured, and what could not be

This session's network allowed only en.wikipedia.org directly. Google and Bing autocomplete, the Wikimedia pageviews
API, Reddit, Stack Exchange, interrail.eu, seat61.com, the operators' sites and db.transport.rest were all refused by the
sandbox proxy (HTTP 403 / no DNS), and Firecrawl had no credits left. So:

- **Wikipedia page views (last 30 days)** were read from each article's "Page information" page on en.wikipedia.org (read directly).
- **Search volume, community size, timetables and prices** come from web search results (WebSearch), which quote the
  named pages. Each number below names the page it came from; none was read on the page itself. This is why the test
  pages say "about" and send readers to the operator before booking.
- **Autocomplete ranks and Stack Exchange/Reddit question counts: not collected** (hosts blocked). They should be pulled
  by the Brain's demand-gap sources (`runDemandResearch`, which already reads Google/Bing autocomplete, Stack Exchange and
  Reddit) with queries like "interrail route", "<city> to <city> by train", "night train <x>".

## Demand evidence

| Signal | Number | Source |
|---|---|---|
| Google searches for "interrail" | ~122,200 a month (Semrush, Nov 2025; 133,100 in Apr 2025) | Semrush site overviews of interrail.eu / interrail.com, via web search |
| "interrail" in Spain alone | ~54,000 a month | Ahrefs, interrail.eu overview, via web search |
| "interrail planner" | ~9,900 a month, +5,100% growth | Exploding Topics, via web search (date of the growth figure not visible) |
| Interrail passes sold | 746,000+ in 2024; with Eurail 1.2 million+ in 2023 (+25% on 2022) | Interrail "rail recap 2024", via web search |
| Facebook group "Interrail & Eurail Travelers" | 120,000+ members | Euronews (Mar 2024), via web search |
| Wikipedia views, last 30 days (read 22 Dec 2026) | Nightjet 2,461 · European Sleeper 1,886 · Interrail 1,368 · Eurail 347 · EuroNight 895 · Night Train 425 · Rome2rio 130 · Trainline 2,696 · Caledonian Sleeper 6,561 · Bernina Express 4,648 · Glacier Express 2,377 · High-speed rail in Europe 6,656 · Rail transport in Europe 1,671 · Deutschlandticket 1,486 | en.wikipedia.org `action=info` |
| For scale, road-trip articles | Road trip 2,571 · Campervan 2,680 · Recreational vehicle 10,009 | same |
| Most-searched rail destinations (Rail Europe, Oct 2025–Oct 2026) | Paris, London, Florence, **Rome**, Milan, **Vienna**, Venice, **Barcelona**, Zurich, Madrid | Rail Europe "Track Record" report, via web search |

Reading: interest in rail trips across Europe is real and growing (pass sales up, "interrail planner" growing fast), and
the Nightjet article (2,461 views in 30 days) is read about as often as "Road trip" (2,571) or "Campervan" (2,680). But head terms ("interrail", "Eurostar", "Trainline") are brand searches owned by the
operators. The open space is the long tail: "<city> to <city> by train", "night train to <city>", "is the Interrail pass
worth it for <trip>".

## What answers exist today, and what they lack

| Tool | What it gives | What it lacks |
|---|---|---|
| Interrail/Eurail Rail Planner app | Timetables, reservations, a day-by-day "My Trip" log and map | No beds, no sights, no total budget (App Store listing and Interrail pages, via web search; reviewers call "Trips" confusing) |
| Rome2rio | Every mode per leg, rough times and price ranges | No multi-day plan, no nights, often stale (its Amsterdam–Rome data was ~1,300 days old) |
| Seat61 | Excellent hand-written guides per route | One route at a time; no personalised nights, sights or total cost |
| Trainline / Omio / Rail Europe / SNCF Connect | Tickets and times | Sell one ticket at a time; no plan around it |
| Polarsteps, "Interrail Planner Premium" | Itinerary + places + budget | Not built around trains, passes or night trains |
| Dedicated night-train sites (nachtzug.net, sleepertrain.org, alpsbyrail.com, night-trains.eu) | One page per night-train route | Times disagree between them (Nightjet Amsterdam–Vienna: 18:01, 18:59 or 19:00 departures for the same week) |

The gap is the same one RoamGem fills for cars: **a whole trip with the trains, a bed for every night, the sights near
the station and the total cost, in one plan**. Nobody combines them; travellers stitch 3-4 tools together. The
timetable sources also contradict each other right after the December timetable change, which a planner would have to
handle with live data (DB/ÖBB APIs), the expensive part of a real train mode.

## Verdict

- **Demand: medium-large and growing**, but mostly branded at the head; the realistic SEO opportunity is long-tail route
  and night-train queries, thousands rather than hundreds of thousands of searches a month for RoamGem's markets.
- **Answer gap: clear** for "a whole trip by train with nights, sights and cost"; small for "times and tickets" (well
  served by operators, Seat61 and the night-train sites).
- **Build a train mode? Not yet.** Live timetables and fares are the costly part and the free sources disagree. Let the
  test pages show whether Google ranks RoamGem for these queries and whether readers press "I would plan train trips".

### Best page topics (demand × gap), built as the test pages

1. **Amsterdam to Rome by train** (`/trains/amsterdam-to-rome`): Rome is a top-4 rail destination; no direct train, two
   night trains with a day in Munich is a real multi-night plan nobody lays out with sights and cost.
2. **Amsterdam to Vienna by train** (`/trains/amsterdam-to-vienna`): Vienna top-6; Nightjet is the most-read night-train
   article; night vs day vs pass is the classic question.
3. **Brussels to Barcelona by train** (`/trains/brussels-to-barcelona`): Barcelona top-8; one long day with a station
   change in Paris; overnight stops on the TGV line. RoamGem already has the drive-cost page for the same route.
4. **Amsterdam to Prague by train** (`/trains/amsterdam-to-prague`): European Sleeper (1,886 Wikipedia views a month)
   vs a day via Berlin, with the Hanover–Berlin works of Oct 2026–Dec 2027. Drive-cost page exists too.
5. (Not built) **"Is an Interrail pass worth it"**: high demand but heavily answered; each test page answers it for its
   own trip instead.

## What to measure (2-4 weeks after going live)

- Google Search Console: impressions, clicks and average position for `/trains/*` (queries containing "by train",
  "night train", "interrail").
- Bing Webmaster (IndexNow sends the new sitemap addresses on deploy).
- Feedback rows with `type = idea` and a message starting "Train trips: I would use this" (page = `/trains/...`), and how
  many left an e-mail.
- Decision rule (proposal): at 500+ impressions a month and 10+ "I would use this" answers across the pages, scope a
  train mode (live timetables via the free DB/ÖBB APIs first); below that, leave it.

## Sources

- en.wikipedia.org page information (`action=info`) for the articles in the table, read 22 Dec 2026.
- Wikipedia: Nightjet (route list "as of 2024"), European Sleeper (routes to Sept 2026), read 22 Dec 2026.
- Via web search, 22 Dec 2026: Semrush (interrail.eu / interrail.com overviews), Ahrefs (interrail.eu), Exploding Topics
  ("interrail planner"), interrail.eu "rail recap 2024", Euronews (Mar 2024 tips), Rail Europe Track Record (via Parade /
  Have Clothes Will Travel), Eurail/Interrail Rail Planner App Store listing, interrail.com planning pages, Polarsteps,
  Product Hunt (Interrail Planner Premium), rome2rio.com, thetrainline.com, raileurope.com, nachtzug.net, alpsbyrail.com,
  night-trains.eu, rail.cc, romeauthority.com, nsinternational.com, interrail.com night-train reservation fees (June 2026),
  railpassguide.com, eurorailtimes.com, twobytheworld.com, hostelworld.com, eurostar.com, b-europe.com, sncf-connect.com,
  europeansleeper.eu, railero.com, eurail.com, trainmap.app. The exact page addresses used on the test pages are in
  `backend/src/seo/trainPages.ts` (`SOURCES`).
