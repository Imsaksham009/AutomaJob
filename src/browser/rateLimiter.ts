/**
 * Per-scope rate limiting: enforces a minimum (jittered) gap between successive
 * actions of the same kind, so we never hammer a site back-to-back.
 */
import { humanPause } from './human';

const lastAction = new Map<string, number>();

/**
 * Waits until at least `minGapMs` (+ jitter) has passed since the previous call
 * for the same scope, then records the new timestamp.
 */
export async function throttle(scope: string, minGapMs = 4000): Promise<void> {
  const now = Date.now();
  const prev = lastAction.get(scope) ?? 0;
  const elapsed = now - prev;
  if (elapsed < minGapMs) {
    await new Promise((r) => setTimeout(r, minGapMs - elapsed));
  }
  // Always add a little human jitter on top.
  await humanPause(300, 1200);
  lastAction.set(scope, Date.now());
}
