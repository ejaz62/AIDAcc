import "server-only";
import { headers } from "next/headers";
import { connection } from "next/server";
import { cache } from "react";
import { getStudentAuth } from "@/lib/student-auth";

export interface PortalStudent {
  id: string;
  name: string;
  email: string;
  emailVerified: boolean;
  image: string | null;
}

/**
 * The signed-in student, read from the Student Portal session (verified on the
 * server on every request). Null when signed out or the account is disabled.
 */
export const getPortalStudent = cache(async (): Promise<PortalStudent | null> => {
  await connection();
  const session = await getStudentAuth().api.getSession({ headers: await headers() });
  const u = session?.user as (typeof session extends null ? never : NonNullable<typeof session>["user"]) & { disabled?: boolean };
  if (!u || u.disabled) return null;
  return { id: u.id, name: u.name, email: u.email, emailVerified: u.emailVerified, image: u.image ?? null };
});
