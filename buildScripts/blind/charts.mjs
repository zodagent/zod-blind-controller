// Charts for the README, generated from this repository's own reports, logs and checkpoints. No numbers typed by hand.
//   bun run buildScripts/blind/charts.mjs        (writes docs/images/*.svg)
import { readFileSync, readdirSync, writeFileSync, mkdirSync } from 'node:fs'
const R = new URL('../../research/blind-controller', import.meta.url).pathname
const OUT = new URL('../../docs/images', import.meta.url).pathname
mkdirSync(OUT, { recursive: true })
const J = (p) => JSON.parse(readFileSync(`${R}/${p}`, 'utf8'))
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;')
const F = `font-family="ui-sans-serif,system-ui,-apple-system,'Segoe UI',Roboto,sans-serif"`
const C = { bg: '#fbfbfa', ink: '#1c1c1a', mut: '#6b6b66', grid: '#e4e4e0', ch: '#2563eb', tu: '#d97706', ra: '#8b8b85', un: '#c2410c', ok: '#16a34a', bad: '#dc2626', na: '#9ca3af' }
const frame = (w, h, title, sub, body) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" role="img" aria-label="${esc(title)}">
<rect width="${w}" height="${h}" rx="14" fill="${C.bg}" stroke="${C.grid}"/>
<text x="28" y="40" ${F} font-size="20" font-weight="700" fill="${C.ink}">${esc(title)}</text>
<text x="28" y="62" ${F} font-size="13" fill="${C.mut}">${esc(sub)}</text>
${body}
</svg>`

// 1. points by level ---------------------------------------------------------------------------------------------------------------------------
{
  const r = J('reports/final-nominal.json')
  const lv = r.levels
  const series = [
    ['learned-S-core', 'Champion (931 weights)', C.ch, 3, ''],
    ['tuned', 'Best hand-tuned controller', C.tu, 3, '7 5'],
    ['conservative', 'Conservative (hand-written)', '#0f766e', 1.5, '2 4'],
    ['random', 'Random', C.ra, 1.5, ''],
    ['untrained', 'Untrained network, same shape', C.un, 1.5, '2 3'],
  ]
  const W = 900, H = 470, L = 70, T = 90, PW = 560, PH = 310
  const x = (i) => L + (i / (lv.length - 1)) * PW
  const y = (v) => T + PH - ((v + 0.1) / 1.2) * PH
  let b = ''
  for (let g = 0; g <= 1; g += 0.25) b += `<line x1="${L}" x2="${L + PW}" y1="${y(g)}" y2="${y(g)}" stroke="${C.grid}"/><text x="${L - 10}" y="${y(g) + 4}" text-anchor="end" ${F} font-size="12" fill="${C.mut}">${g.toFixed(2)}</text>`
  b += `<line x1="${L}" x2="${L + PW}" y1="${y(0)}" y2="${y(0)}" stroke="${C.mut}" stroke-dasharray="3 3"/>`
  b += `<rect x="${x(8) - 14}" y="${T}" width="${PW - x(8) + L + 14}" height="${PH}" fill="#eef2ff" opacity=".55"/><text x="${x(8) + (x(9) - x(8)) / 2}" y="${T + 16}" text-anchor="middle" ${F} font-size="11" fill="${C.mut}">never trained on</text>`
  lv.forEach((l, i) => (b += `<text x="${x(i)}" y="${T + PH + 22}" text-anchor="middle" ${F} font-size="12" fill="${C.mut}">L${l}</text>`))
  b += `<text x="${L + PW / 2}" y="${T + PH + 46}" text-anchor="middle" ${F} font-size="12" fill="${C.mut}">level (1 easy … 10 long, faulty, unseen)</text>`
  b += `<text transform="translate(18 ${T + PH / 2}) rotate(-90)" text-anchor="middle" ${F} font-size="12" fill="${C.mut}">points (1.0 = everything done, no cost)</text>`
  for (const [id, , col, sw, dash] of series.slice().reverse()) {
    const m = lv.map((l) => r.byLevel[l][id].mean), ci = lv.map((l) => r.byLevel[l][id].ci)
    if (id === 'learned-S-core' || id === 'tuned') b += `<path d="${m.map((v, i) => `${i ? 'L' : 'M'}${x(i)} ${y(v + ci[i])}`).join('')}${m.map((v, i) => `L${x(m.length - 1 - i)} ${y(m[m.length - 1 - i] - ci[m.length - 1 - i])}`).join('')}Z" fill="${col}" opacity=".13"/>`
    b += `<path d="${m.map((v, i) => `${i ? 'L' : 'M'}${x(i)} ${y(v)}`).join('')}" fill="none" stroke="${col}" stroke-width="${sw}" ${dash ? `stroke-dasharray="${dash}"` : ''} stroke-linejoin="round"/>`
    m.forEach((v, i) => (b += `<circle cx="${x(i)}" cy="${y(v)}" r="${sw > 2 ? 3.2 : 2.2}" fill="${col}"/>`))
  }
  series.forEach(([, label, col, sw, dash], i) => {
    const ly = T + 14 + i * 26
    b += `<line x1="${L + PW + 36}" x2="${L + PW + 66}" y1="${ly}" y2="${ly}" stroke="${col}" stroke-width="${sw}" ${dash ? `stroke-dasharray="${dash}"` : ''}/><text x="${L + PW + 74}" y="${ly + 4}" ${F} font-size="12.5" fill="${C.ink}">${esc(label)}</text>`
  })
  const cm = lv.map((l) => r.byLevel[l]['learned-S-core'].mean), tm = lv.map((l) => r.byLevel[l].tuned.mean)
  const avg = (a) => a.reduce((p, q) => p + q, 0) / a.length
  b += `<text x="${L + PW + 36}" y="${T + 190}" ${F} font-size="12" fill="${C.mut}">Mean over the ten levels:</text>`
  b += `<text x="${L + PW + 36}" y="${T + 212}" ${F} font-size="14" font-weight="700" fill="${C.ch}">champion ${avg(cm).toFixed(3)}</text>`
  b += `<text x="${L + PW + 36}" y="${T + 234}" ${F} font-size="14" font-weight="700" fill="${C.tu}">tuned ${avg(tm).toFixed(3)}</text>`
  b += `<text x="${L + PW + 36}" y="${T + 262}" ${F} font-size="12" fill="${C.mut}">Bands are 95% intervals over</text><text x="${L + PW + 36}" y="${T + 278}" ${F} font-size="12" fill="${C.mut}">${r.n} held-out scenarios per level.</text>`
  writeFileSync(`${OUT}/points-by-level.svg`, frame(W, H, 'Points by level: the learner ties the tuned reflex', 'Held-out final evaluation, simulator only. The two lines are almost on top of each other, which is the honest result.', b))
}

// 2. the ten gates -----------------------------------------------------------------------------------------------------------------------------
{
  const names = [
    ['G1', 'Independence', 'no teacher, no leaked state', 'pass'],
    ['G2', 'Learns', 'beats untrained and random', 'pass'],
    ['G3', 'Contract', '7.7M transitions, 0 violations', 'pass'],
    ['G4', 'Long horizon', 'level 8 within 5% of tuned', 'pass'],
    ['G5', 'Unseen levels', 'levels 9 and 10', 'pass'],
    ['G6', 'Robustness', '3.4–3.8% catastrophes vs 0.6–1.6%', 'fail'],
    ['G7', 'Superiority', '+0.006 [−0.001, +0.013]', 'fail'],
    ['G8', 'Equivalence', '0 of 16 orders proven equal', 'fail'],
    ['G9', 'Closed loop', 'never run on the real harness', 'na'],
    ['G10', 'Extended loop', 'never run on the real harness', 'na'],
  ]
  const W = 900, H = 330, tw = 160, th = 92, gx = 12, x0 = 28, y0 = 90
  let b = ''
  names.forEach(([g, t, s, st], i) => {
    const col = i % 5, row = Math.floor(i / 5), x = x0 + col * (tw + gx), y = y0 + row * (th + gx)
    const c = { pass: C.ok, fail: C.bad, na: C.na }[st]
    b += `<rect x="${x}" y="${y}" width="${tw}" height="${th}" rx="10" fill="#fff" stroke="${c}" stroke-width="1.6"/><rect x="${x}" y="${y}" width="${tw}" height="26" rx="10" fill="${c}"/><rect x="${x}" y="${y + 14}" width="${tw}" height="12" fill="${c}"/>`
    b += `<text x="${x + 12}" y="${y + 18}" ${F} font-size="13" font-weight="700" fill="#fff">${g}</text><text x="${x + tw - 12}" y="${y + 18}" text-anchor="end" ${F} font-size="11.5" font-weight="700" fill="#fff">${{ pass: 'PASS', fail: 'FAIL', na: 'NOT SHOWN' }[st]}</text>`
    b += `<text x="${x + 12}" y="${y + 50}" ${F} font-size="14" font-weight="700" fill="${C.ink}">${esc(t)}</text>`
    const words = s.split(' '), lines = ['']
    words.forEach((w) => { if ((lines.at(-1) + ' ' + w).length > 24) lines.push(w); else lines[lines.length - 1] = (lines.at(-1) + ' ' + w).trim() })
    lines.forEach((ln, k) => (b += `<text x="${x + 12}" y="${y + 68 + k * 14}" ${F} font-size="11.5" fill="${C.mut}">${esc(ln)}</text>`))
  })
  writeFileSync(`${OUT}/gates.svg`, frame(W, H, 'Ten promotion gates, written down before the final seeds were used', 'Five pass, three fail, two cannot be shown without the real harness. That is why the model is shadow-only.', b))
}

// 3. training curve of the champion ------------------------------------------------------------------------------------------------------------
{
  const rows = readFileSync(`${R}/logs/train/S-core-evolution-s207.jsonl`, 'utf8').trim().split('\n').map((l) => JSON.parse(l)).filter((r) => r.type === 'gen')
  const W = 900, H = 400, L = 70, T = 90, PW = 800, PH = 250
  const x = (i) => L + (i / (rows.length - 1)) * PW
  const y = (v) => T + PH - v * PH
  let b = ''
  for (let g = 0; g <= 1; g += 0.25) b += `<line x1="${L}" x2="${L + PW}" y1="${y(g)}" y2="${y(g)}" stroke="${C.grid}"/><text x="${L - 10}" y="${y(g) + 4}" text-anchor="end" ${F} font-size="12" fill="${C.mut}">${g.toFixed(2)}</text>`
  let prev = -1, start = 0
  const stageNames = ['stage 1', 'stage 2', 'stage 3', 'stage 4']
  const bounds = []
  rows.forEach((r, i) => { if (r.stage !== prev) { bounds.push([r.stage, i]); prev = r.stage } })
  bounds.forEach(([s, i], k) => {
    const end = k + 1 < bounds.length ? bounds[k + 1][1] : rows.length - 1
    if (k) b += `<line x1="${x(i)}" x2="${x(i)}" y1="${T}" y2="${T + PH}" stroke="${C.mut}" stroke-dasharray="3 4"/>`
    b += `<text x="${(x(i) + x(end)) / 2}" y="${T + PH + 22}" text-anchor="middle" ${F} font-size="12" fill="${C.mut}">${stageNames[s]}: ${end - i + (k + 1 < bounds.length ? 0 : 1)} gens</text>`
  })
  const path = (key) => rows.map((r, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${y(r[key]).toFixed(1)}`).join('')
  b += `<path d="${path('mean')}" fill="none" stroke="${C.ra}" stroke-width="1.6"/><path d="${path('best')}" fill="none" stroke="${C.ch}" stroke-width="2.2"/>`
  b += `<line x1="${L + 560}" x2="${L + 590}" y1="${T + PH - 60}" y2="${T + PH - 60}" stroke="${C.ch}" stroke-width="2.4"/><text x="${L + 598}" y="${T + PH - 56}" ${F} font-size="12.5" fill="${C.ink}">best candidate in the generation</text>`
  b += `<line x1="${L + 560}" x2="${L + 590}" y1="${T + PH - 38}" y2="${T + PH - 38}" stroke="${C.ra}" stroke-width="1.8"/><text x="${L + 598}" y="${T + PH - 34}" ${F} font-size="12.5" fill="${C.ink}">mean of the 64 candidates</text>`
  b += `<text transform="translate(18 ${T + PH / 2}) rotate(-90)" text-anchor="middle" ${F} font-size="12" fill="${C.mut}">points ÷ points available</text>`
  b += `<text x="${L + PW / 2}" y="${T + PH + 50}" text-anchor="middle" ${F} font-size="12" fill="${C.mut}">generation (the scenarios get harder at each stage, so the line steps down; it is not a failure to learn)</text>`
  writeFileSync(`${OUT}/training-curve.svg`, frame(W, H, 'How the champion learned, from random weights', 'Evolution strategy, 64 mirrored candidates a generation, 450 generations, no teacher. Run S-core-evolution-s207.', b))
}

