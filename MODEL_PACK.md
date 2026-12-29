# The model pack: specification for runtimes

A **model pack** is the one file a runtime downloads to run the blind controller. It is **data, never code**: a shape, a vector of numbers, what the inputs and outputs mean, what is known about the model, and a set of test vectors. The Zod PWA (JavaScript) and the Zod daemon (Go) each implement the same four steps on their own; this document is what they implement. The reference implementation is [`pack.js`](src/client/runtime/micro/blind/pack.js); the tests that pin it are [`blind-pack.test.js`](tests/unit/blind-pack.test.js).

## 1. Where the files are

```
model/manifest.json                                  which pack is the latest, and each pack's SHA-256
model/packs/blind-controller-<version>.pack.json     one pack per version; a published pack is never rewritten
```

Raw URL (CORS-enabled, works from a browser; the repository must be public): `https://raw.githubusercontent.com/zodagent/zod-blind-controller/main/model/manifest.json`. A pack's path in the manifest is relative to the manifest's URL.

`manifest.json`:

```json
{ "format": "zod-model-manifest/1", "name": "blind-controller", "latest": "1.0.0",
  "packs": { "1.0.0": { "file": "packs/blind-controller-1.0.0.pack.json", "sha256": "<of the file's bytes>", "bytes": 48724,
                         "mode": "shadow-only", "protocolHash": "<64 hex>", "weightsSha256": "<64 hex>", "weights": 931, "ops": 16 } } }
```

## 2. What a runtime does, in order

1. **Fetch the manifest** (at most a few KB); read `latest`; find that entry. Refuse a manifest over 100 KB.
2. **Fetch the pack file**. Refuse it above `2,000,000` bytes. Compute the SHA-256 of the bytes as received and compare with the manifest's `sha256`. Different: discard.
3. **Parse and validate** (section 4). Any problem: discard, keep what is installed, and say why. Nothing is half-installed.
4. **Self-test** (section 5): run the conformance vectors through *this runtime's own* forward pass. Any difference: discard.
5. **Install** by writing the pack to the runtime's own storage. On every later start, run steps 3 and 4 again on what is stored (a stored file can be damaged or edited).
6. **Use it in shadow mode only** (section 6).

Updating is the same steps with the new `latest`; install the new pack only when it is valid and different from the installed one (`version`, `integrity.sha256`), and keep the old one until the new one has passed.

