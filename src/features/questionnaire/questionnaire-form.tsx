"use client";

import Link from "next/link";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Check, CheckCircle2, CloudOff, FileClock, Loader2, RotateCcw, Smartphone } from "lucide-react";
import { Button } from "@/components/ui/button";
import { inputClasses } from "@/components/ui/form";
import { cn } from "@/lib/cn";
import { HONEYPOT_FIELD, HONEYPOT_INPUT_PROPS } from "@/lib/honeypot";
import { answersSchema, CONTACT_FIELDS, fieldErrors, OTHER, QUESTIONS, type ChoiceQuestion, type FieldId, type Question } from "./questions";

type Values = Record<string, string | string[]>;
type Errors = Partial<Record<FieldId, string>>;
interface Draft {
  token: string;
  values: Values;
  /** Submit was pressed but no answer came back, so the record may or may not exist. */
  unsure: boolean;
}

const DRAFT_KEY = "aida-business-questionnaire-draft";
const TIMEOUT_MS = 25_000;

const newDraft = (): Draft => ({ token: crypto.randomUUID(), values: {}, unsure: false });

/** The answers so far, kept on this phone only. It is a draft until AIDA's server confirms the record. */
function readDraft(): Draft | null {
  try {
    const d = JSON.parse(localStorage.getItem(DRAFT_KEY) ?? "null") as Draft | null;
    return d && typeof d.token === "string" && d.values && typeof d.values === "object" ? d : null;
  } catch {
    return null;
  }
}
function keepDraft(d: Draft | null) {
  try {
    if (d) localStorage.setItem(DRAFT_KEY, JSON.stringify(d));
    else localStorage.removeItem(DRAFT_KEY);
  } catch {
    // Private browsing can refuse storage; the form still works, only without a draft.
  }
}
const hasAnswers = (v: Values) => Object.values(v).some((x) => x.length > 0);

const subscribeOnline = (notify: () => void) => {
  window.addEventListener("online", notify);
  window.addEventListener("offline", notify);
  return () => {
    window.removeEventListener("online", notify);
    window.removeEventListener("offline", notify);
  };
};
const useOnline = () => useSyncExternalStore(subscribeOnline, () => navigator.onLine, () => true);

/** The one word too long for half a small phone breaks with a hyphen; the stored answer is unchanged. */
const shown = (option: string) => option.replace("Manufacturing", "Manufactur\u00ADing");

const inputId = (q: Question) => `q-${q.id}`;

