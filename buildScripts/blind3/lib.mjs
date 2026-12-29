// What the v2 scripts share: the score every candidate is chosen by (levels 3 to 8 and 11, 12 on the v3 validation seeds).
import { netPolicy } from '../../src/client/runtime/micro/blind/controller.js'
import { scenario, seedsOf } from '../../src/client/runtime/micro/blind/levels.js'
import { playEpisode, potential } from '../../src/client/runtime/micro/blind/run.js'
import { rounded } from '../blind/lib.mjs'
import { VALIDATION3 } from './design.mjs'

export function validate3(weights, shape, { n = VALIDATION3.n } = {}) {
  const w = rounded(weights)
  const byLevel = {}
  for (const level of VALIDATION3.levels) {
    const xs = seedsOf('val', n, VALIDATION3.base).map((sd) => {
      const scn = scenario(level, sd, 'val')
      return playEpisode(scn, sd, netPolicy(w, shape)).measures.score / potential(scn)
    })
    byLevel[level] = +(xs.reduce((a, b) => a + b, 0) / xs.length).toFixed(4)
  }
  const score = VALIDATION3.levels.reduce((s, l) => s + byLevel[l], 0) / VALIDATION3.levels.length
  return { score: +score.toFixed(4), byLevel, n, base: VALIDATION3.base }
}
