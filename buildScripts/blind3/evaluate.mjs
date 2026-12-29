// The confirmatory evaluation of experiment v2, run ONCE on the final seeds, after the gates and the champion are frozen and the pre-registration is committed. It plays the new
// champion, the v1 champion and the hand-written reference on the same scenarios, writes every episode, judges the pre-registered gates, and locks itself.
//   bun run buildScripts/blind3/evaluate.mjs [--set dev|final] [--dir research/blind-controller-v3]
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { checkedStep, ContractViolation } from '../../src/client/runtime/micro/blind/contract.js'
import { netPolicy } from '../../src/client/runtime/micro/blind/controller.js'
import { scenario, seedsOf } from '../../src/client/runtime/micro/blind/levels.js'
import { COMPETITORS } from '../../src/client/runtime/micro/blind/policies.js'
import { encode } from '../../src/client/runtime/micro/blind/protocol.js'
import { playEpisode, potential, SENSE_ALL } from '../../src/client/runtime/micro/blind/run.js'
import { paired, stats } from '../../src/client/runtime/micro/blind/stats.js'
import { createEpisode, legalActions, observe } from '../../src/client/runtime/micro/blind/world.js'
import { args, ROOT, openGzLog, openLog, revision, sha256, weightsHash } from '../blind/lib.mjs'
import { independence } from '../blind/suites.mjs'
import { EXPERIMENT3, LEDGER3 } from './design.mjs'

const a = args()
const dir = a.dir ?? EXPERIMENT3
const set = a.set ?? 'dev'
if (!['dev', 'final'].includes(set)) throw new Error('--set is dev or final')
const lock = join(dir, 'logs/final/LOCK.json')
const read = (f) => JSON.parse(readFileSync(join(dir, f), 'utf8'))
const gates = read('gates.json')
let pre = null
if (set === 'final') {
  if (existsSync(lock)) throw new Error('the final evaluation has already run (LOCK.json): it is not repeated')
  pre = read('reports/preregistration.json')
  const sel0 = read('checkpoints/selected.json')
  const problems = []
  if (pre.gatesHash !== sha256(readFileSync(join(dir, 'gates.json'), 'utf8'))) problems.push('gates.json changed after pre-registration')
  if (pre.championHash !== sel0.champion.weightsHash) problems.push('the champion changed after pre-registration')
  if (pre.referenceHash !== sha256(readFileSync(join(dir, 'checkpoints/reference.json'), 'utf8'))) problems.push('the reference changed after pre-registration')
  const git = (...x) => Bun.spawnSync(['git', '-C', ROOT, ...x]).stdout.toString().trim()
  if (git('status', '--porcelain', '--', 'src', 'buildScripts', 'research/blind-controller-v3/gates.json', 'research/blind-controller-v3/reports/preregistration.json', 'research/blind-controller-v3/checkpoints')) problems.push('the code, gates, checkpoints or pre-registration are not committed')
  if (problems.length) throw new Error(`refusing to run the final evaluation: ${problems.join('; ')}`)
}
const sel = read('checkpoints/selected.json')
const ref = read('checkpoints/reference.json')
const ck = (f) => JSON.parse(readFileSync(f, 'utf8'))
const champ = ck(join(dir, sel.champion.file))
const v1 = ck(join(ROOT, 'research/blind-controller/checkpoints/S-core-evolution-s207.json'))
const mkNet = (c) => {
  const w = Float64Array.from(c.weights)
  return () => netPolicy(w, c.shape)
}
const hand = Object.fromEntries(COMPETITORS(ref.tuned).map((c) => [c.id, c.make]))
const players = { new: mkNet(champ), 'v1-champion': mkNet(v1), reference: hand[ref.id], random: hand.random, efficient: hand.efficient }
const n = set === 'final' ? LEDGER3.final.n : 100
const base = set === 'final' ? LEDGER3.final.base : LEDGER3.dev.base
const seeds = seedsOf('test', n, base)
const LEVELS = [3, 4, 5, 6, 7, 8, 9, 10, 11, 12]
mkdirSync(join(dir, `logs/${set}`), { recursive: true })
mkdirSync(join(dir, 'reports'), { recursive: true })
const runlog = openLog(join(dir, `logs/${set}/run.jsonl`), { type: 'run', set, n, base, champion: sel.champion.id, championHash: sel.champion.weightsHash, weightsHashCheck: weightsHash(champ.weights), reference: ref.id, revision: revision(), gatesHash: sha256(readFileSync(join(dir, 'gates.json'), 'utf8')) })
const eplog = openGzLog(join(dir, `logs/${set}/episodes.jsonl.gz`))

const points = {} // level -> player -> [points per seed]
for (const level of LEVELS) {
  points[level] = {}
  for (const [id, make] of Object.entries(players)) {
    points[level][id] = seeds.map((sd) => {
      const scn = scenario(level, sd, 'test')
      const r = playEpisode(scn, sd, make(sd))
      const p = r.measures.score / potential(scn)
      eplog.write({ c: id, l: level, s: sd, points: +p.toFixed(4), completed: +r.measures.completed.toFixed(4), bounced: +r.measures.bounced.toFixed(4), timeout: +r.measures.timeout.toFixed(4), stopped: +r.measures.stopped.toFixed(4), tokens: +r.measures.tokens.toFixed(3) })
      return p
    })
  }
}
eplog.close()
const pool = (id, levels) => levels.flatMap((l) => points[l][id])
const diff = (x, y, levels) => paired(pool(x, levels), pool(y, levels), 7)
const rate = (id, levels, below) => pool(id, levels).filter((p) => p < below).length / pool(id, levels).length

