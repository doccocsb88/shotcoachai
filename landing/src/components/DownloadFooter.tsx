import { AppStoreLogo, ArrowUpRight, GooglePlayLogo, QrCode } from '@phosphor-icons/react';
import {
  APP_STORE_URL,
  GOOGLE_PLAY_URL,
  SUPPORT_EMAIL,
  type LandingCopy
} from '../data/content';

interface DownloadFooterProps {
  copy: LandingCopy;
  onOpenQr: () => void;
}

export function DownloadFooter({ copy, onOpenQr }: DownloadFooterProps) {
  const year = new Date().getFullYear();

  return (
    <footer className="pt-10 pb-28 md:pb-14">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <section
          id="download"
          className="double-bezel rounded-3xl bg-[var(--surface)] px-6 py-12 text-center sm:px-12 sm:py-16"
        >
          <img
            src="/images/app-icon.webp"
            alt="ShotCoach AI app icon"
            width={72}
            height={72}
            className="mx-auto h-18 w-18 rounded-2xl border border-[var(--border)] object-cover hardware-shadow"
          />

          <h2 className="mx-auto mt-6 max-w-2xl text-3xl font-extrabold tracking-tight leading-tight text-[var(--ink)] sm:text-4xl">
            {copy.ctaFooter.headline}
          </h2>
          <p className="mt-3 text-base text-[var(--ink-muted)]">{copy.ctaFooter.subtext}</p>

          <div className="mt-8 flex flex-wrap items-center justify-center gap-3.5">
            <a
              href={APP_STORE_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="touch-target inline-flex h-12 items-center justify-center gap-2.5 rounded-full bg-[var(--accent)] px-6 text-sm font-semibold text-[var(--on-accent)] accent-shadow transition-all hover:bg-[var(--accent-hover)] active:scale-[0.98] whitespace-nowrap"
            >
              <AppStoreLogo size={20} weight="bold" />
              <span>{copy.ctaFooter.iosCta}</span>
            </a>

            <a
              href={GOOGLE_PLAY_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="touch-target inline-flex h-12 items-center justify-center gap-2.5 rounded-full border border-[var(--border)] bg-[var(--surface-recessed)] px-6 text-sm font-semibold text-[var(--ink)] transition-all hover:border-[var(--accent-border)] active:scale-[0.98] whitespace-nowrap"
            >
              <GooglePlayLogo size={20} weight="bold" />
              <span>{copy.ctaFooter.androidCta}</span>
            </a>

            <button
              type="button"
              onClick={onOpenQr}
              className="touch-target hidden md:inline-flex h-12 items-center justify-center gap-2 rounded-full border border-[var(--border)] bg-[var(--surface)] px-5 text-sm font-semibold text-[var(--ink)] transition-all hover:border-[var(--accent-border)] active:scale-[0.98] whitespace-nowrap cursor-pointer"
            >
              <QrCode size={18} weight="bold" />
              <span>{copy.ctaFooter.scanQrCta}</span>
            </button>
          </div>

          <p className="mt-4 font-mono-tech text-xs text-[var(--ink-tertiary)]">
            {copy.ctaFooter.compatibility}
          </p>
        </section>

        <div className="mt-14 grid grid-cols-1 gap-8 border-t border-[var(--border)] pt-10 sm:grid-cols-2 lg:grid-cols-4">
          <div className="lg:col-span-2">
            <div className="flex items-center gap-2.5">
              <img
                src="/images/app-icon.webp"
                alt=""
                aria-hidden="true"
                width={28}
                height={28}
                className="h-7 w-7 rounded-lg border border-[var(--border)] object-cover"
              />
              <span className="text-base font-bold text-[var(--ink)]">{copy.brandName}</span>
            </div>
            <p className="mt-3 max-w-sm text-sm leading-relaxed text-[var(--ink-muted)]">
              {copy.hero.subtext}
            </p>
          </div>

          <div>
            <p className="text-sm font-bold text-[var(--ink)]">{copy.ctaFooter.navTitle}</p>
            <ul className="mt-3 space-y-2.5 text-sm text-[var(--ink-muted)]">
              {copy.nav.links.map((link) => (
                <li key={link.href}>
                  <a href={link.href} className="transition-colors hover:text-[var(--ink)]">
                    {link.label}
                  </a>
                </li>
              ))}
            </ul>
          </div>

          <div>
            <p className="text-sm font-bold text-[var(--ink)]">{copy.ctaFooter.legalTitle}</p>
            <ul className="mt-3 space-y-2.5 text-sm text-[var(--ink-muted)]">
              <li>
                <a
                  href="/privacy-policy.html"
                  className="inline-flex items-center gap-1 transition-colors hover:text-[var(--ink)]"
                >
                  <span>{copy.ctaFooter.privacyIos}</span>
                  <ArrowUpRight size={14} weight="bold" />
                </a>
              </li>
              <li>
                <a
                  href="/privacy-policy-android.html"
                  className="inline-flex items-center gap-1 transition-colors hover:text-[var(--ink)]"
                >
                  <span>{copy.ctaFooter.privacyAndroid}</span>
                  <ArrowUpRight size={14} weight="bold" />
                </a>
              </li>
              <li>
                <a
                  href="/terms-of-use.html"
                  className="inline-flex items-center gap-1 transition-colors hover:text-[var(--ink)]"
                >
                  <span>{copy.ctaFooter.terms}</span>
                  <ArrowUpRight size={14} weight="bold" />
                </a>
              </li>
              <li>
                <a
                  href={`mailto:${SUPPORT_EMAIL}`}
                  className="transition-colors hover:text-[var(--ink)]"
                >
                  {copy.ctaFooter.contactLabel}: {SUPPORT_EMAIL}
                </a>
              </li>
            </ul>
          </div>
        </div>

        <div className="mt-10 border-t border-[var(--border)] pt-6 text-xs text-[var(--ink-tertiary)]">
          © {year} {copy.ctaFooter.copyright}
        </div>
      </div>
    </footer>
  );
}
