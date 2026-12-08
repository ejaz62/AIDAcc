"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Suspense, useEffect, useId, useRef, useState } from "react";
import { ChevronDown, GraduationCap } from "lucide-react";
import { navigation, portalLink, type NavItem } from "@/content/site";
import { cn } from "@/lib/cn";

export function useIsActive() {
  const pathname = usePathname();
  return (href: string) => (href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(`${href}/`));
}

/** iOS Safari only shows :active styles when a touch listener exists on the element or a parent. */
export const enableTouchActive = { onTouchStart: () => {} };

/** About ▾ / Courses ▾ — opens on hover, click and keyboard; closes on Escape, outside click or navigation. */
function Dropdown({ item, isActive }: { item: NavItem; isActive: (href: string) => boolean }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  // A click right after the hover opened the menu should not close it again.
  const openedByHoverAt = useRef(0);
  const menuId = useId();
  const active = item.children!.some((c) => isActive(c.href));

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => !ref.current?.contains(e.target as Node) && setOpen(false);
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div ref={ref} className="relative" onMouseLeave={() => setOpen(false)}>
      <span className="btn-press-wrap">
        <button
          type="button"
          aria-expanded={open}
          aria-controls={menuId}
          aria-current={active ? "page" : undefined}
          onClick={() => {
            // The mouse arriving already opened it: this click keeps it open.
            if (Date.now() - openedByHoverAt.current < 400) return setOpen(true);
            setOpen((v) => !v);
          }}
          onMouseEnter={() => {
            openedByHoverAt.current = Date.now();
            setOpen(true);
          }}
          className="btn-press"
        >
          {item.label}
          <ChevronDown className={cn("size-3.5 transition-transform", open && "rotate-180")} aria-hidden />
        </button>
      </span>
      {open && (
        <div className="absolute top-full left-0 z-50 pt-1">
          <ul id={menuId} className="w-72 rounded-(--radius-card) border border-border bg-surface p-2 shadow-xl">
            {item.children!.map((c) => (
              <li key={c.href}>
                <Link
                  href={c.href}
                  onClick={() => setOpen(false)}
                  aria-current={isActive(c.href) ? "page" : undefined}
                  className={cn("block rounded-lg px-3 py-2.5 hover:bg-ink-100", isActive(c.href) && "bg-brand-50")}
                >
                  <span className={cn("block text-sm font-semibold", isActive(c.href) ? "text-brand-700" : "text-ink-900")}>{c.label}</span>
                  {c.description && <span className="block text-xs text-ink-500">{c.description}</span>}
                </Link>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

function NavList({ isActive }: { isActive: (href: string) => boolean }) {
  return (
    <nav aria-label="Main" className="hidden flex-wrap items-center justify-center gap-x-2.5 gap-y-2 xl:flex" {...enableTouchActive}>
      {navigation.map((item) =>
        item.children ? (
          <Dropdown key={item.label} item={item} isActive={isActive} />
        ) : (
          <span key={item.href} className="btn-press-wrap">
            <Link href={item.href} aria-current={isActive(item.href) ? "page" : undefined} className="btn-press">
              {item.label}
            </Link>
          </span>
        ),
      )}
      <span className="btn-press-wrap btn-press-wrap--portal">
        <Link href={portalLink.href} aria-current={isActive(portalLink.href) ? "page" : undefined} className="btn-press btn-press--portal">
          <GraduationCap className="btn-press__icon size-[18px]" aria-hidden /> {portalLink.label}
        </Link>
      </span>
    </nav>
  );
}

function ActiveNavList() {
  return <NavList isActive={useIsActive()} />;
}

/** On dynamic routes the pathname streams in, so the plain links render first. */
export function DesktopNavLinks() {
  return (
    <Suspense fallback={<NavList isActive={() => false} />}>
      <ActiveNavList />
    </Suspense>
  );
}
