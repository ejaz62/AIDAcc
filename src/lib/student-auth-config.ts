import { betterAuth } from "better-auth";
import { prismaAdapter } from "better-auth/adapters/prisma";
import { nextCookies } from "better-auth/next-js";
import type { PrismaClient } from "@/generated/prisma/client";

/** Students stay signed in for 30 days, refreshed at most once a day while active. */
export const STUDENT_SESSION_MAX_AGE_SECONDS = 60 * 60 * 24 * 30;
export const STUDENT_AUTH_BASE_PATH = "/api/student-auth";
export const STUDENT_COOKIE_PREFIX = "aida-student";

export interface StudentAuthSettings {
  secret: string;
  baseURL: string;
  google?: { clientId: string; clientSecret: string };
  /** Lets Server Actions set cookies. Off for scripts/tests outside a Next.js request. */
  nextCookies?: boolean;
}

/**
 * The Student Portal's sign-in. It is a separate Better Auth instance from staff
 * sign-in: its own tables (students, student_sessions …), its own cookie and its
 * own URL, so a student's Google account can never open the admin area.
 *
 * The only way in is Google: Google verifies the account and its email address,
 * and that verified address is the student's identity for course access.
 */
export function createStudentAuth(db: PrismaClient, settings: StudentAuthSettings) {
  return betterAuth({
    appName: "AIDA Student Portal",
    secret: settings.secret,
    baseURL: settings.baseURL,
    basePath: STUDENT_AUTH_BASE_PATH,
    database: prismaAdapter(db, { provider: "postgresql" }),
    emailAndPassword: { enabled: false },
    socialProviders: settings.google
      ? {
          google: {
            clientId: settings.google.clientId,
            clientSecret: settings.google.clientSecret,
            // Always show Google's account chooser, so students pick the right Gmail.
            prompt: "select_account",
          },
        }
      : {},
    user: {
      modelName: "student",
      additionalFields: {
        disabled: { type: "boolean", defaultValue: false, input: false },
      },
      // Students cannot change their name or email themselves; staff handle changes.
      changeEmail: { enabled: false },
      deleteUser: { enabled: false },
    },
    session: {
      modelName: "studentSession",
      expiresIn: STUDENT_SESSION_MAX_AGE_SECONDS,
      updateAge: 60 * 60 * 24,
    },
    account: {
      modelName: "studentAccount",
      // One Google account = one student. Never merge accounts by email.
      accountLinking: { enabled: false },
    },
    verification: { modelName: "studentVerification" },
    databaseHooks: {
      session: {
        create: {
          // Refuse to start a session for a disabled student.
          before: async (session) => {
            const s = await db.student.findUnique({ where: { id: session.userId }, select: { disabled: true } });
            if (!s || s.disabled) return false;
          },
        },
      },
    },
    telemetry: { enabled: false },
    advanced: {
      cookiePrefix: STUDENT_COOKIE_PREFIX,
      useSecureCookies: settings.baseURL.startsWith("https://"),
    },
    plugins: settings.nextCookies === false ? [] : [nextCookies()],
  });
}

export type StudentAuth = ReturnType<typeof createStudentAuth>;
