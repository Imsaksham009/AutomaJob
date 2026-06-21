/** Outreach message + follow-up storage (Phase-2). */
import { query, one } from '../client';

export interface Message {
  id: number;
  target_type: 'recruiter' | 'employee';
  target_id: number;
  job_id: number | null;
  channel: string;
  body: string;
  status: 'draft' | 'needs_approval' | 'sent' | 'failed' | 'skipped';
  generated_by: string;
  sent_at: string | null;
  created_at: string;
}

export async function createMessage(input: {
  targetType: 'recruiter' | 'employee';
  targetId: number;
  jobId?: number | null;
  body: string;
  channel?: string;
  status?: Message['status'];
}): Promise<Message> {
  const row = await one<Message>(
    `INSERT INTO messages (target_type, target_id, job_id, channel, body, status)
     VALUES ($1,$2,$3,$4,$5,$6)
     RETURNING *`,
    [
      input.targetType,
      input.targetId,
      input.jobId ?? null,
      input.channel ?? 'linkedin',
      input.body,
      input.status ?? 'draft',
    ],
  );
  return row as Message;
}

export function getMessage(id: number): Promise<Message | null> {
  return one<Message>(`SELECT * FROM messages WHERE id = $1`, [id]);
}

export async function setMessageStatus(
  id: number,
  status: Message['status'],
  sent = false,
): Promise<void> {
  await query(
    `UPDATE messages SET status = $2,
       sent_at = CASE WHEN $3 THEN now() ELSE sent_at END
     WHERE id = $1`,
    [id, status, sent],
  );
}

/** Messages sent >= N days ago with no recorded reply, for follow-up. */
export function messagesNeedingFollowup(daysAgo = 3): Promise<Message[]> {
  return query<Message>(
    `SELECT m.* FROM messages m
     WHERE m.status = 'sent'
       AND m.sent_at <= now() - ($1 || ' days')::interval
       AND (SELECT COUNT(*) FROM followups f WHERE f.message_id = m.id AND f.status = 'sent') < 2
     ORDER BY m.sent_at ASC`,
    [daysAgo],
  );
}

export async function countSentFollowups(messageId: number): Promise<number> {
  const row = await one<{ count: string }>(
    `SELECT COUNT(*)::int AS count FROM followups WHERE message_id = $1 AND status = 'sent'`,
    [messageId],
  );
  return Number(row?.count ?? 0);
}

export async function recordFollowup(
  messageId: number,
  sequenceNo: number,
  body: string,
): Promise<void> {
  await query(
    `INSERT INTO followups (message_id, sequence_no, body, status, sent_at)
     VALUES ($1,$2,$3,'sent', now())
     ON CONFLICT (message_id, sequence_no) DO NOTHING`,
    [messageId, sequenceNo, body],
  );
}
