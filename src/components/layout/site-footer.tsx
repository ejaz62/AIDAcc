import Link from "next/link";
import { adminLink, footerNavigation, site } from "@/content/site";
import { Container } from "@/components/ui/primitives";
import { Logo } from "@/components/ui/logo";
import { landingPages } from "@/content/landing-pages";

export function SiteFooter() {
  return (
    <footer className="scale-original border-t border-white/10 bg-ink-950 text-ink-400">
      <Container className="py-14">
        <div className="flex flex-col gap-10 md:flex-row md:items-start md:justify-between">
          <div className="max-w-sm">
            <Logo inverse />
            <p className="mt-4 text-sm leading-relaxed">{site.fullName}</p>
          </div>
          <nav aria-label="Footer" className="grid grid-cols-2 gap-x-12 gap-y-3 text-sm sm:grid-cols-3">
            {footerNavigation.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                className="transition-colors hover:text-white"
              >
                {item.label}
              </Link>
            ))}
            <span className="btn-press-wrap self-center justify-self-start">
              <Link href={adminLink.href} rel="nofollow" className="btn-press btn-press--plain">
                {adminLink.label}
              </Link>
            </span>
          </nav>
        </div>
        <nav aria-label="Popular courses" className="mt-10 border-t border-white/10 pt-6">
          <p className="text-xs font-semibold tracking-wide text-ink-300 uppercase">Popular</p>
          <ul className="mt-3 flex flex-wrap gap-x-6 gap-y-2 text-sm">
            {landingPages.map((p) => (
              <li key={p.slug}>
                <Link href={`/${p.slug}`} className="transition-colors hover:text-white">
                  {p.eyebrow}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
        <div className="mt-8 flex flex-col gap-2 border-t border-white/10 pt-6 text-xs sm:flex-row sm:justify-between">
          <p>
            &copy; {site.fullName}. All rights reserved.
          </p>
        </div>
      </Container>
    </footer>
  );
}
