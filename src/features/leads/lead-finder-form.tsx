"use client";

import { useEffect, useRef, useState } from "react";
import { Copy, Download, ExternalLink, Loader2, MapPin, Search, Star } from "lucide-react";
import { cn } from "@/lib/cn";
import type { Lead, WebsiteStatus } from "./lead-finder";
import type { FieldName, LeadSearchResult } from "./service";
import type { LeadBalance } from "./credits";
import { BuySearchesButton } from "./buy-dialog";

const STATUS: Record<WebsiteStatus, { label: string; className: string }> = {
  none: { label: "No website", className: "bg-red-50 text-red-700 ring-red-200" },
  social: { label: "Social page only", className: "bg-amber-50 text-amber-800 ring-amber-200" },
  has: { label: "Has website", className: "bg-emerald-50 text-emerald-700 ring-emerald-200" },
};

/** Search ideas that tend to find businesses without a website (small, local trades; specific areas). */
const SUGGESTED_TYPES = [
  "beauty parlour",
  "barber shop",
  "tailor",
  "auto workshop",
  "mobile repair",
  "tuition centre",
  "property dealer",
  "printing press",
  "bakery",
  "homeopathic clinic",
  "physiotherapy",
  "karyana store",
];
const SUGGESTED_AREAS = [
  "Shalimar Town, Lahore, Pakistan",
  "Baghbanpura, Lahore, Pakistan",
  "Shahdara, Lahore, Pakistan",
  "Township, Lahore, Pakistan",
  "Sheikhupura, Pakistan",
  "Kasur, Pakistan",
  "Gujranwala, Pakistan",
  "Okara, Pakistan",
];

function defaultTemplate(senderName: string): string {
  const first = senderName.split(/\s+/)[0] || senderName;
  return `Assalam o Alaikum! My name is ${first}. I came across {business} on Google Maps. I build modern websites and WhatsApp AI assistants that answer customers 24/7. Would you be interested in a free sample idea for your business? If not, no problem — thank you for your time.`;
}

const fill = (template: string, lead: Lead) => template.replaceAll("{business}", lead.name);

function toCsv(leads: Lead[]): string {
  const cell = (v: string | number | null) => {
    const s = v === null ? "" : String(v);
    // Quote every cell; a leading = + - @ is prefixed so spreadsheets never run it as a formula.
    return `"${(/^[=+\-@]/.test(s) ? `'${s}` : s).replace(/"/g, '""')}"`;
  };
  const rows = [["Business", "Category", "Website status", "Phone", "Website", "Rating", "Reviews", "Address", "Google Maps"]];
  for (const l of leads) {
    rows.push([l.name, l.category ?? "", STATUS[l.websiteStatus].label, l.phone ?? "", l.website ?? "", l.rating === null ? "" : String(l.rating), l.reviews === null ? "" : String(l.reviews), l.address ?? "", l.mapsUrl ?? ""]);
  }
  return rows.map((r) => r.map(cell).join(",")).join("\r\n");
}

