import { useRef, useState } from 'react';
import { List, QrCode, X } from '@phosphor-icons/react';
import type { LandingCopy, Lang } from '../data/content';
import { CAMERA_FINISHES, type CameraFinishId } from '../hooks/usePreferences';
import { gsap, ScrollTrigger, useGSAP } from '../lib/gsap';

interface NavbarProps {
  copy: LandingCopy;
  lang: Lang;
  finish: CameraFinishId;
  onSelectFinish: (finish: CameraFinishId) => void;
  onToggleLang: () => void;
  onOpenQr: () => void;
}

export function Navbar({
  copy,
  lang,
  finish,
  onSelectFinish,
  onToggleLang,
  onOpenQr
}: NavbarProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [activeHref, setActiveHref] = useState<string>('');
  const headerRef = useRef<HTMLElement>(null);
  const progressRef = useRef<HTMLDivElement>(null);

  useGSAP(
    () => {
      if (progressRef.current) {
        gsap.fromTo(
          progressRef.current,
          { scaleX: 0 },
          {
            scaleX: 1,
            ease: 'none',
            scrollTrigger: {
              trigger: document.documentElement,
              start: 'top top',
              end: 'max',
              scrub: true
            }
          }
        );
      }

      const sectionIds = ['#coach', '#poses', '#films', '#darkroom'];
      sectionIds.forEach((href) => {
        const el = document.querySelector(href);
        if (!el) return;
        ScrollTrigger.create({
          trigger: el,
          start: 'top 42%',
          end: 'bottom 42%',
          onEnter: () => setActiveHref(href),
          onEnterBack: () => setActiveHref(href),
          onLeaveBack: () => {
            if (href === '#coach') setActiveHref('');
          }
        });
      });
    },
    { scope: headerRef }
  );

  return (
    <header
      ref={headerRef}
      className="sticky top-0 z-40 h-16 border-b border-[var(--border)] frosted-bar transition-colors"
    >
      <div className="mx-auto flex h-full max-w-7xl items-center justify-between gap-3 px-4 sm:px-6 lg:px-8">
        <a
          href="#"
          className="flex items-center gap-2.5 rounded-full focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[var(--accent)]"
        >
          <img
            src="/images/app-icon.webp"
            alt="ShotCoach AI icon"
            width={34}
            height={34}
            className="h-8.5 w-8.5 rounded-[10px] border border-[var(--border)] object-cover"
          />
          <span className="text-base font-bold tracking-tight text-[var(--ink)] whitespace-nowrap">
            {copy.brandName}
          </span>
        </a>

        <nav className="hidden items-center gap-6 lg:flex" aria-label="Primary">
          {copy.nav.links.map((link) => {
            const isActive = activeHref === link.href;
            return (
              <a
                key={link.href}
                href={link.href}
                aria-current={isActive ? 'location' : undefined}
                className={`text-sm font-medium transition-colors whitespace-nowrap ${
                  isActive
                    ? 'font-semibold text-[var(--accent)]'
                    : 'text-[var(--ink-muted)] hover:text-[var(--ink)]'
                }`}
              >
                {link.label}
              </a>
            );
          })}
        </nav>

        <div className="flex items-center gap-2">
          <div
            role="radiogroup"
            aria-label={copy.nav.finishGroupLabel}
            className="hidden sm:flex items-center gap-1.5 rounded-full border border-[var(--border)] bg-[var(--surface)] px-2 py-1"
          >
            {CAMERA_FINISHES.map((item) => {
              const isSelected = finish === item.id;
              const label = copy.nav.finishLabels[item.id];
              return (
                <button
                  key={item.id}
                  type="button"
                  role="radio"
                  aria-checked={isSelected}
                  aria-label={label}
                  title={label}
                  onClick={() => onSelectFinish(item.id)}
                  className={`touch-target relative flex h-7 w-7 items-center justify-center rounded-full transition-transform active:scale-95 cursor-pointer ${
                    isSelected ? 'ring-2 ring-[var(--accent)] ring-offset-2 ring-offset-[var(--surface)]' : ''
                  }`}
                  style={{ backgroundColor: item.swatchBg }}
                >
                  <span
                    className="h-2.5 w-2.5 rounded-full"
                    style={{ backgroundColor: item.accent }}
                  />
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={onToggleLang}
            aria-label={copy.nav.switchLangLabel}
            className="touch-target inline-flex h-9 items-center justify-center rounded-full border border-[var(--border)] bg-[var(--surface)] px-3 text-xs font-semibold tracking-wide text-[var(--ink)] transition-transform hover:border-[var(--accent-border)] active:scale-[0.98] whitespace-nowrap cursor-pointer"
          >
            {lang === 'en' ? 'EN / VI' : 'VI / EN'}
          </button>

          <button
            type="button"
            onClick={onOpenQr}
            aria-label={copy.nav.scanQrCta}
            title={copy.nav.scanQrCta}
            className="touch-target hidden md:inline-flex h-9 w-9 items-center justify-center rounded-full border border-[var(--border)] bg-[var(--surface)] text-[var(--ink)] transition-transform hover:border-[var(--accent-border)] active:scale-[0.98] cursor-pointer"
          >
            <QrCode size={18} weight="bold" />
          </button>

          <a
            href="#download"
            className="touch-target hidden sm:inline-flex h-9 items-center justify-center rounded-full bg-[var(--accent)] px-4 text-sm font-semibold text-[var(--on-accent)] accent-shadow transition-all hover:bg-[var(--accent-hover)] active:scale-[0.98] whitespace-nowrap"
          >
            {copy.nav.downloadCta}
          </a>

          <button
            type="button"
            onClick={() => setMenuOpen((prev) => !prev)}
            aria-label={menuOpen ? copy.nav.closeMenu : copy.nav.openMenu}
            aria-expanded={menuOpen}
            className="touch-target inline-flex h-10 w-10 items-center justify-center rounded-full border border-[var(--border)] bg-[var(--surface)] text-[var(--ink)] lg:hidden cursor-pointer"
          >
            {menuOpen ? <X size={18} weight="bold" /> : <List size={18} weight="bold" />}
          </button>
        </div>
      </div>

      {/* Reading progress hairline driven by GSAP ScrollTrigger */}
      <div
        ref={progressRef}
        aria-hidden="true"
        className="pointer-events-none absolute right-0 bottom-0 left-0 h-[2px] origin-left bg-[var(--accent)] scale-x-0"
      />

      {menuOpen && (
        <div className="border-b border-[var(--border)] bg-[var(--surface)] px-4 py-4 lg:hidden">
          <nav className="flex flex-col gap-2" aria-label="Mobile navigation">
            {copy.nav.links.map((link) => (
              <a
                key={link.href}
                href={link.href}
                onClick={() => setMenuOpen(false)}
                className="rounded-xl px-3 py-2.5 text-sm font-semibold text-[var(--ink)] hover:bg-[var(--surface-recessed)]"
              >
                {link.label}
              </a>
            ))}

            <div className="mt-2 flex items-center justify-between gap-3 rounded-xl border border-[var(--border)] bg-[var(--surface-recessed)] px-3 py-2.5 sm:hidden">
              <span className="text-xs font-semibold text-[var(--ink-muted)]">
                {copy.nav.finishGroupLabel}
              </span>
              <div className="flex items-center gap-2" role="radiogroup" aria-label={copy.nav.finishGroupLabel}>
                {CAMERA_FINISHES.map((item) => {
                  const isSelected = finish === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      role="radio"
                      aria-checked={isSelected}
                      aria-label={copy.nav.finishLabels[item.id]}
                      onClick={() => onSelectFinish(item.id)}
                      className={`touch-target flex h-8 w-8 items-center justify-center rounded-full cursor-pointer ${
                        isSelected ? 'ring-2 ring-[var(--accent)] ring-offset-2 ring-offset-[var(--surface-recessed)]' : ''
                      }`}
                      style={{ backgroundColor: item.swatchBg }}
                    >
                      <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: item.accent }} />
                    </button>
                  );
                })}
              </div>
            </div>

            <a
              href="#download"
              onClick={() => setMenuOpen(false)}
              className="touch-target mt-1 inline-flex h-11 items-center justify-center rounded-full bg-[var(--accent)] px-4 text-sm font-semibold text-[var(--on-accent)] whitespace-nowrap"
            >
              {copy.nav.downloadCta}
            </a>
          </nav>
        </div>
      )}
    </header>
  );
}
