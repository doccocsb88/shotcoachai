import { useRef } from 'react';
import { AppStoreLogo, GooglePlayLogo } from '@phosphor-icons/react';
import { APP_STORE_URL, GOOGLE_PLAY_URL, type LandingCopy } from '../data/content';
import { gsap, useGSAP } from '../lib/gsap';

interface HeroProps {
  copy: LandingCopy;
}

export function Hero({ copy }: HeroProps) {
  const sectionRef = useRef<HTMLElement>(null);
  const copyColRef = useRef<HTMLDivElement>(null);
  const frameWrapRef = useRef<HTMLDivElement>(null);
  const imageRef = useRef<HTMLImageElement>(null);
  const primaryCtaRef = useRef<HTMLAnchorElement>(null);

  useGSAP(
    () => {
      const mm = gsap.matchMedia();

      mm.add('(prefers-reduced-motion: no-preference)', () => {
        if (copyColRef.current) {
          gsap.from(copyColRef.current.querySelectorAll('.hero-reveal'), {
            opacity: 0,
            y: 20,
            duration: 0.65,
            stagger: 0.08,
            ease: 'power3.out',
            clearProps: 'transform,opacity'
          });
        }

        if (imageRef.current) {
          gsap.fromTo(
            imageRef.current,
            { scale: 1.055 },
            { scale: 1, duration: 0.9, ease: 'power3.out', clearProps: 'transform' }
          );
        }
      });

      mm.add('(min-width: 1024px) and (prefers-reduced-motion: no-preference)', () => {
        if (frameWrapRef.current && sectionRef.current) {
          gsap.to(frameWrapRef.current, {
            yPercent: -5,
            ease: 'none',
            scrollTrigger: {
              trigger: sectionRef.current,
              start: 'top top',
              end: 'bottom top',
              scrub: 0.8
            }
          });
        }
      });

      // Subtle magnetic pull on primary CTA for fine pointers only
      mm.add('(pointer: fine) and (prefers-reduced-motion: no-preference)', () => {
        const btn = primaryCtaRef.current;
        if (!btn) return;
        const xTo = gsap.quickTo(btn, 'x', { duration: 0.35, ease: 'power3.out' });
        const yTo = gsap.quickTo(btn, 'y', { duration: 0.35, ease: 'power3.out' });

        const onMove = (e: PointerEvent) => {
          const rect = btn.getBoundingClientRect();
          const dx = (e.clientX - (rect.left + rect.width / 2)) * 0.16;
          const dy = (e.clientY - (rect.top + rect.height / 2)) * 0.16;
          xTo(dx);
          yTo(dy);
        };
        const onLeave = () => {
          xTo(0);
          yTo(0);
        };

        btn.addEventListener('pointermove', onMove);
        btn.addEventListener('pointerleave', onLeave);
        return () => {
          btn.removeEventListener('pointermove', onMove);
          btn.removeEventListener('pointerleave', onLeave);
        };
      });
    },
    { scope: sectionRef }
  );

  return (
    <section
      id="hero"
      ref={sectionRef}
      className="relative flex min-h-[calc(100dvh-4rem)] items-center pt-10 pb-16 sm:pt-14 sm:pb-20"
    >
      <div className="mx-auto grid w-full max-w-7xl grid-cols-1 items-center gap-10 px-4 sm:px-6 lg:grid-cols-12 lg:gap-12 lg:px-8">
        <div ref={copyColRef} className="lg:col-span-6">
          <h1 className="hero-reveal text-4xl font-extrabold tracking-tight leading-[1.06] text-[var(--ink)] sm:text-5xl lg:text-[3.35rem]">
            {copy.hero.headline}
          </h1>

          <p className="hero-reveal mt-5 max-w-[46ch] text-base leading-relaxed text-[var(--ink-muted)] sm:text-lg">
            {copy.hero.subtext}
          </p>

          <div className="hero-reveal mt-8 flex flex-wrap items-center gap-3.5">
            <a
              ref={primaryCtaRef}
              href={APP_STORE_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="touch-target inline-flex h-12 items-center justify-center gap-2.5 rounded-full bg-[var(--accent)] px-6 text-sm font-semibold text-[var(--on-accent)] accent-shadow transition-colors hover:bg-[var(--accent-hover)] active:scale-[0.98] whitespace-nowrap will-change-transform"
            >
              <AppStoreLogo size={20} weight="bold" />
              <span>{copy.hero.iosCta}</span>
            </a>

            <a
              href={GOOGLE_PLAY_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="touch-target inline-flex h-12 items-center justify-center gap-2.5 rounded-full border border-[var(--border)] bg-[var(--surface)] px-6 text-sm font-semibold text-[var(--ink)] transition-colors hover:border-[var(--accent-border)] active:scale-[0.98] whitespace-nowrap"
            >
              <GooglePlayLogo size={20} weight="bold" />
              <span>{copy.hero.androidCta}</span>
            </a>
          </div>
        </div>

        <div ref={frameWrapRef} className="lg:col-span-6 will-change-transform">
          <div className="double-bezel rounded-3xl p-2.5 sm:p-3.5">
            <div className="overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--surface-recessed)]">
              <img
                ref={imageRef}
                src="/images/hero-pov.webp"
                alt={copy.hero.imageAlt}
                width={1400}
                height={933}
                fetchPriority="high"
                decoding="sync"
                className="block h-auto w-full object-cover will-change-transform"
              />
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
