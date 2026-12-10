import { useEffect, useRef } from 'react';
import { AppStoreLogo, GooglePlayLogo, X } from '@phosphor-icons/react';
import { QRCodeSVG } from 'qrcode.react';
import { APP_STORE_URL, GOOGLE_PLAY_URL, type LandingCopy } from '../data/content';
import { gsap, useGSAP } from '../lib/gsap';

interface QrModalProps {
  open: boolean;
  copy: LandingCopy;
  onClose: () => void;
}

export function QrModal({ open, copy, onClose }: QrModalProps) {
  const dialogRef = useRef<HTMLDivElement>(null);
  const closeBtnRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    closeBtnRef.current?.focus();
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  useGSAP(
    () => {
      if (!open || !dialogRef.current) return;
      const mm = gsap.matchMedia();
      mm.add('(prefers-reduced-motion: no-preference)', () => {
        gsap.fromTo(
          dialogRef.current,
          { opacity: 0, scale: 0.96, y: 12 },
          { opacity: 1, scale: 1, y: 0, duration: 0.28, ease: 'power3.out' }
        );
      });
      return () => mm.revert();
    },
    { dependencies: [open] }
  );

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="qr-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#06080C]/70 p-4 backdrop-blur-sm"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        ref={dialogRef}
        className="w-full max-w-xl rounded-3xl border border-[var(--bezel-border)] bg-[var(--surface)] p-6 sm:p-8 hardware-shadow"
      >
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 id="qr-modal-title" className="text-xl font-extrabold tracking-tight text-[var(--ink)] sm:text-2xl">
              {copy.qrModal.title}
            </h2>
            <p className="mt-1.5 text-sm text-[var(--ink-muted)]">
              {copy.qrModal.subtitle}
            </p>
          </div>

          <button
            ref={closeBtnRef}
            type="button"
            onClick={onClose}
            aria-label={copy.qrModal.closeLabel}
            className="touch-target inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-[var(--border)] bg-[var(--surface-recessed)] text-[var(--ink)] transition-transform active:scale-95 cursor-pointer"
          >
            <X size={18} weight="bold" />
          </button>
        </div>

        <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2">
          <a
            href={APP_STORE_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="flex flex-col items-center rounded-2xl border border-[var(--border)] bg-[var(--surface-recessed)] p-5 transition-colors hover:border-[var(--accent-border)]"
          >
            <div className="rounded-2xl bg-white p-3.5 shadow-sm">
              <QRCodeSVG
                value={APP_STORE_URL}
                size={148}
                bgColor="#FFFFFF"
                fgColor="#0F172A"
                level="M"
              />
            </div>
            <div className="mt-4 flex items-center gap-2 text-sm font-bold text-[var(--ink)]">
              <AppStoreLogo size={18} weight="bold" className="text-[var(--accent)]" />
              <span>{copy.qrModal.iosTitle}</span>
            </div>
            <span className="mt-1 text-xs font-medium text-[var(--accent)]">
              {copy.qrModal.iosStoreHint}
            </span>
          </a>

          <a
            href={GOOGLE_PLAY_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="flex flex-col items-center rounded-2xl border border-[var(--border)] bg-[var(--surface-recessed)] p-5 transition-colors hover:border-[var(--accent-border)]"
          >
            <div className="rounded-2xl bg-white p-3.5 shadow-sm">
              <QRCodeSVG
                value={GOOGLE_PLAY_URL}
                size={148}
                bgColor="#FFFFFF"
                fgColor="#0F172A"
                level="M"
              />
            </div>
            <div className="mt-4 flex items-center gap-2 text-sm font-bold text-[var(--ink)]">
              <GooglePlayLogo size={18} weight="bold" className="text-[var(--accent)]" />
              <span>{copy.qrModal.androidTitle}</span>
            </div>
            <span className="mt-1 text-xs font-medium text-[var(--accent)]">
              {copy.qrModal.androidStoreHint}
            </span>
          </a>
        </div>
      </div>
    </div>
  );
}
