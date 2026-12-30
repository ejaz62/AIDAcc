import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ArrowLeft, Mail, MessageCircle, Phone } from "lucide-react";
import { buttonClasses } from "@/components/ui/button";
import { whatsappLink } from "@/features/admission/admin";
import { requireAdmin } from "@/features/admin/session";
import { LoadingPanel, Panel, StatusBadge } from "@/features/admin/ui";
import { AdvisorPanel, AidaView, BulletList, LeadStatusForm, SendToWhatsAppButton } from "@/features/questionnaire/admin-forms";
import { buildBrief } from "@/features/questionnaire/advisor";
import { WHATSAPP_LABELS } from "@/features/questionnaire/delivery";
import { answerItems, QUESTIONS } from "@/features/questionnaire/questions";
import { formatPkt, LEAD_STATUSES, leadStatusLabel, openQuestionnaire, questionnaireIdSchema } from "@/features/questionnaire/service";
import { whatsappConfig } from "@/features/questionnaire/whatsapp";
import { getDb } from "@/lib/db";

export const metadata: Metadata = { title: "Business questionnaire" };

async function Detail({ params }: { params: Promise<{ id: string }> }) {
  await requireAdmin();
  const { id } = await params;
  if (!questionnaireIdSchema.safeParse(id).success) notFound();
  const opened = await openQuestionnaire(getDb(), id);
  if (!opened) notFound();
  const { item, sameName } = opened;
  const brief = buildBrief(item);
  const unsent = ["NOT_CONFIGURED", "PENDING", "FAILED"].includes(item.whatsappStatus);

  return (
    <>
      <div className="mb-8 flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <h1 dir="auto" className="text-2xl font-bold break-words text-ink-950 sm:text-3xl">{item.businessName}</h1>
          <p className="mt-1 text-muted">
            {item.reference} · {formatPkt(item.createdAt)}
          </p>
        </div>
        <StatusBadge status={item.leadStatus} label={leadStatusLabel(item.leadStatus)} />
      </div>

      <div className="grid gap-6 xl:grid-cols-3">
        <div className="space-y-6 xl:col-span-2">
          <Panel title="The customer's answers">
            <ol className="space-y-5">
              {QUESTIONS.map((q, n) => (
                <li key={q.id}>
                  <p className="text-sm text-ink-500">
                    {n + 1}. {q.text}
                  </p>
                  <ul className="mt-2 flex flex-wrap gap-2">
                    {answerItems(item, q.id).map((a) => (
                      <li key={a} dir="auto" className="max-w-full rounded-(--radius-control) bg-ink-100 px-3 py-1.5 font-semibold break-words text-ink-950">
                        {a}
                      </li>
                    ))}
                  </ul>
                </li>
              ))}
            </ol>
          </Panel>
          <Panel title="AI Employee: sales recommendation">
            <AidaView>
              <p>{brief.recommendation}</p>
              {brief.services.length > 0 && <BulletList title="Suitable services" items={brief.services.map((s) => `${s.name}. ${s.why}`)} />}
              <BulletList title="Follow-up" items={brief.followUps} />
              <BulletList title="Not known from the questionnaire" items={brief.notKnown} />
            </AidaView>
            <h3 className="mt-6 mb-3 font-bold text-ink-950">Ask about this customer</h3>
            <AdvisorPanel customerId={item.id} placeholder="How should we approach this customer?" />
          </Panel>
        </div>
        <div className="space-y-6">
          <Panel title="Contact person">
            <p dir="auto" className="font-semibold break-words text-ink-950">{item.contactName}</p>
            <p className="mt-0.5 text-ink-700">{item.contactPhone}</p>
            {item.contactEmail && <p className="mt-0.5 break-all text-ink-700">{item.contactEmail}</p>}
            <div className="mt-4 flex flex-wrap gap-2">
              <a href={whatsappLink(item.contactPhone)} target="_blank" rel="noopener noreferrer" className={buttonClasses({})}>
                <MessageCircle className="size-4" aria-hidden /> WhatsApp
              </a>
              <a href={`tel:${item.contactPhone.replace(/[^\d+]/g, "")}`} className={buttonClasses({ variant: "secondary" })}>
                <Phone className="size-4" aria-hidden /> Call
              </a>
              {item.contactEmail && (
                <a href={`mailto:${item.contactEmail}`} className={buttonClasses({ variant: "secondary" })}>
                  <Mail className="size-4" aria-hidden /> Email
                </a>
              )}
            </div>
          </Panel>
          <Panel title="Lead">
            <LeadStatusForm id={item.id} status={item.leadStatus} statuses={LEAD_STATUSES} />
          </Panel>
          <Panel title="WhatsApp delivery">
            <StatusBadge status={item.whatsappStatus} label={WHATSAPP_LABELS[item.whatsappStatus]} />
            {item.whatsappUpdatedAt && <p className="mt-2 text-sm text-ink-500">{formatPkt(item.whatsappUpdatedAt)}</p>}
            {item.whatsappError && <p className="mt-2 text-sm break-words text-red-700">{item.whatsappError}</p>}
            {unsent && (whatsappConfig() ? <SendToWhatsAppButton id={item.id} /> : <p className="mt-3 text-sm text-ink-600">The answers are saved. They can be sent once WhatsApp is set up.</p>)}
          </Panel>
          {sameName.length > 0 && (
            <Panel title="Same business name">
              <ul className="space-y-3 text-sm">
                {sameName.map((s) => (
                  <li key={s.id}>
                    <Link href={`/admin/questionnaires/${s.id}`} className="font-semibold text-brand-700 underline underline-offset-2">
                      {s.reference}
                    </Link>
                    <p className="text-ink-500">
                      {s.location} · {formatPkt(s.createdAt)}
                    </p>
                  </li>
                ))}
              </ul>
            </Panel>
          )}
        </div>
      </div>
    </>
  );
}

export default function QuestionnairePage({ params }: { params: Promise<{ id: string }> }) {
  return (
    <>
      <Link href="/admin/questionnaires" className="mb-6 inline-flex items-center gap-1.5 text-sm font-medium text-ink-600 hover:text-ink-950">
        <ArrowLeft className="size-4" aria-hidden /> All questionnaires
      </Link>
      <Suspense fallback={<LoadingPanel rows={10} />}>
        <Detail params={params} />
      </Suspense>
    </>
  );
}
