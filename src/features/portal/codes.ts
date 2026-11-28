import { createHmac, randomInt } from "node:crypto";

/**
 * Activation codes look like AIDA-7K3P-QX9M-2HDW-R4TB: 16 random characters from
 * Crockford's base-32 alphabet (no I, L, O or U, so they are easy to read aloud
 * and type), i.e. 80 bits of randomness from the operating system's secure
 * random generator. Guessing one is not practical, especially with rate limits.
 */
const ALPHABET = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";
export const CODE_LENGTH = 16;

export function generateActivationCode(): string {
  let raw = "";
  for (let i = 0; i < CODE_LENGTH; i++) raw += ALPHABET[randomInt(ALPHABET.length)];
  return formatCode(raw);
}

export function formatCode(raw: string): string {
  return `AIDA-${raw.match(/.{1,4}/g)!.join("-")}`;
}

/**
 * Reads a code the way a person might type it: any case, with or without the
 * AIDA- prefix, spaces or dashes, and with look-alike letters (O→0, I/L→1).
 * Returns null when it can't be a valid code.
 */
export function normalizeCode(input: string): string | null {
  let s = input.toUpperCase().replace(/[\s\-_.]/g, "");
  if (s.startsWith("AIDA") && s.length === CODE_LENGTH + 4) s = s.slice(4);
  s = s.replace(/O/g, "0").replace(/[IL]/g, "1");
  if (s.length !== CODE_LENGTH) return null;
  for (const ch of s) if (!ALPHABET.includes(ch)) return null;
  return s;
}

/**
 * The value stored in the database: a keyed hash (HMAC-SHA-256) of the code, so a
 * database leak does not reveal usable codes. `secret` is the server's auth secret.
 */
export function hashCode(normalized: string, secret: string): string {
  return createHmac("sha256", `aida-activation-code:${secret}`).update(normalized).digest("hex");
}

/** Last 4 characters, so staff can tell codes apart without seeing the code. */
export const codeHint = (normalized: string) => normalized.slice(-4);

/**
 * The form of an email address used to compare a Google account with the address
 * a code was assigned to. Gmail ignores dots and anything after "+" in the name,
 * and googlemail.com is the same as gmail.com, so these all refer to one mailbox.
 */
export function canonicalEmail(email: string): string {
  const e = email.trim().toLowerCase();
  const at = e.lastIndexOf("@");
  if (at < 1) return e;
  let local = e.slice(0, at);
  let domain = e.slice(at + 1);
  if (domain === "googlemail.com") domain = "gmail.com";
  if (domain === "gmail.com") local = local.split("+")[0].replace(/\./g, "");
  return `${local}@${domain}`;
}

/** New codes can be redeemed for 30 days; staff can issue a fresh code at any time. */
export const CODE_VALID_DAYS = 30;
