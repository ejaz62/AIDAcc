"use client";

import { useActionState, useEffect, useRef, useState, useTransition } from "react";
import { AlertTriangle, Check, CheckCircle2, Copy, KeyRound, Loader2, Mail, Plus, Send, Trash2 } from "lucide-react";
import { ACTIVATION_SUBJECT, activationCodeText } from "@/features/email/templates";
import { Button } from "@/components/ui/button";
import { Field, inputClasses } from "@/components/ui/form";
import { cn } from "@/lib/cn";
import {
  addAnnouncementAction,
  addBatchAction,
  addMaterialAction,
  addModuleAction,
  changeEmailAction,
  deleteCourseItemAction,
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

// --- Learning area -------------------------------------------------------------

function useResetOnSuccess(state: FormState) {
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state.ok) ref.current?.reset();
  }, [state]);
  return ref;
}

export function AddModuleForm({ programmeId }: { programmeId: string }) {
  const [state, action, pending] = useActionState<FormState, FormData>(addModuleAction.bind(null, programmeId), {});
  const ref = useResetOnSuccess(state);
  return (
    <form ref={ref} action={action} className="space-y-3">
      <input name="title" required maxLength={150} placeholder="Lesson title, e.g. Day 1 — Getting started with Claude" className={cn(inputClasses(), "py-2.5")} aria-label="Lesson title" />
      <textarea name="description" rows={2} maxLength={5000} placeholder="Short description (optional)" className={cn(inputClasses(), "resize-y py-2.5")} aria-label="Lesson description" />
      <div className="flex items-center gap-3">
        <input name="sortOrder" type="number" min={0} max={9999} defaultValue={0} className={cn(inputClasses(), "w-28 py-2")} aria-label="Order" title="Order (lower first)" />
        <Button type="submit" size="sm" disabled={pending}>
          {pending ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <Plus className="size-4" aria-hidden />} Add lesson
        </Button>
      </div>
      <Feedback state={state} success="Lesson added." />
    </form>
  );
}

export function AddMaterialForm({ programmeId, modules, accept }: { programmeId: string; modules: Array<{ id: string; title: string }>; accept: string }) {
  const [kind, setKind] = useState<"RECORDING" | "LINK" | "FILE">("RECORDING");
  const [state, action, pending] = useActionState<FormState, FormData>(addMaterialAction.bind(null, programmeId), {});
  const ref = useResetOnSuccess(state);
  const err = state.fieldErrors ?? {};
  return (
    <form ref={ref} action={action} className="space-y-3">
      {/* Kept in a hidden field: React resets radio buttons after each submission. */}
      <input type="hidden" name="kind" value={kind} />
      <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Type of material">
        {(
          [
            ["RECORDING", "Recording (video link)"],
            ["LINK", "Web link"],
            ["FILE", "Upload a file"],
          ] as const
        ).map(([value, label]) => (
          <label key={value} className={cn("cursor-pointer rounded-full px-3 py-1.5 text-sm font-medium ring-1 ring-inset", kind === value ? "bg-brand-600 text-on-brand ring-brand-600" : "text-ink-700 ring-ink-200")}>
            <input type="radio" name="materialKindChoice" value={value} checked={kind === value} onChange={() => setKind(value)} className="sr-only" />
            {label}
          </label>
        ))}
      </div>
      <input name="title" required maxLength={150} placeholder="Title, e.g. Day 1 class recording" className={cn(inputClasses(!!err.title), "py-2.5")} aria-label="Title" />
      {kind === "FILE" ? (
        <div>
          <input name="file" type="file" required accept={accept} className="block w-full text-sm text-ink-700 file:mr-3 file:rounded-lg file:border-0 file:bg-ink-100 file:px-3 file:py-2 file:font-semibold" aria-label="File" />
          <p className="mt-1 text-xs text-ink-500">PDF, Word, PowerPoint, Excel, ZIP, PNG, JPG or text · up to 4 MB.</p>
        </div>
      ) : (
        <div>
          <input name="url" type="url" required maxLength={1000} placeholder="https://…" className={cn(inputClasses(!!err.url), "py-2.5")} aria-label="Web address" />
          <p className="mt-1 text-xs text-ink-500">
            {kind === "RECORDING"
              ? "Use a private link, e.g. an unlisted YouTube video or a Google Drive video shared with “Anyone with the link”. Students reach it only through the portal."
              : "Shown only to students with access to this course."}
          </p>
        </div>
      )}
      <textarea name="description" rows={2} maxLength={1000} placeholder="Description (optional)" className={cn(inputClasses(), "resize-y py-2.5")} aria-label="Description" />
      <div className="flex flex-wrap items-center gap-3">
        <select name="moduleId" defaultValue="" className={cn(inputClasses(), "w-auto py-2")} aria-label="Lesson">
          <option value="">No lesson (other materials)</option>
          {modules.map((m) => (
            <option key={m.id} value={m.id}>
              {m.title}
            </option>
          ))}
        </select>
        <input name="sortOrder" type="number" min={0} max={9999} defaultValue={0} className={cn(inputClasses(), "w-24 py-2")} aria-label="Order" title="Order (lower first)" />
        <Button type="submit" size="sm" disabled={pending}>
          {pending ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <Plus className="size-4" aria-hidden />} Add
        </Button>
      </div>
      <Feedback state={state} success="Added to the learning area." />
    </form>
  );
}

