// The confirmatory evaluation of experiment v3, run ONCE on the final seeds, after the gates and the champion are frozen and the pre-registration is committed. It plays the v3 champion,
// the v2 champion, the v1 champion and the hand-written reference on the same scenarios, judges the pre-registered gates, and locks itself.
//   bun run buildScripts/blind3/evaluate.mjs [--set dev|final]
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
import { args, openGzLog, openLog, ROOT, revision, sha256, weightsHash } from '../blind/lib.mjs'
import { independence } from '../blind/suites.mjs'
import { EXPERIMENT3, LEDGER3, V2_DIR } from './design.mjs'

const a = args()
const dir = a.dir ?? EXPERIMENT3
const set = a.set ?? 'dev'
if (!['dev', 'final'].includes(set)) throw new Error('--set is dev or final')
const lock = join(dir, 'logs/final/LOCK.json')
const read = (f) => JSON.parse(readFileSync(f, 'utf8'))
const gates = read(join(dir, 'gates.json'))
let pre = null
if (set === 'final') {
  if (existsSync(lock)) throw new Error('the final evaluation has already run (LOCK.json): it is not repeated')
  pre = read(join(dir, 'reports/preregistration.json'))
  const problems = []
  if (pre.gatesHash !== sha256(readFileSync(join(dir, 'gates.json'), 'utf8'))) problems.push('gates.json changed after pre-registration')
  if (pre.championHash !== read(join(dir, 'checkpoints/selected.json')).champion.weightsHash) problems.push('the champion changed after pre-registration')
  if (pre.referenceHash !== sha256(readFileSync(join(V2_DIR, 'checkpoints/reference.json'), 'utf8'))) problems.push('the reference changed after pre-registration')
  const git = (...x) => Bun.spawnSync(['git', '-C', ROOT, ...x]).stdout.toString().trim()
  if (git('status', '--porcelain', '--', 'src', 'buildScripts', 'research/blind-controller-v3/gates.json', 'research/blind-controller-v3/reports/preregistration.json', 'research/blind-controller-v3/checkpoints')) problems.push('the code, gates, checkpoints or pre-registration are not committed')
  if (problems.length) throw new Error(`refusing to run the final evaluation: ${problems.join('; ')}`)
}
const sel = read(join(dir, 'checkpoints/selected.json'))
const ref = read(join(V2_DIR, 'checkpoints/reference.json'))
const champ = read(join(dir, sel.champion.file))
const v2sel = read(join(V2_DIR, 'checkpoints/selected.json'))
const v2 = read(join(V2_DIR, v2sel.champion.file))
const v1 = read(join(ROOT, 'research/blind-controller/checkpoints/S-core-evolution-s207.json'))
const mkNet = (c) => {
  const w = Float64Array.from(c.weights)
  return () => netPolicy(w, c.shape)
}
const hand = Object.fromEntries(COMPETITORS(ref.tuned).map((c) => [c.id, c.make]))
const players = { new: mkNet(champ), 'v2-champion': mkNet(v2), 'v1-champion': mkNet(v1), reference: hand[ref.id], random: hand.random }
const n = set === 'final' ? LEDGER3.final.n : 100
const seeds = seedsOf('test', n, set === 'final' ? LEDGER3.final.base : LEDGER3.dev.base)
const LEVELS = gates.levels.all
mkdirSync(join(dir, `logs/${set}`), { recursive: true })
mkdirSync(join(dir, 'reports'), { recursive: true })
const runlog = openLog(join(dir, `logs/${set}/run.jsonl`), { type: 'run', set, n, champion: sel.champion.id, championHash: sel.champion.weightsHash, check: weightsHash(champ.weights), revision: revision(), gatesHash: sha256(readFileSync(join(dir, 'gates.json'), 'utf8')) })
const eplog = openGzLog(join(dir, `logs/${set}/episodes.jsonl.gz`))
const points = {}
for (const level of LEVELS) {
  points[level] = {}
  for (const [id, make] of Object.entries(players))
    points[level][id] = seeds.map((sd) => {
      const scn = scenario(level, sd, 'test')
      const r = playEpisode(scn, sd, make(sd))
      const p = r.measures.score / potential(scn)
      eplog.write({ c: id, l: level, s: sd, points: +p.toFixed(4) })
      return p
    })
}
eplog.close()
const pool = (id, levels) => levels.flatMap((l) => points[l][id])
const diff = (x, y, levels) => paired(pool(x, levels), pool(y, levels), 7)
const perLevel = (x, y, levels) => Object.fromEntries(levels.map((l) => [l, paired(points[l][x], points[l][y], 7)]))

