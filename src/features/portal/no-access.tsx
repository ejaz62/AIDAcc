import Link from "next/link";
import { ArrowLeft, Lock } from "lucide-react";
import { buttonClasses } from "@/components/ui/button";
import type { CourseLinks } from "./course-view";

export const portalLinks = (slug: string): CourseLinks => ({
  course: `/portal/courses/${slug}`,
  lesson: (id) => `/portal/courses/${slug}/lessons/${id}`,
  material: (id) => `/portal/material/${id}`,
});

export function BackLink({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <Link href={href} className="mb-4 inline-flex min-h-9 items-center gap-1.5 text-sm font-semibold text-brand-700 hover:underline">
      <ArrowLeft className="size-4 shrink-0" aria-hidden /> {children}
    </Link>
  );
}

export function NoAccess({ signedIn }: { signedIn: boolean }) {
  return (
    <div className="mx-auto max-w-xl rounded-(--radius-card) border border-border bg-surface p-8 text-center shadow-sm">
      <Lock className="mx-auto size-10 text-brand-600" aria-hidden />
      <h1 className="mt-4 text-2xl font-bold text-ink-950">{signedIn ? "This course isn't unlocked for your account" : "Please sign in"}</h1>
      <p className="mt-2 text-ink-600">
        {signedIn
          ? "Course content is only for enrolled students. If you have an activation code, enter it in the Student Portal. Make sure you signed in with the Gmail address AIDA sent it to."
          : "Sign in with Google in the Student Portal to open your course."}
      </p>
      <Link href="/portal" className={buttonClasses({ className: "mt-6" })}>
        Go to the Student Portal
      </Link>
    </div>
  );
}
