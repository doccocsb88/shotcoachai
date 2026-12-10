import { useRef, useState } from 'react';
import { ArrowsLeftRight } from '@phosphor-icons/react';
import type { LandingCopy } from '../data/content';
import { gsap, useGSAP } from '../lib/gsap';

interface CoachComparisonProps {
  copy: LandingCopy;
}

export function CoachComparison({ copy }: CoachComparisonProps) {
  const [sceneIndex, setSceneIndex] = useState(0);
  const sectionRef = useRef<HTMLElement>(null);
  const headerRef = useRef<HTMLDivElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const scanBeamRef = useRef<HTMLDivElement>(null);
  const notesRef = useRef<HTMLDivElement>(null);
  const rangeRef = useRef<HTMLInputElement>(null);
  const isDraggingRef = useRef(false);
  const autoScrubRef = useRef<gsap.core.Tween | null>(null);

  const activeScene = copy.coach.scenes[sceneIndex];

  const setSplitPercent = (nextPct: number) => {
    const clamped = Math.max(4, Math.min(96, nextPct));
    if (containerRef.current) {
      containerRef.current.style.setProperty('--split', `${clamped}%`);
    }
    if (rangeRef.current) {
      rangeRef.current.value = String(Math.round(clamped));
    }
  };

  const cancelAutoScrub = () => {
    if (autoScrubRef.current) {
      autoScrubRef.current.kill();
      autoScrubRef.current = null;
    }
  };

  const { contextSafe } = useGSAP(
    () => {
      const mm = gsap.matchMedia();

      mm.add('(prefers-reduced-motion: no-preference)', () => {
        if (headerRef.current) {
          gsap.from(headerRef.current.children, {
            opacity: 0,
            y: 16,
            duration: 0.55,
            stagger: 0.08,
            ease: 'power2.out',
            scrollTrigger: {
              trigger: headerRef.current,
              start: 'top 84%',
              once: true
            }
          });
        }

        if (containerRef.current) {
          const proxy = { pct: 24 };
          autoScrubRef.current = gsap.to(proxy, {
            pct: 64,
            duration: 1.15,
            ease: 'power2.inOut',
            onUpdate: () => setSplitPercent(proxy.pct),
            scrollTrigger: {
              trigger: containerRef.current,
              start: 'top 68%',
              once: true
            }
          });
        }
      });
    },
    { scope: sectionRef }
  );

  const triggerSceneSwitchFx = contextSafe(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    if (scanBeamRef.current) {
      gsap.fromTo(
        scanBeamRef.current,
        { xPercent: -110, opacity: 0.9 },
        { xPercent: 110, opacity: 0, duration: 0.65, ease: 'power2.inOut' }
      );
    }
    if (notesRef.current) {
      gsap.fromTo(
        notesRef.current.children,
        { opacity: 0, y: 12 },
        { opacity: 1, y: 0, duration: 0.38, stagger: 0.06, ease: 'power2.out', clearProps: 'transform,opacity' }
      );
    }
  });

  const updateFromPointer = (clientX: number) => {
    if (!containerRef.current) return;
    const rect = containerRef.current.getBoundingClientRect();
    if (rect.width <= 0) return;
    const pct = ((clientX - rect.left) / rect.width) * 100;
    setSplitPercent(pct);
  };

  const handleSceneChange = (index: number) => {
    cancelAutoScrub();
    setSceneIndex(index);
    setSplitPercent(52);
    triggerSceneSwitchFx();
  };

  return (
    <section id="coach" ref={sectionRef} className="py-16 sm:py-24">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div ref={headerRef} className="mx-auto max-w-2xl text-center">
          <p className="font-mono-tech text-[11px] font-semibold uppercase tracking-[0.2em] text-[var(--accent)]">
            {copy.coach.eyebrow}
          </p>
          <h2 className="mt-3 text-3xl font-extrabold tracking-tight leading-tight text-[var(--ink)] sm:text-4xl">
            {copy.coach.headline}
          </h2>
          <p className="mt-4 text-base leading-relaxed text-[var(--ink-muted)]">
            {copy.coach.subtext}
          </p>
        </div>

        <div className="mt-8 flex flex-wrap items-center justify-center gap-2.5">
          {copy.coach.scenes.map((scene, idx) => {
            const isActive = idx === sceneIndex;
            return (
              <button
                key={scene.id}
                type="button"
                onClick={() => handleSceneChange(idx)}
                aria-pressed={isActive}
                className={`touch-target inline-flex h-11 items-center justify-center rounded-full px-5 text-sm font-semibold transition-all active:scale-[0.98] whitespace-nowrap cursor-pointer ${
                  isActive
                    ? 'bg-[var(--accent)] text-[var(--on-accent)] accent-shadow'
                    : 'border border-[var(--border)] bg-[var(--surface)] text-[var(--ink-muted)] hover:text-[var(--ink)]'
                }`}
              >
                {scene.label}
              </button>
            );
          })}
        </div>

        <div className="mt-8 mx-auto w-full">
          <div className={`mx-auto w-full ${activeScene.aspectClass}`}>
            <div className="mb-3 flex items-center justify-between text-xs font-medium text-[var(--ink-muted)]">
              <span>{copy.coach.beforeLabel}</span>
              <span className="font-mono-tech text-[11px]">{copy.coach.dragHint}</span>
              <span>{copy.coach.afterLabel}</span>
            </div>

            <div className="double-bezel rounded-3xl p-2 sm:p-3">
              <div
                ref={containerRef}
                style={{ ['--split' as string]: '52%' }}
                onPointerDown={(e) => {
                  cancelAutoScrub();
                  isDraggingRef.current = true;
                  e.currentTarget.setPointerCapture(e.pointerId);
                  updateFromPointer(e.clientX);
                }}
                onPointerMove={(e) => {
                  if (!isDraggingRef.current) return;
                  updateFromPointer(e.clientX);
                }}
                onPointerUp={(e) => {
                  isDraggingRef.current = false;
                  if (e.currentTarget.hasPointerCapture(e.pointerId)) {
                    e.currentTarget.releasePointerCapture(e.pointerId);
                  }
                }}
                className="relative w-full overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--surface-recessed)] select-none touch-none cursor-ew-resize"
              >
                <img
                  src={activeScene.afterImg}
                  alt={activeScene.afterAlt}
                  width={activeScene.width}
                  height={activeScene.height}
                  draggable={false}
                  className="block h-auto w-full object-cover"
                />

                <div
                  className="pointer-events-none absolute inset-0"
                  style={{ clipPath: 'inset(0 calc(100% - var(--split, 52%)) 0 0)' }}
                >
                  <img
                    src={activeScene.beforeImg}
                    alt={activeScene.beforeAlt}
                    width={activeScene.width}
                    height={activeScene.height}
                    draggable={false}
                    className="block h-full w-full object-cover"
                  />
                </div>

                {/* Optical scan beam on scene change */}
                <div
                  ref={scanBeamRef}
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-y-0 left-0 w-1/3 opacity-0"
                  style={{
                    background:
                      'linear-gradient(90deg, transparent 0%, var(--accent-soft) 50%, transparent 100%)'
                  }}
                />

                <div
                  className="pointer-events-none absolute inset-y-0 w-0.5 bg-white/95 shadow-[0_0_12px_rgba(15,23,42,0.45)]"
                  style={{ left: 'var(--split, 52%)', transform: 'translateX(-50%)' }}
                >
                  <div className="absolute top-1/2 left-1/2 flex h-11 w-11 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border border-white/80 bg-[var(--accent)] text-[var(--on-accent)] shadow-lg">
                    <ArrowsLeftRight size={18} weight="bold" />
                  </div>
                </div>

                <input
                  ref={rangeRef}
                  type="range"
                  min={4}
                  max={96}
                  defaultValue={52}
                  aria-label={copy.coach.sliderAriaLabel}
                  onInput={(e) => {
                    cancelAutoScrub();
                    setSplitPercent(Number(e.currentTarget.value));
                  }}
                  onPointerDown={(e) => e.stopPropagation()}
                  className="sr-only focus-visible:not-sr-only focus-visible:absolute focus-visible:bottom-3 focus-visible:left-1/2 focus-visible:-translate-x-1/2 focus-visible:z-10"
                />
              </div>
            </div>

            <p className="mt-4 text-center text-sm text-[var(--ink-muted)]">
              {activeScene.caption}
            </p>
          </div>

          <div ref={notesRef} className="mt-8 grid grid-cols-1 gap-4 md:grid-cols-3">
            {activeScene.notes.map((note) => (
              <div
                key={note.area}
                className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5"
              >
                <p className="font-mono-tech text-xs font-semibold text-[var(--accent)]">
                  {note.area}
                </p>
                <p className="mt-2 text-sm leading-relaxed text-[var(--ink-muted)]">
                  {note.direction}
                </p>
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