export function QuestionnaireForm() {
  const online = useOnline();
  const [draft, setDraft] = useState<Draft | null>(null);
  const [restored, setRestored] = useState(false);
  const [errors, setErrors] = useState<Errors>({});
  const [problem, setProblem] = useState("");
  const [sending, setSending] = useState(false);
  const [reference, setReference] = useState("");
  const busy = useRef(false);
  const honeypot = useRef<HTMLInputElement>(null);
  const top = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const saved = readDraft();
    // The draft exists only in the browser, so it can be read only after the page has loaded.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setDraft(saved ?? newDraft());
    setRestored(Boolean(saved && hasAnswers(saved.values)));
    if ("serviceWorker" in navigator) navigator.serviceWorker.register("/questionnaire-sw.js", { scope: "/business-questionnaire" }).catch(() => {});
  }, []);

  const values = draft?.values ?? {};

  function change(id: string, value: string | string[]) {
    if (!draft || busy.current) return;
    // Different answers after an unconfirmed attempt are a new record, so that no change is lost.
    const next: Draft = { token: draft.unsure ? crypto.randomUUID() : draft.token, values: { ...draft.values, [id]: value }, unsure: false };
    setDraft(next);
    keepDraft(hasAnswers(next.values) ? next : null);
    setProblem("");
    const field = QUESTIONS.find((x) => x.id === id || ("other" in x && x.other === id))?.id ?? (id as FieldId);
    if (errors[field]) setErrors((e) => ({ ...e, [field]: undefined }));
  }

  function startAgain() {
    keepDraft(null);
    setDraft(newDraft());
    setRestored(false);
    setErrors({});
    setProblem("");
    setReference("");
    window.scrollTo({ top: 0 });
  }

  function showErrors(found: Errors) {
    setErrors(found);
    const missing = [...QUESTIONS, ...CONTACT_FIELDS].filter((q) => found[q.id]);
    setProblem(missing.length === 1 ? "One answer is missing or needs a correction." : `${missing.length} answers are missing or need a correction.`);
    if (missing[0]) document.getElementById(`card-${missing[0].id}`)?.scrollIntoView({ block: "start" });
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (!draft || busy.current) return;
    const parsed = answersSchema.safeParse(draft.values);
    if (!parsed.success) return showErrors(fieldErrors(parsed.error, draft.values));
    if (!navigator.onLine) return setProblem("Not submitted: this phone is offline. The answers are kept here as an unsent draft. Connect to the internet, then press the button again.");

    busy.current = true;
    setSending(true);
    setProblem("");
    try {
      const response = await fetch("/api/questionnaire", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ formToken: draft.token, answers: parsed.data, [HONEYPOT_FIELD]: honeypot.current?.value ?? "" }),
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      const result = (await response.json().catch(() => null)) as { reference?: string; error?: string; fieldErrors?: Errors } | null;
      if (response.ok && result?.reference) {
        keepDraft(null);
        setReference(result.reference);
        top.current?.scrollIntoView();
      } else if (result?.fieldErrors && Object.keys(result.fieldErrors).length) showErrors(result.fieldErrors);
      else setProblem(`Not submitted: ${result?.error ?? "AIDA could not save the answers. Please press the button again."}`);
    } catch {
      const unsure = { ...draft, unsure: true };
      setDraft(unsure);
      keepDraft(unsure);
      setProblem("Not confirmed: the connection was lost before AIDA answered. The answers are kept here as a draft. Press the button again when the internet is back; it will not create a second record.");
    } finally {
      busy.current = false;
      setSending(false);
    }
  }

  if (reference)
    return (
      <div ref={top} role="status" className="rounded-(--radius-card) border border-emerald-200 bg-surface px-5 py-10 text-center shadow-(--shadow-card)">
        <CheckCircle2 className="mx-auto size-14 text-emerald-600" aria-hidden />
        <h2 className="mt-4 text-2xl font-bold text-ink-950">Thank you</h2>
        <p className="mt-2 text-ink-700">Your answers have been saved by AIDA.</p>
        <p className="mt-6 text-sm text-ink-500">Your reference</p>
        <p className="mt-1 font-display text-2xl font-extrabold tracking-wide text-ink-950">{reference}</p>
        <Button type="button" variant="secondary" size="lg" className="mt-8" onClick={startAgain}>
          Start a new questionnaire
        </Button>
      </div>
    );

  const answered = QUESTIONS.filter((q) => (values[q.id]?.length ?? 0) > 0).length;
  return (
    <div ref={top}>
      {!online && (
        <Notice icon={<CloudOff className="mt-0.5 size-5 shrink-0" aria-hidden />}>
          <strong>You are offline.</strong> You can fill in the questionnaire, but it stays an unsent draft on this phone. Nothing reaches AIDA until you are online and press Submit.
        </Notice>
      )}
      {restored && (
        <Notice icon={<FileClock className="mt-0.5 size-5 shrink-0" aria-hidden />}>
          <strong>Unsent draft.</strong> These answers were saved on this phone and have not been submitted.
          <button type="button" onClick={startAgain} className="mt-2 flex min-h-11 items-center gap-2 font-semibold underline underline-offset-4">
            <RotateCcw className="size-4" aria-hidden /> Clear and start again
          </button>
        </Notice>
      )}

      <form onSubmit={submit} noValidate className="space-y-4">
        {QUESTIONS.map((q, i) => (
          <QuestionCard key={q.id} number={i + 1} question={q} values={values} error={errors[q.id]} onChange={change} disabled={!draft || sending} />
        ))}
        <ContactCard values={values} errors={errors} onChange={change} disabled={!draft || sending} />
        <div aria-hidden className="absolute -left-[9999px] h-px w-px overflow-hidden">
          <label>
            Leave this empty
            <input ref={honeypot} {...HONEYPOT_INPUT_PROPS} />
          </label>
        </div>

        <div className="pt-2">
          {problem && (
            <p role="alert" className="mb-4 rounded-(--radius-control) border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-800">
              {problem}
            </p>
          )}
          <button
            type="submit"
            disabled={!draft || sending}
            className="flex min-h-16 w-full items-center justify-center gap-3 rounded-(--radius-card) bg-brand-600 px-6 text-lg font-extrabold tracking-wide text-white shadow-(--shadow-lift) transition-colors hover:bg-brand-700 active:bg-brand-800 disabled:opacity-60"
          >
            {sending && <Loader2 className="size-5 animate-spin" aria-hidden />}
            {sending ? "SUBMITTING…" : "SUBMIT QUESTIONNAIRE"}
          </button>
          <p className="mt-3 text-center text-sm text-ink-500" aria-live="polite">
            {answered} of {QUESTIONS.length} answered
          </p>
          <p className="mx-auto mt-4 max-w-md text-center text-xs leading-relaxed text-ink-500">
            AIDA uses these answers and your contact details only to understand your business and contact you about its services. See the{" "}
            <Link href="/privacy" target="_blank" prefetch={false} className="underline underline-offset-2">
              privacy notice
            </Link>
            .
          </p>
        </div>
      </form>
      <InstallHelp />
    </div>
  );
}