// the contract on the champion, every step of a sample of its episodes
let violations = 0
let checkedSteps = 0
for (const level of LEVELS)
  for (const sd of seeds.slice(0, gates.H5_engineering_contract.episodesPerLevel)) {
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
// latency: the median time of one decision of the champion (a forward pass and the legal decode), over real observations
const lat = []
{
  const st = createEpisode(scenario(8, seeds[0], 'test'), seeds[0])
  const policy = players.new(seeds[0])
  let first = true
  for (let i = 0; i < 400 && !st.done; i++) {
    const obs = encode(observe(st), SENSE_ALL)
    const legal = legalActions(st)
    const t0 = performance.now()
    const order = policy(obs, legal, first)
    lat.push((performance.now() - t0) * 1000)
    first = false
    checkedStep(st, order)
  }
}
lat.sort((x, y) => x - y)
const micro = new URL('../../src/client/runtime/micro/blind/', import.meta.url).pathname
const here = new URL('.', import.meta.url).pathname
const indep = independence([...['protocol', 'machines', 'world', 'levels', 'controller', 'contract', 'run', 'faults', 'stats', 'variants'].map((f) => `${micro}${f}.js`), `${here}../blind/learn.js`, `${here}train-run.mjs`, `${here}train-all.mjs`, `${here}design.mjs`, `${here}lib.mjs`])
const packBytes = JSON.stringify({ weights: champ.weights.map((w) => +w.toFixed(6)) }).length
const g = gates
const early = perLevel('new', 'v1-champion', g.levels.early)
const verdict = {
  H1_size_bounded: { pass: champ.sizes.trainable <= g.H1_size_bounded.maxTrainable && packBytes <= g.H1_size_bounded.maxPackBytes && champ.variant !== 'R-oracle', trainable: champ.sizes.trainable, packBytesApprox: packBytes, variant: champ.variant },
  H2_stronger_than_v2_champion: (() => {
    const perLvl = Object.values(perLevel('new', 'v2-champion', g.levels.all))
    const mean = perLvl.reduce((s, d) => s + d.mean, 0) / perLvl.length
    const d = diff('new', 'v2-champion', g.levels.all) // pooled over all scenarios: equal weight per level, since every level has the same number of scenarios
    return { mean, lo: d.lo, hi: d.hi, dz: d.dz, pass: mean >= g.H2_stronger_than_v2_champion.minMeanDifference && d.lo > g.H2_stronger_than_v2_champion.lowerBoundAbove }
  })(),
  H3_repairs_the_early_levels: { perLevel: Object.fromEntries(Object.entries(early).map(([l, d]) => [l, { mean: d.mean, lo: d.lo, hi: d.hi }])), pass: Object.values(early).every((d) => d.mean >= g.H3_repairs_the_early_levels.eachLevelMeanDifferenceAtLeast) },
  H4_beats_the_reference: (() => {
    const d = diff('new', 'reference', g.H4_beats_the_reference.levels)
    return { mean: d.mean, lo: d.lo, hi: d.hi, pass: d.lo > g.H4_beats_the_reference.lowerBoundAbove }
  })(),
  H5_engineering_contract: { violations, checkedSteps, pass: violations <= g.H5_engineering_contract.maxViolations },
  H6_independence: { findings: indep.findings, filesScanned: indep.filesScanned, pass: indep.findings.length <= g.H6_independence.maxFindings },
  H7_reproducible: { pass: existsSync(join(dir, 'reports/reproduce.json')) ? read(join(dir, 'reports/reproduce.json')).identical === true : null, note: 'null means reproduce.mjs has not been run yet' },
  H8_latency: { medianMicroseconds: lat[Math.floor(lat.length / 2)], p99Microseconds: lat[Math.floor(lat.length * 0.99)], pass: lat[Math.floor(lat.length / 2)] <= g.H8_latency.maxMedianMicrosecondsPerDecision },
}
const byLevel = Object.fromEntries(LEVELS.map((l) => [l, Object.fromEntries(Object.keys(players).map((id) => [id, +stats(points[l][id]).mean.toFixed(4)]))]))
const cmp = { newVsV2: perLevel('new', 'v2-champion', LEVELS), newVsV1: perLevel('new', 'v1-champion', LEVELS), v2VsV1: perLevel('v2-champion', 'v1-champion', LEVELS) }
writeFileSync(join(dir, `reports/${set}-verdict.json`), JSON.stringify({ set, n, champion: sel.champion, verdict, cmp, byLevel, revision: revision() }, null, 1))
runlog.write({ type: 'verdict', set, verdict: Object.fromEntries(Object.entries(verdict).map(([k, v]) => [k, v.pass])) })
if (set === 'final') writeFileSync(lock, JSON.stringify({ at: new Date().toISOString(), champion: sel.champion.id, hash: sel.champion.weightsHash, preregistration: pre.at }))
const f = (x) => (x >= 0 ? '+' : '') + x.toFixed(3)
console.log(`\n${set} evaluation, ${n} scenarios per level, champion ${sel.champion.id} (${champ.sizes.trainable} weights)`)
console.log(`level${Object.keys(players).map((p) => p.padStart(13)).join('')}`)
for (const l of LEVELS) console.log(String(l).padEnd(5) + Object.keys(players).map((p) => byLevel[l][p].toFixed(3).padStart(13)).join(''))
for (const [k, v] of Object.entries(verdict)) console.log(`${v.pass === null ? 'N/A ' : v.pass ? 'PASS' : 'FAIL'}  ${k}${v.mean !== undefined ? `  mean ${f(v.mean)} [${f(v.lo)}, ${f(v.hi)}]` : ''}${v.medianMicroseconds !== undefined ? `  ${v.medianMicroseconds.toFixed(1)} us` : ''}`)
