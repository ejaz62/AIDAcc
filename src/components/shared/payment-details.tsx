"use client";

import { useState } from "react";
import { Check, Copy, Landmark, Smartphone } from "lucide-react";
import { paymentAccounts } from "@/content/payment";

function CopyValue({ label, value }: { label: string; value: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="flex items-center justify-between gap-3 py-1.5">
      <div className="min-w-0">
        <p className="text-xs text-ink-500">{label}</p>
        <p className="font-mono text-sm font-semibold break-all text-ink-950">{value}</p>
      </div>
      <button
        type="button"
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(value.replace(/\s+/g, ""));
            setCopied(true);
            setTimeout(() => setCopied(false), 1500);
          } catch {
            /* the value stays visible to copy by hand */
          }
        }}
        aria-label={`Copy ${label}`}
        className="inline-flex shrink-0 items-center gap-1 rounded-(--radius-control) px-2.5 py-1.5 text-xs font-semibold text-ink-700 ring-1 ring-border hover:bg-ink-100"
      >
        {copied ? <Check className="size-3.5 text-emerald-500" aria-hidden /> : <Copy className="size-3.5" aria-hidden />}
        {copied ? "Copied" : "Copy"}
      </button>
    </div>
  );
}

/** Easypaisa and bank details, each value with a Copy button. */
export function PaymentDetails() {
  const { easypaisa, bank } = paymentAccounts;
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <div className="rounded-(--radius-control) border border-border bg-surface p-4">
        <p className="mb-1 flex items-center gap-2 font-bold text-ink-950">
          <Smartphone className="size-4 text-cyan-300" aria-hidden /> {easypaisa.label}
        </p>
        <CopyValue label="Easypaisa number" value={easypaisa.number} />
        <p className="text-sm text-ink-600">Account holder: {easypaisa.holder}</p>
      </div>
      <div className="rounded-(--radius-control) border border-border bg-surface p-4">
        <p className="mb-1 flex items-center gap-2 font-bold text-ink-950">
          <Landmark className="size-4 text-cyan-300" aria-hidden /> {bank.bank}
        </p>
        <p className="text-sm text-ink-600">
          {bank.branch} · Account title: <span className="font-semibold text-ink-950">{bank.title}</span>
        </p>
        <CopyValue label="Account number" value={bank.account} />
        <CopyValue label="IBAN" value={bank.iban} />
        <p className="mt-1 text-xs text-ink-500">{bank.note}</p>
      </div>
    </div>
  );
}
