"use client";

import { useActionState, useState, useTransition } from "react";
import { AlertTriangle, Check, CheckCircle2, Copy, KeyRound, Loader2, Mail, Send } from "lucide-react";
import { ACTIVATION_SUBJECT, activationCodeText } from "@/features/email/templates";
import { Button } from "@/components/ui/button";
import { Field, inputClasses } from "@/components/ui/form";
import { cn } from "@/lib/cn";
import {
  changeEmailAction,
  issueCodeAction,
  recordPaymentAction,
  verifyAndSendAction,
  revokeEntitlementAction,
  type FormState,
  type IssueState,
} from "./admin-actions";

const CURRENCIES = ["PKR", "SAR", "USD"];
const METHODS = ["Easypaisa", "JazzCash", "Bank transfer", "Cash", "Other"];

function Feedback({ state, success }: { state: FormState; success?: string }) {
  if (state.error) return <p role="alert" className="mt-2 text-sm font-medium text-red-600">{state.error}</p>;
  if (state.ok && (state.message || success)) return <p role="status" className="mt-2 text-sm font-medium text-emerald-700">{state.message ?? success}</p>;
  return null;
}

/** Runs a one-off server action (verify, revoke, restore…) with an optional confirmation. */
export function ActionButton({
  action,
  label,
  confirm,
  variant = "secondary",
  danger,
  icon,
}: {
  action: () => Promise<FormState>;
  label: string;
  confirm?: string;
  variant?: "primary" | "secondary";
  danger?: boolean;
  icon?: React.ReactNode;
}) {
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  return (
    <span className="inline-flex flex-col">
      <Button
        type="button"
        size="sm"
        variant={variant}
        disabled={pending}
        className={cn(danger && "text-red-700 ring-red-200 hover:bg-red-50")}
        onClick={() => {
          if (confirm && !window.confirm(confirm)) return;
          setError(null);
          start(async () => {
            const r = await action();
            if (r.error) setError(r.error);
          });
        }}
      >
        {pending ? <Loader2 className="size-4 animate-spin" aria-hidden /> : icon}
        {label}
      </Button>
      {error && <span role="alert" className="mt-1 text-xs font-medium text-red-600">{error}</span>}
    </span>
  );
}

export function CopyButton({ text, label }: { text: string; label: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <Button
      type="button"
      size="sm"
      variant="secondary"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(text);
          setCopied(true);
          setTimeout(() => setCopied(false), 2000);
        } catch {
          window.prompt("Copy this text:", text);
        }
      }}
    >
      {copied ? <Check className="size-4 text-emerald-600" aria-hidden /> : <Copy className="size-4" aria-hidden />}
      {copied ? "Copied" : label}
    </Button>
  );
}

// --- Payments ------------------------------------------------------------------

