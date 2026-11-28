import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ArrowLeft } from "lucide-react";
import { getDb } from "@/lib/db";
import { requireAdmin } from "@/features/admin/session";
import { AdminPageHeader, LoadingPanel, Panel } from "@/features/admin/ui";
import { listCourseOptions } from "@/features/portal/admin";
import { RecordPaymentForm } from "@/features/portal/admin-forms";

export const metadata: Metadata = { title: "Record a payment" };

async function Form() {
  await requireAdmin();
  const courses = await listCourseOptions(getDb());
  if (courses.length === 0) {
    return (
      <Panel>
        <p className="text-ink-700">
          Add a course first in <Link href="/admin/programmes" className="font-semibold text-brand-700 underline">Programmes</Link>.
        </p>
      </Panel>
    );
  }
  return (
    <Panel>
      <RecordPaymentForm courses={courses} today={new Date().toISOString().slice(0, 10)} />
    </Panel>
  );
}

export default function NewPaymentPage() {
  return (
    <div className="max-w-3xl">
      <Link href="/admin/student-access" className="mb-6 inline-flex items-center gap-1.5 text-sm font-medium text-ink-600 hover:text-ink-950">
        <ArrowLeft className="size-4" aria-hidden /> Student access
      </Link>
      <AdminPageHeader
        title="Record a payment"
        lead="Enter the payment details. Only a payment you have verified can receive an activation code. This website does not check bank or Easypaisa transactions itself."
      />
      <Suspense fallback={<LoadingPanel rows={6} />}>
        <Form />
      </Suspense>
    </div>
  );
}
