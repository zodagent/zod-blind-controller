// One v2 training run: one sense variant, one seed, evolution from random weights (no teacher). Logs every generation and records the candidate, good or not.
//   bun run buildScripts/blind3/train-run.mjs --variant S-core --seed 7 [--scale 1] [--dir research/blind-controller-v3]
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { shapeFor, sizeOf } from '../../src/client/runtime/micro/blind/controller.js'
import { ACT_VERSION, SENSE_VERSION } from '../../src/client/runtime/micro/blind/protocol.js'
import { evolve } from '../blind/learn.js'
import { args, openLog, revision, rounded, sha256, weightsHash } from '../blind/lib.mjs'
import { curriculum2, EXPERIMENT3, G0, POP, VARIANTS3 } from './design.mjs'
import { validate3 } from './lib.mjs'

const a = args()
const { variant } = a
const seed = Number(a.seed)
const dir = a.dir ?? EXPERIMENT3
const scale = Number(a.scale ?? 1)
const spec = VARIANTS3[variant]
if (!spec || !Number.isInteger(seed)) throw new Error('need --variant and --seed')
const shape = shapeFor(spec.sense, { stateless: spec.stateless, budget: spec.budget })
const id = `${variant}-v3-s${seed}`
const G = Math.max(2, Math.round(G0 * scale))
const t0 = performance.now()
mkdirSync(join(dir, 'checkpoints'), { recursive: true })
const config = { variant, method: 'evolution', seed, gens: G, pop: POP.pop, episodes: POP.episodes, scale, ...spec }
const log = openLog(join(dir, 'logs/train', `${id}.jsonl`), {
  type: 'run',
  id,
  ...config,
  shape,
  sizes: sizeOf(shape),
  protocol: { sense: SENSE_VERSION, act: ACT_VERSION },
  revision: revision(),
})
const w = rounded(
  evolve({
    shape,
    seed: seed + 31,
    stages: curriculum2(G),
    ...POP,
    onGeneration: (stage, g, best, mean) =>
      log.write({ type: 'gen', stage, g, best: +best.toFixed(4), mean: +mean.toFixed(4) }),
  }),
)
const validation = validate3(w, shape)
const rec = { id, variant, method: 'evolution', seed, shape, sizes: sizeOf(shape), config, weightsHash: weightsHash(w), validation }
writeFileSync(join(dir, `checkpoints/${id}.json`), JSON.stringify({ ...rec, revision: revision(), weights: Array.from(w) }))
const seconds = +((performance.now() - t0) / 1000).toFixed(1)
log.write({ type: 'candidate', ...rec, file: `checkpoints/${id}.json`, seconds })
log.write({ type: 'done', id, seconds, configHash: sha256(config).slice(0, 12) })
console.log(`${id}: validation ${validation.score} (${rec.weightsHash}) ${seconds}s`)
