# Experiment v2: a controller of the same size, stronger in a world that pays for inference

Everything here is a **simulation**. No real language model was called; the machines, agents and person are tables in `machines.js`. Nothing here says the controller can run the real Zod harness (v1 gates 8 to 10 are still not demonstrated). Each claim is **measured** (a number in a report), **reading** (my interpretation) or **unknown**.

## Question

Can a controller of the same size as the v1 champion (931 trainable weights) be made stronger by better training, in a world where inferring hidden state pays? The v1 world did not pay for it: a controller told every hidden kind was worth about 0.02 points.

## What changed (and what did not)

- **World**: levels 11 ("costly trials") and 12 ("shifting machines") were added; levels 1 to 10 replay bit for bit as before (800 episodes, same hash before and after). Level 11: an objective is lost after 3 failed attempts, and the class-to-kind mapping is a fresh secret each episode. Level 12 adds hidden regimes in which the local tool and the fast model are degraded for a stretch. Two new contract invariants (`INV-LOCK`, `INV-REGIME`).
- **Training**: the v1 recipe (evolution strategy from random weights, no teacher, pop 64, 24 scenarios per generation, 450 generations in four stages), but the last stages train on levels 3 to 8 plus levels 11 and 12 (twice as often each). Six variants, 931 weights or fewer, 22 runs in all, none failed.
- **Selection**: the non-privileged candidate with the highest validation score (levels 3 to 8, 11, 12; fresh validation seeds): `S-core-v2-s207`, validation 0.6946, 931 weights. The same variant and seed number as the v1 champion, a different network (hash `85000a54867ebffa`).
- **Reference**: the hand-written controller re-searched on the v2 validation levels (581,296 episodes), validation 0.660.

## Gates (frozen before any v2 controller was evaluated on anything; pre-registration committed at `452292a`, final seeds base 400000, 400 scenarios per level, run once)

| gate | result | number |
|---|---|---|
| G1 same size | **pass** | 931 trainable weights (the v1 champion's), not the privileged variant |
| G2 stronger where inference pays (levels 11, 12) vs the v1 champion | **pass** | +0.038 [+0.032, +0.044], d = 0.43; wins 65%, loses 35% |
| G3 no regression on v1 levels (3 to 8) | **pass** | +0.024 [+0.018, +0.031], but **worse on levels 3 and 4** (below) |
| G4 no regression, unseen levels 9, 10 | **pass** | +0.039 [+0.028, +0.049] |
| G5 beats the hand-written reference (levels 11, 12) | **pass** | +0.030 [+0.024, +0.035] |
| G6 tails (levels 11, 12, nominal) | **pass, and it says nothing** | catastrophe rate 0 for the new champion, the v1 champion and the reference: nobody has one there, so the check could not fail |
| G7 engineering contract | **pass** | 0 violations in 67,930 checked steps |
| G8 independence | **pass** | 0 findings in 15 files |
| G9 reproducible | **pass** | retraining from the logged configuration gave identical weights (`reports/reproduce.json`, 507 s) |

Per level, new minus v1 champion (final seeds, 400 scenarios, paired, 95% interval):

| level | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12 |
|---|---|---|---|---|---|---|---|---|---|---|
| difference | **-0.045** [-0.062, -0.028] | **-0.023** [-0.043, -0.004] | +0.052 | +0.047 | +0.058 | +0.057 | +0.027 | +0.050 | +0.022 | +0.054 |

## What I take from it

- **Measured**: at the same size, the new champion is stronger than the v1 champion on eight of ten levels, including the two new ones and the two it never trained on (9, 10), and it beats a hand-written controller searched for comparable effort on the new levels and the unseen ones (+0.119 on 9, 10).
- **Measured, against it**: it is **worse on levels 3 and 4** (the early levels, where the v1 champion reached 0.85 and 0.61). The pooled gate hides that; the pooled number is a mean over levels, and two of the six are losses. The new recipe trades some of the easy levels for the harder ones. I did not look for the cause.
- **Exploratory, on development seeds (not a gate, `reports/robustness-dev.json`)**: the v1 world conditions (18) and attacks (10) on levels 5 to 8, 11, 12: the new champion is significantly better than the v1 champion in 26 of 29 conditions and significantly worse in none; catastrophe rate (points below -0.1) nominal 0 against 2.5% for v1, worst condition 1.1% against 3.6% (the reference: 10.8% under zeroed memory). I ran this because the pre-registered tail gate turned out to be vacuous; it is not confirmatory.
- **Reading**: the gain comes from training on a world that asks for inference and from more varied training (the champion is `core` and stateless, the same as v1), not from a bigger or different network.

## Limits

- **Selection bias**: the champion is the best of 22 on 40 validation scenarios per level; its validation score (0.6946) is optimistic. The final seeds were not used for selection. Across seeds the same variant varies a lot (S-core validation 0.616 to 0.695), so a single network proves less than the table suggests.
- **Compute is not equal**: the learned side used 22 runs (about 15 million episodes); the reference had one search of 581,296 episodes. As in v1, a longer search might have raised the reference by an amount I cannot say.
- **The new levels were trained on** (11, 12): their gain is not generalisation. Levels 9 and 10 are the unseen ones.
- **The world is still mine**: success rates, prices and delays are my choices. I did not show the new world has headroom (a privileged policy I wrote scored below the v1 champion on level 11). Both new levels were set once and not tuned after seeing results, but the world was chosen after seeing the v1 weaknesses.
- **Nothing about the real harness**: the 931 weights are still not wired to real orders, and 61 of 75 inputs were missing on the real harness in v1. A stronger simulated controller does not by itself move any real cost.
- **Not re-run**: v1 gates 8 to 10, the full v1 stress campaigns on the new champion, and the shadow run on the real harness code.

## Where things are

`gates.json`, `reports/preregistration.json`, `reports/final-verdict.json`, `reports/dev-verdict.json`, `reports/robustness-dev.json`, `reports/reproduce.json`, `checkpoints/` (all 22 candidates, `selected.json`, `reference.json`), `logs/` (every generation, every final episode in `logs/final/episodes.jsonl.gz`, the lock `logs/final/LOCK.json`). Code: `src/client/runtime/micro/blind/` (levels 11, 12), `buildScripts/blind2/`, tests `tests/unit/blind-infer-levels.test.js`.
