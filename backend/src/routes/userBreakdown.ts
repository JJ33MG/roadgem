// Who the RoamGem accounts are (12 Dec): the team (admins, isTeam, @roamgem.com), test accounts made while checking the
// site, and real visitors. For the Brain dashboard; addresses are always masked.
import { isAdmin } from '../community/rules';

type U = { email: string; isTeam: boolean; subscriptionTier: string; createdAt: Date; _count: { trips: number } };
export type UserKind = 'team' | 'test' | 'real';

export function maskEmail(email: string): string {
  const [name, domain] = email.split('@');
  return domain ? `${name.slice(0, 1)}***@${domain}` : '***';
}

const TEST = /(^|[+._-])(test|qa|demo)([+._@-]|\d|$)|@(example\.(com|org|net)|test\.dev|mailinator\.com|resend\.dev)$/i;

export function kindOf(u: Pick<U, 'email' | 'isTeam'>, admins?: string): UserKind {
  if (u.isTeam || isAdmin(u.email, admins) || /@roamgem\.com$/i.test(u.email)) return 'team';
  return TEST.test(u.email) ? 'test' : 'real';
}

export function userBreakdown(users: U[], admins = process.env.ADMIN_EMAILS) {
  const list = users.map((u) => ({
    email: maskEmail(u.email), since: u.createdAt.toISOString().slice(0, 10), trips: u._count.trips,
    plus: u.subscriptionTier === 'premium', kind: kindOf(u, admins),
  }));
  const counts = { team: 0, test: 0, real: 0 };
  for (const x of list) counts[x.kind]++;
  return { counts, list };
}
