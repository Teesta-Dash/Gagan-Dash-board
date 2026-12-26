import { useCallback, useEffect, useRef, useState } from 'react';
import type { DashboardData } from '../lib/types';
import { buildTally, type TallyData } from '../lib/tally';
import { buildDashboard } from '../lib/merge';

/* Resolve data against the deployment base so the same build works at the site root,
   under a GitHub Pages project path, and from a host that serves by relative URL. */
const BASE = import.meta.env.BASE_URL || '/';

/* Some file hosts will not serve a .xls extension. VITE_WORKBOOK_FILE can point at
   the base64 copy instead; parseWorkbook decodes that transparently. */
const WORKBOOK_FILE = import.meta.env.VITE_WORKBOOK_FILE || 'uploads/gagan-chemicals-fy26-27.xls';

export const WORKBOOK_URL = `${BASE}${WORKBOOK_FILE}`;
export const WORKBOOK_NAME = 'gagan-chemicals-fy26-27.xls';
export const TALLY_SHEET_URL = 'https://docs.google.com/spreadsheets/d/1ZF9l0vYKY1H5NsY6QjOqQnbQ85EcGkg20sDF3JpLy0I/edit?usp=sharing';
export const TALLY_FILES = {
  sales: `${BASE}uploads/tally/sales-register.csv`,
  purchases: `${BASE}uploads/tally/purchase-register.csv`,
  labsa: `${BASE}uploads/tally/monthly-labsa.csv`,
  lab: `${BASE}uploads/tally/monthly-lab.csv`,
  acid98: `${BASE}uploads/tally/monthly-acid98.csv`,
  acid7598: `${BASE}uploads/tally/monthly-acid7598.csv`,
  billsReceivable: `${BASE}uploads/tally/bills-receivable.csv`,
  billsPayable: `${BASE}uploads/tally/bills-payable.csv`,
  supplierBuckets: `${BASE}uploads/tally/supplier-buckets.json`,
};

export type LoadStatus = 'loading' | 'ready' | 'error';

export interface WorkbookState {
  status: LoadStatus;
  data: DashboardData | null;
  error: string | null;
  step: string;
  progress: number;
  sourceLabel: string;
  isCustom: boolean;
  tallyOk: boolean;
}

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

const EMPTY_TALLY: TallyData = {
  company: '',
  period: '',
  sales: [],
  purchases: [],
  monthly: { labsa: [], lab: [], acid98: [], acid7598: [] },
  opening: { labsa: { qty: 0, value: 0 }, lab: { qty: 0, value: 0 }, acid98: { qty: 0, value: 0 }, acid7598: { qty: 0, value: 0 } },
  bills: { receivable: [], payable: [], unfooted: 0 },
};

async function loadTally(): Promise<TallyData | null> {
  try {
    const entries = await Promise.all(
      Object.entries(TALLY_FILES).map(async ([key, url]) => {
        const res = await fetch(url);
        if (!res.ok) throw new Error(`${key} ${res.status}`);
        return [key, await res.text()] as const;
      }),
    );
    const texts = Object.fromEntries(entries) as Record<keyof typeof TALLY_FILES, string>;
    return buildTally(texts);
  } catch {
    return null;
  }
}

export function useWorkbook() {
  const [state, setState] = useState<WorkbookState>({
    status: 'loading',
    data: null,
    error: null,
    step: 'Fetching workbook',
    progress: 8,
    sourceLabel: WORKBOOK_NAME,
    isCustom: false,
    tallyOk: true,
  });
  const mounted = useRef(true);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  const load = useCallback(async (source: { url?: string; file?: File; label?: string } = {}) => {
    const label = source.label ?? source.file?.name ?? WORKBOOK_NAME;
    setState((s) => ({ ...s, status: 'loading', error: null, step: 'Fetching workbook', progress: 10, sourceLabel: label, isCustom: !!source.file }));
    try {
      let buffer: ArrayBuffer;
      if (source.file) {
        buffer = await source.file.arrayBuffer();
      } else {
        const res = await fetch(source.url ?? WORKBOOK_URL);
        if (!res.ok) throw new Error(`Workbook request failed (${res.status})`);
        buffer = await res.arrayBuffer();
      }
      if (!mounted.current) return;
      setState((s) => ({ ...s, step: 'Reading sheets', progress: 40 }));
      await wait(140);
      const { parseWorkbook } = await import('../lib/parse');
      if (!mounted.current) return;
      setState((s) => ({ ...s, step: 'Loading Tally registers', progress: 62 }));
      const [workbook, tally] = await Promise.all([Promise.resolve(parseWorkbook(buffer, label)), loadTally()]);
      if (!mounted.current) return;
      setState((s) => ({ ...s, step: 'Reconciling sources', progress: 88 }));
      await wait(140);
      const data = buildDashboard(workbook, tally ?? EMPTY_TALLY);
      if (!tally) {
        data.quality.unshift({
          severity: 'warn',
          area: 'Tally',
          message: 'The Tally registers could not be loaded',
          detail: 'Sales and purchases fall back to the workbook. Reload once the Tally files are reachable.',
        });
      }
      if (!mounted.current) return;
      setState({ status: 'ready', data, error: null, step: 'Ready', progress: 100, sourceLabel: label, isCustom: !!source.file, tallyOk: !!tally });
    } catch (err) {
      if (!mounted.current) return;
      setState((s) => ({
        ...s,
        status: 'error',
        error: err instanceof Error ? err.message : 'Could not read the workbook',
        step: 'Failed',
      }));
    }
  }, []);

  useEffect(() => {
    void load({ url: WORKBOOK_URL });
  }, [load]);

  return { ...state, load };
}