// the contract on the new champion: every step of a sample of its evaluation episodes
let violations = 0
let checkedSteps = 0
for (const level of LEVELS)
  for (const sd of seeds.slice(0, gates.G7_engineering_contract.episodesPerLevel)) {
    const st = createEpisode(scenario(level, sd, 'test'), sd)
    const policy = players.new(sd)
    let first = true
    try {
      while (!st.done) {
        const order = policy(encode(observe(st), SENSE_ALL), legalActions(st), first)
        first = false
        checkedStep(st, order, { seed: sd, level })
        checkedSteps++
      }
    } catch (e) {
      if (!(e instanceof ContractViolation)) throw e
      violations++
    }
  }
const micro = new URL('../../src/client/runtime/micro/blind/', import.meta.url).pathname
const here = new URL('.', import.meta.url).pathname
const indep = independence([...['protocol', 'machines', 'world', 'levels', 'controller', 'contract', 'run', 'faults', 'stats', 'variants'].map((f) => `${micro}${f}.js`), `${here}../blind/learn.js`, `${here}train-run.mjs`, `${here}train-all.mjs`, `${here}design.mjs`, `${here}lib.mjs`])

const g = gates
const cmp = {
  newVsV1: Object.fromEntries(Object.entries(g.levels).map(([k, ls]) => [k, diff('new', 'v1-champion', ls)])),
  newVsReference: Object.fromEntries(Object.entries(g.levels).map(([k, ls]) => [k, diff('new', 'reference', ls)])),
  v1VsReference: Object.fromEntries(Object.entries(g.levels).map(([k, ls]) => [k, diff('v1-champion', 'reference', ls)])),
}
const cat = g.G6_tails.catastropheBelowPoints
const verdict = {
  G1_same_size: { pass: champ.sizes.trainable <= g.G1_same_size.maxTrainable && champ.variant !== 'R-oracle', trainable: champ.sizes.trainable, variant: champ.variant },
  G2_stronger_where_inference_pays: { ...cmp.newVsV1.new, pass: cmp.newVsV1.new.mean >= g.G2_stronger_where_inference_pays.minMeanDifference && cmp.newVsV1.new.lo > g.G2_stronger_where_inference_pays.lowerBoundAbove },
  G3_no_regression_on_v1_levels: { ...cmp.newVsV1.v1, pass: cmp.newVsV1.v1.lo >= g.G3_no_regression_on_v1_levels.lowerBoundAtLeast },
  G4_no_regression_unseen: { ...cmp.newVsV1.unseen, pass: cmp.newVsV1.unseen.lo >= g.G4_no_regression_unseen.lowerBoundAtLeast },
  G5_beats_the_hand_written_reference: { ...cmp.newVsReference.new, pass: cmp.newVsReference.new.lo > g.G5_beats_the_hand_written_reference.lowerBoundAbove },
  G6_tails: { newRate: rate('new', g.levels.new, cat), v1Rate: rate('v1-champion', g.levels.new, cat), referenceRate: rate('reference', g.levels.new, cat), pass: rate('new', g.levels.new, cat) <= rate('v1-champion', g.levels.new, cat) + g.G6_tails.maxExtraRateVsV1Champion },
  G7_engineering_contract: { violations, checkedSteps, pass: violations <= g.G7_engineering_contract.maxViolations },
  G8_independence: { findings: indep.findings, filesScanned: indep.filesScanned, pass: indep.findings.length <= g.G8_independence.maxFindings },
  G9_reproducible: { pass: existsSync(join(dir, 'reports/reproduce.json')) ? read('reports/reproduce.json').identical === true : null, note: 'needs reports/reproduce.json from reproduce.mjs; null means not run' },
}
const byLevel = Object.fromEntries(LEVELS.map((l) => [l, Object.fromEntries(Object.keys(players).map((id) => [id, +stats(points[l][id]).mean.toFixed(4)]))]))
const report = { set, n, base, champion: sel.champion, reference: ref.id, verdict, cmp, byLevel, revision: revision() }
writeFileSync(join(dir, `reports/${set}-verdict.json`), JSON.stringify(report, null, 1))
runlog.write({ type: 'verdict', set, verdict: Object.fromEntries(Object.entries(verdict).map(([k, v]) => [k, v.pass])) })
if (set === 'final') writeFileSync(lock, JSON.stringify({ at: new Date().toISOString(), champion: sel.champion.id, hash: sel.champion.weightsHash, preregistration: pre.at }))
const f = (x) => (x >= 0 ? '+' : '') + x.toFixed(3)
console.log(`\n${set} evaluation, ${n} scenarios per level, champion ${sel.champion.id}`)
console.log('level  ' + Object.keys(players).map((p) => p.padStart(12)).join(''))
for (const l of LEVELS) console.log(String(l).padEnd(7) + Object.keys(players).map((p) => byLevel[l][p].toFixed(3).padStart(12)).join(''))
for (const [k, v] of Object.entries(verdict)) console.log(`${v.pass === null ? 'N/A ' : v.pass ? 'PASS' : 'FAIL'}  ${k}${v.mean !== undefined ? `  mean ${f(v.mean)} [${f(v.lo)}, ${f(v.hi)}]` : ''}`)
