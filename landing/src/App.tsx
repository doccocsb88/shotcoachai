import { Suspense, lazy, useEffect, useState } from 'react';
import { CoachComparison } from './components/CoachComparison';
import { DarkroomTools } from './components/DarkroomTools';
import { DownloadFooter } from './components/DownloadFooter';
import { FilmRecipesBento } from './components/FilmRecipesBento';
import { Hero } from './components/Hero';
import { MobileStickyDock } from './components/MobileStickyDock';
import { Navbar } from './components/Navbar';
import { PoseCameraLab } from './components/PoseCameraLab';
import { WorkflowFaq } from './components/WorkflowFaq';
import { COPY } from './data/content';
import { usePreferences } from './hooks/usePreferences';
import { ScrollTrigger } from './lib/gsap';

const QrModal = lazy(() => import('./components/QrModal').then((m) => ({ default: m.QrModal })));

export function App() {
  const { finish, setFinish, lang, toggleLang } = usePreferences();
  const [qrOpen, setQrOpen] = useState(false);
  const copy = COPY[lang];

  useEffect(() => {
    let active = true;
    const raf = requestAnimationFrame(() => {
      if (active) ScrollTrigger.refresh();
    });
    document.fonts?.ready.then(() => {
      if (active) ScrollTrigger.refresh();
    });
    return () => {
      active = false;
      cancelAnimationFrame(raf);
    };
  }, []);

  useEffect(() => {
    requestAnimationFrame(() => ScrollTrigger.refresh());
  }, [lang]);

  return (
    <div className="min-h-[100dvh] bg-[var(--bg)] text-[var(--ink)] transition-colors duration-200">
      <div className="film-grain-overlay" aria-hidden="true" />

      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-full focus:bg-[var(--accent)] focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-[var(--on-accent)]"
      >
        {copy.skipToContent}
      </a>

      <Navbar
        copy={copy}
        lang={lang}
        finish={finish}
        onSelectFinish={setFinish}
        onToggleLang={toggleLang}
        onOpenQr={() => setQrOpen(true)}
      />

      <main id="main-content">
        <Hero copy={copy} />
        <CoachComparison copy={copy} />
        <PoseCameraLab copy={copy} />
        <FilmRecipesBento copy={copy} />
        <DarkroomTools copy={copy} />
        <WorkflowFaq copy={copy} />
      </main>

      <DownloadFooter copy={copy} onOpenQr={() => setQrOpen(true)} />
      <MobileStickyDock copy={copy} />
      {qrOpen && (
        <Suspense fallback={null}>
          <QrModal open={qrOpen} copy={copy} onClose={() => setQrOpen(false)} />
        </Suspense>
      )}
    </div>
  );
}

export default App;
