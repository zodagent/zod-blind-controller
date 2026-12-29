// Selection by a rule fixed in advance: the CHAMPION is the non-privileged candidate (every variant but the oracle) with the highest v2 validation score, whatever its variant and
// seed. The best candidate of every variant is chosen the same way. Every candidate is listed, the ones not chosen included.
//   bun run buildScripts/blind2/select.mjs [--dir research/blind-controller-v2]
import { readdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { args, openLog, readJsonl, revision } from '../blind/lib.mjs'
import { BUDGET, EXPERIMENT2 } from './design.mjs'

const a = args()
const dir = a.dir ?? EXPERIMENT2
const logs = readdirSync(join(dir, 'logs/train')).filter((f) => f.endsWith('.jsonl') && !f.includes('interrupted'))
const all = logs.flatMap((f) => readJsonl(join(dir, 'logs/train', f)).filter((e) => e.type === 'candidate'))
const failed = readJsonl(join(dir, 'logs/train-all.jsonl')).filter((e) => e.type === 'job-end' && e.code !== 0)
const rank = (xs) => xs.toSorted((x, y) => y.validation.score - x.validation.score || x.seed - y.seed || x.id.localeCompare(y.id))
const byVariant = {}
for (const c of all) byVariant[c.variant] = [...(byVariant[c.variant] ?? []), c]
const champion = rank(all.filter((c) => c.variant !== 'R-oracle' && c.sizes.trainable <= BUDGET))[0]
const sd = (xs) => Math.sqrt(xs.reduce((s, x) => s + (x - xs.reduce((u, v) => u + v, 0) / xs.length) ** 2, 0) / Math.max(1, xs.length - 1))
const pick = (c) =>
  c && { id: c.id, file: c.file, weightsHash: c.weightsHash, validation: c.validation.score, byLevel: c.validation.byLevel, variant: c.variant, seed: c.seed, trainable: c.sizes.trainable, shape: c.shape }
const out = {
  rule: `champion = the non-oracle candidate with at most ${BUDGET} trainable weights and the highest v2 validation score; the best of every variant is chosen the same way`,
  revision: revision(),
  candidates: all.length,
  failedJobs: failed.map((f) => f.id),
  champion: pick(champion),
  best: Object.fromEntries(Object.entries(byVariant).map(([v, cs]) => [v, pick(rank(cs)[0])])),
  groups: Object.entries(byVariant).map(([v, cs]) => {
    const xs = cs.map((c) => c.validation.score)
    return { group: v, n: xs.length, mean: xs.reduce((s, x) => s + x, 0) / xs.length, sd: sd(xs), min: Math.min(...xs), max: Math.max(...xs) }
  }),
}
writeFileSync(join(dir, 'checkpoints/selected.json'), JSON.stringify(out, null, 1))
openLog(join(dir, 'logs/selection.jsonl')).write({ type: 'selection', ...out })
console.log(`${all.length} candidates, ${failed.length} failed; champion ${champion.id} (validation ${champion.validation.score}, ${champion.sizes.trainable} weights)`)
for (const g of out.groups) console.log(`  ${g.group.padEnd(10)} n=${g.n} mean ${g.mean.toFixed(3)} sd ${g.sd.toFixed(3)} ${g.min.toFixed(3)}..${g.max.toFixed(3)}`)
