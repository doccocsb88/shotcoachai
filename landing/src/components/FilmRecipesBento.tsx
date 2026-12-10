import { useRef } from 'react';
import type { LandingCopy } from '../data/content';
import { gsap, useGSAP } from '../lib/gsap';

interface FilmRecipesBentoProps {
  copy: LandingCopy;
}

const SPROCKET_COUNT = 8;

export function FilmRecipesBento({ copy }: FilmRecipesBentoProps) {
  const sectionRef = useRef<HTMLElement>(null);
  const pinWrapRef = useRef<HTMLDivElement>(null);
  const viewportRef = useRef<HTMLDivElement>(null);
  const trackRef = useRef<HTMLDivElement>(null);

  useGSAP(
    () => {
      const mm = gsap.matchMedia();

      mm.add('(min-width: 1024px) and (prefers-reduced-motion: no-preference)', () => {
        if (!pinWrapRef.current || !viewportRef.current || !trackRef.current) return;

        const getDistance = () => {
          if (!trackRef.current || !viewportRef.current) return 0;
          return Math.max(0, trackRef.current.scrollWidth - viewportRef.current.clientWidth);
        };

        gsap.set(viewportRef.current, { overflowX: 'hidden' });

        gsap.to(trackRef.current, {
          x: () => -getDistance(),
          ease: 'none',
          scrollTrigger: {
            trigger: pinWrapRef.current,
            start: 'top top',
            end: () => `+=${Math.max(400, getDistance())}`,
            pin: true,
            scrub: 1,
            anticipatePin: 1,
            invalidateOnRefresh: true
          }
        });
      });
    },
    { scope: sectionRef }
  );

  return (
    <section id="films" ref={sectionRef} className="overflow-x-clip py-14 lg:py-0">
      <div
        ref={pinWrapRef}
        className="lg:flex lg:min-h-[100dvh] lg:flex-col lg:justify-center lg:pt-16 lg:pb-8"
      >
        <div className="mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
            <div className="max-w-2xl">
              <h2 className="text-3xl font-extrabold tracking-tight leading-tight text-[var(--ink)] sm:text-4xl">
                {copy.films.headline}
              </h2>
              <p className="mt-3 text-base leading-relaxed text-[var(--ink-muted)]">
                {copy.films.subtext}
              </p>
            </div>

            <dl className="grid grid-cols-2 gap-2.5 sm:grid-cols-4 lg:max-w-xl">
              {copy.films.specs.map((spec) => (
                <div
                  key={spec.label}
                  className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] px-3.5 py-2.5"
                >
                  <dt className="text-[11px] font-medium text-[var(--ink-tertiary)]">{spec.label}</dt>
                  <dd className="font-mono-tech mt-0.5 text-xs font-semibold text-[var(--ink)]">
                    {spec.value}
                  </dd>
                </div>
              ))}
            </dl>
          </div>
        </div>

        {/* 35mm Horizontal Filmstrip Roll */}
        <div ref={viewportRef} className="mt-8 w-full overflow-x-auto pb-2">
          <div
            ref={trackRef}
            className="flex w-max items-stretch gap-5 px-4 pb-2 sm:px-6 lg:px-[max(2rem,calc((100vw-80rem)/2+2rem))] will-change-transform snap-x snap-mandatory lg:snap-none"
          >
            {copy.films.tiles.map((tile) => (
              <article
                key={tile.id}
                className="double-bezel flex w-[280px] shrink-0 snap-start flex-col overflow-hidden rounded-2xl p-2.5 sm:w-[320px] lg:w-[340px]"
              >
                {/* Top 35mm sprocket perforations (outside the photo frame) */}
                <div className="mb-2 flex items-center justify-between px-1" aria-hidden="true">
                  {Array.from({ length: SPROCKET_COUNT }).map((_, i) => (
                    <span
                      key={i}
                      className="h-1.5 w-3 rounded-[2px] border border-[var(--border)] bg-[var(--bg)]"
                    />
                  ))}
                </div>

                <div className="aspect-[4/3] w-full overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--surface-recessed)]">
                  <img
                    src={tile.img}
                    alt={tile.alt}
                    draggable={false}
                    className="h-full w-full object-cover"
                  />
                </div>

                <div className="mt-2.5 flex-1 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4">
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="font-mono-tech text-[11px] font-semibold text-[var(--ink-tertiary)]">
                      {tile.frameCode}
                    </span>
                    <span className="font-mono-tech text-[11px] font-semibold text-[var(--accent)] whitespace-nowrap">
                      {tile.simulation}
                    </span>
                  </div>
                  <h3 className="mt-1.5 text-base font-bold text-[var(--ink)]">{tile.name}</h3>
                  <p className="mt-1 text-xs leading-relaxed text-[var(--ink-muted)]">{tile.mood}</p>
                </div>

                {/* Bottom 35mm sprocket perforations */}
                <div className="mt-2 flex items-center justify-between px-1" aria-hidden="true">
                  {Array.from({ length: SPROCKET_COUNT }).map((_, i) => (
                    <span
                      key={i}
                      className="h-1.5 w-3 rounded-[2px] border border-[var(--border)] bg-[var(--bg)]"
                    />
                  ))}
                </div>
              </article>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
