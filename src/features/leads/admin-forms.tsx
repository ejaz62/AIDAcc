"use client";

import { useActionState } from "react";
import { CheckCircle2, Loader2 } from "lucide-react";
import { inputClasses } from "@/components/ui/form";
import { LEAD_PACK } from "./credits";
import { grantSearchesAction, type GrantState } from "./admin-actions";

export function GrantSearchesForm() {
  const [state, action, pending] = useActionState<GrantState, FormData>(grantSearchesAction, {});
  return (
    <form action={action} className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-[2fr_1fr_1fr]">
        <div>
          <label htmlFor="g-email" className="text-sm font-semibold text-ink-900">
            Their Gmail address
          </label>
          <input id="g-email" name="email" type="email" required placeholder="name@gmail.com" className={inputClasses(false)} />
        </div>
        <div>
          <label htmlFor="g-searches" className="text-sm font-semibold text-ink-900">
            Searches
          </label>
          <input id="g-searches" name="searches" type="number" min={1} max={100} required defaultValue={LEAD_PACK.searches} className={inputClasses(false)} />
        </div>
        <div>
          <label htmlFor="g-amount" className="text-sm font-semibold text-ink-900">
            Amount paid (PKR)
          </label>
          <input id="g-amount" name="amountPkr" type="number" min={0} required defaultValue={LEAD_PACK.pricePkr} className={inputClasses(false)} />
        </div>
      </div>
      <div>
        <label htmlFor="g-note" className="text-sm font-semibold text-ink-900">
          Note (optional)
        </label>
        <input id="g-note" name="note" maxLength={200} placeholder="e.g. Easypaisa ref 1234, 1 Dec" className={inputClasses(false)} />
      </div>
      {state.error && (
        <p role="alert" className="rounded-(--radius-control) border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
          {state.error}
        </p>
      )}
      {state.ok && (
        <p role="status" className="flex items-center gap-2 rounded-(--radius-control) border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900">
          <CheckCircle2 className="size-4" aria-hidden /> {state.message}
        </p>
      )}
      <button
        type="submit"
        disabled={pending}
        className="inline-flex h-11 items-center justify-center gap-2 rounded-(--radius-control) bg-brand-600 px-5 text-sm font-semibold text-on-brand hover:bg-brand-700 disabled:opacity-50"
      >
        {pending && <Loader2 className="size-4 animate-spin" aria-hidden />}
        Payment verified — add searches
      </button>
    </form>
  );
}
