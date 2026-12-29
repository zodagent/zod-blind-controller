// Experiment v3: does a BIGGER controller do better in the v2 world, and what does size cost? Same world (levels 3 to 12), same recipe (evolution from random weights, no teacher), same
// curriculum and validation levels as v2; only the weight budget changes (about 4,000 and about 16,000, against the v2 champion's 931). Everything fixed in advance lives here.
import { join } from 'node:path'
import { ROOT } from '../blind/lib.mjs'

export { curriculum2, G0, POP, TRAIN_LEVELS2, VALIDATION2 } from '../blind2/design.mjs'
export const EXPERIMENT3 = join(ROOT, 'research/blind-controller-v3')
export const V2_DIR = join(ROOT, 'research/blind-controller-v2')

/** Scenario seeds. None of these ranges overlaps a v1 range (val 2000, dev 40000, final 200000) or a v2 one (val 4000, dev 60000, final 400000). */
export const LEDGER3 = {
  validation: { split: 'val', base: 6000, n: 40, use: 'choose among candidates; the v2 candidates are validated on the same seeds so sizes compare' },
  dev: { split: 'test', base: 80000, n: 200, use: 'exploratory: debug the suites' },
  final: { split: 'test', base: 600000, n: 400, use: 'confirmatory: run once, after the gates and the champion are frozen and committed' },
}
/** Same levels as v2's validation, on fresh seeds. */
export const VALIDATION3 = { ...LEDGER3.validation, levels: [3, 4, 5, 6, 7, 8, 11, 12] }

/** Sense variants at two bigger budgets (the 931-weight ones are the v2 candidates). Recurrent and stateless, the two that did best in v2 plus recurrent memory. */
export const VARIANTS3 = {
  'S-core-4K': { sense: 'core', stateless: true, budget: 4000, size: '4K' },
  'S-core-16K': { sense: 'core', stateless: true, budget: 16000, size: '16K' },
  'S-hist-4K': { sense: 'hist', stateless: true, budget: 4000, size: '4K' },
  'S-hist-16K': { sense: 'hist', stateless: true, budget: 16000, size: '16K' },
  'R-core-4K': { sense: 'core', stateless: false, budget: 4000, size: '4K' },
  'R-core-16K': { sense: 'core', stateless: false, budget: 16000, size: '16K' },
}
/** [variant, seeds]: every run is `evolution`. Three seeds each (v2 had four at 931). */
export const RUNS3 = Object.keys(VARIANTS3).map((v) => [v, [7, 107, 207]])
/** Relative cost of a run, to start the dear ones first. */
export const COST3 = { '4K': 1.4, '16K': 2.5 }
