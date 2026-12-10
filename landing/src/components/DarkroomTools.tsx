import { useLayoutEffect, useRef, useState } from 'react';
import {
  Aperture,
  ArrowsOut,
  Crop,
  Eraser,
  FrameCorners,
  ImageSquare,
  Palette,
  Sparkle,
  SunHorizon,
  UserFocus
} from '@phosphor-icons/react';
import type { DarkroomCategory, DarkroomToolItem, LandingCopy } from '../data/content';
import { Flip, gsap, ScrollTrigger } from '../lib/gsap';

interface DarkroomToolsProps {
  copy: LandingCopy;
}

function ToolIcon({ iconKey }: { iconKey: DarkroomToolItem['iconKey'] }) {
  const props = { size: 20, weight: 'bold' as const };
  switch (iconKey) {
    case 'sparkle':
      return <Sparkle {...props} />;
    case 'crop':
      return <Crop {...props} />;
    case 'sun':
      return <SunHorizon {...props} />;
    case 'palette':
      return <Palette {...props} />;
    case 'arrowsOut':
      return <ArrowsOut {...props} />;
    case 'aperture':
      return <Aperture {...props} />;
    case 'imageSquare':
      return <ImageSquare {...props} />;
    case 'eraser':
      return <Eraser {...props} />;
    case 'frameCorners':
      return <FrameCorners {...props} />;
    case 'userFocus':
      return <UserFocus {...props} />;
  }
}

export function DarkroomTools({ copy }: DarkroomToolsProps) {
  const [activeCategory, setActiveCategory] = useState<DarkroomCategory>('all');
  const gridRef = useRef<HTMLDivElement>(null);
  const flipStateRef = useRef<Flip.FlipState | null>(null);

  const filteredTools =
    activeCategory === 'all'
      ? copy.darkroom.tools
      : copy.darkroom.tools.filter((tool) => tool.category === activeCategory);

  const handleSelectCategory = (catId: DarkroomCategory) => {
    if (catId === activeCategory) return;
    if (gridRef.current && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      flipStateRef.current = Flip.getState(gridRef.current.querySelectorAll('.darkroom-card'));
    }
    setActiveCategory(catId);
  };

  useLayoutEffect(() => {
    const state = flipStateRef.current;
    flipStateRef.current = null;

    if (!state || !gridRef.current) {
      ScrollTrigger.refresh();
      return;
    }

    const ctx = gsap.context(() => {
      Flip.from(state, {
        targets: '.darkroom-card',
        duration: 0.42,
        ease: 'power2.out',
        stagger: 0.025,
        onEnter: (elements) =>
          gsap.fromTo(
            elements,
            { opacity: 0, scale: 0.96, y: 8 },
            { opacity: 1, scale: 1, y: 0, duration: 0.3, ease: 'power2.out' }
          ),
        onComplete: () => ScrollTrigger.refresh()
      });
    }, gridRef);

    return () => ctx.revert();
  }, [activeCategory]);

  return (
    <section id="darkroom" className="py-16 sm:py-24">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="max-w-2xl">
          <p className="font-mono-tech text-[11px] font-semibold uppercase tracking-[0.2em] text-[var(--accent)]">
            {copy.darkroom.eyebrow}
          </p>
          <h2 className="mt-3 text-3xl font-extrabold tracking-tight leading-tight text-[var(--ink)] sm:text-4xl">
            {copy.darkroom.headline}
          </h2>
          <p className="mt-4 text-base leading-relaxed text-[var(--ink-muted)]">
            {copy.darkroom.subtext}
          </p>
        </div>

        <div className="mt-8 flex flex-wrap gap-2" role="tablist" aria-label="Darkroom categories">
          {copy.darkroom.categories.map((cat) => {
            const isActive = activeCategory === cat.id;
            return (
              <button
                key={cat.id}
                type="button"
                role="tab"
                aria-selected={isActive}
                onClick={() => handleSelectCategory(cat.id)}
                className={`touch-target inline-flex h-11 items-center justify-center rounded-full px-4 text-sm font-semibold transition-all active:scale-[0.98] whitespace-nowrap cursor-pointer ${
                  isActive
                    ? 'bg-[var(--accent)] text-[var(--on-accent)] accent-shadow'
                    : 'border border-[var(--border)] bg-[var(--surface)] text-[var(--ink-muted)] hover:text-[var(--ink)]'
                }`}
              >
                {cat.label}
              </button>
            );
          })}
        </div>

        <div ref={gridRef} className="mt-8 grid grid-cols-1 gap-4 md:grid-cols-2">
          {filteredTools.map((tool) => (
            <div
              key={tool.id}
              data-flip-id={tool.id}
              className="darkroom-card flex items-start gap-4 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 will-change-transform"
            >
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[var(--accent-soft)] text-[var(--accent)] border border-[var(--accent-border)]">
                <ToolIcon iconKey={tool.iconKey} />
              </div>
              <div>
                <h3 className="text-base font-bold text-[var(--ink)]">{tool.title}</h3>
                <p className="mt-1.5 text-sm leading-relaxed text-[var(--ink-muted)]">
                  {tool.summary}
                </p>
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
