"use client";

import { useRef } from "react";
import { X } from "lucide-react";
import { cn } from "@/lib/cn";
import { PaymentDetails } from "@/components/shared/payment-details";
import { WhatsAppButton } from "@/components/shared/whatsapp-button";
import { LEAD_PACK } from "./credits";

/**
 * "Buy 5 searches for PKR 500": opens the payment details straight away (Easypaisa and bank),
 * with a WhatsApp button that sends the payment screenshot together with the buyer's Gmail.
 */
export function BuySearchesButton({ email, className, children }: { email?: string; className?: string; children?: React.ReactNode }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const message = `Assalam o Alaikum! I have paid ${LEAD_PACK.pricePkrLabel} for ${LEAD_PACK.searches} Lead Finder searches. Here is my payment screenshot. My Gmail: ${email ?? ""}`;
  return (
    <>
      <button type="button" onClick={() => dialog.current?.showModal()} className={cn("font-semibold text-cyan-300 hover:underline", className)}>
        {children ?? `Buy ${LEAD_PACK.searches} searches for ${LEAD_PACK.pricePkrLabel}`}
      </button>
      <dialog
        ref={dialog}
        aria-labelledby="buy-title"
        onClick={(e) => e.target === dialog.current && dialog.current?.close()}
        className="m-auto w-[min(40rem,calc(100vw-2rem))] rounded-(--radius-card) border border-border bg-background p-0 text-left text-ink-950 shadow-2xl backdrop:bg-black/70"
      >
        <div className="max-h-[85dvh] overflow-y-auto p-5 sm:p-6">
          <div className="flex items-start justify-between gap-4">
            <div>
              <h2 id="buy-title" className="text-xl font-bold text-ink-950">
                Buy {LEAD_PACK.searches} searches: {LEAD_PACK.pricePkrLabel}
              </h2>
              <p className="mt-1 text-sm text-ink-600">Pay {LEAD_PACK.pricePkrLabel} to either account below.</p>
            </div>
            <button type="button" onClick={() => dialog.current?.close()} aria-label="Close" className="rounded-full p-1.5 text-ink-500 hover:bg-ink-100 hover:text-ink-950">
              <X className="size-5" aria-hidden />
            </button>
          </div>
          <div className="mt-4">
            <PaymentDetails />
          </div>
          <p className="mt-4 text-sm text-ink-700">
            Then send the payment screenshot on WhatsApp{email ? (
              <>
                {" "}
                — your Gmail <span className="font-semibold text-ink-950">{email}</span> is added to the message
              </>
            ) : (
              " with the Gmail you sign in to the Lead Finder with"
            )}
            . AIDA adds the searches to your account after checking the payment.
          </p>
          <WhatsAppButton message={message} className="mt-4 w-full">
            Send payment screenshot on WhatsApp
          </WhatsAppButton>
        </div>
      </dialog>
    </>
  );
}
