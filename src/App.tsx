import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Boxes,
  ClipboardList,
  Database,
  Factory,
  FileSpreadsheet,
  LayoutDashboard,
  Moon,
  IndianRupee,
  ReceiptIndianRupee,
  RotateCw,
  Sun,
  Table,
  TrendingUp,
  Upload,
  Users,
} from 'lucide-react';
import { useWorkbook } from './data/useWorkbook';
import { Loader } from './components/Loader';
import { Overview } from './views/Overview';
import { Parties } from './views/Parties';
import { Pricing } from './views/Pricing';
import { Sales } from './views/Sales';
import { Purchases } from './views/Purchases';
import { Production } from './views/Production';
import { Stock } from './views/Stock';
import { Orders } from './views/Orders';
import { Receivables } from './views/Receivables';
import { Ledger } from './views/Ledger';
import { Source } from './views/Source';
import { periodLabel } from './views/helpers';
import { monthLabel } from './lib/format';
import type { MonthKey } from './lib/types';

const THEME_KEY = 'gc-theme';

/** Reads the saved theme from every store that may be available (sandboxed previews block some). */
function readStoredTheme(): 'dark' | 'light' | null {
  if (typeof window === 'undefined') return null;
  const fromHash = /[#&]theme=(light|dark)/.exec(window.location.hash)?.[1];
  if (fromHash === 'light' || fromHash === 'dark') return fromHash;
  try {
    const v = localStorage.getItem(THEME_KEY);
    if (v === 'light' || v === 'dark') return v;
  } catch {
    /* storage blocked */
  }
  try {
    const v = sessionStorage.getItem(THEME_KEY);
    if (v === 'light' || v === 'dark') return v;
  } catch {
    /* storage blocked */
  }
  const cookie = document.cookie.match(/(?:^|;\s*)gc-theme=(light|dark)/)?.[1];
  if (cookie === 'light' || cookie === 'dark') return cookie;
  return null;
}

function writeStoredTheme(theme: 'dark' | 'light') {
  let stored = false;
  try {
    localStorage.setItem(THEME_KEY, theme);
    stored = true;
  } catch {
    /* storage blocked */
  }
  try {
    sessionStorage.setItem(THEME_KEY, theme);
    stored = true;
  } catch {
    /* storage blocked */
  }
  try {
    document.cookie = `gc-theme=${theme}; path=/; max-age=31536000; SameSite=Lax`;
    stored = true;
  } catch {
    /* cookies blocked */
  }
  if (!stored) {
    // last resort so a reload keeps the choice even in a sandboxed frame
    try {
      history.replaceState(null, '', `#theme=${theme}`);
    } catch {
      /* history blocked */
    }
  }
}

type TabId = 'overview' | 'sales' | 'purchases' | 'production' | 'stock' | 'orders' | 'receivables' | 'parties' | 'pricing' | 'ledger' | 'source';

const TABS: { id: TabId; label: string; icon: typeof LayoutDashboard }[] = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'sales', label: 'Sales', icon: TrendingUp },
  { id: 'purchases', label: 'Purchases', icon: Boxes },
  { id: 'production', label: 'Production', icon: Factory },
  { id: 'stock', label: 'Stock & tanks', icon: Database },
  { id: 'orders', label: 'Orders', icon: ClipboardList },
  { id: 'receivables', label: 'Receivables', icon: ReceiptIndianRupee },
  { id: 'parties', label: 'Parties', icon: Users },
  { id: 'pricing', label: 'Pricing', icon: IndianRupee },
  { id: 'ledger', label: 'Ledger', icon: Table },
  { id: 'source', label: 'Data source', icon: FileSpreadsheet },
];

