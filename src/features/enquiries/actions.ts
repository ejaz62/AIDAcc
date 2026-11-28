"use server";

import { refresh } from "next/cache";
import { getDb } from "@/lib/db";
import { requireAdmin } from "@/features/admin/session";
import { addEnquiryNote, enquiryIdSchema, updateEnquiry } from "./enquiries";

export type EnquiryActionState = { ok?: boolean; error?: string };

const STATUSES = ["NEW", "IN_PROGRESS", "RESOLVED", "CLOSED"] as const;

export async function updateEnquiryAction(id: string, _prev: EnquiryActionState, formData: FormData): Promise<EnquiryActionState> {
  const actor = await requireAdmin();
  if (!enquiryIdSchema.safeParse(id).success) return { error: "Invalid request." };
  const status = formData.get("status");
  if (!STATUSES.includes(status as (typeof STATUSES)[number])) return { error: "Please choose a status." };
  const assignee = String(formData.get("assignedToId") ?? "");
  let assignedToId: string | null = null;
  if (assignee) {
    const staff = await getDb().user.findFirst({ where: { id: assignee, disabled: false }, select: { id: true } });
    if (!staff) return { error: "That staff member can't be assigned." };
    assignedToId = staff.id;
  }
  if (!(await updateEnquiry(getDb(), actor, id, { status: status as (typeof STATUSES)[number], assignedToId }))) return { error: "This enquiry no longer exists." };
  refresh();
  return { ok: true };
}

export async function addEnquiryNoteAction(id: string, _prev: EnquiryActionState, formData: FormData): Promise<EnquiryActionState> {
  const actor = await requireAdmin();
  if (!enquiryIdSchema.safeParse(id).success) return { error: "Invalid request." };
  const kind = formData.get("kind") === "RESPONSE" ? "RESPONSE" : "NOTE";
  if (!(await addEnquiryNote(getDb(), actor, id, kind, String(formData.get("body") ?? "")))) return { error: "Please write a note." };
  refresh();
  return { ok: true };
}
