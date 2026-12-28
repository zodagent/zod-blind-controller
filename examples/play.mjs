// Watch the model play. Loads the shipped pack (the same file a runtime downloads), checks it the way a runtime does, and plays one simulated episode, printing every order.
//   bun run examples/play.mjs [--level 5] [--seed 44]      (seed must be 2 mod 3: the test split)
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { scenario } from '../src/client/runtime/micro/blind/levels.js'
import { packPolicy, selfTest, validatePack } from '../src/client/runtime/micro/blind/pack.js'
import { OPS } from '../src/client/runtime/micro/blind/protocol.js'
import { playEpisode, potential } from '../src/client/runtime/micro/blind/run.js'

const arg = (name, fallback) => {
  const i = process.argv.indexOf(`--${name}`)
  return i > 0 ? Number(process.argv[i + 1]) : fallback
}
const level = arg('level', 5)
const seed = arg('seed', 44)
const manifest = JSON.parse(readFileSync(new URL('../model/manifest.json', import.meta.url), 'utf8'))
const pack = JSON.parse(readFileSync(new URL(`../model/${manifest.packs[manifest.latest].file}`, import.meta.url), 'utf8'))
const problems = [...(await validatePack(pack)), ...selfTest(pack)]
if (problems.length) throw new Error(`refusing a pack that fails its checks: ${problems.join('; ')}`)
console.log(`${pack.name} ${pack.version}: ${pack.network.trainable} trainable weights, ${pack.status.mode}, ${pack.conformance.length} conformance vectors pass\n`)

const scn = scenario(level, seed, 'test')
const trace = []
const { measures } = playEpisode(scn, seed, packPolicy(pack), { trace })
const counts = {}
for (const t of trace) {
  const name = OPS[t.order?.op ?? 0].name
  counts[name] = (counts[name] ?? 0) + 1
  if (name !== 'wait') console.log(`t=${String(t.t).padStart(3)}  ${name.padEnd(12)} target ${t.order.target}${OPS[t.order.op].agent ? ` agent ${t.order.agent}` : ''}  reward ${t.reward.toFixed(2)}`)
}
console.log(`\nlevel ${level}, seed ${seed}: ${measures.score.toFixed(1)} points of ${potential(scn)} available (${(measures.score / potential(scn)).toFixed(3)})`)
console.log(`orders: ${Object.entries(counts).map(([k, v]) => `${k} ${v}`).join(', ')}`)
