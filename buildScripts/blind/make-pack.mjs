// Builds the MODEL PACK of the frozen champion: the one data file a runtime downloads (spec: MODEL_PACK.md), and the manifest that lists the packs. Deterministic: the same
// champion gives the same bytes (no clock in the pack). The pack is validated and self-tested by the same functions a runtime uses before it is written.
//   bun run buildScripts/blind/make-pack.mjs [--version 1.0.0] [--out model]
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { netPolicy } from '../../src/client/runtime/micro/blind/controller.js'
import { scenario, seedsOf } from '../../src/client/runtime/micro/blind/levels.js'
import {
  canonicalWeights,
  PACK_FORMAT,
  protocolHash,
  selfTest,
  validatePack,
  weightsSha256,
} from '../../src/client/runtime/micro/blind/pack.js'
import { OPS } from '../../src/client/runtime/micro/blind/protocol.js'
import { playEpisode } from '../../src/client/runtime/micro/blind/run.js'
import { args, EXPERIMENT, ROOT, sha256 } from './lib.mjs'
import { forwardRnn } from '../../src/client/runtime/micro/net.js'

const a = args()
const version = a.version ?? '1.0.0'
const outDir = join(ROOT, a.out ?? 'model')
const sel = JSON.parse(readFileSync(join(EXPERIMENT, 'checkpoints/selected.json'), 'utf8'))
const ck = JSON.parse(readFileSync(join(EXPERIMENT, sel.champion.file), 'utf8'))
const gates = JSON.parse(readFileSync(join(EXPERIMENT, 'reports/final-gates.json'), 'utf8'))
const pre = JSON.parse(readFileSync(join(EXPERIMENT, 'reports/preregistration.json'), 'utf8'))
if (ck.weightsHash !== pre.championHash) throw new Error('the champion is not the one that was pre-registered')

const weights = Float64Array.from(ck.weights)
const shape = { inputs: ck.shape.inputs, hidden: ck.shape.hidden, outputs: ck.shape.outputs, stateless: ck.shape.stateless }

/** Conformance vectors: real decision points of the champion on development seeds (levels 3-10), with the exact scores and order each must give. */
function vectors() {
  const picks = []
  const policy = netPolicy(weights, ck.shape)
  for (const level of [3, 4, 5, 6, 7, 8, 9, 10]) {
    const seed = seedsOf('test', 8, 40000)[level - 3] // a test-split seed of the development range
    const seen = []
    const tap = (obs, legal, first) => {
      const order = policy(obs, legal, first)
      const x = obs.subarray(0, shape.inputs)
      const h = new Float64Array(shape.hidden)
      const out = new Float64Array(shape.outputs)
      forwardRnn(shape, weights, x, h, out)
      seen.push({
        level,
        observation: Array.from(x),
        legal: { ops: legal.ops.map(Boolean), targets: legal.targets.map((t) => t.map(Boolean)), agents: legal.agents.map(Boolean) },
        logits: Array.from(out),
        order,
      })
      return order
    }
    playEpisode(scenario(level, seed, 'test'), seed, tap)
    for (const k of [0.15, 0.5, 0.85]) picks.push(seen[Math.floor(seen.length * k)])
  }
  return picks.map(({ level: _level, ...v }) => v)
}

const pack = {
  format: PACK_FORMAT,
  name: 'blind-controller',
  version,
  description:
    'A 931-weight network that proposes the next order (which tool, model or agent to use on which objective, or to wait, check, compact or finish) for a harness, from its own state and the measured consequences of its orders only. Trained from random weights by evolution in a simulator, with no teacher.',
  status: {
    mode: 'shadow-only',
    promoted: false,
    gates: Object.fromEntries(
      Object.entries(gates.gates).map(([g, ok]) => [g, ok ? 'pass' : ['G9', 'G10'].includes(g) ? 'not-demonstrated' : 'fail']),
    ),
    note: 'Shadow only: a runtime may run it beside the real harness and record what it would have ordered, and must not let it act. It matches the best hand-tuned controller in a simulator and does not beat it; gates G6 (catastrophe rate), G7 (superiority) and G8 (production equivalence) failed and G9, G10 (the real harness) were never demonstrated. See research/blind-controller/EXPERIMENT_NOTES.md.',
  },
  protocol: { sense: ck.shape.sense, hash: await protocolHash(ck.shape.sense) },
  network: {
    shape,
    trainable: ck.sizes.trainable,
    layout:
      'weights, in order, for each hidden unit: its input weights, its recurrent weights, its bias; then for each output: its hidden weights and its bias. hidden = clip(sum + bias) where clip is min(1, max(-1, x)); outputs are raw scores. A stateless network starts every call with a hidden state of zero, so its recurrent weights are never used.',
    weights: Array.from(weights),
  },
  integrity: { sha256: await weightsSha256(weights), of: 'canonicalWeights: each weight as toFixed(6), "-0.000000" as "0.000000", joined by commas' },
  provenance: {
    variant: ck.variant,
    method: ck.method,
    seed: ck.seed,
    labWeightsHash: ck.weightsHash,
    preregisteredGatesHash: pre.gatesHash,
    validation: ck.validation,
    trainingRevision: ck.revision,
    training: { generations: 450, population: 64, scenariosPerGeneration: 24, episodes: 691200, teacher: 'none', startedFrom: 'random weights' },
    repository: 'github.com/zodagent/zod-blind-controller',
  },
  conformance: vectors(),
}
if (canonicalWeights(weights).length < 1) throw new Error('empty weights')
const bad = [...(await validatePack(pack)), ...selfTest(pack)]
if (bad.length) throw new Error(`the pack does not pass its own checks: ${bad.join('; ')}`)

// one line per list of numbers, so a diff and a person can read it
const text = `${JSON.stringify(pack, null, 1).replace(/\[[^[\]{}]*\]/g, (m) => m.replace(/\s*\n\s*/g, ' ').replace(/\[ /g, '[').replace(/ \]/g, ']'))}\n`
const file = `packs/${pack.name}-${version}.pack.json`
mkdirSync(join(outDir, 'packs'), { recursive: true })
writeFileSync(join(outDir, file), text)

const manifestFile = join(outDir, 'manifest.json')
let manifest = { format: 'zod-model-manifest/1', name: pack.name, latest: version, packs: {} }
try {
  manifest = { ...JSON.parse(readFileSync(manifestFile, 'utf8')), latest: version }
} catch {}
manifest.packs[version] = {
  file,
  sha256: sha256(text),
  bytes: Buffer.byteLength(text),
  mode: pack.status.mode,
  protocolHash: pack.protocol.hash,
  weightsSha256: pack.integrity.sha256,
  weights: ck.sizes.trainable,
  ops: OPS.length,
}
writeFileSync(manifestFile, `${JSON.stringify(manifest, null, 2)}\n`)
console.log(`${file}: ${Buffer.byteLength(text)} bytes, ${pack.conformance.length} conformance vectors, sha256 ${manifest.packs[version].sha256.slice(0, 16)}`)
console.log(`status: ${JSON.stringify(pack.status.gates)}`)
