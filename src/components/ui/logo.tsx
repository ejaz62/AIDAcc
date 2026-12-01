import { useId } from "react";
import { cn } from "@/lib/cn";

/*
 * AIDA logo, Option A "Geometric Nodes" from the AIDA logo system:
 * custom geometric lettering with a node in each counter (gold node in the D),
 * gradient Cyan → Electric Blue → Royal Purple. The site's backgrounds are dark,
 * so the dark-background gradient (#00D4FF → #1F6BFF → #8B4DFF) is used.
 */

const WORDMARK =
  "M0 120 L38 0 L62 0 L100 120 L78 120 L50 31.6 L22 120 Z M118 0 H140 V120 H118 Z M168 0 H224 A60 60 0 0 1 284 60 A60 60 0 0 1 224 120 H168 Z M190 22 V98 H224 A38 38 0 0 0 262 60 A38 38 0 0 0 224 22 Z M296 120 L334 0 L358 0 L396 120 L374 120 L346 31.6 L318 120 Z";

function Gradients({ id, x2, y2 }: { id: string; x2: number; y2: number }) {
  return (
    <defs>
      <linearGradient id={`${id}-g`} gradientUnits="userSpaceOnUse" x1="0" y1="0" x2={x2} y2={y2}>
        <stop offset="0" stopColor="#00D4FF" />
        <stop offset=".5" stopColor="#1F6BFF" />
        <stop offset="1" stopColor="#8B4DFF" />
      </linearGradient>
      <linearGradient id={`${id}-au`} x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stopColor="#F7DB8C" />
        <stop offset="1" stopColor="#F2C766" />
      </linearGradient>
    </defs>
  );
}

/** The "AIDA" wordmark on its own. */
export function LogoWordmark({ className }: { className?: string }) {
  const id = useId();
  return (
    <svg viewBox="0 0 396 120" className={cn("h-7 w-auto", className)} role="img" aria-label="AIDA">
      <Gradients id={id} x2={396} y2={120} />
      <path fill={`url(#${id}-g)`} fillRule="evenodd" d={WORDMARK} />
      <circle cx="50" cy="90" r="8.5" fill={`url(#${id}-g)`} />
      <circle cx="346" cy="90" r="8.5" fill={`url(#${id}-g)`} />
      <circle cx="220" cy="60" r="10" fill={`url(#${id}-au)`} />
    </svg>
  );
}

/** The square mark (the A with its gold node), as used for the favicon and profile images. */
export function LogoMark({ className }: { className?: string }) {
  const id = useId();
  return (
    <svg viewBox="0 0 64 64" className={cn("size-9", className)} aria-hidden>
      <Gradients id={id} x2={64} y2={64} />
      <rect width="64" height="64" rx="14" fill="#0A0F2C" />
      <path fill={`url(#${id}-g)`} d="M10 54 L27 10 H37 L54 54 H44 L32 21.5 L20 54 Z" />
      <circle cx="32" cy="43" r="5" fill={`url(#${id}-au)`} />
    </svg>
  );
}

/** Header/footer logo: the wordmark with the academy name beside it on wider screens. */
export function Logo({ inverse = false, className }: { inverse?: boolean; className?: string }) {
  return (
    <span className={cn("flex items-center gap-3", className)}>
      <LogoWordmark />
      <span
        className={cn(
          "hidden border-l pl-3 text-[0.625rem] leading-tight font-semibold tracking-[0.14em] uppercase sm:block",
          inverse ? "border-white/20 text-ink-300" : "border-ink-300 text-ink-500",
        )}
      >
        AI Digital
        <br />
        Academy
      </span>
    </span>
  );
}