export function AddAnnouncementForm({ programmeId }: { programmeId: string }) {
  const [state, action, pending] = useActionState<FormState, FormData>(addAnnouncementAction.bind(null, programmeId), {});
  const ref = useResetOnSuccess(state);
  return (
    <form ref={ref} action={action} className="space-y-3">
      <input name="title" required maxLength={150} placeholder="Title" className={cn(inputClasses(), "py-2.5")} aria-label="Announcement title" />
      <textarea name="body" required rows={3} maxLength={5000} placeholder="Announcement for students of this course" className={cn(inputClasses(), "resize-y py-2.5")} aria-label="Announcement" />
      <Button type="submit" size="sm" disabled={pending}>
        {pending ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <Plus className="size-4" aria-hidden />} Post announcement
      </Button>
      <Feedback state={state} success="Announcement posted." />
    </form>
  );
}

export function AddBatchForm({ programmeId }: { programmeId: string }) {
  const [state, action, pending] = useActionState<FormState, FormData>(addBatchAction.bind(null, programmeId), {});
  const ref = useResetOnSuccess(state);
  return (
    <form ref={ref} action={action} className="space-y-3">
      <input name="name" required maxLength={100} placeholder="Batch name, e.g. December batch (1–10)" className={cn(inputClasses(), "py-2.5")} aria-label="Batch name" />
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="text-xs font-medium text-ink-600">
          Starts
          <input name="startsOn" type="date" className={cn(inputClasses(), "mt-1 py-2")} />
        </label>
        <label className="text-xs font-medium text-ink-600">
          Ends
          <input name="endsOn" type="date" className={cn(inputClasses(), "mt-1 py-2")} />
        </label>
      </div>
      <input name="schedule" maxLength={200} placeholder="Class times, e.g. 9:00–10:00 PM (Pakistan time)" className={cn(inputClasses(), "py-2.5")} aria-label="Class schedule" />
      <input name="notes" maxLength={1000} placeholder="Notes (optional)" className={cn(inputClasses(), "py-2.5")} aria-label="Notes" />
      <Button type="submit" size="sm" disabled={pending}>
        {pending ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <Plus className="size-4" aria-hidden />} Add batch
      </Button>
      <Feedback state={state} success="Batch added." />
    </form>
  );
}

export function DeleteItemButton({ programmeId, type, id, what }: { programmeId: string; type: "module" | "material" | "announcement" | "batch"; id: string; what: string }) {
  return (
    <ActionButton
      action={() => deleteCourseItemAction(programmeId, type, id)}
      label="Remove"
      confirm={`Remove ${what}? This cannot be undone.`}
      danger
      icon={<Trash2 className="size-3.5" aria-hidden />}
    />
  );
}
