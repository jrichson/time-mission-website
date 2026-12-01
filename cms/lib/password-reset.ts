// "Forgot password" requests. The answer never says whether an address has an
// account, and one address can ask at most once every few minutes.
import type { Payload } from 'payload';

export const RESET_REQUEST_INTERVAL_MS = 2 * 60_000;
const lastRequest = new Map<string, number>();

export function normalizeResetEmail(value: string): string {
  return value.trim().toLowerCase().slice(0, 320);
}

// Returns true when a reset email was asked for (the address may still have no account).
export async function requestPasswordReset(
  payload: Pick<Payload, 'forgotPassword' | 'logger'>,
  rawEmail: string,
  now = Date.now(),
): Promise<boolean> {
  const email = normalizeResetEmail(rawEmail);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return false;

  const previous = lastRequest.get(email);
  if (previous && now - previous < RESET_REQUEST_INTERVAL_MS) return false;
  lastRequest.set(email, now);
  if (lastRequest.size > 1000) {
    for (const [key, at] of lastRequest) if (now - at >= RESET_REQUEST_INTERVAL_MS) lastRequest.delete(key);
  }

  try {
    // Payload finds no user for an unknown address and sends nothing.
    await payload.forgotPassword({ collection: 'users', data: { email }, disableEmail: false });
  } catch (error) {
    payload.logger?.error?.(
      `[password-reset] request failed: ${error instanceof Error ? error.message : String(error)}`,
    );
  }
  return true;
}

export function resetPasswordRequestsForTests() {
  lastRequest.clear();
}
