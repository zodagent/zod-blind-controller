# Experiment v3: does a bigger controller do better? (No.)

Everything here is a **simulation**. No real language model was called; the machines, agents and person are tables in `machines.js`. Nothing here says the controller can run the real Zod harness (v1 gates 8 to 10 are still not demonstrated). Each claim is **measured** (a number in a report), **reading** (my interpretation) or **unknown**.

## Question

The v1 champion and the v2 champion have 931 trainable weights. Does a controller with about 4,000 or about 16,000 weights, trained with the same recipe in the same world (levels 3 to 12), do better? And what does the size cost?

## What was run (and what did not change)

- **World, recipe, validation levels**: exactly v2's (evolution strategy from random weights, no teacher, pop 64, 24 scenarios per generation, 450 generations in four stages; levels 3 to 8 plus 11 and 12 for validation). Only the weight budget changed, plus fresh seeds (validation base 6000, development 80000, final 600000; no overlap with v1 or v2 ranges).
- **Variants**: six, each with three seeds (7, 107, 207), 18 runs: `S-core`, `S-hist` (stateless; `hist` adds the controller's own per-objective try and failure counts, 66 inputs instead of 48) and `R-core` (recurrent), at about 4,000 and about 16,000 weights.
- **Training cost**: the first 12 runs (all 4K, plus the three `R-core-16K`) ran 14 at a time from 06:01 to 08:10 UTC on 2026-12-29. The six `S` 16K runs were **interrupted** (stopped, exit 144; their partial logs are kept as `*.interrupted-1.jsonl`) and re-run from scratch with `--resume`: 2 h 27 min wall, 42,820 s of user CPU, none failed. The CPU time of the first 12 runs was not recorded, and neither was what the interrupted attempts used.
- **Selection** (rule fixed in `select.mjs` before any run: the non-privileged candidate with the best validation score): `S-hist-16K-v3-s107`, validation **0.6469**, 15,949 weights, 66 inputs, weights hash `1bb48f79b83645ac`. The v2 champion (`S-core-v2-s207`, 931 weights), validated again on the same seeds, scores **0.6514**: on validation the bigger champion was already not better.
- **Order of events**: gates frozen in `gates.json` before any v3 run (`7b2b0a5`) → all 18 runs → selection → a development evaluation (exploratory; nothing was changed because of it) → the reproduction → **pre-registration committed and pushed at `7620cc5`** → the final evaluation, once (`logs/final/LOCK.json`, 2026-12-29T21:53Z, final seeds base 600000, 400 scenarios per level). One script bug was fixed before the selection (`147ebe8`: the pre-registration hashed a reference file v3 does not produce).

## Gates (pre-registered, final seeds, run once)

| gate | result | number |
|---|---|---|
| H1 size bounded | **pass** | 15,949 trainable weights (limit 16,000), pack about 457 KB (limit 2,000,000 bytes), not the privileged variant |
| H2 stronger than the v2 champion (all ten levels, mean at least +0.015, lower bound above 0) | **FAIL** | **-0.024 [-0.028, -0.020]**, d = -0.18. It is the wrong direction, not a near miss |
| H3 no regression on levels 3 and 4 against the v1 champion (each at least -0.02) | **pass** | level 3: -0.002 [-0.015, +0.010]; level 4: +0.016 [+0.003, +0.029] |
| H4 beats the hand-written reference (levels 9 to 12) | **pass** | +0.037 [+0.031, +0.043] |
| H5 engineering contract | **pass** | 0 violations in 70,971 checked steps |
| H6 independence | **pass** | 0 findings in 15 files |
| H7 reproducible | **pass** | retraining from the logged configuration gave identical weights (`reports/reproduce.json`, 42 min on one core) |
| H8 latency | **pass** | 53.7 µs median per decision, 98.8 µs at the 99th percentile (a forward pass and the legal decode only) |

Seven of eight pass. The one that is the point of the experiment, H2, fails, and H3's pass is weaker than its name: "repairs the early levels" is met by **no regression against v1** (a tie on level 3, a small gain on level 4), not by a gain.

Per level, final seeds, paired, 95% interval (mean points per level, `new` = the v3 champion):

| level | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12 |
|---|---|---|---|---|---|---|---|---|---|---|
| new | 0.853 | 0.614 | 0.656 | 0.636 | 0.600 | 0.533 | 0.511 | 0.464 | 0.657 | 0.673 |
| v2 champion | 0.818 | 0.576 | 0.690 | 0.677 | 0.657 | 0.593 | 0.552 | 0.511 | 0.679 | 0.685 |
| v1 champion | 0.856 | 0.598 | 0.641 | 0.631 | 0.592 | 0.539 | 0.529 | 0.462 | 0.660 | 0.624 |
| reference | 0.832 | 0.624 | 0.681 | 0.640 | 0.603 | 0.463 | 0.443 | 0.410 | 0.651 | 0.655 |
| **new - v2 champion** | **+0.035** [+0.019, +0.051] | **+0.038** [+0.020, +0.055] | **-0.034** [-0.047, -0.021] | **-0.041** [-0.055, -0.027] | **-0.057** [-0.071, -0.044] | **-0.059** [-0.070, -0.048] | **-0.040** [-0.051, -0.029] | **-0.047** [-0.061, -0.032] | **-0.022** [-0.028, -0.016] | **-0.012** [-0.020, -0.004] |
| new - v1 champion | -0.002 [-0.015, +0.010] | +0.016 [+0.003, +0.029] | +0.015 [+0.002, +0.029] | +0.005 [-0.008, +0.018] | +0.008 [-0.006, +0.022] | -0.006 [-0.017, +0.006] | **-0.017** [-0.030, -0.005] | +0.002 [-0.014, +0.019] | -0.002 [-0.009, +0.005] | **+0.049** [+0.039, +0.059] |

## What I take from it

- **Measured**: at 16,000 weights the champion is **lower than the 931-weight v2 champion on eight of ten levels** (5 to 12, every interval excludes 0) and higher on levels 3 and 4. The same direction showed on validation (0.6469 against 0.6514) and on the development seeds (-0.025 [-0.034, -0.016]), so the final did not surprise.
- **Measured, the regressions**: against the v2 champion, **levels 5 to 8 lose 0.034 to 0.059**, the unseen levels 9 and 10 lose 0.040 and 0.047, and the two levels the v2 world was built around (11, 12) lose 0.022 and 0.012. The gain is on levels 3 and 4 (+0.035, +0.038), the two where the v2 champion was worse than the v1 champion (-0.037 and -0.022 in this run). The v3 champion plays like the v1 champion again: within 0.02 of it on nine of ten levels, with its interval excluding 0 in only four places (better on levels 4, 5 and 12 by +0.016, +0.015 and +0.049; worse on level 9 by -0.017). It gives up most of what v2 gained.
- **Measured**: no consistent gain with size on validation. Mean validation by size (three or four seeds each): `S-hist` 0.639 (931), 0.638 (4K), 0.632 (16K); `R-core` 0.593, 0.630, 0.625; `S-core` 0.630, 0.608, 0.389 (16K, with the collapse; about 0.609 without it). The standard deviation across the seeds of one size is up to 0.045 (0.381 with the collapse), as large as the differences between sizes.
- **Measured**: one of 18 runs **collapsed**: `S-core-16K-v3-s207` scores -0.0504 on validation, and between -0.0502 and -0.0509 on each of the eight validation levels (an almost identical score everywhere, which looks like a policy that does the same thing whatever it sees; I did not check that). v1 had 4 of 45 runs collapse; the v2 report says none of its 22 failed. I did not look for the cause.
- **Measured**: it still beats the hand-written reference on levels 9 to 12 (+0.037, H4), but by less than the v2 champion does in this same run (level means over the reference: +0.068 and +0.054 on levels 9 and 10, against +0.109 and +0.101 for the v2 champion). On level 4 its mean is below the reference's (0.614 against 0.624; no interval computed, not a gate).
- **Reading**: the training recipe (a population of 64 and 24 scenarios per generation, unchanged) probably cannot use 16,000 parameters well; the extra weights make the search harder, not the controller better. **Not tested**: a different optimizer, a larger population, a longer run, or regularisation. This is a reading about the recipe, not a finding about size in general.
- **Reading**: the v1 report found that 16K weights helped on unseen levels (+0.046, not monotonic). That did not carry over to this world. With three seeds per variant I cannot say whether that is the world, the seeds or noise.

## What the simulation cannot show

- **Anything about the real harness.** The shipped pack (the v1 champion, 931 weights, `core` sense) is still shadow-only and unchanged by this experiment. In the v1 shadow run on the real harness code, 61 of 75 inputs were missing and the controller proposed the same order every time; the daemon has no model calls, prices or objectives, so most of the 48 `core` inputs have nothing there to be fed from. A stronger simulated controller does not move any real cost.
- **This champion cannot be fed today.** It uses the `hist` sense (66 inputs, 18 more than `core`): the controller's own per-objective counts of cheap, strong and agent attempts and failures. The Zod PWA and the daemon build only the 48 `core` inputs, and `MODEL_PACK.md` tells a runtime to refuse a pack whose sense it cannot supply. It would not make a shipping case anyway: it is worse than the v2 champion.
- **The world is mine.** Success rates, prices, delays and the hidden kinds are my choices; no real language model, tool or person was involved. Latency is the forward pass and the decode only, not a round trip.
- **Headroom.** In the v1 world a privileged policy was only about 0.02 points ahead of the blind one, and v2 did not show headroom on its new levels either. Differences between controllers in this simulator are small in absolute terms (the H2 gap is -0.024).

## Limits

- **Selection bias**: the champion is the best of 18 on 40 validation scenarios per level; 0.6469 is optimistic. The final seeds were not used for selection, and the development seeds were looked at only after selection and not used to change anything.
- **Three seeds per variant** is little. The size curve above is a table of 18 runs, not an estimate with an interval; and a 4K or 16K run that was lucky or unlucky would move it.
- **Compute is not equal across sizes** (in the logs a 16K run took roughly twice as long as a 4K one), and the reference had one search of its own; see v1 and v2.
- **Many intervals, no multiplicity correction**: ten levels, three comparisons. The H2 conclusion does not depend on it (the pooled interval excludes 0 by a wide margin, and so does every level's interval against the v2 champion), but the single-level statements against v1, such as level 9 (-0.017), could be chance.
- **Process**: the six 16K `S` runs were interrupted once and re-run, and the first batch's CPU time was not logged. The pre-registration commit was pushed to GitHub before the final run, by another Claude session acting for the user. One script fix (`147ebe8`) came after the gates were frozen and before any selection; it does not touch a gate.
- **Not run**: v1 gates 8 to 10 on this champion, the stress campaigns, a shadow run on the real harness code, and any other optimizer.

## What this changes

Nothing that ships. The published pack stays the v1 champion. If a stronger pack is wanted, the evidence here and in v2 points at the **v2 champion** (931 weights, `core`, stateless), not at a bigger network; building a pack from it is possible under the same protocol and has **not** been done, and every gate on the real harness would still be undemonstrated.

## Where things are

`gates.json`, `reports/preregistration.json`, `reports/final-verdict.json`, `reports/dev-verdict.json`, `reports/reproduce.json`, `checkpoints/` (all 18 candidates, `selected.json`), `logs/` (every generation of every run, the interrupted attempts, `selection.jsonl`, every final episode in `logs/final/episodes.jsonl.gz`, the lock `logs/final/LOCK.json`), `final-evaluation.stdout.txt`. Code: `buildScripts/blind3/` (design, train, select, preregister, evaluate, reproduce), unchanged world and protocol under `src/client/runtime/micro/blind/`.
