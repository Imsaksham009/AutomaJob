import { query, one } from '../client';
import type { Approval } from '../types';

export async function createApproval(input: {
  kind: 'apply' | 'message';
  refId: number;
  summary: string;
  payload?: Record<string, unknown>;
}): Promise<Approval> {
  const row = await one<Approval>(
    `INSERT INTO approvals (kind, ref_id, summary, payload, status)
     VALUES ($1,$2,$3,$4,'pending')
     RETURNING *`,
    [input.kind, input.refId, input.summary, input.payload ? JSON.stringify(input.payload) : null],
  );
  return row as Approval;
}

export function getApproval(id: number): Promise<Approval | null> {
  return one<Approval>(`SELECT * FROM approvals WHERE id = $1`, [id]);
}

export async function resolveApproval(
  id: number,
  status: Approval['status'],
): Promise<void> {
  await query(
    `UPDATE approvals SET status = $2, resolved_at = now() WHERE id = $1`,
    [id, status],
  );
}
