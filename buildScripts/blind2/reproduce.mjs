// Reproduction: retrain the champion from its logged configuration into a scratch folder and compare its weights, bit for bit (after the 6-decimal rounding every checkpoint uses).
//   bun run buildScripts/blind2/reproduce.mjs
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { args, weightsHash } from '../blind/lib.mjs'
import { EXPERIMENT2 } from './design.mjs'

const a = args()
const dir = a.dir ?? EXPERIMENT2
const sel = JSON.parse(readFileSync(join(dir, 'checkpoints/selected.json'), 'utf8'))
const c = sel.champion
const ck = JSON.parse(readFileSync(join(dir, c.file), 'utf8'))
const scratch = `/tmp/zod-blind2-reproduce-${c.id}`
mkdirSync(join(scratch, 'checkpoints'), { recursive: true })
const t0 = Date.now()
const run = Bun.spawnSync(
  ['bun', 'run', new URL('train-run.mjs', import.meta.url).pathname, '--variant', ck.variant, '--seed', String(ck.seed), '--scale', String(ck.config.scale), '--dir', scratch],
  { stdout: 'pipe', stderr: 'pipe' },
)
const again = JSON.parse(readFileSync(join(scratch, c.file), 'utf8'))
const out = {
  champion: c.id,
  command: `bun run buildScripts/blind2/train-run.mjs --variant ${ck.variant} --seed ${ck.seed} --scale ${ck.config.scale}`,
  originalHash: c.weightsHash,
  retrainedHash: weightsHash(again.weights),
  identical: weightsHash(again.weights) === c.weightsHash,
  exitCode: run.exitCode,
  seconds: Math.round((Date.now() - t0) / 1000),
  sourceHashThen: ck.revision.sourceHash,
}
writeFileSync(join(dir, 'reports/reproduce.json'), JSON.stringify(out, null, 1))
console.log(out)
