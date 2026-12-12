import { useRef, useState } from 'react';
import { Eye, EyeSlash } from '@phosphor-icons/react';
import type { LandingCopy } from '../data/content';
import { gsap, ScrollTrigger, useGSAP } from '../lib/gsap';

interface PoseCameraLabProps {
  copy: LandingCopy;
}

export function PoseCameraLab({ copy }: PoseCameraLabProps) {
  const [sceneIndex, setSceneIndex] = useState(0);
  const [showOutline, setShowOutline] = useState(true);
  const [opacity, setOpacity] = useState(88);

  const sectionRef = useRef<HTMLElement>(null);
  const pinWrapRef = useRef<HTMLDivElement>(null);
  const outlineRef = useRef<HTMLImageElement>(null);
  const lastBucketRef = useRef<number>(0);

  const activeScene = copy.poseLab.scenes[sceneIndex];

  const { contextSafe } = useGSAP(
    () => {
      const mm = gsap.matchMedia();

      mm.add('(min-width: 1024px) and (prefers-reduced-motion: no-preference)', () => {
        if (!pinWrapRef.current) return;

        ScrollTrigger.create({
          trigger: pinWrapRef.current,
          start: 'top top',
          end: '+=1100',
          pin: true,
          scrub: 1,
          anticipatePin: 1,
          onUpdate: (self) => {
            const p = self.progress;
            const nextBucket = p < 0.34 ? 0 : p < 0.67 ? 1 : 2;
            if (nextBucket !== lastBucketRef.current) {
              lastBucketRef.current = nextBucket;
              setSceneIndex(nextBucket);
            }
          }
        });
      });
    },
    { scope: sectionRef }
  );

  const pulseOutlineFocus = contextSafe(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    if (!outlineRef.current) return;
    gsap.fromTo(
      outlineRef.current,
      { scale: 1.03 },
      { scale: 1, duration: 0.42, ease: 'power2.out', clearProps: 'transform' }
    );
  });

  const handleManualScene = (idx: number) => {
    lastBucketRef.current = idx;
    setSceneIndex(idx);
    pulseOutlineFocus();
  };

  return (
    <section id="poses" ref={sectionRef} className="py-12 lg:py-0">
      <div
        ref={pinWrapRef}
        className="mx-auto flex max-w-7xl flex-col justify-center px-4 sm:px-6 lg:min-h-[100dvh] lg:px-8 lg:pt-16 lg:pb-10"
      >
        <div className="grid grid-cols-1 items-center gap-4 lg:grid-cols-12 lg:gap-12">
          <div className="order-1 lg:order-none lg:col-span-7">
            <div className="double-bezel rounded-3xl p-2.5 sm:p-3.5">
              <div className="relative w-full overflow-hidden rounded-2xl border border-[var(--border)] bg-[#06080C]">
                <img
                  src={activeScene.photoImg}
                  alt={activeScene.alt}
                  width={activeScene.width}
                  height={activeScene.height}
                  className="block h-auto w-full"
                />

                <img
                  ref={outlineRef}
                  src={activeScene.outlineImg}
                  alt=""
                  aria-hidden="true"
                  width={activeScene.width}
                  height={activeScene.height}
                  style={{ opacity: showOutline ? opacity / 100 : 0 }}
                  className="pointer-events-none absolute inset-0 h-full w-full transition-opacity duration-200 will-change-transform"
                />

                {/* Optical viewfinder corner reticles */}
                <div className="pointer-events-none absolute inset-3 sm:inset-4">
                  <span className="absolute top-0 left-0 h-5 w-5 rounded-tl-md border-t-2 border-l-2 border-white/75" />
                  <span className="absolute top-0 right-0 h-5 w-5 rounded-tr-md border-t-2 border-r-2 border-white/75" />
                  <span className="absolute bottom-0 left-0 h-5 w-5 rounded-bl-md border-b-2 border-l-2 border-white/75" />
                  <span className="absolute bottom-0 right-0 h-5 w-5 rounded-br-md border-b-2 border-r-2 border-white/75" />
                </div>
              </div>
            </div>
            <p className="mt-3 text-sm text-[var(--ink-muted)]">
              {activeScene.caption}
            </p>
          </div>

          <div className="contents lg:block lg:col-span-5">
            <div className="order-3 mt-4 lg:order-none lg:mt-0">
              <h2 className="text-3xl font-extrabold tracking-tight leading-tight text-[var(--ink)] sm:text-4xl">
                {copy.poseLab.headline}
              </h2>
              <p className="mt-4 text-base leading-relaxed text-[var(--ink-muted)]">
                {copy.poseLab.subtext}
              </p>

              <div className="mt-6 flex flex-wrap gap-2">
                {copy.poseLab.scenes.map((scene, idx) => {
                  const isActive = idx === sceneIndex;
                  return (
                    <button
                      key={scene.id}
                      type="button"
                      onClick={() => handleManualScene(idx)}
                      aria-pressed={isActive}
                      className={`touch-target inline-flex h-11 items-center justify-center rounded-full px-4 text-sm font-semibold transition-all active:scale-[0.98] whitespace-nowrap cursor-pointer ${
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
            </div>

            <div className="order-2 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 lg:order-none lg:mt-6">
              <div className="flex items-center justify-between gap-3">
                <label
                  htmlFor="pose-opacity-range"
                  className="text-sm font-semibold text-[var(--ink)]"
                >
                  {copy.poseLab.opacityLabel}
                </label>
                <span className="font-mono-tech text-xs font-semibold text-[var(--accent)]">
                  {showOutline ? `${opacity}%` : '0%'}
                </span>
              </div>

              <input
                id="pose-opacity-range"
                type="range"
                min={0}
                max={100}
                value={showOutline ? opacity : 0}
                onChange={(e) => {
                  const next = Number(e.target.value);
                  setOpacity(next);
                  setShowOutline(next > 0);
                }}
                className="optical-range mt-3 w-full"
              />

              <div className="mt-4 flex items-center justify-between gap-3">
                <span className="text-xs text-[var(--ink-muted)]">
                  {activeScene.collectionName}
                </span>
                <button
                  type="button"
                  onClick={() => setShowOutline((prev) => !prev)}
                  className="touch-target inline-flex h-10 items-center gap-2 rounded-full border border-[var(--border)] bg-[var(--surface-recessed)] px-4 text-xs font-semibold text-[var(--ink)] transition-transform active:scale-[0.98] whitespace-nowrap cursor-pointer"
                >
                  {showOutline ? <EyeSlash size={15} weight="bold" /> : <Eye size={15} weight="bold" />}
                  <span>{showOutline ? copy.poseLab.toggleHide : copy.poseLab.toggleShow}</span>
                </button>
              </div>
            </div>

            <div className="order-4 lg:order-none lg:mt-6">
              <p className="text-xs font-semibold text-[var(--ink-tertiary)]">
                {copy.poseLab.collectionsHeading}
              </p>
              <div className="mt-2.5 flex flex-wrap gap-2">
                {copy.poseLab.collections.map((collection) => (
                  <span
                    key={collection}
                    className="inline-flex shrink-0 items-center rounded-full border border-[var(--border)] bg-[var(--surface)] px-3.5 py-1.5 text-xs font-medium text-[var(--ink-muted)] whitespace-nowrap"
                  >
                    {collection}
                  </span>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
