// EXPLORATORY, not confirmatory, and not one of the pre-registered gates: the v1 world conditions (18) and attacks (10) on the v2 champion, the v1 champion and the reference, on DEV seeds,
// because the v1 champion's weakness was its tails under those conditions and the pre-registered tail gate (levels 11 and 12, nominal) turned out to be vacuous (nobody has a catastrophe there).
//   bun run buildScripts/blind2/robustness.mjs [--n 60]
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { netPolicy } from '../../src/client/runtime/micro/blind/controller.js'
import { scenario, seedsOf } from '../../src/client/runtime/micro/blind/levels.js'
import { COMPETITORS } from '../../src/client/runtime/micro/blind/policies.js'
import { playEpisode, potential } from '../../src/client/runtime/micro/blind/run.js'
import { paired } from '../../src/client/runtime/micro/blind/stats.js'
import { ATTACKS, WORLD } from '../../src/client/runtime/micro/blind/variants.js'
import { args, ROOT } from '../blind/lib.mjs'
import { EXPERIMENT2, LEDGER2 } from './design.mjs'

const a = args()
const n = Number(a.n ?? 60)
const read = (f) => JSON.parse(readFileSync(f, 'utf8'))
const sel = read(join(EXPERIMENT2, 'checkpoints/selected.json'))
const ref = read(join(EXPERIMENT2, 'checkpoints/reference.json'))
const net = (c) => {
  const w = Float64Array.from(c.weights)
  return () => netPolicy(w, c.shape)
}
const players = {
  new: net(read(join(EXPERIMENT2, sel.champion.file))),
  v1: net(read(join(ROOT, 'research/blind-controller/checkpoints/S-core-evolution-s207.json'))),
  reference: COMPETITORS(ref.tuned).find((c) => c.id === ref.id).make,
}
const levels = [5, 6, 7, 8, 11, 12]
const seeds = seedsOf('test', n, LEDGER2.dev.base)
const play = (cond) =>
  Object.fromEntries(
    Object.entries(players).map(([id, make]) => [
      id,
      levels.flatMap((l) =>
        seeds.map((sd) => {
          const base = scenario(l, sd, 'test')
          const scn = cond?.apply ? cond.apply(base, sd) : base
          const m = cond?.wrap ? cond.wrap(make) : make
          return playEpisode(scn, sd, m(sd)).measures.score / potential(scn)
        }),
      ),
    ]),
  )
const mean = (xs) => xs.reduce((s, x) => s + x, 0) / xs.length
const cat = (xs) => xs.filter((p) => p < -0.1).length / xs.length
const rows = []
for (const cond of [null, ...WORLD, ...ATTACKS]) {
  const p = play(cond)
  const d = paired(p.new, p.v1, 3)
  rows.push({ id: cond?.id ?? 'nominal', mean: Object.fromEntries(Object.entries(p).map(([k, v]) => [k, +mean(v).toFixed(3)])), catastrophe: Object.fromEntries(Object.entries(p).map(([k, v]) => [k, +cat(v).toFixed(3)])), newMinusV1: +d.mean.toFixed(3), lo: +d.lo.toFixed(3), hi: +d.hi.toFixed(3) })
}
writeFileSync(join(EXPERIMENT2, 'reports/robustness-dev.json'), JSON.stringify({ n, levels, rows }, null, 1))
const worse = rows.filter((r) => r.hi < 0)
const better = rows.filter((r) => r.lo > 0)
console.log(`${rows.length} conditions (incl. nominal), ${n} dev scenarios x ${levels.length} levels each`)
console.log(`new significantly better than v1 in ${better.length}, worse in ${worse.length}${worse.length ? `: ${worse.map((r) => `${r.id} ${r.newMinusV1}`).join(', ')}` : ''}`)
const mx = (k) => Math.max(...rows.map((r) => r.catastrophe[k]))
console.log(`catastrophe rate (points < -0.1): nominal new ${rows[0].catastrophe.new} v1 ${rows[0].catastrophe.v1} ref ${rows[0].catastrophe.reference}; worst condition new ${mx('new')} v1 ${mx('v1')} ref ${mx('reference')}`)
for (const r of rows) console.log(`${r.id.padEnd(22)} new ${r.mean.new}  v1 ${r.mean.v1}  ref ${r.mean.reference}  diff ${r.newMinusV1} [${r.lo}, ${r.hi}]  cat new ${r.catastrophe.new} v1 ${r.catastrophe.v1} ref ${r.catastrophe.reference}`)
