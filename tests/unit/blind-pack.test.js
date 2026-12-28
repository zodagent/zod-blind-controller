// The model pack: what a runtime downloads. It must pass its own checks, refuse every kind of damage, and give the champion's exact orders.
import { describe, expect, test } from 'bun:test'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { netPolicy } from '../../src/client/runtime/micro/blind/controller.js'
import { scenario } from '../../src/client/runtime/micro/blind/levels.js'
import { MAX_VECTORS, packPolicy, protocolHash, selfTest, validatePack, weightsSha256 } from '../../src/client/runtime/micro/blind/pack.js'
import { playEpisode } from '../../src/client/runtime/micro/blind/run.js'

const root = join(import.meta.dir, '../..')
const text = readFileSync(join(root, 'model/packs/blind-controller-1.0.0.pack.json'), 'utf8')
const manifest = JSON.parse(readFileSync(join(root, 'model/manifest.json'), 'utf8'))
const fresh = () => JSON.parse(text)
const sha = async (t) => {
  const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(t))
  return Array.from(new Uint8Array(d), (b) => b.toString(16).padStart(2, '0')).join('')
}

describe('the shipped pack', () => {
  test('is the file the manifest says, byte for byte', async () => {
    const entry = manifest.packs[manifest.latest]
    expect(entry.file).toBe('packs/blind-controller-1.0.0.pack.json')
    expect(await sha(text)).toBe(entry.sha256)
    expect(Buffer.byteLength(text)).toBe(entry.bytes)
  })

  test('passes validation and its own conformance vectors', async () => {
    const pack = fresh()
    expect(await validatePack(pack)).toEqual([])
    expect(selfTest(pack)).toEqual([])
    expect(pack.conformance.length).toBeGreaterThanOrEqual(24)
  })

  test('says what it is: shadow only, not promoted, with the gates that failed', () => {
    const { status } = fresh()
    expect(status.mode).toBe('shadow-only')
    expect(status.promoted).toBe(false)
    expect(status.gates).toMatchObject({ G1: 'pass', G6: 'fail', G7: 'fail', G8: 'fail', G9: 'not-demonstrated', G10: 'not-demonstrated' })
  })

  test('is the champion that was pre-registered', () => {
    const pre = JSON.parse(readFileSync(join(root, 'research/blind-controller/reports/preregistration.json'), 'utf8'))
    expect(fresh().provenance.labWeightsHash).toBe(pre.championHash)
  })

  test('plays exactly like the lab champion on fresh scenarios', () => {
    const pack = fresh()
    const ck = JSON.parse(readFileSync(join(root, 'research/blind-controller/checkpoints/S-core-evolution-s207.json'), 'utf8'))
    for (const [level, seed] of [[3, 44], [5, 47], [8, 53]]) {
      const lab = playEpisode(scenario(level, seed, 'test'), seed, netPolicy(Float64Array.from(ck.weights), ck.shape)).measures
      const run = playEpisode(scenario(level, seed, 'test'), seed, packPolicy(pack)).measures
      expect(run).toEqual(lab)
    }
  })
})

describe('a damaged pack is refused', () => {
  const refused = async (damage) => {
    const pack = fresh()
    damage(pack)
    return validatePack(pack)
  }

  test('a changed weight', async () => {
    const problems = await refused((p) => {
      p.network.weights[7] += 0.01
    })
    expect(problems.join()).toMatch(/hash/)
  })
  test('a weight that is not a number, or is huge', async () => {
    expect((await refused((p) => { p.network.weights[3] = null })).join()).toMatch(/finite/)
    expect((await refused((p) => { p.network.weights[3] = 1e9 })).join()).toMatch(/finite/)
    expect((await refused((p) => { p.network.weights[3] = '0.5' })).join()).toMatch(/finite/)
  })
  test('the wrong number of weights', async () => {
    expect((await refused((p) => { p.network.weights.pop() })).join()).toMatch(/weights is not a list/)
  })
  test('another protocol (the inputs mean something else)', async () => {
    expect((await refused((p) => { p.protocol.hash = '0'.repeat(64) })).join()).toMatch(/protocol hash/)
  })
  test('a shape that does not fit the sense or the outputs', async () => {
    expect((await refused((p) => { p.network.shape.inputs = 49 })).join()).toMatch(/inputs/)
    expect((await refused((p) => { p.network.shape.outputs = 22 })).join()).toMatch(/outputs/)
    expect((await refused((p) => { p.network.shape.hidden = 100000 })).join()).toMatch(/hidden/)
  })
  test('the wrong format, name or version', async () => {
    expect((await refused((p) => { p.format = 'zod-model-pack/2' })).join()).toMatch(/format/)
    expect((await refused((p) => { p.name = '../../etc/passwd' })).join()).toMatch(/name/)
    expect((await refused((p) => { p.version = 'latest' })).join()).toMatch(/version/)
  })
  test('a status that contradicts itself', async () => {
    expect((await refused((p) => { p.status.promoted = true })).join()).toMatch(/disagrees/)
  })
  test('malformed or too many conformance vectors', async () => {
    expect((await refused((p) => { p.conformance[0].observation.pop() })).join()).toMatch(/vector 0 is malformed/)
    expect((await refused((p) => { p.conformance = [] })).join()).toMatch(/conformance/)
    expect((await refused((p) => { p.conformance = Array(MAX_VECTORS + 1).fill(p.conformance[0]) })).join()).toMatch(/conformance/)
  })
  test('anything that is not an object', async () => {
    for (const x of [null, 3, 'pack', [], undefined]) expect((await validatePack(x)).length).toBeGreaterThan(0)
  })
  test('tampered conformance vectors are caught by the self-test, not the hash', async () => {
    const pack = fresh()
    pack.conformance[2].logits[4] += 0.001
    expect(await validatePack(pack)).toEqual([])
    expect(selfTest(pack).join()).toMatch(/vector 2: logits differ/)
    const other = fresh()
    other.conformance[5].order.op = (other.conformance[5].order.op + 1) % 16
    expect(selfTest(other).join()).toMatch(/vector 5: the order is/)
  })
  test('weights re-hashed by an attacker still have to reproduce the vectors', async () => {
    const pack = fresh()
    pack.network.weights[11] += 0.5
    pack.integrity.sha256 = await weightsSha256(pack.network.weights)
    expect(await validatePack(pack)).toEqual([])
    expect(selfTest(pack).length).toBeGreaterThan(0)
  })
})

describe('the hash is defined in a way another language can reproduce', () => {
  test('the protocol hash is stable', async () => {
    expect(await protocolHash('core')).toBe(fresh().protocol.hash)
    expect(await protocolHash('core')).not.toBe(await protocolHash('full'))
  })
  test('negative zero is written as zero, and six decimals are always written', async () => {
    const a = await weightsSha256([0, 1.5, -2.25])
    expect(await weightsSha256([-0, 1.5, -2.25])).toBe(a)
    expect(a).toBe(await sha('0.000000,1.500000,-2.250000'))
  })
})
