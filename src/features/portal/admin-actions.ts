"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { getDb } from "@/lib/db";
import { activationCodeSecret } from "@/lib/student-auth";
import { getSiteUrl } from "@/lib/site-config";
import { getEmailTransport } from "@/features/email/server";
import { issueAndSendCode, verifyAndSendCode, type DeliveryResult } from "./code-delivery";
import { requireAdmin } from "@/features/admin/session";
import {
  changePaymentEmail,
  paymentInputSchema,
  recordPayment,
  restoreEntitlement,
  revokeActivationCode,
  revokeEntitlement,
  setPaymentVerification,
  setStudentDisabled,
} from "./access";
import {
  addAnnouncement,
  addBatch,
  addFileMaterial,
  addLinkMaterial,
  addModule,
  announcementSchema,
  batchSchema,
  checkUpload,
  deleteAnnouncement,
  deleteBatch,
  deleteMaterial,
  deleteModule,
  fileMaterialSchema,
  linkMaterialSchema,
  moduleSchema,
} from "./content";
import { idSchema } from "./admin";

export type FormState = { ok?: boolean; error?: string; fieldErrors?: Record<string, string>; message?: string };
export type IssueState = FormState & {
  code?: string;
  expiresAt?: string;
  email?: string;
  emailStatus?: "SENT" | "PREVIEW" | "FAILED";
  emailError?: string;
};

const deliveryDeps = () => ({ secret: activationCodeSecret(), transport: getEmailTransport(), siteUrl: getSiteUrl() });

function toIssueState(r: DeliveryResult): IssueState {
  if (!r.ok) return { error: r.error };
  return { ok: true, code: r.code, expiresAt: r.expiresAt.toISOString(), email: r.email, emailStatus: r.emailStatus, emailError: r.emailError };
}

const firstErrors = (issues: Array<{ path: PropertyKey[]; message: string }>) => {
  const out: Record<string, string> = {};
  for (const i of issues) out[String(i.path[0] ?? "form")] ??= i.message;
  return out;
};

// --- Payments and codes ------------------------------------------------------

export async function recordPaymentAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const actor = await requireAdmin();
  const parsed = paymentInputSchema.safeParse({
    ...Object.fromEntries(formData),
    verified: formData.get("verified") === "on",
  });
  if (!parsed.success) return { error: "Please correct the highlighted fields.", fieldErrors: firstErrors(parsed.error.issues) };
  const db = getDb();
  const result = await recordPayment(db, actor, parsed.data);
  if (!result.ok) return { error: result.error };
  if (parsed.data.verified) {
    // Money already confirmed: create the code and email it to the student straight away.
    const sent = await issueAndSendCode(db, actor, result.payment.id, deliveryDeps());
    redirect(`/admin/student-access/${result.payment.id}?recorded=1&sent=${sent.ok ? sent.emailStatus : "FAILED"}`);
  }
  redirect(`/admin/student-access/${result.payment.id}?recorded=1`);
}

export async function verifyPaymentAction(paymentId: string, decision: "VERIFIED" | "REJECTED"): Promise<FormState> {
  const actor = await requireAdmin();
  if (!idSchema.safeParse(paymentId).success) return { error: "Invalid request." };
  const r = await setPaymentVerification(getDb(), actor, paymentId, decision);
  if (!r.ok) return { error: r.error };
  refresh();
  return { ok: true };
}

/** Generates a (new) code for a verified payment and emails it to the student. */
export async function issueCodeAction(paymentId: string, _prev: IssueState, _formData: FormData): Promise<IssueState> {
  const actor = await requireAdmin();
  if (!idSchema.safeParse(paymentId).success) return { error: "Invalid request." };
  return toIssueState(await issueAndSendCode(getDb(), actor, paymentId, deliveryDeps()));
}

/** "Payment received": verifies the payment, then generates and emails the code in one step. */
export async function verifyAndSendAction(paymentId: string, _prev: IssueState, _formData: FormData): Promise<IssueState> {
  const actor = await requireAdmin();
  if (!idSchema.safeParse(paymentId).success) return { error: "Invalid request." };
  return toIssueState(await verifyAndSendCode(getDb(), actor, paymentId, deliveryDeps()));
}

export async function revokeCodeAction(codeId: string): Promise<FormState> {
  const actor = await requireAdmin();
  if (!idSchema.safeParse(codeId).success) return { error: "Invalid request." };
  if (!(await revokeActivationCode(getDb(), actor, codeId))) return { error: "This code is no longer active." };
  refresh();
  return { ok: true };
}

export async function changeEmailAction(paymentId: string, _prev: FormState, formData: FormData): Promise<FormState> {
  const actor = await requireAdmin();
  if (!idSchema.safeParse(paymentId).success) return { error: "Invalid request." };
  if (formData.get("confirm") !== "on") return { error: "Please confirm you have checked the new address with the student." };
  const r = await changePaymentEmail(getDb(), actor, paymentId, String(formData.get("email") ?? ""));
  if (!r.ok) return { error: r.error };
  refresh();
  return { ok: true, message: "Gmail address updated. Any unused code was revoked — generate a new one." };
}

