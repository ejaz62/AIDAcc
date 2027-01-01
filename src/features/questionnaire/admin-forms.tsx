"use client";

import Link from "next/link";
import { useActionState, useState, useTransition } from "react";
import { Copy, ExternalLink, Loader2, MessageCircle, Send, Sparkles } from "lucide-react";
import { Button, buttonClasses } from "@/components/ui/button";
import { inputClasses } from "@/components/ui/form";
import { cn } from "@/lib/cn";
import { askAdvisorAction, sendToWhatsAppAction, setLeadStatusAction, type AdvisorState, type QuestionnaireActionState } from "./actions";

function Feedback({ state, success }: { state: QuestionnaireActionState; success: string }) {
  if (state.error) return <p role="alert" className="mt-2 text-sm font-medium text-red-600">{state.error}</p>;
  if (state.ok) return <p role="status" className="mt-2 text-sm font-medium text-emerald-700">{success}</p>;
  return null;
}

export function LeadStatusForm({ id, status, statuses }: { id: string; status: string; statuses: Array<{ value: string; label: string }> }) {
  const [state, action, pending] = useActionState<QuestionnaireActionState, FormData>(setLeadStatusAction.bind(null, id), {});
  return (
    <form action={action}>
      <label className="block text-sm font-semibold text-ink-800">
        Lead status
        <select name="status" defaultValue={status} key={status} className={cn(inputClasses(), "mt-2 py-2.5")}>
          {statuses.map((s) => (
            <option key={s.value} value={s.value}>
              {s.label}
            </option>
          ))}
        </select>
      </label>
      <Button type="submit" className="mt-3" disabled={pending}>
        {pending && <Loader2 className="size-4 animate-spin" aria-hidden />} Save status
      </Button>
      <Feedback state={state} success="Saved." />
    </form>
  );
}

export function SendToWhatsAppButton({ id }: { id: string }) {
  const [state, setState] = useState<QuestionnaireActionState>({});
  const [pending, start] = useTransition();
  return (
    <div className="mt-4">
      <Button type="button" variant="secondary" disabled={pending} onClick={() => start(async () => setState(await sendToWhatsAppAction(id)))}>
        {pending ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <Send className="size-4" aria-hidden />} Send to WhatsApp now
      </Button>
      <Feedback state={state} success="WhatsApp accepted the message." />
    </div>
  );
}

export function ShareLink({ url }: { url: string }) {
  const [copied, setCopied] = useState(false);
  const message = `Please tell us about your business in ten short questions: ${url}`;
  return (
    <div className="flex flex-wrap items-center gap-2.5">
      <code className="max-w-full rounded-(--radius-control) bg-ink-100 px-3 py-2.5 text-sm break-all text-ink-900">{url}</code>
      <a href={url} target="_blank" rel="noopener" className={buttonClasses({})}>
        <ExternalLink className="size-4" aria-hidden /> Open
      </a>
      <Button type="button" variant="secondary" onClick={() => void navigator.clipboard.writeText(url).then(() => setCopied(true))}>
        <Copy className="size-4" aria-hidden /> {copied ? "Copied" : "Copy link"}
      </Button>
      <a href={`https://wa.me/?text=${encodeURIComponent(message)}`} target="_blank" rel="noopener noreferrer" className={buttonClasses({ variant: "secondary" })}>
        <MessageCircle className="size-4" aria-hidden /> Share on WhatsApp
      </a>
    </div>
  );
}

/** Ask the AI Employee: about one customer, or (without an id) about whichever customer the question names. */
export function AdvisorPanel({ customerId = null, placeholder }: { customerId?: string | null; placeholder: string }) {
  const [state, action, pending] = useActionState<AdvisorState, FormData>(askAdvisorAction.bind(null, customerId), {});
  const result = state.result;
  return (
    <div>
      <form action={action} className="flex flex-col gap-2.5 sm:flex-row">
        <input name="question" required maxLength={500} defaultValue={state.question} key={state.question} aria-label="Question for the AI Employee" placeholder={placeholder} className={cn(inputClasses(), "py-2.5")} />
        <Button type="submit" disabled={pending} className="shrink-0">
          {pending ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <Sparkles className="size-4" aria-hidden />} Ask
        </Button>
      </form>
      {result && !result.ok && <p role="alert" className="mt-3 text-sm font-medium text-red-600">{result.error}</p>}
      {result?.ok && (
        <div role="status" className="mt-5 space-y-4">
          <p className="text-sm text-ink-600">
            <Link href={`/admin/questionnaires/${result.reply.customer.id}`} className="font-semibold text-brand-700 underline underline-offset-2">
              {result.reply.customer.businessName}
            </Link>{" "}
            · {result.reply.customer.reference}
            {result.reply.customer.others > 0 && ` · the newest of ${result.reply.customer.others + 1} questionnaires with this name`}
          </p>
          <CustomerSaid items={result.reply.said} />
          {(result.reply.view || result.reply.followUps.length > 0) && (
            <AidaView>
              {result.reply.view && <p className="whitespace-pre-line">{result.reply.view}</p>}
              {result.reply.followUps.length > 0 && <BulletList title="Follow-up" items={result.reply.followUps} />}
            </AidaView>
          )}
        </div>
      )}
    </div>
  );
}

export function CustomerSaid({ items }: { items: Array<{ question: string; answer: string }> }) {
  return (
    <section className="rounded-(--radius-control) border border-emerald-200 bg-emerald-50 p-4">
      <h3 className="text-xs font-bold tracking-wide text-emerald-800 uppercase">What the customer answered</h3>
      <dl className="mt-3 space-y-3 text-sm">
        {items.map((i) => (
          <div key={i.question}>
            <dt className="text-ink-600">{i.question}</dt>
            <dd dir="auto" className="font-semibold break-words text-ink-950">{i.answer}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

export function AidaView({ children }: { children: React.ReactNode }) {
  return (
    <section className="rounded-(--radius-control) border border-brand-200 bg-brand-50 p-4 text-sm leading-relaxed text-ink-900">
      <h3 className="text-xs font-bold tracking-wide text-brand-800 uppercase">AIDA&apos;s suggestion, not the customer&apos;s words</h3>
      <div className="mt-3 space-y-4">{children}</div>
      <p className="mt-4 text-xs text-ink-500">Worked out from the answers by AIDA&apos;s fixed rules.</p>
    </section>
  );
}

export function BulletList({ title, items }: { title: string; items: string[] }) {
  return (
    <div>
      <p className="font-bold">{title}</p>
      <ul className="mt-1.5 list-disc space-y-1 pl-5">
        {items.map((i) => (
          <li key={i}>{i}</li>
        ))}
      </ul>
    </div>
  );
}
