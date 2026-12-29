<div align="center">

# Zod blind controller

**A 931-weight neural network that taught itself to run an AI-agent harness like a strategy game, by trial and error alone.**<br>
No teacher. No language model. No hidden state. The simulator, the training lab, every log, the evidence, and the model pack that Zod runtimes download.

[![MIT license](docs/badges/license.svg)](LICENSE)
[![Status: shadow-only, not promoted](docs/badges/status.svg)](#where-it-stands)
[![931 weights](docs/badges/weights.svg)](MODEL_CARD.md)
[![42 tests passing](docs/badges/tests.svg)](tests/unit)
&nbsp;[⭐ Star on GitHub](https://github.com/zodagent/zod-blind-controller/stargazers)

### [Read the verdict](#where-it-stands) &nbsp;·&nbsp; [Model card](MODEL_CARD.md) &nbsp;·&nbsp; [Experiment notes](research/blind-controller/EXPERIMENT_NOTES.md) &nbsp;·&nbsp; [The model pack spec](MODEL_PACK.md) &nbsp;·&nbsp; [Zod](https://www.zodagent.com)

<img src="docs/images/points-by-level.svg" alt="Points by level on held-out scenarios: the learned champion and the best hand-tuned controller are almost on top of each other, far above random and an untrained network" width="860">

</div>

A tiny neural network, **931 trainable weights**, that learned by trial and error alone to run an AI-agent harness like a strategy game: which tool, model or helper agent to use on which job, when to check a result, when to compact the context, when to finish, when to wait. It is trained from random weights in a simulator, with **no teacher, no language model and no hidden state**. It senses only its own state, what the environment exposes (what is legal, prices, limits) and the measurable consequences of its orders.

> **Status: research, shadow-only, not promoted.** In the simulator it matches the best hand-tuned controller and does not beat it. It fails two of ten pre-registered gates and has never been run on the real Zod harness. The package that runtimes download says so in a field they must read (`status.mode = "shadow-only"`): the model may be run **beside** a harness to record what it would have ordered, and must not act. Read [the experiment notes](research/blind-controller/EXPERIMENT_NOTES.md) before relying on any of this.

**No real language model was called at any point.** The "strong model", the "fast model", the helper agents and the person are tables of probabilities, prices and delays in a simulator ([`machines.js`](src/client/runtime/micro/blind/machines.js)).

## Why this exists

The question is narrow and testable: **how far can a very small network get at the *management* of an agent (which tool, which model, when to verify, when to stop) if it only ever learns from the consequences of its own orders?** Like a bat, it acts, senses the echo and adapts. That is why it is called blind.

This repository is the whole experiment, kept honest: the simulator, the competitors, the training lab, the pre-registered gates, every generation of every run, and the verdict, including the gates it fails.

## At a glance

| | |
|---|---|
| **What it is** | a feed-forward network: 48 inputs → 13 hidden units → 21 outputs, **931 trainable weights**, 48.7 KB as a model pack |
| **What it does** | proposes one order a tick: 16 orders, 3 target slots, 2 helper agents (`wait`, `tool`, `fast`, `strong`, `agent`, `verify`, `recover`, `compact`, `finish`, `stop`, …) |
| **How it learned** | an evolution strategy, 64 mirrored candidates a generation, 450 generations, from random weights, **no teacher** |
| **Against a tuned reflex** | **parity**: +0.006 points [−0.001, +0.013] on the pooled trained levels |
| **What it cost** | 45 training runs, about 20 process-hours on one machine |
| **Contract** | 0 violations in 7,710,498 stress transitions; the lab catches 12 of 12 injected corruptions |
| **On the real harness** | never run. Of 75 protocol inputs, 3 are measured, 8 derived, 3 assumed and 61 missing |
| **Status** | `shadow-only`: it may be run beside a harness to record what it would do, and must not act |

## What it does

The harness is played as a game with points. Work arrives as objectives; the controller has 16 orders and three target slots, and every tick it gives one:

```mermaid
flowchart LR
  world["The simulated harness<br/>objectives, machines, prices,<br/>deadlines, outages"] -- "what it can sense<br/>(48 numbers)" --> net["The network<br/>48 → 13 → 21<br/>931 weights"]
  net -- "one order<br/>(which, on what, by whom)" --> world
  world -- "consequences:<br/>points won or lost" --> es["Evolution strategy<br/>64 candidates a generation"]
  es -- "better weights" --> net
```

| order | what it is |
|---|---|
| `wait` | let time pass (results of slow calls arrive meanwhile) |
| `tool` | the local tool: free, instant, unreliable on some work |
| `fast` | a fast model call: cheap, instant, medium reliability |
| `strong` | a strong model call: dear, slow, rate-limited, fills the context |
| `agent` | hand the work to a helper agent: asynchronous, some agents are unreliable |
| `verify` | an independent check of a finished result (it can miss a defect) |
| `recover` | bring a machine back after an outage |
| `compact` | shrink the context so there is room again |
| `finish` | deliver a result (a defect found later sends it back and costs points) |
| `stop` | give up on an objective |
| `learn_skill`, `cache_store`, `cache_reuse` | spend now to make later work cheaper |
| `decompose`, `routine` | split a job; set up something that runs by itself |
| `ask_person` | ask the person (dear, but reliable) |

**Points:** +10 for a completed objective (times its value weight, 1 to 2), −14 when a delivered defect comes back three ticks later, −2 for an objective left open at its deadline, −0.5 for giving one up, −1 per token spent (a strong call costs 1 token, a fast call 0.12, the local tool nothing), −0.03 per open objective per tick, −0.3 for a refused order. Reward comes only from consequences the controller could observe.

**What it senses (48 inputs for the champion):** the share of tokens, time and quota left; how full the context is; whether each machine is up; and, for each of three objective slots, its status, deadline slack, value, what it has already tried and how that went. Anything the environment does not give is **0 with a flag turned off**, never a made-up default. **What it never senses:** the hidden kind of an objective, the simulator's state, any model's opinion that the job is done, any teacher. A test changes hidden state and checks that nothing the controller senses moves.

**Why "blind":** like a bat, it acts, senses the echo and adapts. The point of the experiment is to find out how far consequences alone can go.

## Watch it play

```bash
bun run examples/play.mjs --level 5     # one simulated episode, order by order
```

<p align="center"><img src="docs/images/play.webp" alt="A terminal: the pack loads and passes its checks, then the controller plays level 5 order by order and ends with 58.2 points of 110 available" width="860"><br><sub>A real episode (level 5, seed 44): the pack is checked like a runtime would check it, then every order is printed with the reward it earned. Here it finishes five objectives for 58.2 of 110 available points (0.529).</sub></p>

Read a line like `t= 6  finish  target 0  reward 19.94` as: at tick 6 it delivered objective 0 and the world paid 19.94 points (the +10, scaled by that objective's value, minus what it had spent). The long runs of `fast` are the cheap model being called again and again on one objective. The champion never calls the strong model (`strong`), one of the habits it taught itself (see below).

## Where it stands

Ten gates were written down and hashed **before** the final seeds were used; the final evaluation ran once (400 new scenarios per level) and is locked against a rerun.

<p align="center"><img src="docs/images/gates.svg" alt="Ten gates: G1 to G5 pass, G6 to G8 fail, G9 and G10 not shown" width="860"></p>

| gate | result |
|---|---|
| G1 independence: no teacher, no leaked state | **pass** |
| G2 learns by interaction (vs untrained +0.661, vs random +0.567) | **pass** |
| G3 engineering contract: 7.7M stress transitions, 0 violations; the lab catches 12 of 12 injected corruptions | **pass** |
| G4 long horizon, G5 unseen levels 9 and 10 | **pass** (parity with the tuned reference) |
| G6 robustness | **fail**: 3.4–3.8% catastrophes in four conditions vs 0.6–1.6% |
| G7 superiority over the best hand-written controller | **fail**: +0.006 [−0.001, +0.013], parity |
| G8 production equivalence with the real harness | **fail**: 0 of 16 orders proven equivalent |
| G9, G10 closed loop on the real harness | **not demonstrated** |

What the numbers mean, in order of importance:

1. **It matches a tuned reflex and does not beat it.** And in this simulator a controller told every hidden kind is only ~0.02 points better than the tuned blind one, so the world barely rewards inference: this experiment can't yet tell a blind learner from a good reflex.
2. **It found its own, different strategy**: it never calls the strong model and never stops an objective, retries the free tool about twice as often, and scores the same. That same behaviour plausibly explains the catastrophes (untested).
3. **Training is not reliable per seed**: 4 of 45 runs collapsed to doing nothing. Validation over several seeds is part of the method.
4. **Recurrent memory showed no consistent benefit**; more weights helped on unseen levels (16K: +0.046) but not monotonically.
5. **On the real harness it has almost nothing to act on**: of 75 protocol inputs, 3 are measured, 8 derived, 3 assumed and 61 missing.

Details and every number: [EXPERIMENT_NOTES.md](research/blind-controller/EXPERIMENT_NOTES.md) (the 15 research questions answered as measured / reading / unknown) and [RESULTS.md](research/blind-controller/RESULTS.md).

### Experiment v2 (branch `world-v2`): same size, stronger

A second experiment asked whether a controller of the same size (931 weights) could be made stronger in a world that pays for inference (new levels 11 and 12). Pre-registered, one final evaluation on fresh seeds: it beats the v1 champion by +0.038 [+0.032, +0.044] on the new levels and +0.039 on the unseen levels 9 and 10, matches or beats it overall (+0.024 on the v1 levels), **but is worse on levels 3 and 4**, and the tail gate turned out to be vacuous. Still a simulation, still shadow-only. Numbers, limits and the failures: [`research/blind-controller-v2/EXPERIMENT_NOTES.md`](research/blind-controller-v2/EXPERIMENT_NOTES.md).

### Experiment v3 (branch `world-v2`): bigger, and not stronger

A third experiment asked whether a controller of about 4,000 or 16,000 weights does better than the 931-weight one, with the same recipe in the same world (18 runs). Pre-registered, pushed before the final run, one final evaluation on fresh seeds: **the main gate fails**. The best 16K controller is **lower than the v2 champion by -0.024 [-0.028, -0.020]**, on eight of ten levels (it is higher only on levels 3 and 4), and one of the 18 runs collapsed. Seven of the eight gates pass, including no regression against v1 and reproducibility, but no size consistently helped on validation and nothing that ships changes. Its inputs (66, the `hist` sense) are not supplied by any runtime. Still a simulation, still shadow-only. Numbers, limits and what the simulation cannot show: [`research/blind-controller-v3/EXPERIMENT_NOTES.md`](research/blind-controller-v3/EXPERIMENT_NOTES.md).

## How it was trained

An **evolution strategy** with mirrored sampling: 64 candidates per generation, each playing the same 24 scenarios, rank-shaped fitness (points ÷ points available), σ = 0.08, from random weights, in four curriculum stages over the eight trainable levels (60 + 90 + 120 + 180 = 450 generations, 691,200 episodes per run). Levels 9 and 10 are never trained on. **45 runs** (nine variants × several seeds: stateless and recurrent, four sensory sets, three sizes, curriculum and flat) took about 20 process-hours. The champion is the best non-privileged candidate at the 1,000-weight budget on validation scenarios (rule written before the runs), then frozen, pre-registered and evaluated once.

<p align="center"><img src="docs/images/training-curve.svg" alt="The champion's training curve: best and mean points per generation across four curriculum stages" width="860"></p>

The hand-written competitors (random, greedy, conservative, aggressive, efficient, delegator, and a tuned one searched over 435,972 episodes) exist only as opponents and sit under the same sensory restrictions. A test scans the training path for any teacher, model or network. Full recipe, variants and what was *not* run: [TRAINING_METHODS.md](research/blind-controller/TRAINING_METHODS.md), [CURRICULUM.md](research/blind-controller/CURRICULUM.md).

<p align="center"><img src="docs/images/seeds.svg" alt="All 45 runs by variant: most land near the tuned controller, four collapsed to doing nothing" width="860"></p>

## Use the model

The model ships as a **model pack**: one JSON file of data, never code ([MODEL_PACK.md](MODEL_PACK.md) is the specification). A runtime downloads `model/manifest.json`, picks the latest pack, checks the file's SHA-256, validates it against its own copy of the protocol, runs the 24 conformance vectors through its own forward pass, and only then installs it. The Zod PWA does this in the browser; the [Zod daemon](https://github.com/zodagent/zod-daemon) can do the same from the same files.

```bash
bun run examples/play.mjs --level 8     # watch it play one simulated episode, order by order
bun test tests/unit                     # 42 tests: world, contract, replay, adapter, pack
```

Where the files are (raw URLs work from a browser):

```
model/manifest.json                               which pack is the latest, and each pack's SHA-256
model/packs/blind-controller-1.0.0.pack.json      the champion: 931 trainable weights, 24 conformance vectors, its status and provenance
```

| A runtime that wants the model | does |
|---|---|
| 1. **download** | the manifest (refused above 100 KB) and the pack (refused above 2,000,000 bytes) |
| 2. **verify** | the pack's SHA-256 against the manifest's |
| 3. **validate** | shape, sizes, finite bounded weights, status, and the protocol hash against its own table |
| 4. **self-test** | the 24 conformance vectors through its own forward pass: every logit within 1e-9 |
| 5. **install** | next to the old file, then renamed over it |
| 6. **respect `status.mode`** | `shadow-only` means record, never act |

## Reproduce

Everything in [RESULTS.md](research/blind-controller/RESULTS.md) is generated from the logs and reports in this repository, from seeds; nothing needs a network or a language model. See [REPRODUCIBILITY.md](research/blind-controller/REPRODUCIBILITY.md) for what does not reproduce (wall-clock timings).

```bash
bun run buildScripts/blind/reproduce.mjs        # retrain the champion from its logged configuration (about 8 minutes) and compare the weights bit for bit
bun run buildScripts/blind/train-all.mjs        # all 45 candidates, in parallel (about 20 process-hours)
bun run buildScripts/blind/stress.mjs --episodes 20000 --workers 14
bun run buildScripts/blind/selftest.mjs         # the lab must detect all 12 injected corruptions
bun run buildScripts/blind/report.mjs --set final   # regenerate RESULTS.md from the reports
bun run buildScripts/blind/make-pack.mjs        # rebuild the pack from the frozen champion (identical bytes)
```

The final seed range is **spent**: `research/blind-controller/logs/final/LOCK.json` makes `evaluate.mjs --set final` refuse to run again. A new confirmatory evaluation needs a new range in `buildScripts/blind/design.mjs` and a new pre-registration.

Two audit scripts need the real harness, which is the Zod PWA ([github.com/zodagent/zod-pwa](https://github.com/zodagent/zod-pwa)), not part of this repository: `equivalence.mjs` (gate 8) and `shadow-lab.mjs` (the adapter on the real harness code, scripted back-ends, network trapped). Check it out next to this folder, or pass `--pwa <path>`:

```bash
bun run buildScripts/blind/equivalence.mjs --pwa ../zod-pwa
bun run buildScripts/blind/shadow-lab.mjs --pwa ../zod-pwa
```

## Layout

The folders mirror the Zod PWA repository, so every path in the documents, logs and reports stays valid.

| path | what |
|---|---|
| `src/client/runtime/micro/blind/` | the simulator (`world.js`, `machines.js`, `levels.js`, `faults.js`), the protocols (`protocol.js`), the controller (`controller.js`), the contract (`contract.js`), the competitors (`policies.js`), the adapter to the real harness (`adapter.js`), the model pack (`pack.js`) |
| `src/client/runtime/micro/*.js` | shared, older: the network (`net.js`), the seeded generator (`rng.js`), the learning code |
| `buildScripts/blind/` | the lab: training, tuning, selection, stress, evaluation, gates, pre-registration, reproduction, audits, report generators |
| `tests/unit/` | the tests, including every bug found as a regression fixture |
| `research/blind-controller/` | the documents, `gates.json` (frozen), `checkpoints/` (all 45 candidates), `logs/` (every generation, every evaluated episode), `reports/`, `fixtures/` (replayable failures) |
| `model/` | the manifest and the packs that runtimes download |
| `docs/` | the pictures in this README: the four charts are generated from `reports/`, `logs/` and `checkpoints/` by `bun run buildScripts/blind/charts.mjs`, not drawn by hand |

### The documents

| Read this | To learn |
|---|---|
| [MODEL_CARD.md](MODEL_CARD.md) | what the model is, what it may and may not be used for |
| [MODEL_PACK.md](MODEL_PACK.md) | the pack format a runtime must implement |
| [EXPERIMENT_NOTES.md](research/blind-controller/EXPERIMENT_NOTES.md) | the 15 research questions, answered as measured, reading or unknown |
| [RESULTS.md](research/blind-controller/RESULTS.md) | every table of the final evaluation |
| [PROMOTION_GATES.md](research/blind-controller/PROMOTION_GATES.md) | the ten gates and why |
| [BLIND_ARCHITECTURE.md](research/blind-controller/BLIND_ARCHITECTURE.md), [SENSORY_PROTOCOL.md](research/blind-controller/SENSORY_PROTOCOL.md), [ACTION_PROTOCOL.md](research/blind-controller/ACTION_PROTOCOL.md) | the design: what is sensed, what can be ordered |
| [ENVIRONMENT_MODEL.md](research/blind-controller/ENVIRONMENT_MODEL.md), [CURRICULUM.md](research/blind-controller/CURRICULUM.md) | the simulator and its ten levels |
| [ENGINEERING_CONTRACT.md](research/blind-controller/ENGINEERING_CONTRACT.md), [ADVERSARIAL_TESTS.md](research/blind-controller/ADVERSARIAL_TESTS.md), [FAILURE_CATALOG.md](research/blind-controller/FAILURE_CATALOG.md) | the safety invariants, the attacks, every failure found |
| [PRODUCTION_EQUIVALENCE.md](research/blind-controller/PRODUCTION_EQUIVALENCE.md) | the gap between the simulator and the real harness |

## FAQ

**Is this a language model?** No. It does not read or write text. It is a 931-weight network that picks the next order of an agent harness from 48 numbers.

**Does it run Zod's agent today?** No. It is shadow-only: the model may be run beside a harness to record what it would have ordered, and nothing acts on its orders. See the [model card](MODEL_CARD.md).

**Why publish a result that is "parity"?** Because the experiment is the point. The repository shows how a teacher-free controller was trained, how it was tested against its own pre-registered gates, and exactly where it falls short. A negative or neutral result that can be reproduced is worth more than a claim that cannot.

**Did a real LLM or a real harness take part?** No real language model was called at any point, and the controller has never been run on the real Zod harness.

**Can I train my own?** Yes. `bun run buildScripts/blind/reproduce.mjs` retrains the champion in about eight minutes and compares the weights bit for bit. `train-all.mjs` runs all 45 candidates.

**What would change the verdict?** A world that rewards inference more than this one does, the missing inputs measured on the real harness, and a closed-loop run with gates 8 to 10 shown. [EXPERIMENT_NOTES.md](research/blind-controller/EXPERIMENT_NOTES.md) lists what the world would need next.

## What it is not

- It is **not** a language model and does not read or write text.
- It does **not** run the Zod harness: nothing acts on its orders. A pack is `shadow-only` until the gates on the real harness are demonstrated, which a simulation cannot do.
- "100% compliance" is claimed only for the defined safety invariants (0 violations in 7,710,498 stress transitions and 631,318 checked evaluation steps), not for performance and not for the completeness of the invariants.

## Contribute

MIT licensed. The most useful contributions are the ones that try to **break** a claim here: a failing scenario (add it as a fixture in `research/blind-controller/fixtures/`), a leak of hidden state into what the controller senses, a flaw in a gate. Run `bun test tests/unit` first.

If this is useful to you, a ⭐ helps other people find it.

[![Star History Chart](https://api.star-history.com/svg?repos=zodagent/zod-blind-controller&type=Date)](https://star-history.com/#zodagent/zod-blind-controller&Date)

## License

MIT, as the rest of Zod. See [LICENSE](LICENSE).