// --- Students and access -------------------------------------------------------

export async function revokeEntitlementAction(entitlementId: string, _prev: FormState, formData: FormData): Promise<FormState> {
  const actor = await requireAdmin();
  if (!idSchema.safeParse(entitlementId).success) return { error: "Invalid request." };
  const r = await revokeEntitlement(getDb(), actor, entitlementId, String(formData.get("reason") ?? ""));
  if (!r.ok) return { error: r.error };
  refresh();
  return { ok: true };
}

export async function restoreEntitlementAction(entitlementId: string): Promise<FormState> {
  const actor = await requireAdmin();
  if (!idSchema.safeParse(entitlementId).success) return { error: "Invalid request." };
  const r = await restoreEntitlement(getDb(), actor, entitlementId);
  if (!r.ok) return { error: r.error };
  refresh();
  return { ok: true };
}

export async function setStudentDisabledAction(studentId: string, disabled: boolean): Promise<FormState> {
  const actor = await requireAdmin();
  if (!idSchema.safeParse(studentId).success) return { error: "Invalid request." };
  if (!(await setStudentDisabled(getDb(), actor, studentId, disabled))) return { error: "This student no longer exists." };
  refresh();
  return { ok: true };
}

// --- Learning area ---------------------------------------------------------------

async function courseOrError(programmeId: string) {
  if (!idSchema.safeParse(programmeId).success) return null;
  return getDb().programme.findUnique({ where: { id: programmeId }, select: { id: true } });
}

export async function addModuleAction(programmeId: string, _prev: FormState, formData: FormData): Promise<FormState> {
  const actor = await requireAdmin();
  if (!(await courseOrError(programmeId))) return { error: "This course no longer exists." };
  const parsed = moduleSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: parsed.error.issues[0]?.message, fieldErrors: firstErrors(parsed.error.issues) };
  await addModule(getDb(), actor, programmeId, parsed.data);
  refresh();
  return { ok: true };
}

export async function addMaterialAction(programmeId: string, _prev: FormState, formData: FormData): Promise<FormState> {
  const actor = await requireAdmin();
  if (!(await courseOrError(programmeId))) return { error: "This course no longer exists." };
  const kind = formData.get("kind");
  const db = getDb();
  if (kind === "FILE") {
    const parsed = fileMaterialSchema.safeParse(Object.fromEntries([...formData].filter(([k]) => k !== "file")));
    if (!parsed.success) return { error: parsed.error.issues[0]?.message, fieldErrors: firstErrors(parsed.error.issues) };
    const file = formData.get("file");
    if (!(file instanceof File) || file.size === 0) return { error: "Please choose a file.", fieldErrors: { file: "Please choose a file." } };
    const bytes = new Uint8Array(await file.arrayBuffer());
    const check = checkUpload(file.name, bytes);
    if (!check.ok) return { error: check.error, fieldErrors: { file: check.error } };
    if (!(await addFileMaterial(db, actor, programmeId, parsed.data, { fileName: check.fileName, mime: check.mime, bytes }))) {
      return { error: "That lesson no longer exists." };
    }
  } else {
    const parsed = linkMaterialSchema.safeParse(Object.fromEntries(formData));
    if (!parsed.success) return { error: parsed.error.issues[0]?.message, fieldErrors: firstErrors(parsed.error.issues) };
    if (!(await addLinkMaterial(db, actor, programmeId, parsed.data))) return { error: "That lesson no longer exists." };
  }
  refresh();
  return { ok: true };
}

export async function addAnnouncementAction(programmeId: string, _prev: FormState, formData: FormData): Promise<FormState> {
  const actor = await requireAdmin();
  if (!(await courseOrError(programmeId))) return { error: "This course no longer exists." };
  const parsed = announcementSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: parsed.error.issues[0]?.message, fieldErrors: firstErrors(parsed.error.issues) };
  await addAnnouncement(getDb(), actor, programmeId, parsed.data);
  refresh();
  return { ok: true };
}

export async function addBatchAction(programmeId: string, _prev: FormState, formData: FormData): Promise<FormState> {
  const actor = await requireAdmin();
  if (!(await courseOrError(programmeId))) return { error: "This course no longer exists." };
  const parsed = batchSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: parsed.error.issues[0]?.message, fieldErrors: firstErrors(parsed.error.issues) };
  await addBatch(getDb(), actor, programmeId, parsed.data);
  refresh();
  return { ok: true };
}

const deleters = { module: deleteModule, material: deleteMaterial, announcement: deleteAnnouncement, batch: deleteBatch } as const;

export async function deleteCourseItemAction(programmeId: string, type: keyof typeof deleters, id: string): Promise<FormState> {
  const actor = await requireAdmin();
  if (!idSchema.safeParse(programmeId).success || !idSchema.safeParse(id).success || !(type in deleters)) return { error: "Invalid request." };
  if (!(await deleters[type](getDb(), actor, programmeId, id))) return { error: "Already removed." };
  refresh();
  return { ok: true };
}
