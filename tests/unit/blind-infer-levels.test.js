// Levels 11 and 12 (the worlds that pay for inference): deterministic, under the engineering contract, and levels 1 to 10 untouched by them.
import { describe, expect, test } from 'bun:test'
import { checkedStep, episodeFingerprint } from '../../src/client/runtime/micro/blind/contract.js'
import { scenario, seedsOf } from '../../src/client/runtime/micro/blind/levels.js'
import { COMPETITORS, makeRandom } from '../../src/client/runtime/micro/blind/policies.js'
import { encode } from '../../src/client/runtime/micro/blind/protocol.js'
import { playEpisode, SENSE_ALL } from '../../src/client/runtime/micro/blind/run.js'
import { createEpisode, legalActions, observe } from '../../src/client/runtime/micro/blind/world.js'

const seeds = (n, split = 'test', base = 700) => seedsOf(split, n, base)

function playChecked(scn, seed, policy) {
  const st = createEpisode(scn, seed)
  const trace = []
  let first = true
  while (!st.done) {
    const order = policy(encode(observe(st), SENSE_ALL), legalActions(st), first)
    first = false
    trace.push({ order, reward: checkedStep(st, order, { seed, level: scn.level }).reward })
  }
  return { st, trace }
}

describe('levels 11 and 12', () => {
  test('their rules exist on those levels only: lockAfter on both, a regime on 12, neither below', () => {
    for (const sd of seeds(5)) {
      for (let level = 1; level <= 10; level++) {
        const scn = scenario(level, sd, 'test')
        expect('lockAfter' in scn).toBe(false)
        expect('regime' in scn).toBe(false)
      }
      expect(scenario(11, sd, 'test')).toMatchObject({ lockAfter: 3 })
      expect('regime' in scenario(11, sd, 'test')).toBe(false)
      expect(scenario(12, sd, 'test')).toMatchObject({ lockAfter: 3, regime: { scale: 0.15 } })
    }
  })

  test('a scenario is a pure function of level and seed, and a seed of the wrong split is refused', () => {
    expect(scenario(12, 5, 'test')).toEqual(scenario(12, 5, 'test'))
    expect(() => scenario(11, 3, 'test')).toThrow()
    expect(() => scenario(13, 5, 'test')).toThrow()
    expect(scenario(11, 5, 'test')).not.toEqual(scenario(12, 5, 'test'))
  })

  test('every competitor plays both levels under the contract, and an episode replays exactly', () => {
    for (const level of [11, 12])
      for (const sd of seeds(4)) {
        const scn = scenario(level, sd, 'test')
        const players = [makeRandom(sd), ...COMPETITORS({}).map((c) => c.make(sd))]
        for (const make of players) {
          const run = () => playChecked(scn, sd, typeof make === 'function' ? make : make)
          expect(run).not.toThrow()
        }
        const a = playChecked(scn, sd, COMPETITORS({}).find((c) => c.id === 'efficient').make(sd))
        const b = playChecked(scn, sd, COMPETITORS({}).find((c) => c.id === 'efficient').make(sd))
        expect(episodeFingerprint(a.trace)).toBe(episodeFingerprint(b.trace))
      }
  })

  test('an objective whose attempts keep failing is lost, and a machine never reports a regime to the controller', () => {
    const scn = scenario(12, 5, 'test')
    // the tool on an objective it cannot do: three failures lose it
    const st = createEpisode({ ...scn, outage: { tool: 0, fast: 0, strong: 0 } }, 5)
    const o = st.objs[0]
    o.type = 4 // impossible: every attempt fails
    let t = 0
    while (st.objs[0]?.uid === o.uid && t++ < 12) checkedStep(st, { op: 1, target: 0, agent: 0 }) // the tool
    expect(st.stats.timeout).toBeGreaterThanOrEqual(1)
    expect(t).toBeLessThanOrEqual(4) // lost after the third failed attempt, at the end of that tick
    // the observation carries no field that names a regime
    expect(Object.keys(observe(createEpisode(scn, 5))).filter((k) => /regime|degrad/i.test(k))).toEqual([])
  })

  test('hidden regimes really change what the tool does, only on level 12', () => {
    const tries = (level, degraded) => {
      let ok = 0
      for (const sd of seeds(60)) {
        const scn = scenario(level, sd, 'test')
        const st = createEpisode({ ...scn, outage: { tool: 0, fast: 0, strong: 0 } }, sd)
        if (st.regime) st.regime.tool = degraded ? 1 : 0
        const o = st.objs[0]
        o.type = 0 // easy: the tool normally works
        const before = o.progress
        checkedStep(st, { op: 1, target: 0, agent: 0 })
        ok += +((st.objs.find((x) => x?.uid === o.uid)?.progress ?? o.work) > before)
      }
      return ok / 60
    }
    expect(tries(12, false)).toBeGreaterThan(0.6)
    expect(tries(12, true)).toBeLessThan(0.35)
    expect(tries(11, false)).toBeGreaterThan(0.6) // level 11 has no regime to set: the same as healthy
  })
})