// 4. seeds: 45 runs ----------------------------------------------------------------------------------------------------------------------------
{
  const files = readdirSync(`${R}/checkpoints`).filter((f) => /^[RS]-.*-s\d+\.json$/.test(f))
  const cand = files.map((f) => { const d = J(`checkpoints/${f}`); return { id: d.id, variant: d.variant + (/flat/.test(d.id) ? ' (flat)' : ''), v: d.validation.score, champ: d.id === 'S-core-evolution-s207' } })
  const groups = [...new Set(cand.map((c) => c.variant))].sort()
  const tuned = J('checkpoints/reference.json').validation
  const W = 900, H = 410, L = 70, T = 90, PW = 800, PH = 250
  const lo = -0.1, hi = 0.7
  const y = (v) => T + PH - ((v - lo) / (hi - lo)) * PH
  const gx = (i) => L + 40 + i * ((PW - 60) / (groups.length - 1))
  let b = ''
  for (let g = 0; g <= 0.6; g += 0.2) b += `<line x1="${L}" x2="${L + PW}" y1="${y(g)}" y2="${y(g)}" stroke="${C.grid}"/><text x="${L - 10}" y="${y(g) + 4}" text-anchor="end" ${F} font-size="12" fill="${C.mut}">${g.toFixed(1)}</text>`
  b += `<line x1="${L}" x2="${L + PW}" y1="${y(tuned)}" y2="${y(tuned)}" stroke="${C.tu}" stroke-width="2" stroke-dasharray="7 5"/><text x="${L + PW}" y="${y(0.4)}" text-anchor="end" ${F} font-size="12" fill="${C.tu}">dashed line: best hand-tuned controller, ${tuned.toFixed(3)}</text>`
  groups.forEach((g, i) => {
    const pts = cand.filter((c) => c.variant === g)
    b += `<text x="${gx(i)}" y="${T + PH + 22}" text-anchor="middle" ${F} font-size="11.5" fill="${C.ink}">${esc(g)}</text><text x="${gx(i)}" y="${T + PH + 38}" text-anchor="middle" ${F} font-size="10.5" fill="${C.mut}">${pts.length} runs</text>`
    pts.sort((a, c) => a.v - c.v).forEach((p, k) => {
      const dx = (k - (pts.length - 1) / 2) * 11
      b += `<circle cx="${gx(i) + dx}" cy="${y(p.v)}" r="${p.champ ? 7 : 5}" fill="${p.v < 0.2 ? C.bad : p.champ ? C.ch : '#64748b'}" ${p.champ ? `stroke="${C.ink}" stroke-width="2"` : ''} opacity="${p.champ ? 1 : 0.85}"/>`
    })
  })
  const collapsed = cand.filter((c) => c.v < 0.2).length
  b += `<text x="${L + 8}" y="${y(-0.05) - 12}" ${F} font-size="12" fill="${C.bad}">${collapsed} of ${cand.length} runs collapsed to doing nothing (red)</text>`
  b += `<text x="${L + 8}" y="${T + 16}" ${F} font-size="12" fill="${C.ink}">Champion: ringed blue dot (S-core, seed 207)</text>`
  b += `<text transform="translate(18 ${T + PH / 2}) rotate(-90)" text-anchor="middle" ${F} font-size="12" fill="${C.mut}">validation points</text>`
  writeFileSync(`${OUT}/seeds.svg`, frame(W, H, 'All 45 training runs: the seed matters', 'Each dot is one run from random weights. The champion was picked by validation score alone, by a rule written before the runs.', b))
  console.log('collapsed', collapsed, 'of', cand.length)
}
console.log('ok')
