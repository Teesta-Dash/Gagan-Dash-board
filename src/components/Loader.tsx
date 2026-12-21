import { motion } from 'framer-motion';

export function Loader({ step, progress, fileName }: { step: string; progress: number; fileName: string }) {
  const steps = ['Fetching workbook', 'Reading sheets', 'Parsing registers', 'Reconciling with Summary'];
  const activeIdx = Math.max(0, steps.indexOf(step));

  return (
    <div className="app-bg flex min-h-screen items-center justify-center px-6">
      <div className="w-full max-w-md">
        <div className="mb-8 flex items-center gap-3">
          <svg viewBox="0 0 64 64" className="h-11 w-11">
            <motion.path
              d="M32 9 51.6 20.3v23.4L32 55 12.4 43.7V20.3L32 9Z"
              fill="none"
              stroke="#f5b041"
              strokeWidth="3"
              strokeLinejoin="round"
              initial={{ pathLength: 0 }}
              animate={{ pathLength: 1 }}
              transition={{ duration: 1.4, ease: 'easeInOut' }}
            />
            <motion.path
              d="M32 20v15"
              stroke="#2dd4bf"
              strokeWidth="3"
              strokeLinecap="round"
              initial={{ pathLength: 0 }}
              animate={{ pathLength: 1 }}
              transition={{ duration: 0.7, delay: 0.5 }}
            />
            <motion.path
              d="M32 35c4 4.6 6 7.6 6 10.2a6 6 0 0 1-12 0c0-2.6 2-5.6 6-10.2Z"
              fill="#2dd4bf"
              initial={{ opacity: 0, y: -4 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.8, duration: 0.5 }}
            />
          </svg>
          <div>
            <p className="text-sm font-semibold tracking-tight text-fog-100">Gagan Chemicals Pvt. Ltd.</p>
            <p className="font-mono text-[11px] text-fog-500">FY 2026-27 · operations workbook</p>
          </div>
        </div>

        <div className="panel p-5">
          <div className="flex items-center justify-between text-xs">
            <span className="text-fog-300">{step}…</span>
            <span className="tabular font-mono text-fog-500">{Math.round(progress)}%</span>
          </div>
          <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-white/[0.06]">
            <motion.div
              className="h-full rounded-full bg-gradient-to-r from-labsa to-spent"
              initial={{ width: 0 }}
              animate={{ width: `${progress}%` }}
              transition={{ duration: 0.5, ease: 'easeOut' }}
            />
          </div>
          <ul className="mt-4 space-y-1.5">
            {steps.map((s, i) => (
              <li key={s} className="flex items-center gap-2 font-mono text-[11px]">
                <span
                  className={`h-1.5 w-1.5 rounded-full ${
                    i < activeIdx ? 'bg-emerald-400' : i === activeIdx ? 'bg-labsa pulse-dot' : 'bg-white/15'
                  }`}
                />
                <span className={i <= activeIdx ? 'text-fog-300' : 'text-fog-700'}>{s}</span>
              </li>
            ))}
          </ul>
          <p className="mt-4 truncate border-t border-white/[0.06] pt-3 font-mono text-[10.5px] text-fog-700">
            source: {fileName}
          </p>
        </div>
      </div>
    </div>
  );
}