// Booking partners the site sends travellers to, and how each one is credited to RoamGem.
// IDs live in Railway variables: a partner pays from the moment its ID is set, no code change.

type Partner = {
  /** The partner's own websites; any other target is refused (no open redirect). */
  hosts: string[];
  /** Adds the affiliate id to the link itself (Booking.com style). */
  param?: { env: string; name: string };
  /** Or wraps the link in the network's deep link, with {url} for the target (default name <PARTNER>_DEEPLINK). */
  deeplinkEnv?: string;
  /** Or a built-in deep link with {url} (Travelpayouts); the <PARTNER>_DEEPLINK variable still wins. */
  deeplink?: string;
  /** Fixed tracking parameters added to every link (public ids, e.g. SafetyWing's ambassador referenceID). */
  fixed?: Record<string, string>;
};

// RoamGem's Travelpayouts account: marker (partner) and trs (project). These are in every link a visitor clicks.
const travelpayouts = (campaign: number, program: number) =>
  `https://tp.media/r?campaign_id=${campaign}&marker=649342&p=${program}&trs=607287&u={url}`;

export const PARTNERS: Record<string, Partner> = {
  booking: { hosts: ['booking.com'], param: { env: 'BOOKING_AFFILIATE_ID', name: 'aid' } },
  pitchup: { hosts: ['pitchup.com'], deeplinkEnv: 'PITCHUP_DEEPLINK' },
  vrbo: { hosts: ['vrbo.com'], deeplinkEnv: 'VRBO_DEEPLINK' },
  roadsurfer: { hosts: ['roadsurfer.com'], deeplinkEnv: 'ROADSURFER_DEEPLINK' },
  indiecampers: { hosts: ['indiecampers.com'], deeplinkEnv: 'INDIECAMPERS_DEEPLINK' },
  getyourguide: { hosts: ['getyourguide.com'], param: { env: 'GETYOURGUIDE_AFFILIATE_ID', name: 'partner_id' } },
  viator: { hosts: ['viator.com'], param: { env: 'VIATOR_AFFILIATE_ID', name: 'pid' } },
  rentalcars: { hosts: ['rentalcars.com'], param: { env: 'RENTALCARS_AFFILIATE_ID', name: 'affiliateCode' } },
  // DiscoverCars' own programme: the username is the affiliate id, sent as a_aid.
  discovercars: { hosts: ['discovercars.com'], param: { env: 'DISCOVERCARS_AFFILIATE_ID', name: 'a_aid' } },
  airbnb: { hosts: ['airbnb.com'] },
  // Travelpayouts (approved 26 Nov): campaign_id and programme number per partner.
  tiqets: { hosts: ['tiqets.com'], deeplink: travelpayouts(89, 2074) },
  klook: { hosts: ['klook.com'], deeplink: travelpayouts(137, 4110) },
  localrent: { hosts: ['localrent.com'], deeplink: travelpayouts(87, 2043) },
  getrentacar: { hosts: ['getrentacar.com'], deeplink: travelpayouts(222, 5996) },
  airalo: { hosts: ['airalo.com'], deeplink: travelpayouts(541, 8310) },
  // SafetyWing ambassador programme (approved 5 Dec): 10% of every referred purchase. The id is public, it is in every link.
  safetywing: { hosts: ['safetywing.com'], fixed: { referenceID: '26651002', utm_source: '26651002', utm_medium: 'Ambassador' } },
};

const onHost = (url: URL, hosts: string[]) => url.protocol === 'https:' && hosts.some((h) => url.hostname === h || url.hostname.endsWith(`.${h}`));

/** Where a click on `partner` should go, credited to RoamGem; null for an unknown partner or a foreign website. */
export function partnerTarget(partner: string, target: string): string | null {
  const p = Object.prototype.hasOwnProperty.call(PARTNERS, partner) ? PARTNERS[partner] : null;
  let url: URL;
  try {
    url = new URL(target);
  } catch {
    return null;
  }
  if (!p || !onHost(url, p.hosts)) return null;
  const id = p.param && process.env[p.param.env];
  if (p.param && id) url.searchParams.set(p.param.name, id);
  for (const [k, v] of Object.entries(p.fixed ?? {})) url.searchParams.set(k, v);
  // Every partner may also come through a network (CJ, Awin, Travelpayouts, Stay22): <PARTNER>_DEEPLINK.
  const deeplink = process.env[p.deeplinkEnv ?? `${partner.toUpperCase()}_DEEPLINK`] || p.deeplink;
  if (deeplink && deeplink.includes('{url}')) return deeplink.replace('{url}', encodeURIComponent(url.toString()));
  // Stays without an own programme earn through Stay22 (approved 29 Nov), which compares Booking, Expedia, Vrbo and more.
  if (!id && STAY22_SEARCH[partner]) return stay22Url(url, partner);
  return url.toString();
}

/** RoamGem's Stay22 affiliate id (not secret: it is in every link). STAY22_AID overrides it. */
const STAY22_AID = () => process.env.STAY22_AID || 'roamgem';

/** Where each stay search keeps its place, dates and group. */
const STAY22_SEARCH: Record<string, { place: string; checkin: string; checkout: string; adults: string }> = {
  booking: { place: 'ss', checkin: 'checkin', checkout: 'checkout', adults: 'group_adults' },
  vrbo: { place: 'destination', checkin: 'startDate', checkout: 'endDate', adults: 'adults' },
};

function stay22Url(url: URL, partner: string): string {
  const keys = STAY22_SEARCH[partner];
  const q = new URLSearchParams({ aid: STAY22_AID(), campaign: partner });
  const get = (k: string) => url.searchParams.get(k);
  if (get(keys.place)) q.set('address', get(keys.place)!);
  if (get(keys.checkin)) q.set('checkin', get(keys.checkin)!);
  if (get(keys.checkout)) q.set('checkout', get(keys.checkout)!);
  if (get(keys.adults)) q.set('adults', get(keys.adults)!);
  return `https://www.stay22.com/allez/roam?${q}`;
}
