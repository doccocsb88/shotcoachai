import { useRef, useState } from 'react';
import { Camera, CaretDown, Compass, SlidersHorizontal } from '@phosphor-icons/react';
import type { LandingCopy, WorkflowStep } from '../data/content';
import { gsap, ScrollTrigger, useGSAP } from '../lib/gsap';

interface WorkflowFaqProps {
  copy: LandingCopy;
}

function StepIcon({ iconKey }: { iconKey: WorkflowStep['iconKey'] }) {
  const props = { size: 22, weight: 'bold' as const };
  switch (iconKey) {
    case 'camera':
      return <Camera {...props} />;
    case 'compass':
      return <Compass {...props} />;
    case 'sliders':
      return <SlidersHorizontal {...props} />;
  }
}

export function WorkflowFaq({ copy }: WorkflowFaqProps) {
  const [openIndex, setOpenIndex] = useState<number | null>(0);
  const sectionRef = useRef<HTMLElement>(null);
  const stepsRef = useRef<HTMLDivElement>(null);

  useGSAP(
    () => {
      const mm = gsap.matchMedia();
      mm.add('(prefers-reduced-motion: no-preference)', () => {
        if (stepsRef.current) {
          gsap.from(stepsRef.current.children, {
            opacity: 0,
            y: 16,
            duration: 0.5,
            stagger: 0.08,
            ease: 'power2.out',
            clearProps: 'transform,opacity',
            scrollTrigger: {
              trigger: stepsRef.current,
              start: 'top 84%',
              once: true
            }
          });
        }
      });
    },
    { scope: sectionRef }
  );

  const handleToggleFaq = (idx: number) => {
    setOpenIndex((prev) => (prev === idx ? null : idx));
    requestAnimationFrame(() => ScrollTrigger.refresh());
  };

  return (
    <section id="faq" ref={sectionRef} className="py-16 sm:py-24">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 gap-12 lg:grid-cols-12 lg:gap-14">
          <div className="lg:col-span-5">
            <h2 className="text-3xl font-extrabold tracking-tight leading-tight text-[var(--ink)] sm:text-4xl">
              {copy.workflowFaq.workflowHeadline}
            </h2>

            <div ref={stepsRef} className="mt-8 space-y-5">
              {copy.workflowFaq.steps.map((step) => (
                <div
                  key={step.title}
                  className="flex items-start gap-4 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5"
                >
                  <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[var(--accent-soft)] text-[var(--accent)] border border-[var(--accent-border)]">
                    <StepIcon iconKey={step.iconKey} />
                  </div>
                  <div>
                    <h3 className="text-base font-bold text-[var(--ink)]">{step.title}</h3>
                    <p className="mt-1 text-sm leading-relaxed text-[var(--ink-muted)]">
                      {step.description}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="lg:col-span-7">
            <h2 className="text-2xl font-extrabold tracking-tight text-[var(--ink)] sm:text-3xl">
              {copy.workflowFaq.faqHeadline}
            </h2>

            <div className="mt-6 space-y-3">
              {copy.workflowFaq.faqs.map((faq, idx) => {
                const isOpen = openIndex === idx;
                return (
                  <div
                    key={faq.question}
                    className="overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--surface)]"
                  >
                    <button
                      type="button"
                      onClick={() => handleToggleFaq(idx)}
                      aria-expanded={isOpen}
                      className="touch-target flex min-h-14 w-full items-center justify-between gap-4 px-5 py-4 text-left text-base font-semibold text-[var(--ink)] transition-colors hover:bg-[var(--surface-recessed)]/50 cursor-pointer"
                    >
                      <span>{faq.question}</span>
                      <CaretDown
                        size={18}
                        weight="bold"
                        className={`shrink-0 text-[var(--ink-muted)] transition-transform duration-200 ${
                          isOpen ? 'rotate-180 text-[var(--accent)]' : ''
                        }`}
                      />
                    </button>

                    {isOpen && (
                      <div className="border-t border-[var(--border)] px-5 py-4 text-sm leading-relaxed text-[var(--ink-muted)]">
                        {faq.answer}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
