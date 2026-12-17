# RoamGem launch: links per channel (UTM)

Since 17 Dec RoamGem remembers, first-party, where each visitor first came from and the latest outside source
before they sign up, plan a trip or pay (`frontend/src/lib/attribution.ts`). The Brain sees the counts per channel in
`/api/stats` under `channels`. A link with `utm_*` parameters always wins over the referring site, so use these links
wherever we control the link. Values are lower-cased; use only letters, digits, `-`, `_` and `.`.

| Parameter | Meaning | Values we use |
|---|---|---|
| `utm_source` | the channel (this is the row in the scoreboard) | `youtube`, `instagram`, `facebook`, `pinterest`, `reddit`, `tiktok`, `coldmail`, `x` |
| `utm_medium` | the kind of placement | `shorts`, `video`, `bio`, `story`, `social`, `pin`, `email`, `paid` |
| `utm_campaign` | the push | `launch` (soft launch), `meta-test-70` (the €70 Meta test) |
| `utm_content` | which post, video, pin or mail | a short slug: `alps-shorts-01`, `norway-pin-03`, `mail-a` |

Without utm the referring site still gives the channel: Google/Bing/DuckDuckGo → organic search, youtube.com/youtu.be,
(l.)instagram.com, (l./m.)facebook.com, pinterest.*, reddit.com, t.co/x.com, chatgpt.com/perplexity.ai → their own
channel; nothing → `direct`. Coming back from Stripe or our own pages never counts as a new source.

## YouTube

- Channel links (banner / About) — the only always-clickable link for Shorts viewers:
  `https://roamgem.com/?utm_source=youtube&utm_medium=bio&utm_campaign=launch`
- Long video description (one per video, change `utm_content`):
  `https://roamgem.com/?utm_source=youtube&utm_medium=video&utm_campaign=launch&utm_content=VIDEO-SLUG`
- Shorts (description, pinned comment): links there are not clickable for most viewers, so most Shorts visits arrive
  through the channel link above, or typed (`direct`). Still put the link in, per Short:
  `https://roamgem.com/?utm_source=youtube&utm_medium=shorts&utm_campaign=launch&utm_content=SHORT-SLUG`
- A route page from a video: add the same parameters to that page, e.g.
  `https://roamgem.com/road-trip/route-des-grandes-alpes?utm_source=youtube&utm_medium=shorts&utm_campaign=launch&utm_content=alps-shorts-01`

## Instagram

- Bio link: `https://roamgem.com/?utm_source=instagram&utm_medium=bio&utm_campaign=launch`
- Story link sticker (per story): `https://roamgem.com/?utm_source=instagram&utm_medium=story&utm_campaign=launch&utm_content=STORY-SLUG`
- Reels/posts have no clickable link: they point to the bio link above.

## Facebook

- Page "Website" button / About: `https://roamgem.com/?utm_source=facebook&utm_medium=bio&utm_campaign=launch`
- Page posts and group posts: `https://roamgem.com/?utm_source=facebook&utm_medium=social&utm_campaign=launch&utm_content=POST-SLUG`

## Meta ads (the later €70 test)

Set this as the ad's URL parameters (Ads Manager → ad → Tracking → URL parameters); Meta fills the `{{…}}` values:

```
utm_source={{site_source_name}}&utm_medium=paid&utm_campaign=meta-test-70&utm_content={{ad.name}}
```

`{{site_source_name}}` becomes `fb`, `ig`, `msg` or `an`; RoamGem maps `fb` → `facebook` and `ig` → `instagram`
(`msg` and `an` stay as they are). Name the ads with short slugs (`alps-a`, `alps-b`) so `utm_content` stays readable.
Judge the test on `channels.campaigns30d` rows with `campaign: "meta-test-70"`: visits → trips → sign-ups →
purchases and `revenueCents`, against the €70 spent.

## Pinterest

- Profile website: `https://roamgem.com/?utm_source=pinterest&utm_medium=bio&utm_campaign=launch`
- Each pin's destination link (best to the matching route page):
  `https://roamgem.com/road-trip/ROUTE-SLUG?utm_source=pinterest&utm_medium=pin&utm_campaign=launch&utm_content=PIN-SLUG`

## Reddit

Reddit often strips or distrusts tracking links in posts; the referrer (`reddit.com`) already gives the channel.
Use a plain link in comments, and utm only where a link looks natural (own profile, a post we wrote):
`https://roamgem.com/?utm_source=reddit&utm_medium=social&utm_campaign=launch&utm_content=SUBREDDIT`

## Cold mail (the Brain's outreach)

One `utm_content` per template, so we see which mail works:
`https://roamgem.com/?utm_source=coldmail&utm_medium=email&utm_campaign=launch&utm_content=TEMPLATE-ID`

Mail apps send no referrer; without utm a click from a mail counts as `direct`, so never send a bare link.

## TikTok / X (when used)

- TikTok bio: `https://roamgem.com/?utm_source=tiktok&utm_medium=bio&utm_campaign=launch`
- X profile and posts: `https://roamgem.com/?utm_source=x&utm_medium=social&utm_campaign=launch&utm_content=POST-SLUG`

## Reading the numbers

`GET /api/stats` (header `x-stats-token`) → `channels`:
`last7d` / `last30d` per first-touch source, `lastTouch.last7d` / `lastTouch.last30d` per latest source, and
`campaigns30d` per source + medium + campaign + content. Each row: `visits`, `signups`, `trips`, `purchases`,
`plus`, `tripPasses`, `kidsBooks`, `gifts`, `revenueCents`. Accounts and trips from before 17 Dec count as `unknown`;
team accounts are left out.
