import type { Prisma, PrismaClient } from "@/generated/prisma/client";
import type { AdminUser } from "./authorize";

type Db = PrismaClient | Prisma.TransactionClient;

export const AUDIT_ACTIONS = {
  signIn: "auth.sign_in",
  signInFailed: "auth.sign_in_failed",
  signOut: "auth.sign_out",
  userCreated: "admin.user_created",
  passwordReset: "admin.password_reset",
  statusChanged: "registration.status_changed",
  noteAdded: "registration.note_added",
  deleted: "registration.deleted",
  exported: "registrations.exported",
  programmeCreated: "programme.created",
  programmeUpdated: "programme.updated",
  programmePublished: "programme.published",
  programmeUnpublished: "programme.unpublished",
  programmeDeleted: "programme.deleted",
  siteDraftSaved: "site.draft_saved",
  sitePublished: "site.published",
  staffCreated: "staff.created",
  staffDisabled: "staff.disabled",
  staffEnabled: "staff.enabled",
  staffPasswordReset: "staff.password_reset",
  passwordChanged: "account.password_changed",
  notificationsChanged: "account.notifications_changed",
  testEmailSent: "email.test_sent",
  emailsRetried: "email.retried",
  faqCreated: "faq.created",
  faqUpdated: "faq.updated",
  faqPublished: "faq.published",
  faqUnpublished: "faq.unpublished",
  faqDeleted: "faq.deleted",
  knowledgeUpdated: "knowledge.updated",
  admissionStatusChanged: "admission.status_changed",
  admissionNoteAdded: "admission.note_added",
  admissionDeleted: "admission.deleted",
  paymentRecorded: "payment.recorded",
  paymentVerified: "payment.verified",
  paymentRejected: "payment.rejected",
  paymentEmailChanged: "payment.email_changed",
  codeIssued: "code.issued",
  codeEmailed: "code.emailed",
  leadSearchesGranted: "leads.searches_granted",
  codeRevoked: "code.revoked",
  codeRedeemed: "code.redeemed",
  entitlementRevoked: "entitlement.revoked",
  entitlementRestored: "entitlement.restored",
  studentDisabled: "student.disabled",
  studentEnabled: "student.enabled",
  courseContentChanged: "course.content_changed",
  enquiryUpdated: "enquiry.updated",
  enquiryNoteAdded: "enquiry.note_added",
  businessLeadStatusChanged: "business_lead.status_changed",
  businessLeadWhatsAppSent: "business_lead.whatsapp_resent",
} as const;

export type AuditAction = (typeof AUDIT_ACTIONS)[keyof typeof AUDIT_ACTIONS];

export const AUDIT_LABELS: Record<AuditAction, string> = {
  "auth.sign_in": "Signed in",
  "auth.sign_in_failed": "Failed sign-in",
  "auth.sign_out": "Signed out",
  "admin.user_created": "Staff account created",
  "admin.password_reset": "Staff password reset",
  "registration.status_changed": "Status changed",
  "registration.note_added": "Note added",
  "registration.deleted": "Registration deleted",
  "registrations.exported": "Registrations exported",
  "programme.created": "Programme created",
  "programme.updated": "Programme edited",
  "programme.published": "Programme published",
  "programme.unpublished": "Programme unpublished",
  "programme.deleted": "Programme deleted",
  "site.draft_saved": "Site details draft saved",
  "site.published": "Site details published",
  "staff.created": "Staff account created",
  "staff.disabled": "Staff account disabled",
  "staff.enabled": "Staff account re-enabled",
  "staff.password_reset": "Staff password reset",
  "account.password_changed": "Own password changed",
  "account.notifications_changed": "Email preference changed",
  "email.test_sent": "Test email sent",
  "email.retried": "Email delivery retried",
  "faq.created": "FAQ created",
  "faq.updated": "FAQ edited",
  "faq.published": "FAQ published",
  "faq.unpublished": "FAQ unpublished",
  "faq.deleted": "FAQ deleted",
  "knowledge.updated": "Knowledge base section updated",
  "admission.status_changed": "Admission status changed",
  "admission.note_added": "Admission note added",
  "admission.deleted": "Admission application deleted",
  "payment.recorded": "Payment recorded",
  "payment.verified": "Payment verified",
  "payment.rejected": "Payment rejected",
  "payment.email_changed": "Student Gmail address corrected",
  "code.issued": "Activation code generated",
  "code.emailed": "Activation code emailed to student",
  "leads.searches_granted": "Lead Finder searches added after payment",
  "code.revoked": "Activation code revoked",
  "code.redeemed": "Activation code redeemed by student",
  "entitlement.revoked": "Course access revoked",
  "entitlement.restored": "Course access restored",
  "student.disabled": "Student account disabled",
  "student.enabled": "Student account re-enabled",
  "course.content_changed": "Course learning area changed",
  "enquiry.updated": "Student enquiry updated",
  "enquiry.note_added": "Student enquiry note added",
  "business_lead.status_changed": "Business lead status changed",
  "business_lead.whatsapp_resent": "Business questionnaire sent to WhatsApp again",
};

/**
 * Appends an audit entry. `details` must never contain registrants' personal data
 * (names, emails, messages) so the log survives deletion requests intact.
 */
export async function writeAudit(
  db: Db,
  actor: Pick<AdminUser, "id" | "email"> | { id: null; email: string },
  action: AuditAction,
  target?: { type: string; id: string },
  details?: Prisma.InputJsonValue,
) {
  await db.auditLog.create({
    data: {
      actorId: actor.id,
      actorEmail: actor.email,
      action,
      targetType: target?.type,
      targetId: target?.id,
      details,
    },
  });
}

export function listAuditLog(db: PrismaClient, { page, pageSize = 50 }: { page: number; pageSize?: number }) {
  return Promise.all([
    db.auditLog.findMany({ orderBy: { createdAt: "desc" }, skip: (page - 1) * pageSize, take: pageSize }),
    db.auditLog.count(),
  ]).then(([items, total]) => ({ items, total, page, pageCount: Math.max(1, Math.ceil(total / pageSize)) }));
}
