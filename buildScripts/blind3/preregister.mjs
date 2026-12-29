// Pre-registration: record, before the final evaluation exists, which gates and which frozen controller it will be judged by (hashes, time, code revision). The file is then COMMITTED
// to git, which is what anchors it; evaluate.mjs refuses to run unless the pre-registration is committed and matches the files it names.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { args, openLog, revision, sha256 } from '../blind/lib.mjs'
import { EXPERIMENT3, V2_DIR } from './design.mjs'

const a = args()
const dir = a.dir ?? EXPERIMENT3
if (existsSync(join(dir, 'logs/final/LOCK.json'))) throw new Error('the final evaluation has already run: it is too late to pre-register')
const sel = JSON.parse(readFileSync(join(dir, 'checkpoints/selected.json'), 'utf8'))
const rec = {
  type: 'preregistration',
  at: new Date().toISOString(),
  gatesHash: sha256(readFileSync(join(dir, 'gates.json'), 'utf8')),
  championHash: sel.champion.weightsHash,
  champion: sel.champion.id,
  referenceHash: sha256(readFileSync(join(V2_DIR, 'checkpoints/reference.json'), 'utf8')), // the v2 hand-written reference: the file evaluate.mjs plays against (v3 trains no reference of its own)
  revision: revision(),
  finalSeeds: 'LEDGER3.final in buildScripts/blind3/design.mjs',
}
mkdirSync(join(dir, 'reports'), { recursive: true })
writeFileSync(join(dir, 'reports/preregistration.json'), JSON.stringify(rec, null, 1))
openLog(join(dir, 'logs/preregistration.jsonl')).write(rec)
console.log(`pre-registered: gates ${rec.gatesHash.slice(0, 12)}, champion ${rec.champion} (${rec.championHash}); now commit it`)
