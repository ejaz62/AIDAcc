import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { AlertTriangle, ArrowLeft, CheckCircle2, XCircle } from "lucide-react";
import { getDb } from "@/lib/db";
import { getSiteUrl } from "@/lib/site-config";
import { requireAdmin } from "@/features/admin/session";
import { formatDate, formatDateTime, LoadingPanel, Panel, StatusBadge } from "@/features/admin/ui";
import { ACCESS_STATUS_LABELS } from "@/features/portal/access";
import { getPayment, idSchema } from "@/features/portal/admin";
import { verifyPaymentAction, revokeCodeAction } from "@/features/portal/admin-actions";
import { ActionButton, ChangeEmailForm, IssueCodePanel, VerifyAndSendPanel } from "@/features/portal/admin-forms";

export const metadata: Metadata = { title: "Payment and access" };

const CODE_LABELS: Record<string, string> = { ISSUED: "Issued", REDEEMED: "Redeemed", REVOKED: "Revoked", EXPIRED: "Expired" };

function Detail({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="py-3 sm:grid sm:grid-cols-3 sm:gap-4">
      <dt className="text-sm font-medium text-ink-500">{label}</dt>
      <dd className="mt-1 text-sm break-words text-ink-900 sm:col-span-2 sm:mt-0">{children}</dd>
    </div>
  );
}