export function RecordPaymentForm({ courses, today }: { courses: Array<{ id: string; title: string; status: string }>; today: string }) {
  const [state, action, pending] = useActionState<FormState, FormData>(recordPaymentAction, {});
  const err = state.fieldErrors ?? {};
  return (
    <form action={action} className="space-y-5" noValidate>
      <Field id="programmeId" label="Course" error={err.programmeId}>
        <select id="programmeId" name="programmeId" defaultValue={courses[0]?.id} className={cn(inputClasses(!!err.programmeId), "py-2.5")}>
          {courses.map((c) => (
            <option key={c.id} value={c.id}>
              {c.title}
              {c.status !== "PUBLISHED" ? " (unpublished)" : ""}
            </option>
          ))}
        </select>
      </Field>
      <div className="grid gap-5 sm:grid-cols-2">
        <Field id="studentName" label="Student's name" error={err.studentName}>
          <input id="studentName" name="studentName" required maxLength={120} className={inputClasses(!!err.studentName)} />
        </Field>
        <Field id="email" label="Student's Gmail address" hint="The Google account the student will sign in with." error={err.email}>
          <input id="email" name="email" type="email" required maxLength={254} autoComplete="off" className={inputClasses(!!err.email)} />
        </Field>
      </div>
      <div className="grid gap-5 sm:grid-cols-3">
        <Field id="amount" label="Amount paid" error={err.amount}>
          <input id="amount" name="amount" inputMode="decimal" required className={inputClasses(!!err.amount)} />
        </Field>
        <Field id="currency" label="Currency" error={err.currency}>
          <select id="currency" name="currency" className={cn(inputClasses(!!err.currency), "py-2.5")}>
            {CURRENCIES.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
        </Field>
        <Field id="paidOn" label="Payment date" error={err.paidOn}>
          <input id="paidOn" name="paidOn" type="date" defaultValue={today} max={today} required className={inputClasses(!!err.paidOn)} />
        </Field>
      </div>
      <div className="grid gap-5 sm:grid-cols-2">
        <Field id="method" label="Payment method" error={err.method}>
          <select id="method" name="method" className={cn(inputClasses(!!err.method), "py-2.5")}>
            {METHODS.map((m) => (
              <option key={m}>{m}</option>
            ))}
          </select>
        </Field>
        <Field id="reference" label="Transaction / receipt reference" hint="Never enter card numbers, passwords or bank PINs." error={err.reference}>
          <input id="reference" name="reference" required maxLength={120} autoComplete="off" className={inputClasses(!!err.reference)} />
        </Field>
      </div>
      <Field id="notes" label="Notes" optional error={err.notes}>
        <textarea id="notes" name="notes" rows={2} maxLength={1000} className={cn(inputClasses(!!err.notes), "resize-y")} />
      </Field>
      <label className="flex items-start gap-3 rounded-(--radius-control) border border-amber-200 bg-amber-50 p-4 text-sm text-amber-950">
        <input type="checkbox" name="verified" className="mt-0.5 size-4 accent-emerald-600" />
        <span>
          <strong>I have checked that this payment has been received</strong> (for example in the Easypaisa or bank account). Leave unticked to
          record it as awaiting verification. When ticked, the activation code is created and emailed to the student automatically.
        </span>
      </label>
      <Feedback state={state} />
      <Button type="submit" disabled={pending}>
        {pending && <Loader2 className="size-4 animate-spin" aria-hidden />}
        Save payment
      </Button>
    </form>
  );
}

// --- Activation code -------------------------------------------------------------

type CodeContext = { studentName: string; email: string; courseTitle: string; portalUrl: string };

/** What staff see after a code was generated: confirmation it was emailed, or a manual fallback. */
function CodeResult({ state, ctx }: { state: IssueState; ctx: CodeContext }) {
  const validUntil = new Date(state.expiresAt!).toLocaleDateString("en-GB", { dateStyle: "medium" });
  const body = activationCodeText({ studentName: ctx.studentName, courseTitle: ctx.courseTitle, code: state.code!, portalUrl: ctx.portalUrl });
  const gmail = `https://mail.google.com/mail/?view=cm&fs=1&to=${encodeURIComponent(ctx.email)}&su=${encodeURIComponent(ACTIVATION_SUBJECT)}`;

  if (state.emailStatus === "SENT") {
    return (
      <div role="status" className="rounded-(--radius-control) border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-900">
        <p className="flex items-center gap-2 font-semibold">
          <CheckCircle2 className="size-4" aria-hidden /> Activation code emailed to {state.email ?? ctx.email}
        </p>
        <p className="mt-1">
          Valid until {validUntil}. The student signs in to the Student Portal with that Gmail address and enters the code. Nothing else to do.
        </p>
        <p className="mt-2 text-xs text-emerald-800">Tip: ask the student to check their Spam folder if it hasn&apos;t arrived within a few minutes.</p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div role="alert" className="rounded-(--radius-control) border border-warning-200 bg-warning-50 p-4 text-sm text-warning-900">
        <p className="flex items-center gap-2 font-semibold">
          <AlertTriangle className="size-4" aria-hidden />
          {state.emailStatus === "PREVIEW" ? "Code created, but email sending is switched off" : "Code created, but the email could not be sent"}
        </p>
        <p className="mt-1">
          {state.emailStatus === "PREVIEW"
            ? "The website is in email preview mode, so nothing was sent. Send the code yourself using the buttons below."
            : "Please send the code yourself using the buttons below."}
        </p>
        {state.emailError && <p className="mt-1 text-xs break-words">{state.emailError}</p>}
      </div>
      <div className="rounded-(--radius-control) border border-border bg-white p-4">
        <p className="text-sm font-semibold text-ink-900">Activation code for {ctx.email}</p>
        <p className="mt-2 font-mono text-2xl font-bold tracking-wider break-all text-ink-950 select-all">{state.code}</p>
        <p className="mt-2 text-xs text-ink-500">Shown only now — AIDA stores only a secure fingerprint of it. Valid until {validUntil}.</p>
      </div>
      <div className="flex flex-wrap gap-2">
        <CopyButton text={state.code!} label="Copy code" />
        <CopyButton text={body} label="Copy email text" />
        <a
          href={gmail}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex h-9 items-center gap-2 rounded-(--radius-control) bg-brand-600 px-3.5 text-sm font-semibold text-on-brand hover:bg-brand-700"
        >
          <Mail className="size-4" aria-hidden /> Open Gmail to {ctx.email}
        </a>
      </div>
      <details className="rounded-(--radius-control) border border-border bg-ink-50 p-3 text-sm">
        <summary className="cursor-pointer font-semibold text-ink-800">Email to send (subject: {ACTIVATION_SUBJECT})</summary>
        <pre className="mt-3 font-sans text-sm whitespace-pre-wrap text-ink-800">{body}</pre>
      </details>
    </div>
  );
}

/** "Payment received": verifies the payment and emails the code in one click. */
export function VerifyAndSendPanel({ paymentId, ...ctx }: CodeContext & { paymentId: string }) {
  const [state, action, pending] = useActionState<IssueState, FormData>(verifyAndSendAction.bind(null, paymentId), {});
  if (state.code) return <CodeResult state={state} ctx={ctx} />;
  return (
    <form action={action}>
      <Button type="submit" disabled={pending} className="h-auto min-h-10 py-2 text-left whitespace-normal">
        {pending ? <Loader2 className="size-4 shrink-0 animate-spin" aria-hidden /> : <Send className="size-4 shrink-0" aria-hidden />}
        {pending ? "Verifying and sending…" : "Payment received — verify and email code"}
      </Button>
      <p className="mt-2 text-xs text-ink-500">
        The code is created automatically and emailed to <strong>{ctx.email}</strong>. It works only for that Gmail address, only for {ctx.courseTitle}, and only once.
      </p>
      <Feedback state={state} />
    </form>
  );
}

/** For a verified payment: (re)sends a fresh code. Any unused earlier code stops working. */
export function IssueCodePanel({ paymentId, hasActiveCode, ...ctx }: CodeContext & { paymentId: string; hasActiveCode: boolean }) {
  const [state, action, pending] = useActionState<IssueState, FormData>(issueCodeAction.bind(null, paymentId), {});
  if (state.code) return <CodeResult state={state} ctx={ctx} />;
  return (
    <form action={action}>
      <p className="mb-3 text-sm text-ink-600">
        {hasActiveCode
          ? "A code has already been sent. If the student can't find it, send a new one — the earlier code stops working."
          : <>The code will be emailed to <strong>{ctx.email}</strong> and works only for {ctx.courseTitle}, only once.</>}
      </p>
      <Button type="submit" disabled={pending} variant={hasActiveCode ? "secondary" : "primary"}>
        {pending ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <KeyRound className="size-4" aria-hidden />}
        {pending ? "Sending…" : hasActiveCode ? "Send a new code" : "Email activation code"}
      </Button>
      <Feedback state={state} />
    </form>
  );
}

export function ChangeEmailForm({ paymentId, email }: { paymentId: string; email: string }) {
  const [state, action, pending] = useActionState<FormState, FormData>(changeEmailAction.bind(null, paymentId), {});
  return (
    <form action={action} className="space-y-3">
      <label htmlFor="new-email" className="text-sm font-semibold text-ink-800">
        Correct Gmail address
      </label>
      <input id="new-email" name="email" type="email" required defaultValue={email} key={email} className={cn(inputClasses(!!state.error), "py-2.5")} />
      <label className="flex items-start gap-2 text-sm text-ink-700">
        <input type="checkbox" name="confirm" className="mt-0.5 size-4" /> I have confirmed the new address with the student.
      </label>
      <Button type="submit" variant="secondary" size="sm" disabled={pending}>
        {pending && <Loader2 className="size-4 animate-spin" aria-hidden />}
        Update address
      </Button>
      <Feedback state={state} />
    </form>
  );
}

export function RevokeEntitlementForm({ entitlementId }: { entitlementId: string }) {
  const [open, setOpen] = useState(false);
  const [state, action, pending] = useActionState<FormState, FormData>(revokeEntitlementAction.bind(null, entitlementId), {});
  if (!open) {
    return (
      <Button type="button" size="sm" variant="secondary" className="text-red-700 ring-red-200 hover:bg-red-50" onClick={() => setOpen(true)}>
        Revoke access…
      </Button>
    );
  }
  return (
    <form action={action} className="mt-2 w-full space-y-2 rounded-(--radius-control) border border-red-200 bg-red-50 p-3">
      <label htmlFor={`reason-${entitlementId}`} className="text-sm font-semibold text-red-900">
        Reason (kept in the record)
      </label>
      <input id={`reason-${entitlementId}`} name="reason" required maxLength={300} placeholder="e.g. Refund issued on 20 Nov" className={cn(inputClasses(), "py-2")} />
      <div className="flex gap-2">
        <Button type="submit" size="sm" disabled={pending} className="bg-red-600 text-white hover:bg-red-700">
          {pending && <Loader2 className="size-4 animate-spin" aria-hidden />} Revoke access
        </Button>
        <Button type="button" size="sm" variant="ghost" onClick={() => setOpen(false)}>
          Cancel
        </Button>
      </div>
      <Feedback state={state} />
    </form>
  );
}
