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

const itemClass = (active: boolean) =>
  cn(
    "rounded-lg px-2.5 py-2 text-sm font-medium whitespace-nowrap transition-colors",
    active ? "bg-brand-50 text-brand-700" : "text-ink-600 hover:bg-ink-100 hover:text-ink-950",
  );

/** About ▾ / Courses ▾ — opens on click (and keyboard), closes on Escape, outside click or navigation. */
function Dropdown({ item, isActive }: { item: NavItem; isActive: (href: string) => boolean }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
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
      <button
        type="button"
        aria-expanded={open}
        aria-controls={menuId}
        onClick={() => setOpen((v) => !v)}
        onMouseEnter={() => setOpen(true)}
        className={cn(itemClass(active), "inline-flex items-center gap-1")}
      >
        {item.label}
        <ChevronDown className={cn("size-3.5 transition-transform", open && "rotate-180")} aria-hidden />
      </button>
      {open && (
        <div className="absolute top-full left-0 z-50 pt-2">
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
    <nav aria-label="Main" className="hidden items-center gap-0.5 xl:flex">
      {navigation.map((item) =>
        item.children ? (
          <Dropdown key={item.label} item={item} isActive={isActive} />
        ) : (
          <Link key={item.href} href={item.href} aria-current={isActive(item.href) ? "page" : undefined} className={itemClass(isActive(item.href))}>
            {item.label}
          </Link>
        ),
      )}
      <Link
        href={portalLink.href}
        aria-current={isActive(portalLink.href) ? "page" : undefined}
        className={cn(
          "ml-1 inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-sm font-semibold whitespace-nowrap ring-1 transition-colors ring-inset",
          isActive(portalLink.href) ? "bg-brand-50 text-brand-700 ring-brand-300" : "text-brand-700 ring-brand-200 hover:bg-brand-50",
        )}
      >
        <GraduationCap className="size-4" aria-hidden /> {portalLink.label}
      </Link>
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
