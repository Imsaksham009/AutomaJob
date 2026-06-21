import { one } from '../client';
import { env } from '../../config/env';

type CounterColumn =
  | 'recruiter_msgs'
  | 'employee_msgs'
  | 'connection_requests'
  | 'applications_sent';

interface CounterRow {
  recruiter_msgs: number;
  employee_msgs: number;
  connection_requests: number;
  applications_sent: number;
}

function todayUtc(): string {
  return new Date().toISOString().slice(0, 10);
}

/** Returns today's counters, creating the row if needed. */
export async function getTodayCounters(): Promise<CounterRow> {
  const row = await one<CounterRow>(
    `INSERT INTO daily_counters (day) VALUES ($1)
     ON CONFLICT (day) DO UPDATE SET day = EXCLUDED.day
     RETURNING recruiter_msgs, employee_msgs, connection_requests, applications_sent`,
    [todayUtc()],
  );
  return row as CounterRow;
}

export async function incrementCounter(
  column: CounterColumn,
  by = 1,
): Promise<number> {
  const row = await one<Record<string, number>>(
    `INSERT INTO daily_counters (day, ${column}) VALUES ($1, $2)
     ON CONFLICT (day) DO UPDATE SET ${column} = daily_counters.${column} + $2
     RETURNING ${column} AS value`,
    [todayUtc(), by],
  );
  return row?.value ?? 0;
}

const CAPS: Record<CounterColumn, number | null> = {
  recruiter_msgs: env.MAX_RECRUITER_MESSAGES_PER_DAY,
  employee_msgs: env.MAX_EMPLOYEE_MESSAGES_PER_DAY,
  connection_requests: env.MAX_CONNECTION_REQUESTS_PER_DAY,
  applications_sent: null,
};

/** True if we are still under today's cap for the given action. */
export async function withinDailyCap(column: CounterColumn): Promise<boolean> {
  const cap = CAPS[column];
  if (cap == null) return true;
  const counters = await getTodayCounters();
  return counters[column] < cap;
}