function Notice({ icon, children }: { icon: React.ReactNode; children: React.ReactNode }) {
  return (
    <div role="status" className="mb-4 flex gap-3 rounded-(--radius-card) border border-warning-200 bg-warning-50 p-4 text-sm leading-relaxed text-warning-900">
      {icon}
      <div>{children}</div>
    </div>
  );
}

interface CardProps {
  number: number;
  question: Question;
  values: Values;
  error?: string;
  disabled: boolean;
  onChange: (id: string, value: string | string[]) => void;
}

function QuestionCard({ number, question: q, values, error, disabled, onChange }: CardProps) {
  const errorId = `${inputId(q)}-error`;
  const heading = (
    <span className="flex gap-3 text-lg leading-snug font-bold text-ink-950">
      <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-ink-950 text-sm font-bold text-white" aria-hidden>
        {number}
      </span>
      {q.text}
    </span>
  );
  const box = cn("scroll-mt-4 rounded-(--radius-card) border bg-surface p-3.5 shadow-(--shadow-card) sm:p-5", error ? "border-red-400" : "border-border");
  const message = error && (
    <p id={errorId} className="mt-3 text-sm font-medium text-red-600">
      {error}
    </p>
  );

  if (q.kind === "text")
    return (
      <div id={`card-${q.id}`} className={box}>
        <label htmlFor={inputId(q)}>{heading}</label>
        <input
          id={inputId(q)}
          type="text"
          maxLength={150}
          autoComplete={q.autoComplete}
          placeholder={q.hint}
          disabled={disabled}
          value={(values[q.id] as string) ?? ""}
          onChange={(e) => onChange(q.id, e.target.value)}
          aria-invalid={Boolean(error)}
          aria-describedby={error ? errorId : undefined}
          className={cn(inputClasses(Boolean(error)), "mt-4")}
        />
        {message}
      </div>
    );

  return (
    <fieldset id={`card-${q.id}`} className={cn(box, "min-w-0")} disabled={disabled} aria-describedby={error ? errorId : undefined}>
      <legend className="float-left w-full">{heading}</legend>
      <p className="clear-both pt-2 text-sm text-ink-500">{q.kind === "multiple" ? "Choose all that apply" : "Choose one"}</p>
      <Options q={q} values={values} onChange={onChange} error={error} />
      {message}
    </fieldset>
  );
}

/** Not one of the numbered questions: only whom to call back. */
function ContactCard({ values, errors, disabled, onChange }: Pick<CardProps, "values" | "disabled" | "onChange"> & { errors: Errors }) {
  return (
    <fieldset disabled={disabled} className="min-w-0 rounded-(--radius-card) border border-border bg-surface p-3.5 shadow-(--shadow-card) sm:p-5">
      <legend className="float-left w-full text-lg font-bold text-ink-950">How can AIDA reach you?</legend>
      <div className="clear-both space-y-4 pt-4">
        {CONTACT_FIELDS.map((f) => {
          const error = errors[f.id];
          return (
            <div key={f.id} id={`card-${f.id}`} className="scroll-mt-4">
              <label htmlFor={`q-${f.id}`} className="flex items-baseline justify-between font-semibold text-ink-900">
                {f.label}
                {f.optional && <span className="text-sm font-normal text-ink-500">Optional</span>}
              </label>
              <input
                id={`q-${f.id}`}
                type={f.type}
                inputMode={f.inputMode}
                autoComplete={f.autoComplete}
                maxLength={f.max}
                value={(values[f.id] as string) ?? ""}
                onChange={(e) => onChange(f.id, e.target.value)}
                aria-invalid={Boolean(error)}
                aria-describedby={error ? `q-${f.id}-error` : undefined}
                className={cn(inputClasses(Boolean(error)), "mt-2")}
              />
              {error && (
                <p id={`q-${f.id}-error`} className="mt-2 text-sm font-medium text-red-600">
                  {error}
                </p>
              )}
            </div>
          );
        })}
      </div>
    </fieldset>
  );
}

