/** Both the invite code and the phone number are 9 digits in the design. */
export const DIGITS = 9;

export type WaitlistResult = { ok: true; position: number } | { ok: false };

const delay = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * Mock — replace with the real API call.
 * Any 9-digit code works and returns position 8, except codes starting with "000"
 * (rejected, to demo the error state).
 */
export async function redeemInvite(code: string): Promise<WaitlistResult> {
  await delay(450);
  if (code.length !== DIGITS || code.startsWith("000")) return { ok: false };
  return { ok: true, position: 8 };
}

/** Mock — replace with the real API call. Any 9-digit number joins the line at 820. */
export async function requestInvite(phone: string): Promise<WaitlistResult> {
  await delay(450);
  if (phone.length !== DIGITS) return { ok: false };
  return { ok: true, position: 820 };
}

export type Details = { name: string; email: string; phone: string };
export type DetailKey = keyof Details;

/** Client-side checks for the details sentence (the server should validate too). */
export const DETAIL_VALID: Record<DetailKey, (value: string) => boolean> = {
  name: (v) => v.trim().length >= 2,
  email: (v) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v.trim()),
  phone: (v) => v.length === DIGITS,
};

/** Mock — replace with the real API call. */
export async function submitDetails(details: Details): Promise<{ ok: boolean }> {
  await delay(600);
  return { ok: Boolean(details.name && details.email) };
}
