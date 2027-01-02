#!/usr/bin/env node
/** Compare two compiled stylesheets rule by rule. Additions are allowed; a removed
 *  or altered rule means an existing view's styling moved, which is not. */
import { readFileSync } from 'node:fs';
const rules = (p) => readFileSync(p, 'utf8').split(/(?<=\})/).map((r) => r.trim()).filter(Boolean);
const [base, next] = process.argv.slice(2);
if (!base || !next) { console.error('usage: node scripts/check-css.mjs <base.css> <next.css>'); process.exit(1); }
const a = rules(base), b = rules(next), sa = new Set(a), sb = new Set(b);
const removed = a.filter((r) => !sb.has(r));
const added = b.filter((r) => !sa.has(r));
console.log(`base ${a.length} rules -> ${b.length} rules; removed/changed ${removed.length}, added ${added.length}`);
for (const r of added) console.log('  + ' + r.slice(0, 110));
for (const r of removed) console.log('  - ' + r.slice(0, 110));
process.exitCode = removed.length ? 1 : 0;
