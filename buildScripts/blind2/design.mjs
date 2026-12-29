// Experiment v2: can a controller of the SAME SIZE as the v1 champion (at most 931 trainable weights) become stronger when the world pays for inference (levels 11 and 12)?
// Everything fixed in advance lives here. The v1 lab (../blind) and its results are untouched and are the baseline.
import { join } from 'node:path'
import { ROOT } from '../blind/lib.mjs'

export const EXPERIMENT2 = join(ROOT, 'research/blind-controller-v2')
/** The v1 champion's size: the budget of every v2 variant. */
export const BUDGET = 931

/** Scenario seeds: scenario(level, seed, split) with seed = n * 3 + (0 train, 1 val, 2 test). None of these ranges overlaps a v1 range (val 2000, dev 40000, final 200000). */
export const LEDGER2 = {
  validation: { split: 'val', base: 4000, n: 40, use: 'choose among candidates and tune the reference' },
  dev: { split: 'test', base: 60000, n: 200, use: 'exploratory: debug the suites' },
  final: { split: 'test', base: 400000, n: 400, use: 'confirmatory: run once, after the gates and the champion are frozen and committed' },
}
/** The levels a candidate is chosen on: the v1 hard levels and the two new ones, equal weight per level. */
export const VALIDATION2 = { ...LEDGER2.validation, levels: [3, 4, 5, 6, 7, 8, 11, 12] }

/** Same recipe as v1 (evolution from random weights, no teacher), same budget for every sense variant. */
export const VARIANTS2 = {
  'S-core': { sense: 'core', stateless: true, budget: BUDGET },
  'R-core': { sense: 'core', stateless: false, budget: BUDGET },
  'S-hist': { sense: 'hist', stateless: true, budget: BUDGET },
  'R-hist': { sense: 'hist', stateless: false, budget: BUDGET },
  'S-full': { sense: 'full', stateless: true, budget: BUDGET },
  'R-oracle': { sense: 'oracle', stateless: false, budget: BUDGET }, // PRIVILEGED: reads the hidden kind; a diagnostic, never the champion
}
/** The final stage trains on the v1 hard levels and, twice as often each, the new ones. */
export const TRAIN_LEVELS2 = [3, 4, 5, 6, 7, 8, 11, 11, 12, 12]
export const curriculum2 = (g) => [
  { levels: [1, 2], gens: Math.round(g * 0.6) },
  { levels: [1, 2, 3, 4, 11], gens: Math.round(g * 0.9) },
  { levels: [1, 2, 3, 4, 5, 6, 11, 12], gens: Math.round(g * 1.2) },
  { levels: TRAIN_LEVELS2, gens: Math.round(g * 1.8) },
]
export const G0 = 100
export const POP = { pop: 64, episodes: 24 }
/** [variant, seeds] (every run is `evolution`, one generation scale). */
export const RUNS2 = [
  ['S-core', [7, 107, 207, 307]],
  ['R-core', [7, 107, 207, 307]],
  ['S-hist', [7, 107, 207, 307]],
  ['R-hist', [7, 107, 207, 307]],
  ['S-full', [7, 107, 207, 307]],
  ['R-oracle', [7, 107]],
]