export function LeadFinder({
  senderName,
  usedThisMonth = 0,
  monthlyLimit = 0,
  connected,
  mode = "staff",
  initialBalance,
  email,
}: {
  senderName: string;
  usedThisMonth?: number;
  monthlyLimit?: number;
  connected: boolean;
  /** "staff" = Admin → Lead Finder (monthly counter); "user" = public page (personal balance). */
  mode?: "staff" | "user";
  initialBalance?: LeadBalance;
  /** The signed-in user's Gmail, added to their payment message. */
  email?: string;
}) {
  const [businessType, setBusinessType] = useState("");
  const [location, setLocation] = useState("");
  const [pending, setPending] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [needsCredits, setNeedsCredits] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<Partial<Record<FieldName, string>>>({});
  const [leads, setLeads] = useState<Lead[] | null>(null);
  const [searched, setSearched] = useState("");
  const [used, setUsed] = useState(usedThisMonth);
  const [balance, setBalance] = useState(initialBalance);
  const [template, setTemplate] = useState(() => defaultTemplate(senderName));
  const [copied, setCopied] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => () => {
    if (timer.current) clearInterval(timer.current);
  }, []);

  const left = mode === "user" ? (balance?.remaining ?? 0) : Math.max(0, monthlyLimit - used);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    // No searches left: explain why instead of a dead button, and offer the pack.
    if (mode === "user" && left === 0) {
      setError(
        balance?.isStudent
          ? "You have used your searches. Buy more to keep searching."
          : "You have no searches yet. AIDA students get 2 free searches when they sign in with the Gmail that has their course. Everyone else can buy a pack to start.",
      );
      setNeedsCredits(true);
      setFieldErrors({});
      return;
    }
    setPending(true);
    setError(null);
    setNeedsCredits(false);
    setFieldErrors({});
    setSeconds(0);
    timer.current = setInterval(() => setSeconds((s) => s + 1), 1000);
    try {
      const res = await fetch(mode === "user" ? "/api/lead-search" : "/api/admin/lead-search", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ businessType, location }),
      });
      const data = (await res.json().catch(() => null)) as LeadSearchResult | null;
      if (!data) throw new Error("bad response");
      if (typeof data.usedThisMonth === "number") setUsed(data.usedThisMonth);
      if (data.balance) setBalance(data.balance);
      if (data.ok) {
        setLeads(data.leads);
        setSearched(`${businessType.trim()} in ${location.trim()}`);
      } else {
        setError(data.error);
        setNeedsCredits(Boolean(data.needsCredits));
        setFieldErrors(data.fieldErrors ?? {});
      }
    } catch {
      setError("The search didn't finish. Please check your connection and try again.");
    } finally {
      if (timer.current) clearInterval(timer.current);
      setPending(false);
    }
  }

  async function copy(text: string, key: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(key);
      setTimeout(() => setCopied((c) => (c === key ? null : c)), 1500);
    } catch {
      setError("Couldn't copy. Please select the text and copy it manually.");
    }
  }

  function downloadCsv() {
    if (!leads) return;
    const blob = new Blob([`﻿${toCsv(leads)}`], { type: "text/csv;charset=utf-8" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `leads-${searched.replace(/[^\p{L}\p{N}]+/gu, "-").toLowerCase() || "search"}.csv`;
    a.click();
    URL.revokeObjectURL(a.href);
  }

  const input = (invalid: boolean) =>
    cn(
      "mt-1.5 block w-full rounded-(--radius-control) border bg-surface px-3.5 py-2.5 text-ink-950 shadow-sm focus:ring-2 focus:ring-brand-500/30 focus:outline-none",
      invalid ? "border-red-400" : "border-border focus:border-brand-500",
    );

  const counts = leads && {
    none: leads.filter((l) => l.websiteStatus === "none").length,
    social: leads.filter((l) => l.websiteStatus === "social").length,
  };

  return (
    <div className="space-y-6">
      <section className="rounded-(--radius-card) border border-border bg-surface p-5 sm:p-6">
        <form onSubmit={onSubmit} noValidate className="grid gap-4 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
          <div>
            <label htmlFor="lf-type" className="text-sm font-semibold text-ink-900">
              Type of business
            </label>
            <input
              id="lf-type"
              value={businessType}
              onChange={(e) => setBusinessType(e.target.value)}
              placeholder="e.g. salon, dental clinic, restaurant"
              maxLength={60}
              required
              aria-invalid={!!fieldErrors.businessType}
              aria-describedby={fieldErrors.businessType ? "lf-type-error" : undefined}
              className={input(!!fieldErrors.businessType)}
            />
            {fieldErrors.businessType && <p id="lf-type-error" className="mt-1 text-sm text-red-700">{fieldErrors.businessType}</p>}
          </div>
          <div>
            <label htmlFor="lf-location" className="text-sm font-semibold text-ink-900">
              City
            </label>
            <input
              id="lf-location"
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              placeholder="e.g. Lahore, Pakistan"
              maxLength={60}
              required
              aria-invalid={!!fieldErrors.location}
              aria-describedby={fieldErrors.location ? "lf-location-error" : undefined}
              className={input(!!fieldErrors.location)}
            />
            {fieldErrors.location && <p id="lf-location-error" className="mt-1 text-sm text-red-700">{fieldErrors.location}</p>}
          </div>
          <button
            type="submit"
            disabled={pending || !connected || (mode === "staff" && left === 0)}
            className="inline-flex h-11 items-center justify-center gap-2 rounded-(--radius-control) bg-brand-600 px-5 text-sm font-semibold text-on-brand hover:bg-brand-700 disabled:opacity-50"
          >
            {pending ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <Search className="size-4" aria-hidden />}
            {pending ? "Searching…" : "Find businesses"}
          </button>
        </form>
        <div className="mt-4 space-y-2 text-sm">
          <p className="text-ink-500">
            Tip: small local businesses and specific areas or smaller cities find more businesses <strong className="text-ink-700">without a website</strong>. Tap to fill in:
          </p>
          {[
            { label: "Business", items: SUGGESTED_TYPES, set: setBusinessType, current: businessType },
            { label: "Area", items: SUGGESTED_AREAS, set: setLocation, current: location },
          ].map((row) => (
            <div key={row.label} className="flex flex-wrap items-center gap-1.5">
              <span className="w-16 shrink-0 text-xs font-semibold tracking-wide text-ink-500 uppercase">{row.label}</span>
              {row.items.map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => row.set(s)}
                  aria-pressed={row.current === s}
                  className={cn(
                    "rounded-full px-2.5 py-1 text-xs font-medium ring-1 transition-colors ring-inset",
                    row.current === s ? "bg-brand-600 text-on-brand ring-brand-600" : "text-ink-700 ring-border hover:bg-ink-100",
                  )}
                >
                  {s}
                </button>
              ))}
            </div>
          ))}
        </div>
        {mode === "user" ? (
          <div className="mt-4 flex flex-col gap-3 rounded-(--radius-control) border border-border px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-sm text-ink-700">
              <span className="text-base font-bold text-ink-950">{left}</span> {left === 1 ? "search" : "searches"} left
              {balance && (
                <span className="text-ink-500">
                  {" "}
                  · {[balance.free > 0 && `${balance.free} free (AIDA student)`, balance.purchased > 0 && `${balance.purchased} bought`].filter(Boolean).join(" + ") || "buy a pack to start"} · up to 20 businesses per search
                </span>
              )}
            </p>
            <BuySearchesButton email={email} className="shrink-0 text-left text-sm" />
          </div>
        ) : (
          <p className="mt-3 text-sm text-ink-500">
            Up to 20 businesses per search · {used} of {monthlyLimit} searches used this month ({left} left) · kept within Apify&apos;s free allowance
          </p>
        )}
        {pending && (
          <p role="status" className="mt-4 rounded-(--radius-control) bg-brand-50 px-4 py-3 text-sm text-brand-900">
            Searching Google Maps… {seconds}s. This usually takes 30–90 seconds — please keep this page open.
          </p>
        )}
        {error && (
          <div role="alert" className="mt-4 rounded-(--radius-control) border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
            <p>{error}</p>
            {needsCredits && (
              <BuySearchesButton
                email={email}
                className="mt-3 inline-flex rounded-(--radius-control) bg-brand-600 px-4 py-2 text-on-brand no-underline hover:bg-brand-700 hover:no-underline"
              />
            )}
          </div>
        )}
      </section>

      {leads && (
        <section className="rounded-(--radius-card) border border-border bg-surface p-5 sm:p-6">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="text-base font-bold text-ink-950">
                {leads.length} businesses · {searched}
              </h2>
              {counts && (
                <p className="mt-0.5 text-sm text-ink-600">
                  {counts.none} without a website · {counts.social} with only a social media page
                </p>
              )}
            </div>
            {leads.length > 0 && (
              <button type="button" onClick={downloadCsv} className="inline-flex items-center gap-2 rounded-(--radius-control) px-3 py-2 text-sm font-semibold text-brand-700 ring-1 ring-border hover:bg-ink-50">
                <Download className="size-4" aria-hidden /> Download spreadsheet (CSV)
              </button>
            )}
          </div>

          {leads.length === 0 ? (
            <p className="mt-4 rounded-(--radius-control) border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
              No businesses found. Try a bigger area, like &quot;Lahore, Pakistan&quot;, or a more common type of business.
              {mode === "user" && " This search was not counted."}
            </p>
          ) : (
            <>
              <details className="mt-5 rounded-(--radius-control) border border-border p-4">
                <summary className="cursor-pointer text-sm font-semibold text-ink-900">WhatsApp message (edit before sending)</summary>
                <label htmlFor="lf-template" className="mt-3 block text-sm text-ink-600">
                  <code>{"{business}"}</code> is replaced with each business&apos;s name. Send messages one at a time — bulk messages to strangers can get a WhatsApp number banned.
                </label>
                <textarea id="lf-template" value={template} onChange={(e) => setTemplate(e.target.value)} rows={4} className={input(false)} />
              </details>

              <ul className="mt-5 divide-y divide-border">
                {leads.map((l, i) => {
                  const status = STATUS[l.websiteStatus];
                  const key = `${i}-${l.name}`;
                  return (
                    <li key={key} className="flex flex-col gap-3 py-4 lg:flex-row lg:items-center lg:justify-between">
                      <div className="min-w-0">
                        <p className="flex flex-wrap items-center gap-2 font-semibold text-ink-950">
                          {l.name}
                          <span className={cn("rounded-full px-2 py-0.5 text-xs font-semibold ring-1 ring-inset", status.className)}>{status.label}</span>
                        </p>
                        <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-ink-600">
                          {l.category && <span>{l.category}</span>}
                          {l.rating !== null && (
                            <span className="inline-flex items-center gap-1">
                              <Star className="size-3.5 fill-amber-400 text-amber-400" aria-hidden /> {l.rating} ({l.reviews ?? 0} reviews)
                            </span>
                          )}
                          {l.phone && <span>{l.phone}</span>}
                        </p>
                        {l.address && (
                          <p className="mt-1 flex items-start gap-1 text-xs text-ink-500">
                            <MapPin className="mt-0.5 size-3.5 shrink-0" aria-hidden /> {l.address}
                          </p>
                        )}
                        {l.website && (
                          <a href={l.website} target="_blank" rel="noopener noreferrer nofollow" className="mt-1 inline-block max-w-full truncate text-xs text-brand-700 hover:underline">
                            {l.website}
                          </a>
                        )}
                      </div>
                      <div className="flex shrink-0 flex-wrap gap-2">
                        {l.whatsapp && (
                          <a
                            href={`https://wa.me/${l.whatsapp}?text=${encodeURIComponent(fill(template, l))}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1.5 rounded-(--radius-control) bg-emerald-500 px-3 py-2 text-sm font-semibold text-slate-950 hover:bg-emerald-400"
                          >
                            WhatsApp
                          </a>
                        )}
                        {l.phone && (
                          <button type="button" onClick={() => copy(l.phone!, `p${key}`)} className="inline-flex items-center gap-1.5 rounded-(--radius-control) px-3 py-2 text-sm font-semibold text-ink-700 ring-1 ring-border hover:bg-ink-50">
                            <Copy className="size-3.5" aria-hidden /> {copied === `p${key}` ? "Copied" : "Phone"}
                          </button>
                        )}
                        <button type="button" onClick={() => copy(fill(template, l), `m${key}`)} className="inline-flex items-center gap-1.5 rounded-(--radius-control) px-3 py-2 text-sm font-semibold text-ink-700 ring-1 ring-border hover:bg-ink-50">
                          <Copy className="size-3.5" aria-hidden /> {copied === `m${key}` ? "Copied" : "Message"}
                        </button>
                        {l.mapsUrl && (
                          <a href={l.mapsUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 rounded-(--radius-control) px-3 py-2 text-sm font-semibold text-ink-700 ring-1 ring-border hover:bg-ink-50">
                            <ExternalLink className="size-3.5" aria-hidden /> Maps
                          </a>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>
            </>
          )}
        </section>
      )}
    </div>
  );
}
