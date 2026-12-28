# Model card: blind-controller 1.0.0

## Model

| | |
|---|---|
| name | `blind-controller` (variant `S-core`, run `S-core-evolution-s207`) |
| what it is | a feed-forward network, 48 inputs → 13 hidden units (hard-clip activation) → 21 outputs; **931 trainable weights** (1,100 numbers stored; the 169 recurrent weights are unused because the network is stateless) |
| what it outputs | scores for 16 orders, 3 target slots and 2 helper agents; the order is the best *legal* entry of each |
| size on disk | 48.7 KB as a model pack (weights, status, provenance, 24 conformance vectors) |
| weights hash | `1e0a99692a622cdd` (lab hash); SHA-256 of the canonical weights in the pack's `integrity` |
| trained by | an evolution strategy (mirrored sampling, population 64, 24 scenarios per generation, σ = 0.08), from random weights, 450 generations over a four-stage curriculum, 691,200 episodes |
| training data | **none**: the model only ever sees episodes it plays in a simulator and their points. No imitation, no hand-written controller, no language model (a test scans the training path) |
| repository / pack | `github.com/zodagent/zod-blind-controller`, [`model/`](model) |

## Intended use

- **Shadow mode in a research setting:** run it beside a real agent harness, build its inputs from what the harness measures, and **record** the order it would have given next to what the harness did, to study how a controller that senses only consequences compares. This is what the Zod PWA does when the person switches it on.
- A baseline for further work on teacher-free controllers (training code, simulator, competitors, gates and logs are all here).

## Not intended for

- **Acting.** Nothing may execute its orders. It has not been shown to be safe or useful on a real harness (gates 8, 9, 10), it fails the catastrophe-rate check (gate 6), and the pack's `status.mode` is `shadow-only`.
- Deciding anything about people, money, security or irreversible actions.
- Any setting where fewer than most of its inputs can be supplied. On the real Zod harness 61 of 75 protocol inputs were missing and it proposed the same order every cycle.

## What it senses and does not sense

**Senses (the `core` set, 48 inputs):** the share of the token budget, time and strong-call quota left; how full the context is; whether each machine is up; per objective slot (three): present, status, deadline slack, value, what it has tried and how it went, with a flag for every group of inputs the environment did not supply. A missing signal is 0 with its flag off. [SENSORY_PROTOCOL.md](research/blind-controller/SENSORY_PROTOCOL.md).

**Does not sense:** the hidden kind of an objective, any state of the simulator, any other model's opinion that a job is done, any teacher. [BLIND_ARCHITECTURE.md](research/blind-controller/BLIND_ARCHITECTURE.md). A leak test changes hidden state and checks that nothing it senses moves (0 mismatches in 300 scenarios).

## Evaluation

A simulated harness with ten levels (levels 9 and 10 never trained on), 18 harder world conditions and 10 attacks on the controller's own inputs. Final held-out evaluation: 400 new scenarios per level, run once after the gates and the champion were hashed. Points are fractions of the points available in a scenario.

| comparison (paired on the same scenarios) | difference [95% interval] |
|---|---|
| vs the best hand-written controller (`tuned`), levels 3–8 | +0.006 [−0.001, +0.013], d = 0.04 (wins 41%, loses 59%) |
| vs `tuned`, unseen levels 9–10 | +0.004 [−0.006, +0.015] |
| vs `tuned`, level 8 (long horizon) | +0.011 [−0.002, +0.024] |
| vs an untrained network of the same shape, levels 3–8 | +0.661 [+0.647, +0.675] |
| vs a random controller | +0.567 [+0.556, +0.579] |
| vs the other hand-written controllers (greedy, conservative, aggressive, efficient, delegator) | +0.08 to +0.23 on levels 3–8, up to +0.62 on level 8 |

Gates: G1–G5 pass; **G6 fails** (a catastrophe, ending below −0.1 of the points available, happens in 3.4–3.8% of episodes in four conditions against 0.6–1.6% for the tuned controller; nominal 2.3% against 0.8%); **G7 fails** (parity, not superiority); **G8 fails** (0 of 16 orders proven equivalent to the real harness; 7 of 9 resource constants differ); G9 and G10 are not demonstrated. [EXPERIMENT_NOTES.md](research/blind-controller/EXPERIMENT_NOTES.md), [RESULTS.md](research/blind-controller/RESULTS.md).

## Behaviour

Measured on development seeds: the model **never calls the strong model** and **never gives up on an objective**; it retries the free local tool about twice as often as the tuned controller at levels 8 and 9, uses the fast model and the helper agents more, and checks results more often. It reaches the same points by a different, cheaper route. `decompose` and `routine` are unused by it and by the tuned controller. [RESULTS.md](research/blind-controller/RESULTS.md) (*What the champion does*).

## Limitations and risks

- **The simulator barely rewards inference.** A privileged controller told every hidden kind scores only ~0.02 points above the tuned blind one, so parity with a tuned reflex shows the learner is competent, not that it is clever.
- **Tails.** It never stops and never escalates, which plausibly explains its higher catastrophe rate when helper agents are unreliable, work is sloppy, or the controller's own orders repeat (a hypothesis; untested).
- **Not calibrated to reality.** Success rates, prices and delays are the author's choices; 7 of 9 resource constants differ from the real harness's and 7 of 16 orders have no real counterpart.
- **One network.** The best of 45 candidates on 40 validation scenarios; 4 of 45 training runs collapsed to doing nothing. The held-out final seeds are free of the selection bias; the validation score is not.
- **Frozen and stateless.** It does not learn after deployment and has no memory; it reacts to consequences in its next observation. Whether online adaptation or recurrent memory would help is untested (the recurrent twins showed no consistent benefit).
- **A hash is not a witness.** The pre-registration is a hash in a file; this repository's history is what anchors it.

## Provenance and reproducibility

Every training generation, every evaluated episode, every stress campaign and every failure is in [`research/blind-controller/logs`](research/blind-controller/logs) and [`reports`](research/blind-controller/reports). The champion was retrained from its logged configuration and gave identical weights. See [REPRODUCIBILITY.md](research/blind-controller/REPRODUCIBILITY.md), including what changed while the experiment ran. The model was developed inside the Zod PWA repository (local commit `0819715` there, not pushed at the time of writing) and moved here unchanged.
