import type { Metadata, Viewport } from "next";
import { LogoWordmark } from "@/components/ui/logo";
import { QuestionnaireForm } from "@/features/questionnaire/questionnaire-form";

const title = "Business Questionnaire";
const description = "Tell AIDA about your business in ten short questions.";

export const metadata: Metadata = {
  title,
  description,
  manifest: "/questionnaire/manifest.webmanifest",
  appleWebApp: { capable: true, title: "AIDA Business", statusBarStyle: "black-translucent" },
  icons: { apple: "/questionnaire/apple-touch-icon.png" },
  openGraph: { title: `AIDA ${title}`, description },
  // Shared by link with customers; not a page for search results.
  robots: { index: false, follow: false },
};
export const viewport: Viewport = { themeColor: "#0b0e19", viewportFit: "cover" };

/** Stands apart from the website's menu and chat, so a customer sees only the questionnaire. */
export default function BusinessQuestionnairePage() {
  return (
    <div className="min-h-screen bg-ink-50">
      <header className="bg-ink-950 px-5 pt-[calc(env(safe-area-inset-top)+1.5rem)] pb-7 text-white">
        <div className="mx-auto max-w-2xl">
          <LogoWordmark className="h-6" />
          <h1 className="mt-5 text-2xl font-extrabold sm:text-3xl">Tell us about your business</h1>
          <p className="mt-2 text-ink-300">Ten short questions, so AIDA can understand what would help you.</p>
        </div>
      </header>
      <main id="main" className="mx-auto max-w-2xl px-4 pt-5 pb-[calc(env(safe-area-inset-bottom)+2.5rem)]">
        <QuestionnaireForm />
      </main>
    </div>
  );
}
