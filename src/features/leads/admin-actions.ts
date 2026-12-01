"use server";

import { refresh } from "next/cache";
import { getDb } from "@/lib/db";
import { requireAdmin } from "@/features/admin/session";
import { AUDIT_ACTIONS, writeAudit } from "@/features/admin/audit";
import { grantLeadSearches } from "./service";

export type GrantState = { ok?: boolean; error?: string; message?: string };

/** Admin → Lead Finder: add paid searches to a user's account once their payment is verified. */
export async function grantSearchesAction(_prev: GrantState, formData: FormData): Promise<GrantState> {
  const actor = await requireAdmin();
  const db = getDb();
  const result = await grantLeadSearches(db, actor, {
    email: String(formData.get("email") ?? "").slice(0, 254),
    searches: Number(formData.get("searches")),
    amountPkr: Number(formData.get("amountPkr")),
    note: String(formData.get("note") ?? ""),
  });
  if (!result.ok) return { error: result.error };
  // No email address in the audit details (see writeAudit).
  await writeAudit(db, actor, AUDIT_ACTIONS.leadSearchesGranted, undefined, {
    searches: Number(formData.get("searches")),
    amountPkr: Number(formData.get("amountPkr")),
  });
  refresh();
  return { ok: true, message: `Added. ${result.name} now has ${result.balance.remaining} searches left.` };
}
