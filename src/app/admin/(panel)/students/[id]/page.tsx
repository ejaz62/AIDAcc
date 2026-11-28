import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ArrowLeft } from "lucide-react";
import { getDb } from "@/lib/db";
import { requireAdmin } from "@/features/admin/session";
import { formatDateTime, LoadingPanel, Panel, StatusBadge } from "@/features/admin/ui";
import { getStudentDetail, idSchema } from "@/features/portal/admin";
import { restoreEntitlementAction, setStudentDisabledAction } from "@/features/portal/admin-actions";
import { ActionButton, RevokeEntitlementForm } from "@/features/portal/admin-forms";

export const metadata: Metadata = { title: "Student" };

async function StudentDetail({ params }: { params: Promise<{ id: string }> }) {
  await requireAdmin();
  const { id } = await params;
  if (!idSchema.safeParse(id).success) notFound();
  const s = await getStudentDetail(getDb(), id);
  if (!s) notFound();

  return (
    <>
      <div className="mb-8 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <h1 className="truncate text-2xl font-bold text-ink-950 sm:text-3xl">{s.name}</h1>
          <p className="mt-1 text-muted">
            {s.email} · {s.emailVerified ? "verified by Google" : "email not verified by Google"}
          </p>
        </div>
        {s.disabled ? <StatusBadge status="REJECTED" label="Account disabled" /> : <StatusBadge status="ACTIVE" label="Account active" />}
      </div>

      <div className="grid gap-6 xl:grid-cols-3">
        <div className="space-y-6 xl:col-span-2">
          <Panel title="Course access">
            {s.entitlements.length === 0 ? (
              <p className="text-sm text-ink-500">No courses yet. Access is granted when the student redeems an activation code.</p>
            ) : (
              <ul className="divide-y divide-border">
                {s.entitlements.map((e) => (
                  <li key={e.id} className="flex flex-col gap-3 py-4 sm:flex-row sm:items-start sm:justify-between">
                    <div className="text-sm">
                      <p className="font-semibold text-ink-950">{e.programme.title}</p>
                      <p className="text-ink-500">
                        Granted {formatDateTime(e.grantedAt)}
                        {e.code && (
                          <>
                            {" "}with code …{e.code.hint} (
                            <Link href={`/admin/student-access/${e.code.paymentId}`} className="text-brand-700 underline">
                              payment
                            </Link>
                            )
                          </>
                        )}
                      </p>
                      {e.status === "REVOKED" && (
                        <p className="text-red-700">
                          Revoked {e.revokedAt ? formatDateTime(e.revokedAt) : ""} by {e.revokedByEmail}: {e.revokeReason}
                        </p>
                      )}
                    </div>
                    <div className="flex flex-col items-start gap-2 sm:items-end">
                      <StatusBadge status={e.status === "ACTIVE" ? "ACTIVE" : "ACCESS_REVOKED"} label={e.status === "ACTIVE" ? "Active" : "Revoked"} />
                      {e.status === "ACTIVE" ? (
                        <RevokeEntitlementForm entitlementId={e.id} />
                      ) : (
                        <ActionButton action={restoreEntitlementAction.bind(null, e.id)} label="Restore access" confirm="Restore this student's access to the course?" />
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </Panel>

          <Panel title="Redemption history">
            {s.redemptions.length === 0 ? (
              <p className="text-sm text-ink-500">No codes redeemed.</p>
            ) : (
              <ul className="space-y-2 text-sm">
                {s.redemptions.map((r) => (
                  <li key={r.id} className="text-ink-700">
                    Code …{r.hint} for {r.programme.title} — {r.redeemedAt ? formatDateTime(r.redeemedAt) : ""} ·{" "}
                    <Link href={`/admin/student-access/${r.paymentId}`} className="text-brand-700 underline">
                      payment
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </Panel>
        </div>

        <div className="space-y-6">
          <Panel title="Account">
            <dl className="space-y-2 text-sm">
              <div>
                <dt className="font-medium text-ink-500">First signed in</dt>
                <dd className="text-ink-900">{formatDateTime(s.createdAt)}</dd>
              </div>
              <div>
                <dt className="font-medium text-ink-500">Last active</dt>
                <dd className="text-ink-900">{s.sessions[0] ? formatDateTime(s.sessions[0].updatedAt) : "Not signed in now"}</dd>
              </div>
            </dl>
            <div className="mt-4">
              {s.disabled ? (
                <ActionButton action={setStudentDisabledAction.bind(null, s.id, false)} label="Re-enable account" />
              ) : (
                <ActionButton
                  action={setStudentDisabledAction.bind(null, s.id, true)}
                  label="Disable account"
                  confirm="Disable this student? They will be signed out and lose access to all courses until re-enabled."
                  danger
                />
              )}
            </div>
          </Panel>
          <Panel title="Changing a student's Gmail">
            <p className="text-sm text-ink-600">
              Access belongs to the Google account that redeemed the code. To move it to another Gmail: revoke access here, then record the payment
              again under the new address in <Link href="/admin/student-access" className="text-brand-700 underline">Student access</Link> and send a
              new code.
            </p>
          </Panel>
        </div>
      </div>
    </>
  );
}

export default function StudentPage({ params }: { params: Promise<{ id: string }> }) {
  return (
    <>
      <Link href="/admin/students" className="mb-6 inline-flex items-center gap-1.5 text-sm font-medium text-ink-600 hover:text-ink-950">
        <ArrowLeft className="size-4" aria-hidden /> All students
      </Link>
      <Suspense fallback={<LoadingPanel rows={8} />}>
        <StudentDetail params={params} />
      </Suspense>
    </>
  );
}
