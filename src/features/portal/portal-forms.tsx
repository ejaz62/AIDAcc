"use client";

import Link from "next/link";
import { useActionState } from "react";
import { useFormStatus } from "react-dom";
import { CheckCircle2, KeyRound, Loader2, LogOut } from "lucide-react";
import { Button, buttonClasses } from "@/components/ui/button";
import { inputClasses } from "@/components/ui/form";
import { cn } from "@/lib/cn";
import { ENQUIRY_CATEGORIES } from "@/features/enquiries/categories";
import { redeemCode, requestStudentHelp, signInWithGoogle, signOutStudent, type HelpState, type RedeemState } from "./actions";

function GoogleMark() {
  return (
    <svg viewBox="0 0 48 48" className="size-5" aria-hidden>
      <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
      <path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
      <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-7.9l-6.5 5C9.5 39.6 16.2 44 24 44z" />
      <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
    </svg>
  );
}

function GoogleSubmit() {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      disabled={pending}
      className="inline-flex h-12 w-full items-center justify-center gap-3 rounded-(--radius-control) border border-ink-300 bg-white px-5 text-base font-semibold text-slate-800 shadow-sm transition hover:bg-slate-50 disabled:opacity-60 sm:w-auto"
    >
      {pending ? <Loader2 className="size-5 animate-spin" aria-hidden /> : <GoogleMark />}
      {pending ? "Opening Google…" : "Sign in with Google"}
    </button>
  );
}

export function GoogleSignInButton({ returnTo = "/portal" }: { returnTo?: "/portal" | "/lead-finder" }) {
  return (
    <form action={signInWithGoogle}>
      <input type="hidden" name="returnTo" value={returnTo} />
      <GoogleSubmit />
    </form>
  );
}

export function SignOutButton({ returnTo = "/portal" }: { returnTo?: "/portal" | "/lead-finder" }) {
  return (
    <form action={signOutStudent}>
      <input type="hidden" name="returnTo" value={returnTo} />
      <Button type="submit" variant="secondary" size="sm">
        <LogOut className="size-4" aria-hidden /> Sign out
      </Button>
    </form>
  );
}

export function RedeemForm() {
  const [state, action, pending] = useActionState<RedeemState, FormData>(redeemCode, {});
  if (state.ok) {
    return (
      <div role="status" className="rounded-(--radius-control) border border-emerald-200 bg-emerald-50 p-4 text-emerald-900">
        <p className="flex items-center gap-2 font-semibold">
          <CheckCircle2 className="size-5" aria-hidden /> Your course is unlocked: {state.courseTitle}
        </p>
        <p className="mt-1 text-sm">From now on, just sign in with this Google account. You won&apos;t need the code again.</p>
        <Link href={`/portal/courses/${state.courseSlug}`} className={buttonClasses({ size: "sm", className: "mt-3" })}>
          Open the course
        </Link>
      </div>
    );
  }
  return (
    <form action={action} className="space-y-3">
      <label htmlFor="activation-code" className="text-sm font-semibold text-ink-800">
        Activation code
      </label>
      <div className="flex flex-col gap-2 sm:flex-row">
        <input
          id="activation-code"
          name="code"
          required
          autoComplete="off"
          autoCapitalize="characters"
          spellCheck={false}
          maxLength={40}
          placeholder="AIDA-XXXX-XXXX-XXXX-XXXX"
          aria-invalid={!!state.error}
          aria-describedby={state.error ? "activation-code-error" : "activation-code-hint"}
          className={cn(inputClasses(!!state.error), "font-mono tracking-wider uppercase")}
        />
        <Button type="submit" disabled={pending} className="sm:w-40">
          {pending ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <KeyRound className="size-4" aria-hidden />}
          Unlock course
        </Button>
      </div>
      {state.error ? (
        <p id="activation-code-error" role="alert" className="text-sm font-medium text-red-600">
          {state.error}
        </p>
      ) : (
        <p id="activation-code-hint" className="text-sm text-ink-500">
          Enter the code from AIDA&apos;s email exactly once. Dashes and capital letters don&apos;t matter.
        </p>
      )}
    </form>
  );
}

export function HelpForm() {
  const [state, action, pending] = useActionState<HelpState, FormData>(requestStudentHelp, {});
  if (state.reference) {
    return (
      <p role="status" className="rounded-(--radius-control) border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-900">
        <strong>Your request has been sent to AIDA staff.</strong> Reference: <span className="font-mono">{state.reference}</span>. Staff will see it in
        the AIDA dashboard and reply by email{" "}or WhatsApp. Please keep this reference.
      </p>
    );
  }
  return (
    <form action={action} className="space-y-4">
      <div>
        <label htmlFor="help-category" className="text-sm font-semibold text-ink-800">
          What do you need help with?
        </label>
        <select id="help-category" name="category" defaultValue="CODE" className={cn(inputClasses(), "mt-2 py-2.5")}>
          {ENQUIRY_CATEGORIES.map((c) => (
            <option key={c.value} value={c.value}>
              {c.label}
            </option>
          ))}
        </select>
      </div>
      <div>
        <label htmlFor="help-message" className="text-sm font-semibold text-ink-800">
          Details
        </label>
        <textarea
          id="help-message"
          name="message"
          required
          minLength={5}
          maxLength={2000}
          rows={4}
          dir="auto"
          placeholder="For example: my code says it can't be used, or I paid with a different Gmail address."
          className={cn(inputClasses(!!state.fieldErrors?.message), "mt-2 resize-y")}
        />
        {state.fieldErrors?.message && <p className="mt-1 text-sm font-medium text-red-600">{state.fieldErrors.message}</p>}
      </div>
      <div>
        <label htmlFor="help-whatsapp" className="flex items-baseline justify-between text-sm font-semibold text-ink-800">
          WhatsApp number <span className="text-xs font-normal text-ink-500">Optional</span>
        </label>
        <input id="help-whatsapp" name="whatsapp" type="tel" maxLength={30} autoComplete="tel" className={cn(inputClasses(!!state.fieldErrors?.whatsapp), "mt-2")} />
        {state.fieldErrors?.whatsapp && <p className="mt-1 text-sm font-medium text-red-600">{state.fieldErrors.whatsapp}</p>}
      </div>
      {state.error && !state.fieldErrors && (
        <p role="alert" className="text-sm font-medium text-red-600">
          {state.error}
        </p>
      )}
      <Button type="submit" disabled={pending}>
        {pending && <Loader2 className="size-4 animate-spin" aria-hidden />}
        Send to AIDA staff
      </Button>
      <p className="text-xs text-ink-500">AIDA will reply to your signed-in Gmail address (or WhatsApp, if you add it).</p>
    </form>
  );
}
