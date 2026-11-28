import "server-only";
import { createStudentAuth, type StudentAuth } from "./student-auth-config";
import { getAuth } from "./auth";
import { getDb } from "./db";

const globalForAuth = globalThis as unknown as { aidaStudentAuth?: StudentAuth };

/** Google sign-in needs GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET (a free Google Cloud OAuth client). */
export function isGoogleSignInConfigured(env: Record<string, string | undefined> = process.env): boolean {
  return Boolean(env.GOOGLE_CLIENT_ID?.trim() && env.GOOGLE_CLIENT_SECRET?.trim());
}

/** Key for hashing activation codes (derived from the server's auth secret; never sent to browsers). */
export const activationCodeSecret = () => getStudentAuth().options.secret!;

/** Lazily-created Student Portal auth (same secret and site address as staff sign-in). */
export function getStudentAuth(): StudentAuth {
  if (globalForAuth.aidaStudentAuth) return globalForAuth.aidaStudentAuth;
  const staff = getAuth().options; // validates BETTER_AUTH_SECRET / BETTER_AUTH_URL
  globalForAuth.aidaStudentAuth = createStudentAuth(getDb(), {
    secret: staff.secret!,
    baseURL: staff.baseURL as string,
    google: isGoogleSignInConfigured()
      ? { clientId: process.env.GOOGLE_CLIENT_ID!.trim(), clientSecret: process.env.GOOGLE_CLIENT_SECRET!.trim() }
      : undefined,
  });
  return globalForAuth.aidaStudentAuth;
}
