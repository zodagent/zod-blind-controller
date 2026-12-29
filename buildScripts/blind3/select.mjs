// Selection by a rule fixed in advance: the CHAMPION is the non-privileged v3 candidate with the highest v3 validation score. Beside it, the SIZE CURVE: the v2 candidates (931 weights) are
// validated again on the same v3 validation seeds, so the three sizes are compared on the same scenarios. Every candidate is listed, the ones not chosen included.
//   bun run buildScripts/blind3/select.mjs
import { readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { args, openLog, readJsonl, revision } from '../blind/lib.mjs'
import { EXPERIMENT3, V2_DIR, VARIANTS3 } from './design.mjs'
import { validate3 } from './lib.mjs'

const a = args()
const dir = a.dir ?? EXPERIMENT3
const logs = readdirSync(join(dir, 'logs/train')).filter((f) => f.endsWith('.jsonl') && !f.includes('interrupted'))
const v3 = logs.flatMap((f) => readJsonl(join(dir, 'logs/train', f)).filter((e) => e.type === 'candidate'))
const failed = readJsonl(join(dir, 'logs/train-all.jsonl')).filter((e) => e.type === 'job-end' && e.code !== 0)
const rank = (xs) => xs.toSorted((x, y) => y.validation.score - x.validation.score || x.seed - y.seed || x.id.localeCompare(y.id))
// the v2 candidates of the same sense variants, validated on the v3 validation seeds (the size-931 group of the curve)
const v2 = readdirSync(join(V2_DIR, 'checkpoints'))
  .filter((f) => /^(S-core|S-hist|R-core)-v2-s\d+\.json$/.test(f))
  .map((f) => {
    const c = JSON.parse(readFileSync(join(V2_DIR, 'checkpoints', f), 'utf8'))
    return { id: c.id, variant: c.variant, size: '931', seed: c.seed, trainable: c.sizes.trainable, validation: validate3(Float64Array.from(c.weights), c.shape) }
  })
const all = v3.map((c) => ({ ...c, size: VARIANTS3[c.variant].size, base: c.variant.replace(/-(4K|16K)$/, ''), trainable: c.sizes.trainable }))
const curve = {}
for (const c of [...v2.map((x) => ({ ...x, base: x.variant })), ...all]) {
  const key = `${c.base} ${c.size}`
  ;(curve[key] ||= []).push(c)
}
const sd = (xs) => Math.sqrt(xs.reduce((s, x) => s + (x - xs.reduce((u, v) => u + v, 0) / xs.length) ** 2, 0) / Math.max(1, xs.length - 1))
const table = Object.entries(curve).map(([group, cs]) => {
  const xs = cs.map((c) => c.validation.score)
  return { group, n: xs.length, mean: xs.reduce((s, x) => s + x, 0) / xs.length, sd: sd(xs), min: Math.min(...xs), max: Math.max(...xs), best: rank(cs)[0].id }
})
const champion = rank(all)[0]
const pick = (c) => c && { id: c.id, file: c.file, weightsHash: c.weightsHash, validation: c.validation.score, byLevel: c.validation.byLevel, variant: c.variant, seed: c.seed, trainable: c.trainable, shape: c.shape, size: c.size }
const out = {
  rule: 'champion = the v3 candidate with the highest v3 validation score (none is privileged); the size curve re-validates the v2 candidates of the same variants on the same validation seeds',
  revision: revision(),
  candidates: all.length,
  failedJobs: failed.map((f) => f.id),
  champion: pick(champion),
  curve: table.toSorted((x, y) => x.group.localeCompare(y.group)),
  v2Revalidated: v2.map((c) => ({ id: c.id, validation: c.validation.score })),
}
writeFileSync(join(dir, 'checkpoints/selected.json'), JSON.stringify(out, null, 1))
openLog(join(dir, 'logs/selection.jsonl')).write({ type: 'selection', ...out })
console.log(`${all.length} candidates, ${failed.length} failed; champion ${champion.id} (validation ${champion.validation.score}, ${champion.trainable} weights)`)
for (const g of out.curve) console.log(`  ${g.group.padEnd(14)} n=${g.n} mean ${g.mean.toFixed(3)} sd ${g.sd.toFixed(3)} ${g.min.toFixed(3)}..${g.max.toFixed(3)}  best ${g.best}`)