function Options({ q, values, onChange, error }: { q: ChoiceQuestion; values: Values; onChange: CardProps["onChange"]; error?: string }) {
  const value = values[q.id];
  const chosen = Array.isArray(value) ? value : value ? [value] : [];
  const multiple = q.kind === "multiple";
  return (
    <>
      <div className="mt-3 grid grid-cols-2 gap-2.5">
        {q.options.map((option) => {
          const on = chosen.includes(option);
          return (
            <label
              key={option}
              className={cn(
                "relative flex min-h-14 cursor-pointer items-center gap-2 rounded-(--radius-control) border-2 px-2.5 py-2.5 text-sm leading-tight sm:gap-2.5 sm:px-3 sm:text-base font-medium break-words transition-colors select-none has-focus-visible:ring-4 has-focus-visible:ring-brand-200",
                on ? "border-brand-600 bg-brand-50 text-brand-900" : "border-ink-200 bg-surface text-ink-800 active:bg-ink-100",
              )}
            >
              <input
                type={multiple ? "checkbox" : "radio"}
                name={q.id}
                value={option}
                checked={on}
                onChange={() => onChange(q.id, !multiple ? option : on ? chosen.filter((c) => c !== option) : [...chosen, option])}
                className="absolute inset-0 size-full cursor-pointer opacity-0"
              />
              <span aria-hidden className={cn("flex size-5 shrink-0 items-center justify-center border-2", multiple ? "rounded-md" : "rounded-full", on ? "border-brand-600 bg-brand-600 text-white" : "border-ink-300")}>
                {on && <Check className="size-3.5" strokeWidth={3.5} />}
              </span>
              <span className="min-w-0">{shown(option)}</span>
            </label>
          );
        })}
      </div>
      {q.other && chosen.includes(OTHER) && (
        <input
          type="text"
          maxLength={200}
          aria-label={`${q.text} Other, please write`}
          placeholder="Please write your answer"
          value={(values[q.other] as string) ?? ""}
          onChange={(e) => onChange(q.other!, e.target.value)}
          className={cn(inputClasses(Boolean(error)), "mt-3")}
        />
      )}
    </>
  );
}

interface InstallEvent extends Event {
  prompt: () => Promise<unknown>;
}

const noChange = () => () => {};
/** "installed", "ios" (Safari has no install button of its own to offer) or "other". */
const phoneKind = () => {
  if (window.matchMedia("(display-mode: standalone)").matches || (navigator as { standalone?: boolean }).standalone) return "installed";
  return /iPhone|iPad|iPod/.test(navigator.userAgent) ? "ios" : "other";
};

/** A quiet line at the very end for whoever carries the questionnaire; hidden once installed. */
function InstallHelp() {
  const kind = useSyncExternalStore(noChange, phoneKind, () => "installed");
  const [offer, setOffer] = useState<InstallEvent | null>(null);
  useEffect(() => {
    const ready = (e: Event) => {
      e.preventDefault();
      setOffer(e as InstallEvent);
    };
    const done = () => setOffer(null);
    window.addEventListener("beforeinstallprompt", ready);
    window.addEventListener("appinstalled", done);
    return () => {
      window.removeEventListener("beforeinstallprompt", ready);
      window.removeEventListener("appinstalled", done);
    };
  }, []);

  if (kind === "ios")
    return (
      <p className="mt-10 flex items-center justify-center gap-2 text-center text-xs text-ink-500">
        <Smartphone className="size-4 shrink-0" aria-hidden /> To keep this on your home screen: tap Share, then “Add to Home Screen”.
      </p>
    );
  if (kind === "installed" || !offer) return null;
  return (
    <div className="mt-8 text-center">
      <Button type="button" variant="ghost" onClick={() => void offer.prompt().then(() => setOffer(null))}>
        <Smartphone className="size-4" aria-hidden /> Add to home screen
      </Button>
    </div>
  );
}