export default function App() {
  const wb = useWorkbook();
  const [tab, setTab] = useState<TabId>('overview');
  const [period, setPeriod] = useState<'all' | MonthKey>('all');
  const [replay, setReplay] = useState(0);
  const [theme, setTheme] = useState<'dark' | 'light'>(() => readStoredTheme() ?? (document.documentElement.classList.contains('light') ? 'light' : 'dark'));
  const fileRef = useRef<HTMLInputElement | null>(null);

  // The chosen theme is only ever changed by the toggle — nothing else flips it back.
  useEffect(() => {
    document.documentElement.classList.toggle('light', theme === 'light');
    writeStoredTheme(theme);
  }, [theme]);

  if (wb.status === 'loading') {
    return <Loader step={wb.step} progress={wb.progress} fileName={wb.sourceLabel} />;
  }

  if (wb.status === 'error' || !wb.data) {
    return (
      <div className="app-bg flex min-h-screen items-center justify-center px-6">
        <div className="panel max-w-md p-6 text-center">
          <p className="text-sm font-semibold text-fog-100">The workbook could not be read</p>
          <p className="mt-2 text-xs leading-relaxed text-fog-500">{wb.error}</p>
          <div className="mt-5 flex items-center justify-center gap-2">
            <button
              type="button"
              onClick={() => void wb.load()}
              className="rounded-lg border border-white/15 bg-white/[0.04] px-3 py-1.5 text-xs text-fog-100 hover:border-white/30"
            >
              Try the bundled workbook
            </button>
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              className="rounded-lg border border-labsa/40 bg-labsa/10 px-3 py-1.5 text-xs text-labsa hover:bg-labsa/20"
            >
              Choose a file
            </button>
          </div>
          <input
            ref={fileRef}
            type="file"
            accept=".xls,.xlsx"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) void wb.load({ file: f });
            }}
          />
        </div>
      </div>
    );
  }

  const data = wb.data;
  const months = data.months;

  const handleUpload = (file: File) => {
    setPeriod('all');
    void wb.load({ file });
  };

  const viewProps = { data, period, onSelectPeriod: setPeriod };

  return (
    <div className="app-bg min-h-screen">
      <header className="sticky top-0 z-30 border-b border-white/[0.07] bg-ink-950/85 backdrop-blur-md">
        <div className="mx-auto max-w-[1440px] px-4 sm:px-6">
          <div className="flex flex-wrap items-center justify-between gap-3 py-3">
            <div className="flex min-w-0 items-center gap-3">
              <svg viewBox="0 0 64 64" className="h-9 w-9 shrink-0">
                <path d="M32 9 51.6 20.3v23.4L32 55 12.4 43.7V20.3L32 9Z" fill="none" stroke="#f5b041" strokeWidth="3.4" strokeLinejoin="round" />
                <path d="M32 20v15" stroke="#2dd4bf" strokeWidth="3.4" strokeLinecap="round" />
                <path d="M32 35c4 4.6 6 7.6 6 10.2a6 6 0 0 1-12 0c0-2.6 2-5.6 6-10.2Z" fill="#2dd4bf" />
              </svg>
              <div className="min-w-0">
                <h1 className="truncate text-sm font-semibold tracking-tight text-fog-100 sm:text-base">{data.company}</h1>
                <p className="truncate font-mono text-[10.5px] text-fog-500">
                  FY 2026-27 · Tally {data.tally.period || 'registers'} · workbook report {data.asOf.split('-').reverse().join('.')}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
                title={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
                aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
                className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-white/[0.03] px-2.5 py-1.5 text-xs text-fog-300 transition-colors hover:border-white/25 hover:text-fog-100"
              >
                {theme === 'dark' ? <Sun className="h-3.5 w-3.5 text-labsa" /> : <Moon className="h-3.5 w-3.5 text-lab" />}
                <span className="hidden sm:inline">{theme === 'dark' ? 'Light' : 'Dark'}</span>
              </button>
              <span className="hidden items-center gap-2 rounded-lg border border-white/10 bg-white/[0.03] px-2.5 py-1.5 font-mono text-[11px] text-fog-500 lg:inline-flex">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 pulse-dot" />
                {wb.sourceLabel}
                {wb.isCustom && <span className="text-labsa">· uploaded</span>}
              </span>
              <button
                type="button"
                onClick={() => setReplay((r) => r + 1)}
                title="Replay the animations"
                className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-white/[0.03] px-2.5 py-1.5 text-xs text-fog-300 transition-colors hover:border-white/25 hover:text-fog-100"
              >
                <RotateCw className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Replay</span>
              </button>
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                className="inline-flex items-center gap-1.5 rounded-lg border border-labsa/35 bg-labsa/10 px-2.5 py-1.5 text-xs text-labsa transition-colors hover:bg-labsa/20"
              >
                <Upload className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Load workbook</span>
              </button>
              <input
                ref={fileRef}
                type="file"
                accept=".xls,.xlsx"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) handleUpload(f);
                  e.target.value = '';
                }}
              />
            </div>
          </div>

          <nav className="no-scrollbar -mb-px flex gap-1 overflow-x-auto">
            {TABS.map((t) => {
              const Icon = t.icon;
              const active = t.id === tab;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setTab(t.id)}
                  className={`relative flex shrink-0 items-center gap-2 px-3 py-2.5 text-xs font-medium transition-colors ${
                    active ? 'text-fog-100' : 'text-fog-500 hover:text-fog-300'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  {t.label}
                  {active && (
                    <motion.span
                      layoutId="tab-underline"
                      className="absolute inset-x-0 bottom-0 h-[2px] rounded-full bg-gradient-to-r from-labsa to-spent"
                      transition={{ type: 'spring', stiffness: 400, damping: 34 }}
                    />
                  )}
                </button>
              );
            })}
          </nav>
        </div>
      </header>

      <div className="mx-auto max-w-[1440px] px-4 pt-4 pb-16 sm:px-6">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div className="no-scrollbar flex max-w-full items-center gap-1.5 overflow-x-auto">
            <span className="mr-1 font-mono text-[10px] tracking-[0.14em] text-fog-700 uppercase">Period</span>
            <button
              type="button"
              onClick={() => setPeriod('all')}
              className={`shrink-0 rounded-full border px-3 py-1 text-xs transition-colors ${
                period === 'all' ? 'border-labsa/50 bg-labsa/15 text-labsa' : 'border-white/10 bg-white/[0.02] text-fog-500 hover:text-fog-300'
              }`}
            >
              FY to date
            </button>
            {months.map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setPeriod(period === m ? 'all' : m)}
                className={`shrink-0 rounded-full border px-2.5 py-1 font-mono text-[11px] transition-colors ${
                  period === m ? 'border-labsa/50 bg-labsa/15 text-labsa' : 'border-white/10 bg-white/[0.02] text-fog-500 hover:text-fog-300'
                }`}
              >
                {monthLabel(m, 'tiny')}
              </button>
            ))}
          </div>
          <p className="font-mono text-[11px] text-fog-700">
            showing <span className="text-fog-300">{periodLabel(period, months)}</span>
          </p>
        </div>

        <AnimatePresence mode="wait">
          <motion.main
            key={`${tab}-${replay}`}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
          >
            {tab === 'overview' && <Overview {...viewProps} />}
            {tab === 'sales' && <Sales {...viewProps} />}
            {tab === 'purchases' && <Purchases {...viewProps} />}
            {tab === 'production' && <Production {...viewProps} />}
            {tab === 'stock' && <Stock {...viewProps} />}
            {tab === 'orders' && <Orders {...viewProps} />}
            {tab === 'receivables' && <Receivables {...viewProps} />}
            {tab === 'parties' && <Parties {...viewProps} />}
            {tab === 'pricing' && <Pricing {...viewProps} />}
            {tab === 'ledger' && <Ledger {...viewProps} />}
            {tab === 'source' && <Source {...viewProps} onUpload={handleUpload} />}
          </motion.main>
        </AnimatePresence>

        <footer className="mt-10 flex flex-wrap items-center justify-between gap-2 border-t border-white/[0.06] pt-4 font-mono text-[10.5px] text-fog-700">
          <span>
            {data.company} · operations dashboard built from {data.fileName}
          </span>
          <span>
            {data.sheets.length} sheets · {data.sales.length + data.purchases.length} transactions · values ex-GST unless stated
          </span>
        </footer>
      </div>
    </div>
  );
}