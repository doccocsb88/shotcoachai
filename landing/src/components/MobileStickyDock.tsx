import { useMemo, useRef, useState } from 'react';
import { AppStoreLogo, GooglePlayLogo } from '@phosphor-icons/react';
import { APP_STORE_URL, GOOGLE_PLAY_URL, type LandingCopy } from '../data/content';
import { ScrollTrigger, useGSAP } from '../lib/gsap';

interface MobileStickyDockProps {
  copy: LandingCopy;
}

export function MobileStickyDock({ copy }: MobileStickyDockProps) {
  const [visible, setVisible] = useState(false);
  const dockRef = useRef<HTMLDivElement>(null);

  const isAndroid = useMemo(() => {
    if (typeof navigator === 'undefined') return false;
    return /Android/i.test(navigator.userAgent);
  }, []);

  useGSAP(
    () => {
      let heroVisible = true;
      let downloadVisible = false;

      const updateVisibility = () => {
        setVisible(!heroVisible && !downloadVisible);
      };

      const heroEl = document.querySelector('#hero');
      const downloadEl = document.querySelector('#download');

      if (heroEl) {
        ScrollTrigger.create({
          trigger: heroEl,
          start: 'top bottom',
          end: 'bottom 25%',
          onToggle: (self) => {
            heroVisible = self.isActive;
            updateVisibility();
          }
        });
      }

      if (downloadEl) {
        ScrollTrigger.create({
          trigger: downloadEl,
          start: 'top 92%',
          end: 'bottom top',
          onToggle: (self) => {
            downloadVisible = self.isActive;
            updateVisibility();
          }
        });
      }
    },
    { scope: dockRef }
  );

  const primaryUrl = isAndroid ? GOOGLE_PLAY_URL : APP_STORE_URL;
  const primaryLabel = isAndroid ? copy.mobileDock.androidCta : copy.mobileDock.iosCta;
  const secondaryUrl = isAndroid ? APP_STORE_URL : GOOGLE_PLAY_URL;
  const secondaryShort = isAndroid ? 'iOS' : 'Android';

  return (
    <div
      ref={dockRef}
      aria-hidden={!visible}
      className={`fixed inset-x-0 bottom-0 z-40 border-t border-[var(--border)] frosted-bar px-4 pt-2.5 pb-[max(0.75rem,env(safe-area-inset-bottom))] transition-transform duration-200 md:hidden ${
        visible ? 'translate-y-0' : 'translate-y-full pointer-events-none'
      }`}
    >
      <div className="mx-auto flex max-w-md items-center gap-2.5">
        <a
          href={primaryUrl}
          target="_blank"
          rel="noopener noreferrer"
          tabIndex={visible ? 0 : -1}
          className="touch-target flex min-h-12 flex-1 items-center justify-center gap-2 rounded-full bg-[var(--accent)] px-4 text-sm font-semibold text-[var(--on-accent)] accent-shadow active:scale-[0.98] whitespace-nowrap"
        >
          {isAndroid ? <GooglePlayLogo size={18} weight="bold" /> : <AppStoreLogo size={18} weight="bold" />}
          <span>{primaryLabel}</span>
        </a>

        <a
          href={secondaryUrl}
          target="_blank"
          rel="noopener noreferrer"
          tabIndex={visible ? 0 : -1}
          aria-label={copy.mobileDock.otherPlatformLabel}
          className="touch-target inline-flex min-h-12 items-center justify-center gap-1.5 rounded-full border border-[var(--border)] bg-[var(--surface)] px-4 text-xs font-semibold text-[var(--ink)] active:scale-[0.98] whitespace-nowrap"
        >
          {isAndroid ? <AppStoreLogo size={16} weight="bold" /> : <GooglePlayLogo size={16} weight="bold" />}
          <span>{secondaryShort}</span>
        </a>
      </div>
    </div>
  );
}
