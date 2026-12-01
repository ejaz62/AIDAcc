"use server";

import { headers } from "next/headers";
import { after } from "next/server";
import { redirect } from "next/navigation";
import { refresh } from "next/cache";
import { getDb } from "@/lib/db";
import { getClientIpHash } from "@/lib/request";
import { getSiteUrl } from "@/lib/site-config";
import { getStudentAuth, isGoogleSignInConfigured } from "@/lib/student-auth";
import { deliverEmail } from "@/features/email/outbox";
import { getEmailTransport } from "@/features/email/server";
import { createEnquiry } from "@/features/enquiries/enquiries";
import { redeemActivationCode } from "./access";
import { getPortalStudent } from "./session";

/** Pages that offer Google sign-in; Google returns the visitor to the page they started on. */
const RETURN_PAGES = ["/portal", "/lead-finder"] as const;
function returnPage(formData?: FormData): (typeof RETURN_PAGES)[number] {
  const wanted = formData?.get("returnTo");
  return RETURN_PAGES.find((p) => p === wanted) ?? "/portal";
}

/** Starts Google sign-in. Google returns the visitor to the portal (or the Lead Finder) afterwards. */
export async function signInWithGoogle(formData?: FormData) {
  const page = returnPage(formData);
  if (!isGoogleSignInConfigured()) redirect(`${page}?signin=unavailable`);
  const result = await getStudentAuth().api.signInSocial({
    body: { provider: "google", callbackURL: page, errorCallbackURL: `${page}?signin=failed` },
    headers: await headers(),
  });
  if (!result?.url) redirect(`${page}?signin=failed`);
  redirect(result.url);
}

export async function signOutStudent(formData?: FormData) {
  await getStudentAuth().api.signOut({ headers: await headers() });
  redirect(`${returnPage(formData)}?signedout=1`);
}

export type RedeemState = { error?: string; ok?: boolean; courseTitle?: string; courseSlug?: string };

export async function redeemCode(_prev: RedeemState, formData: FormData): Promise<RedeemState> {
  const student = await getPortalStudent();
  if (!student) return { error: "Please sign in with Google first." };
  const code = String(formData.get("code") ?? "").slice(0, 60);
  try {
    const result = await redeemActivationCode(getDb(), {
      student,
      code,
      ipHash: await getClientIpHash(),
      secret: getStudentAuth().options.secret!,
    });
    if (!result.ok) return { error: result.error };
    refresh();
    return { ok: true, courseTitle: result.programme.title, courseSlug: result.programme.slug };
  } catch (err) {
    console.error("[portal] redeem failed:", err instanceof Error ? err.message : err);
    return { error: "Something went wrong. Please try again in a moment." };
  }
}

export type HelpState = { error?: string; fieldErrors?: Record<string, string>; reference?: string };

/** A signed-in student asks AIDA staff for help (lost code, Gmail change, access…). */
export async function requestStudentHelp(_prev: HelpState, formData: FormData): Promise<HelpState> {
  const student = await getPortalStudent();
  if (!student) return { error: "Please sign in with Google first." };
  try {
    const db = getDb();
    const result = await createEnquiry(
      {
        category: formData.get("category"),
        name: student.name,
        email: student.email,
        whatsapp: formData.get("whatsapp"),
        message: formData.get("message"),
      },
      { db, ipHash: await getClientIpHash(), now: new Date(), siteUrl: getSiteUrl(), source: "PORTAL", student },
    );
    if (!result.ok) return { error: result.error, fieldErrors: result.fieldErrors };
    if (result.emailIds.length) {
      after(async () => {
        const transport = getEmailTransport();
        for (const id of result.emailIds) await deliverEmail(db, transport, id);
      });
    }
    return { reference: result.reference };
  } catch (err) {
    console.error("[portal] help request failed:", err instanceof Error ? err.message : err);
    return { error: "Your request could not be saved. Please contact AIDA Reception directly." };
  }
}
