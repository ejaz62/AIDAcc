import Link from "next/link";
import { Suspense } from "react";
import { Menu } from "lucide-react";
import { applyCta, site } from "@/content/site";
import { ButtonLink } from "@/components/ui/button";
import { Container } from "@/components/ui/primitives";
import { Logo } from "@/components/ui/logo";
import { DesktopNavLinks } from "./nav-links";
import { MobileNav } from "./mobile-nav";
import { WhatsAppButton } from "@/components/shared/whatsapp-button";

export function SiteHeader() {
  return (
    <header className="sticky top-0 z-50 border-b border-border/70">
      {/* Blur lives on a sibling layer: backdrop-filter on the header itself would trap the
          fixed-position mobile menu inside the header's box. */}
      <div aria-hidden className="absolute inset-0 -z-10 bg-background/85 backdrop-blur-xl" />
      <Container className="flex h-16 items-center justify-between gap-6">
        <Link href="/" aria-label={`${site.name} home`} className="shrink-0 rounded-md">
          <Logo />
        </Link>

        <div className="flex items-center gap-2">
          <WhatsAppButton size="sm" hideOnPhone>WhatsApp</WhatsAppButton>
          {/* On phones the bottom bar has WhatsApp and Apply, leaving room for the menu button. */}
          <span className="hidden sm:contents">
            <ButtonLink href={applyCta.href} size="sm">
              {applyCta.label}
            </ButtonLink>
          </span>
          <Suspense
            fallback={
              <span className="inline-flex size-10 items-center justify-center text-ink-700 xl:hidden" aria-hidden>
                <Menu className="size-5" />
              </span>
            }
          >
            <MobileNav />
          </Suspense>
        </div>
      </Container>
      {/* Desktop: the pressable menu buttons get their own row, so they fit on laptop screens
          and their 3D base is never clipped. Phones and tablets use the menu button above. */}
      <Container className="hidden justify-center pb-2 xl:flex">
        <DesktopNavLinks />
      </Container>
    </header>
  );
}
