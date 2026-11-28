import type { Metadata } from "next";
import Link from "next/link";
import { ContactCta } from "@/components/home/contact-cta";
import { Programmes } from "@/components/home/programmes";
import { PageHeader } from "@/components/layout/page-header";

export const metadata: Metadata = {
  title: "Courses",
  description: "Courses offered by AIDA, the Artificial Intelligence Digital Academy.",
};

export default function ProgrammesPage() {
  return (
    <>
      <PageHeader
        eyebrow="Courses"
        title="AIDA courses"
        lead={
          <>
            Live, practical AI courses for beginners. Choose a course to see its details, fees and how to enrol. Already enrolled? Open your
            course in the{" "}
            <Link href="/portal" className="font-semibold text-accent-300 underline underline-offset-2">
              Student Portal
            </Link>
            .
          </>
        }
      />
      <Programmes />
      <ContactCta />
    </>
  );
}
