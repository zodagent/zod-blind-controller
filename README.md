# Zod blind controller

A tiny neural network, **931 trainable weights**, that learned by trial and error alone to run an AI-agent harness like a strategy game: which tool, model or helper agent to use on which job, when to check a result, when to compact the context, when to finish, when to wait. It is trained from random weights in a simulator, with **no teacher, no language model and no hidden state**. It senses only its own state, what the environment exposes (what is legal, prices, limits) and the measurable consequences of its orders.

> **Status: research, shadow-only, not promoted.** In the simulator it matches the best hand-tuned controller and does not beat it. It fails two of ten pre-registered gates and has never been run on the real Zod harness. The package that runtimes download says so in a field they must read (`status.mode = "shadow-only"`): the model may be run **beside** a harness to record what it would have ordered, and must not act. Read [the experiment notes](research/blind-controller/EXPERIMENT_NOTES.md) before relying on any of this.

**No real language model was called at any point.** The "strong model", the "fast model", the helper agents and the person are tables of probabilities, prices and delays in a simulator ([`machines.js`](src/client/runtime/micro/blind/machines.js)).

## What it does

The harness is played as a game with points. Work arrives as objectives; the controller has 16 orders and three target slots, and every tick it gives one:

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

## Where it stands

Ten gates were written down and hashed **before** the final seeds were used; the final evaluation ran once (400 new scenarios per level) and is locked against a rerun.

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

## How it was trained

An **evolution strategy** with mirrored sampling: 64 candidates per generation, each playing the same 24 scenarios, rank-shaped fitness (points ÷ points available), σ = 0.08, from random weights, in four curriculum stages over the eight trainable levels (60 + 90 + 120 + 180 = 450 generations, 691,200 episodes per run). Levels 9 and 10 are never trained on. **45 runs** (nine variants × several seeds: stateless and recurrent, four sensory sets, three sizes, curriculum and flat) took about 20 process-hours. The champion is the best non-privileged candidate at the 1,000-weight budget on validation scenarios (rule written before the runs), then frozen, pre-registered and evaluated once.

The hand-written competitors (random, greedy, conservative, aggressive, efficient, delegator, and a tuned one searched over 435,972 episodes) exist only as opponents and sit under the same sensory restrictions. A test scans the training path for any teacher, model or network. Full recipe, variants and what was *not* run: [TRAINING_METHODS.md](research/blind-controller/TRAINING_METHODS.md), [CURRICULUM.md](research/blind-controller/CURRICULUM.md).

## Use the model

The model ships as a **model pack**: one JSON file of data, never code ([MODEL_PACK.md](MODEL_PACK.md) is the specification). A runtime downloads `model/manifest.json`, picks the latest pack, checks the file's SHA-256, validates it against its own copy of the protocol, runs the 24 conformance vectors through its own forward pass, and only then installs it. The Zod PWA does this in the browser; the Zod daemon can do the same from the same files.

```bash
bun run examples/play.mjs --level 8     # watch it play one simulated episode, order by order
bun test tests/unit                     # 42 tests: world, contract, replay, adapter, pack
```

Where the files are (raw URLs work from a browser once the repository is public):

```
model/manifest.json                               which pack is the latest, and each pack's SHA-256
model/packs/blind-controller-1.0.0.pack.json      the champion: 931 trainable weights, 24 conformance vectors, its status and provenance
```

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

Two audit scripts need the real harness, which is the Zod PWA (`github.com/zodagent/zod-pwa`), not part of this repository: `equivalence.mjs` (gate 8) and `shadow-lab.mjs` (the adapter on the real harness code, scripted back-ends, network trapped). Check it out next to this folder, or pass `--pwa <path>`:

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

## What it is not

- It is **not** a language model and does not read or write text.
- It does **not** run the Zod harness: nothing acts on its orders. A pack is `shadow-only` until the gates on the real harness are demonstrated, which a simulation cannot do.
- "100% compliance" is claimed only for the defined safety invariants (0 violations in 7,710,498 stress transitions and 631,318 checked evaluation steps), not for performance and not for the completeness of the invariants.

## License

MIT, as the rest of Zod. See [LICENSE](LICENSE).
