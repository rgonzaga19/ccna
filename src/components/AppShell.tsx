import { Outlet, useLocation } from 'react-router-dom';
import { BottomNav } from './BottomNav';
import { ReminderHost } from './ReminderHost';
import { useSettings } from '../lib/settingsStore';

export function AppShell() {
  const blueprintVersion = useSettings((s) => s.blueprintVersion);
  const location = useLocation();
  // The running mock exam uses a plain, distraction-free layout.
  const examRunning = location.pathname.startsWith('/exam/session');

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      <ReminderHost />
      {!examRunning && (
        <header className="sticky top-0 z-10 border-b border-slate-800 bg-slate-950/95 backdrop-blur">
          <div className="mx-auto flex max-w-2xl items-center justify-between px-4 py-3">
            <h1 className="text-lg font-bold tracking-tight text-slate-50">CCNA Reviewer</h1>
            <span className="rounded-full border border-sky-500/40 bg-sky-500/10 px-2.5 py-0.5 text-xs font-semibold text-sky-300">
              Blueprint {blueprintVersion}
            </span>
          </div>
        </header>
      )}
      <main className={examRunning ? 'mx-auto max-w-2xl px-3 py-3' : 'mx-auto max-w-2xl px-4 pb-28 pt-5'}>
        <Outlet />
      </main>
      {!examRunning && (
        <>
          <footer className="mx-auto max-w-2xl px-4 pb-24 text-center text-[11px] leading-relaxed text-slate-400">
            Study aid only. Not affiliated with or endorsed by Cisco Systems, Inc. Cisco and CCNA are trademarks of
            Cisco Systems, Inc.
          </footer>
          <BottomNav />
        </>
      )}
    </div>
  );
}
