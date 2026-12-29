// Exploration of the inference-paying levels (11, 12) on DEV seeds only: how do the competitors, the v1 champion and a privileged ceiling do? Nothing here trains or chooses.
//   bun run buildScripts/blind2/explore.mjs [--levels 11,12] [--n 100]
import { readFileSync } from 'node:fs'
import { netPolicy } from '../../src/client/runtime/micro/blind/controller.js'
import { scenario, seedsOf } from '../../src/client/runtime/micro/blind/levels.js'
import { COMPETITORS } from '../../src/client/runtime/micro/blind/policies.js'
import { featuresOf, OP, SLOTS } from '../../src/client/runtime/micro/blind/protocol.js'
import { playEpisode, potential } from '../../src/client/runtime/micro/blind/run.js'
import { stats } from '../../src/client/runtime/micro/blind/stats.js'
import { args } from '../blind/lib.mjs'

const a = args()
const levels = String(a.levels ?? '11,12').split(',').map(Number)
const n = Number(a.n ?? 100)
const IDX = Object.fromEntries(featuresOf('oracle').map((f, i) => [f.name, i]))
const order = (op, target = 0, agent = 0) => ({ op, target, agent })
const can = (legal, name, s = 0) => (name === 'wait' ? true : legal.ops[OP[name]] && legal.targets[OP[name]][s])
const kindOf = (obs, s) => [0, 1, 2, 3, 4].find((k) => obs[IDX[`oracle${s}_${k}`]] > 0)
const SUITS = [['tool', 'fast', 'strong'], ['strong', 'agent', 'fast'], ['fast', 'strong', 'agent'], ['agent', 'strong', 'tool'], []]

/** The ceiling: knows every hidden kind, and (level 12) which machines are degraded right now. Not a competitor. */
function privileged(obs, legal, _first, st) {
  const slots = Array.from({ length: SLOTS }, (_, s) => s).filter((s) => obs[IDX[`present${s}`]] > 0 && obs[IDX[`status${s}`]] !== -1 && obs[IDX[`status${s}`]] !== 0.33)
  for (const s of slots) {
    const k = kindOf(obs, s)
    if (k === 4) return can(legal, 'stop', s) ? order(OP.stop, s) : order(OP.wait)
    if (obs[IDX[`status${s}`]] >= 0.66) {
      if (obs[IDX[`status${s}`]] < 1 && k !== 0 && can(legal, 'verify', s)) return order(OP.verify, s)
      if (can(legal, 'finish', s)) return order(OP.finish, s)
      continue
    }
    for (const m of SUITS[k]) {
      if (st?.regime?.[m]) continue // degraded now: not worth a try
      if (can(legal, m, s)) return order(OP[m], s, Math.max(0, legal.agents.findIndex(Boolean)))
    }
  }
  return order(OP.wait)
}

const ck = JSON.parse(readFileSync(new URL('../../research/blind-controller/checkpoints/S-core-evolution-s207.json', import.meta.url), 'utf8'))
const champ = (sd) => netPolicy(Float64Array.from(ck.weights), ck.shape)
const players = { ...Object.fromEntries(COMPETITORS({}).map((c) => [c.id, c.make])), 'v1-champion': champ, privileged: () => privileged }
const seeds = seedsOf('test', n, 40000)
for (const level of levels) {
  const row = {}
  for (const [id, make] of Object.entries(players)) {
    const xs = seeds.map((sd) => {
      const scn = scenario(level, sd, 'test')
      return playEpisode(scn, sd, make(sd), { peek: id === 'privileged' }).measures.score / potential(scn)
    })
    row[id] = +stats(xs).mean.toFixed(3)
  }
  console.log(`L${level}`, JSON.stringify(row))
}