async function PaymentDetail({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await requireAdmin();
  const [{ id }, sp] = await Promise.all([params, searchParams]);
  if (!idSchema.safeParse(id).success) notFound();
  const p = await getPayment(getDb(), id);
  if (!p) notFound();
  const now = new Date();
  const activeCode = p.codes.find((c) => c.status === "ISSUED" && c.expiresAt > now);
  const redeemed = p.codes.find((c) => c.status === "REDEEMED");
  const portalUrl = new URL("/portal", getSiteUrl()).toString();

  return (
    <>
      {sp.recorded === "1" && (
        <p role="status" className="mb-5 flex items-center gap-2 rounded-(--radius-control) border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
          <CheckCircle2 className="size-4" aria-hidden /> Payment saved.
          {sp.sent === "SENT" && ` The activation code was emailed to ${p.email}.`}
        </p>
      )}
      {(sp.sent === "FAILED" || sp.sent === "PREVIEW") && (
        <p role="alert" className="mb-5 flex items-start gap-2 rounded-(--radius-control) border border-warning-200 bg-warning-50 px-4 py-3 text-sm text-warning-900">
          <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden />
          {sp.sent === "PREVIEW"
            ? "Email sending is switched off, so the code was not sent. Click “Send a new code” below to get a code you can send yourself."
            : "The activation code email could not be sent. Click “Send a new code” below to try again (or to send it yourself)."}
        </p>
      )}
      <div className="mb-8 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <h1 className="truncate text-2xl font-bold text-ink-950 sm:text-3xl">{p.studentName}</h1>
          <p className="mt-1 text-muted">
            {p.email} · {p.programme.title}
          </p>
        </div>
        <StatusBadge status={p.access} label={ACCESS_STATUS_LABELS[p.access]} />
      </div>

      <div className="grid gap-6 xl:grid-cols-3">
        <div className="space-y-6 xl:col-span-2">
          {p.status === "PENDING" && (
            <Panel title="1. Verify the payment">
              <p className="mb-4 text-sm text-ink-600">
                Check that {p.currency} {Number(p.amount.toString()).toLocaleString("en-GB")} with reference <strong>{p.reference}</strong> has arrived in
                AIDA&apos;s {p.method} account. Only then mark it as verified.
              </p>
              <VerifyAndSendPanel paymentId={p.id} studentName={p.studentName} email={p.email} courseTitle={p.programme.title} portalUrl={portalUrl} />
              <div className="mt-4 border-t border-border pt-4">
                <ActionButton action={verifyPaymentAction.bind(null, p.id, "REJECTED")} label="Not received — reject" confirm="Mark this payment as rejected?" danger icon={<XCircle className="size-4" aria-hidden />} />
              </div>
            </Panel>
          )}

          {p.status === "REJECTED" && (
            <Panel title="Payment rejected">
              <p className="mb-4 text-sm text-ink-600">No code can be generated for a rejected payment. If the money has now arrived, verify it.</p>
              <VerifyAndSendPanel paymentId={p.id} studentName={p.studentName} email={p.email} courseTitle={p.programme.title} portalUrl={portalUrl} />
            </Panel>
          )}

          {p.status === "VERIFIED" && !redeemed && (
            <Panel title="Activation code">
              <IssueCodePanel
                paymentId={p.id}
                studentName={p.studentName}
                email={p.email}
                courseTitle={p.programme.title}
                portalUrl={portalUrl}
                hasActiveCode={Boolean(activeCode)}
              />
            </Panel>
          )}

          {redeemed && (
            <Panel title="Course access">
              <p className="text-sm text-ink-700">
                Redeemed on {formatDateTime(redeemed.redeemedAt!)} by{" "}
                {redeemed.redeemedBy ? (
                  <Link href={`/admin/students/${redeemed.redeemedBy.id}`} className="font-semibold text-brand-700 underline">
                    {redeemed.redeemedBy.name} ({redeemed.redeemedBy.email})
                  </Link>
                ) : (
                  "a student account that no longer exists"
                )}
                . Access is {redeemed.entitlement?.status === "REVOKED" ? "revoked" : "active"}.
              </p>
              <p className="mt-2 text-sm text-ink-500">To remove or restore access, open the student&apos;s page.</p>
            </Panel>
          )}

          <Panel title="Code history">
            {p.codes.length === 0 ? (
              <p className="text-sm text-ink-500">No codes generated yet.</p>
            ) : (
              <ul className="divide-y divide-border">
                {p.codes.map((c) => {
                  const expired = c.status === "ISSUED" && c.expiresAt <= now;
                  return (
                    <li key={c.id} className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:justify-between">
                      <div className="text-sm">
                        <p className="font-mono font-semibold text-ink-900">AIDA-…-{c.hint}</p>
                        <p className="text-ink-500">
                          Generated {formatDateTime(c.issuedAt)} by {c.issuedByEmail} · valid until {formatDate(c.expiresAt)}
                          {c.revokedAt && ` · revoked ${formatDateTime(c.revokedAt)}`}
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        <StatusBadge status={expired ? "EXPIRED" : c.status} label={expired ? "Expired" : CODE_LABELS[c.status]} />
                        {c.status === "ISSUED" && !expired && (
                          <ActionButton action={revokeCodeAction.bind(null, c.id)} label="Revoke" confirm="Revoke this unused code? It will stop working immediately." danger />
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </Panel>
        </div>

        <div className="space-y-6">
          <Panel title="Payment">
            <dl className="divide-y divide-border">
              <Detail label="Amount">
                {p.currency} {Number(p.amount.toString()).toLocaleString("en-GB")}
              </Detail>
              <Detail label="Paid on">{formatDate(p.paidOn)}</Detail>
              <Detail label="Method">{p.method}</Detail>
              <Detail label="Reference">{p.reference}</Detail>
              <Detail label="Status">{p.status === "VERIFIED" ? "Verified" : p.status === "REJECTED" ? "Rejected" : "Awaiting verification"}</Detail>
              {p.verifiedAt && (
                <Detail label={p.status === "REJECTED" ? "Rejected by" : "Verified by"}>
                  {p.verifiedByEmail} · {formatDateTime(p.verifiedAt)}
                </Detail>
              )}
              <Detail label="Recorded by">
                {p.createdByEmail} · {formatDateTime(p.createdAt)}
              </Detail>
              {p.notes && <Detail label="Notes">{p.notes}</Detail>}
            </dl>
          </Panel>
          {!redeemed && (
            <Panel title="Correct the Gmail address">
              <p className="mb-3 text-sm text-ink-600">Students can&apos;t change it themselves. Changing it cancels any unused code.</p>
              <ChangeEmailForm paymentId={p.id} email={p.email} />
            </Panel>
          )}
        </div>
      </div>
    </>
  );
}

export default function PaymentPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  return (
    <>
      <Link href="/admin/student-access" className="mb-6 inline-flex items-center gap-1.5 text-sm font-medium text-ink-600 hover:text-ink-950">
        <ArrowLeft className="size-4" aria-hidden /> Student access
      </Link>
      <Suspense fallback={<LoadingPanel rows={8} />}>
        <PaymentDetail params={params} searchParams={searchParams} />
      </Suspense>
    </>
  );
}