Implementations: **JavaScript, in the Zod PWA** (`github.com/zodagent/zod-pwa`: `src/client/runtime/browser-hub/model-pack.js` with this repository's `pack.js`, off until the person switches it on, shadow only) and the **reference** in this repository (`src/client/runtime/micro/blind/pack.js`). The **Zod daemon (Go)** has one, merged into `main` of `github.com/zodagent/zod-daemon` (pull request 1, merge `0ea28a5`: package `modelpack/`, command `zod-daemon model status | install | remove | auto`); it is in no released daemon yet (the latest release, 0.8.3, predates it). It passes all 24 conformance vectors, and it is where sections 4 and 5 were made precise. Section 8 is what a further runtime needs.

## 3. The pack

```jsonc
{
  "format": "zod-model-pack/1",
  "name": "blind-controller",                   // a lowercase slug, at most 40 characters
  "version": "1.0.0",                           // x.y.z
  "description": "...",
  "status": {
    "mode": "shadow-only",                      // "shadow-only" | "promoted"; "promoted" must agree with promoted: true
    "promoted": false,
    "gates": { "G1": "pass", "G6": "fail", "G9": "not-demonstrated", "...": "..." },
    "note": "why it is shadow-only"
  },
  "protocol": { "sense": "core", "hash": "<64 hex>" },   // what the 48 inputs and 21 outputs mean (section 4)
  "network": {
    "shape": { "inputs": 48, "hidden": 13, "outputs": 21, "stateless": true },
    "trainable": 931,                           // the weights that were trained (1,100 numbers are stored: the 169 recurrent ones are unused when stateless)
    "layout": "...", "weights": [ 1100 numbers ]
  },
  "integrity": { "sha256": "<64 hex>", "of": "..." },    // hash of the weights, canonical text (section 4)
  "provenance": { "variant": "S-core", "seed": 207, "validation": { }, "trainingRevision": { }, "training": { }, "...": "..." },
  "conformance": [ { "observation": [48], "legal": { "ops": [16], "targets": [[3] x 16], "agents": [2] }, "logits": [21], "order": { "op": 0, "target": 0, "agent": 0 } } ]
}
```

## 4. Validation

All of these, before the pack is used. The reference is `validatePack`.

- It is a JSON object; `format` is exactly `zod-model-pack/1`; `name` matches `^[a-z0-9-]{1,40}$`; `version` is `x.y.z`.
- `status.mode` is `shadow-only` or `promoted`, and `status.promoted` agrees with it. **A runtime that has not been told otherwise treats every pack as shadow-only whatever it says** (section 6).
- `protocol.sense` is one of `core`, `hist`, `full`, `oracle`; `shape.inputs` equals the number of inputs of that sense in the runtime's own protocol (48 for `core`); `shape.outputs` is 21; `shape.hidden` is an integer in 1..512; `stateless` is a boolean.
- `weights` is a list of exactly `inputs·hidden + hidden·hidden + hidden + hidden·outputs + outputs` numbers (1,100 here), at most 100,000; every one is a finite number with absolute value at most 1000. `trainable` is that count minus `hidden·hidden` when stateless.
- **Protocol hash.** `protocol.hash` must equal the runtime's own hash of its protocol: the SHA-256 (hex) of the JSON text of
  `{"senseVersion":1,"actVersion":1,"sense":<sense>,"slots":3,"agents":2,"classes":4,"outputs":21,"ops":[[name, takesTarget, takesAgent] x 16],"features":[[name, lo, hi] x inputs]}`
  with the keys in that order and the lists in the order of [`protocol.js`](src/client/runtime/micro/blind/protocol.js). A runtime that builds its observation differently from the one the pack was trained on has a different hash and refuses the pack: this is what stops a pack being fed inputs that mean something else. **Only a runtime that implements the protocol of [SENSORY_PROTOCOL.md](research/blind-controller/SENSORY_PROTOCOL.md) (the same inputs, in the same order, scaled the same way) can pass it.**
- **Weights hash.** `integrity.sha256` equals the SHA-256 (hex) of the weights written as text: each weight with exactly six decimals as JavaScript's `toFixed(6)` writes them, `-0.000000` written `0.000000`, joined with `,` and no spaces. **Rounding of an exact tie matters:** `toFixed` rounds a value that is exactly halfway at the seventh decimal up (away from zero; 0.0078125 gives `0.007813`), whereas Go's `strconv.FormatFloat(w, 'f', 6, 64)` rounds it to even (`0.007812`). The weights of the shipped pack are already rounded to six decimals, so the two agree on them, but a runtime that wants the same bytes for *any* pack must round ties half away from zero (the daemon does this with `math/big`; 27 of 518 cross-check values differ from `FormatFloat`, all 518 match `toFixed`).
- `conformance` has 1 to 64 vectors; each has an `observation` of `inputs` finite numbers, `legal` (16 booleans for the orders, 16 lists of 3 booleans for the targets of each order, 2 booleans for the agents; the reference `validatePack` checks only the lengths, a runtime should check that every entry is a boolean, as the daemon does), 21 finite `logits` and an `order` of three integers.

## 5. The forward pass, and the conformance test

One call, from an observation `x` (length `inputs`) and a hidden state `h` (length `hidden`, **all zeros at the start of every call when `stateless` is true**, and carried from one call to the next otherwise):

```
p = 0
for j in 0..hidden-1:
    a = 0
    for i in 0..inputs-1:  a += w[p++] * x[i]
    for i in 0..hidden-1:  a += w[p++] * h[i]          # a stateless network has h = 0 here: these weights contribute nothing
    next[j] = max(-1, min(1, a + w[p++]))              # hard clip: no exp, no tanh, so every engine gives the same bits
h = next
for k in 0..outputs-1:
    a = 0
    for j in 0..hidden-1:  a += w[p++] * h[j]
    out[k] = a + w[p++]                                # raw scores
```

All arithmetic is IEEE double precision in exactly this order of summation, **with no fused multiply-add**: on some architectures (arm64, ppc64, s390x) a compiler may turn `a += w * x` into one rounding, which gives different last bits (in Go, wrap each product in `float64(...)`, which forbids it; in C, `-ffp-contract=off`). The 1e-9 conformance tolerance absorbs a one-ulp difference in the scores, not a changed layout. **Decoding an order** from `out` and the legal lists: `out[0..15]` score the operations, `out[16..18]` the three target slots, `out[19..20]` the two agents. The operation is the index with the highest score among those that are legal (the first one on a tie); the target is the best legal slot *for that operation* if the operation takes a target, else 0; the agent is the best free agent if the operation takes one, else 0. If no operation is legal there is no order: the reference throws, and a runtime should treat it as "no proposal" (in the simulator `wait` is always legal). (Reference: `decodeOrder` in [`controller.js`](src/client/runtime/micro/blind/controller.js).)

**Conformance:** for each vector, the forward pass on `observation` must give `logits` to within `1e-9` in every entry, and the decoded order must equal `order` exactly. The vectors are real decision points of the champion on development seeds (levels 3 to 10). This test catches a forward pass that differs in layout, order of summation, clipping or decoding, and a pack whose weights were altered and re-hashed (the logits would not match). It does **not** catch a pack that was altered together with its vectors; see section 7.

## 6. What a runtime may do with it

- **Shadow only.** Build the observation from what the real harness exposes, run the network, and **record** the order it proposes next to what the harness actually did. Do not let it act. This holds for every pack until a gate on the real harness has been demonstrated and a person has changed the runtime to trust it: `status.mode = "promoted"` is information, not permission.
- **Missing is zero.** A signal the harness does not give is 0 with its group flag off, never a made-up default. Where a runtime can supply only part of the inputs, the proposals are of little value (in the shipped shadow run, 61 of 75 inputs were missing and the controller proposed the same order every time). Count and report the share of inputs it could actually supply.
- **No outbound traffic except the download.** Running the pack makes no network call. Never log or send what the controller sees.
- **A switch.** The person turns it on; it is off by default.

## 7. Security model, stated honestly

A pack is validated data: bounded size, finite bounded numbers, a fixed shape, no code, no URLs the runtime follows. The worst a malicious pack can do is make shadow proposals that are wrong, which nothing acts on. `integrity.sha256` covers only the weights; `status`, `description` and `provenance` are covered only by the file's SHA-256 in the manifest, so a pack edited to say `"promoted"` still validates. That is why a runtime ignores `status.mode` for deciding whether it may act (section 6). A runtime must also refuse a pack whose `protocol.sense` it cannot supply: `oracle` is a *privileged* sense (it reads the hidden kind of each objective, which no real harness has) and exists only for the information-value experiment. There is **no signature**: the hash in the manifest protects against corruption in transit, not against someone who can change both the manifest and the pack in the repository; the protection against that is the repository's own access control. A stronger scheme (a signing key held outside the repository, or the runtime pinning an expected `sha256`) is the next step before any pack is ever trusted to act.

## 8. For a Go (or any other) runtime

1. Implement the protocol of [SENSORY_PROTOCOL.md](research/blind-controller/SENSORY_PROTOCOL.md) and compute the protocol hash of section 4 from your own table; it must equal the pack's.
2. Implement the forward pass and decoding above. Parse JSON numbers as `float64`.
3. Make `model/packs/blind-controller-1.0.0.pack.json` pass: the weights hash, then all 24 conformance vectors. Until it does, you have not implemented the same function.
4. Install, then run in shadow mode with the same rules as the PWA.

The protocol is versioned (`senseVersion`, `actVersion` in the hash). A change to what any input means is a new protocol, a new hash and a new pack.
