import Link from "next/link";
import { cn } from "@/lib/cn";
import { whatsappHref } from "@/content/site";

/** The WhatsApp glyph (drawn inline so no icon package or image request is needed). */
export function WhatsAppIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden className={cn("size-5 shrink-0", className)}>
      <path d="M12.04 2C6.58 2 2.13 6.45 2.13 11.91c0 1.75.46 3.45 1.32 4.95L2.05 22l5.25-1.38a9.9 9.9 0 0 0 4.74 1.21h.01c5.46 0 9.9-4.45 9.9-9.91A9.85 9.85 0 0 0 12.04 2Zm0 18.15h-.01a8.2 8.2 0 0 1-4.19-1.15l-.3-.18-3.12.82.83-3.04-.2-.31a8.23 8.23 0 0 1-1.26-4.38c0-4.54 3.7-8.24 8.25-8.24a8.2 8.2 0 0 1 8.24 8.25c0 4.54-3.7 8.23-8.24 8.23Zm4.52-6.16c-.25-.12-1.47-.72-1.7-.81-.23-.08-.39-.12-.56.13-.16.25-.64.81-.79.97-.14.17-.29.19-.54.06-.25-.12-1.05-.39-1.99-1.23-.74-.66-1.23-1.47-1.38-1.72-.14-.25-.01-.38.11-.5.11-.11.25-.29.37-.43.13-.15.17-.25.25-.42.08-.16.04-.31-.02-.43-.06-.13-.56-1.35-.76-1.84-.2-.48-.41-.42-.56-.43h-.48a.92.92 0 0 0-.66.31c-.23.25-.87.85-.87 2.07 0 1.22.89 2.4 1.01 2.57.13.16 1.75 2.67 4.23 3.74.59.26 1.05.41 1.41.52.59.19 1.13.16 1.56.1.48-.07 1.47-.6 1.67-1.18.21-.58.21-1.07.15-1.18-.06-.1-.23-.16-.48-.29Z" />
    </svg>
  );
}

const sizes = {
  sm: "h-9 px-3.5 text-sm",
  md: "h-11 px-5 text-sm",
  lg: "h-13 px-6 text-base",
} as const;

/** Green "chat on WhatsApp" button that opens a chat with AIDA Reception. */
export function WhatsAppButton({
  children = "Chat on WhatsApp",
  message,
  size = "md",
  hideOnPhone = false,
  className,
}: {
  children?: React.ReactNode;
  /** Pre-written first message (defaults to a general course enquiry). */
  message?: string;
  size?: keyof typeof sizes;
  /** Hidden below the sm breakpoint (the phone bar shows WhatsApp there instead). */
  hideOnPhone?: boolean;
  className?: string;
}) {
  return (
    <a
      href={whatsappHref(message)}
      target="_blank"
      rel="noopener noreferrer"
      className={cn(
        hideOnPhone ? "hidden sm:inline-flex" : "inline-flex",
        "items-center justify-center gap-2 rounded-(--radius-control) bg-emerald-500 font-semibold whitespace-nowrap text-slate-950 shadow-sm transition-all duration-200 hover:bg-emerald-400 hover:shadow-[0_0_24px_rgba(16,185,129,0.35)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-300",
        sizes[size],
        className,
      )}
    >
      <WhatsAppIcon className={size === "sm" ? "size-4" : undefined} />
      {children}
    </a>
  );
}

/** Phone-only bar pinned to the bottom of the screen: WhatsApp and Apply, always one tap away. */
export function MobileActionBar() {
  return (
    <div className="fixed inset-x-0 bottom-0 z-40 border-t border-white/10 bg-background/95 p-3 backdrop-blur-xl sm:hidden">
      <div className="grid grid-cols-2 gap-2">
        <WhatsAppButton className="w-full">WhatsApp us</WhatsAppButton>
        <Link
          href="/admission"
          className="inline-flex h-11 items-center justify-center rounded-(--radius-control) bg-brand-600 text-sm font-semibold text-on-brand hover:bg-brand-700"
        >
          Apply now
        </Link>
      </div>
    </div>
  );
}
