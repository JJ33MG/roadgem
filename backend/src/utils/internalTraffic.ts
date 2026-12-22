// Own traffic (22 Dec): our own scripts (video captures with Playwright, checks with curl or Python) plan real trips on
// the live site. Those trips and visits are kept but marked internal, so /api/stats (the Brain, the ads test) counts
// only real visitors. Decided from the request alone: no IP, no id, nothing stored about the visitor.
// A request is internal when it carries our own marker (x-rg-internal: 1, sent by the site after a visit with
// ?rg_internal=1) or when its user agent is plainly no person's browser: a headless/automation browser or a script.

/** The header the site sends (frontend/src/lib/internal.ts) once a page was opened with ?rg_internal=1. */
export const INTERNAL_HEADER = 'x-rg-internal';

// Headless and automation browsers, and HTTP clients that are no browser. Real browsers, in-app browsers (Instagram,
// Facebook) and the installed PWA all send a normal "Mozilla/5.0 ..." agent and never match.
const AUTOMATION =
  /headless|phantomjs|playwright|puppeteer|selenium|webdriver|^curl\/|^wget\/|python-requests|python-urllib|aiohttp|httpx|^node$|^undici|node-fetch|^axios\/|go-http-client|httpie|libwww-perl/i;

/** True for a user agent that is no person's browser (an empty one included: every browser sends one). */
export function isAutomationAgent(ua: unknown): boolean {
  if (typeof ua !== 'string' || !ua.trim()) return true;
  return AUTOMATION.test(ua.trim());
}

/** True when the request comes from our own scripts or carries our marker. */
export function isInternalRequest(req: { headers: Record<string, unknown> }): boolean {
  return req.headers[INTERNAL_HEADER] === '1' || isAutomationAgent(req.headers['user-agent']);
}
