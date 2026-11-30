// Reporting a community photo (30 Nov): the "notice and action" the EU Digital Services Act asks of a site that shows
// what its users upload. Anyone may report, with a reason; the report is kept and the team hears it on Telegram.
// The team then decides in /community/moderate (reject removes the photo; the uploader sees why).
import type { PrismaClient } from '@prisma/client';

export const REPORT_REASONS = ['illegal', 'private', 'hateful', 'copyright', 'spam', 'other'] as const;
export type ReportReason = (typeof REPORT_REASONS)[number];

export async function reportPost(
  db: PrismaClient,
  r: { postId: string; reason: ReportReason; note?: string; reporterId: string | null; email?: string },
  tell: (message: string) => Promise<void>,
) {
  if (!REPORT_REASONS.includes(r.reason)) throw new Error('Choose a reason');
  const post = await db.post.findUnique({ where: { id: r.postId }, select: { id: true, status: true } });
  if (!post) throw new Error('Photo not found');
  const note = (r.note ?? '').trim().slice(0, 1000);
  await db.feedback.create({
    data: { type: 'report', message: `${r.reason}${note ? `: ${note}` : ''}`, page: `/community#post-${post.id}`, email: (r.email ?? '').slice(0, 200), userId: r.reporterId },
  });
  await tell(`🚩 Foto gemeld (${r.reason}) — post ${post.id}, status ${post.status}. ${note ? `"${note}" ` : ''}Bekijk en beslis in /community/moderate.`);
  return { reported: true };
}
