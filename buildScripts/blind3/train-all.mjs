// The whole v2 training matrix, in parallel, from a FROZEN COPY of the source. Failed runs are logged and kept.
//   bun run buildScripts/blind3/train-all.mjs [--jobs 14] [--scale 1] [--only S-core] [--resume]
import { spawn } from 'node:child_process'
import { cpSync, existsSync, mkdirSync, openSync, readdirSync, renameSync, rmSync } from 'node:fs'
import os from 'node:os'
import { join } from 'node:path'
import { args, openLog, ROOT, revision } from '../blind/lib.mjs'
import { COST3, EXPERIMENT3, RUNS3, VARIANTS3 } from './design.mjs'

const a = args()
const dir = a.dir ?? EXPERIMENT3
const scale = Number(a.scale ?? 1)
const jobsAtOnce = Number(a.jobs ?? Math.max(1, os.cpus().length - 2))
const rev = revision(ROOT)
const frozen = `/tmp/zod-blind3-frozen-${rev.sourceHash}`
rmSync(frozen, { recursive: true, force: true })
cpSync(join(ROOT, 'src/client/runtime/micro'), join(frozen, 'src/client/runtime/micro'), { recursive: true })
for (const d of ['blind', 'blind2', 'blind3']) cpSync(join(ROOT, 'buildScripts', d), join(frozen, 'buildScripts', d), { recursive: true })
mkdirSync(join(dir, 'logs/train'), { recursive: true })
const log = openLog(join(dir, 'logs/train-all.jsonl'), { type: 'start', frozen, jobsAtOnce, scale, revision: rev })
const jobs = []
for (const [variant, seeds] of RUNS3) {
  if (a.only && a.only !== variant) continue
  for (const seed of seeds)
    jobs.push({ id: `${variant}-v3-s${seed}`, cost: COST3[VARIANTS3[variant].size], args: ['--variant', variant, '--seed', String(seed), '--scale', String(scale)] })
}
jobs.sort((x, y) => y.cost - x.cost) // the dear runs first
if (a.resume)
  for (let i = jobs.length - 1; i >= 0; i--) {
    const id = jobs[i].id
    if (existsSync(join(dir, 'checkpoints', `${id}.json`))) {
      log.write({ type: 'job-skipped', id, why: 'checkpoint exists' })
      jobs.splice(i, 1)
      continue
    }
    const partial = join(dir, 'logs/train', `${id}.jsonl`)
    if (existsSync(partial)) {
      const n = readdirSync(join(dir, 'logs/train')).filter((f) => f.startsWith(`${id}.interrupted-`)).length + 1
      renameSync(partial, join(dir, 'logs/train', `${id}.interrupted-${n}.jsonl`)) // an interrupted attempt is a result too
      log.write({ type: 'job-interrupted', id, kept: `${id}.interrupted-${n}.jsonl` })
    }
  }
const running = new Map()
let finished = 0
const launch = (job) => {
  const out = openSync(join(dir, 'logs/train', `${job.id}.stdout.txt`), 'w')
  const t0 = Date.now()
  const child = spawn('bun', ['run', join(frozen, 'buildScripts/blind3/train-run.mjs'), ...job.args, '--dir', dir], {
    stdio: ['ignore', out, out],
    env: { ...process.env, ZOD_REVISION: JSON.stringify(rev) },
  })
  log.write({ type: 'job-start', id: job.id, args: job.args })
  running.set(
    job.id,
    new Promise((done) =>
      child.on('exit', (code) => {
        finished++
        log.write({ type: 'job-end', id: job.id, code, seconds: Math.round((Date.now() - t0) / 1000) })
        running.delete(job.id)
        done()
      }),
    ),
  )
}
while (jobs.length || running.size) {
  while (running.size < jobsAtOnce && jobs.length) launch(jobs.shift())
  if (running.size) await Promise.race(running.values())
}
log.write({ type: 'all-done', finished })
console.log(`all ${finished} jobs finished`)
