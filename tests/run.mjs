// Runs every check on the skill. Usage: node tests/run.mjs [skillDir]
// placement/ holds historical designs with semantic ids added; their shapes are unchanged.
import { execFile } from 'node:child_process'
import { access, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
const here = dirname(fileURLToPath(import.meta.url)), skill = resolve(process.argv[2] ?? join(here, '../piggy-doru'))
const sharp = createRequire(join(skill, 'package.json'))('sharp')
const out = await mkdtemp(join(tmpdir(), 'piggy-'))
let failed = 0, total = 0
const report = (ok, name, note = '') => { total++; if (!ok) failed++; console.log((ok ? 'pass ' : 'FAIL ') + name.padEnd(30) + note) }
const render = (file, name, motion = 'still') => new Promise(done =>
  execFile(process.execPath, [join(skill, 'scripts/render.mjs'), file, motion, join(out, name)], (error, stdout, stderr) => done({ ok: !error, stdout, stderr })))
async function design(name, { coat = '', head = '', defs = '', root = '', motion } = {}) {
  const file = join(out, name + '-design.svg')
  await writeFile(file, `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 554 554" ${root}>\n<defs>${defs}</defs>\n<!-- coat -->\n${coat}\n<!-- head -->\n${head}\n</svg>\n`)
  return render(file, name, motion)
}
const gif = async name => {
  if (!await exists(name + '.gif')) return { meta: { pages: 0, delay: [0] }, data: Buffer.alloc(0), info: {} }
  const image = sharp(await readFile(join(out, name + '.gif')), { animated: true })
  const [meta, { data, info }] = await Promise.all([image.metadata(), image.clone().removeAlpha().raw().toBuffer({ resolveWithObject: true })])
  return { meta, data, info }
}
// Read through a buffer: Windows cannot delete a file that sharp still holds open.
const size = async file => { try { const { width, height } = await sharp(await readFile(join(out, file))).metadata(); return width + 'x' + height } catch { return 'missing' } }
const exists = file => access(join(out, file)).then(() => true, () => false)

// ---- placement warnings on historical designs
const kimi = ['headwear', 'neckline', 'waistband', 'lower-garment', 'bodice', 'drape']
const cases = {
  'kimi-black-gold': kimi, 'kimi-black-gold-chin-collar': kimi, 'gray-upright': kimi, 'gray-rotated': ['drape'],
  'codex-black-gold': [], 'purple-dress-v1': [], 'purple-dress-v3': [], 'green-vest': [], 'crown-only': [], 'gray-good': [], 'gray-fan': [],
}
async function placement() {
  const reach = {}
  await Promise.all(Object.entries(cases).map(async ([name, want]) => {
    const { ok, stdout, stderr } = await render(join(here, 'placement', name + '.svg'), name)
    const got = [...new Set([...stderr.matchAll(/Placement warning: ([a-z-]+):/g)].map(m => m[1]))]
    reach[name] = Number(stdout.match(/ to (\d+) units past the hip/)?.[1])
    report(ok && /Placement checked/.test(stdout) && [...want].sort().join() === [...got].sort().join(), name, got.length ? 'warns: ' + got.join(', ') : 'no warnings')
  }))
  // The silhouette numbers must separate a fan skirt from one that wraps the hip.
  for (const [flat, round] of [['gray-fan', 'gray-good'], ['purple-dress-v3', 'purple-dress-v1']])
    report(reach[flat] > reach[round] * 1.5, 'reach ' + flat, reach[flat] + ' against ' + reach[round])
}

// ---- clips, masks and patterns measure the same as the plain shape
async function paint() {
  const d = 'M363 81C440 70 540 150 545 260C548 340 470 400 328 409C408 328 418 172 363 81Z', box = '<rect x="280" y="50" width="274" height="380" '
  const skirt = inner => `<g id="lower-garment">${inner}</g>`
  const [plain, ...others] = await Promise.all([
    design('plain', { coat: skirt(`<path d="${d}"/>`) }),
    design('clip', { defs: `<clipPath id="c"><path d="${d}"/></clipPath>`, coat: skirt(box + 'clip-path="url(#c)"/>') }),
    design('mask', { defs: `<mask id="c"><path fill="#fff" d="${d}"/></mask>`, coat: skirt(box + 'mask="url(#c)"/>') }),
    design('pattern', { defs: '<pattern id="c" width="9" height="9" patternUnits="userSpaceOnUse"><rect width="9" height="9" fill="#a8f"/></pattern>', coat: skirt(`<path fill="url(#c)" d="${d}"/>`) }),
  ])
  others.forEach((r, i) => report(r.ok && plain.ok && r.stdout === plain.stdout, 'paint ' + ['clip', 'mask', 'pattern'][i], r.stdout.match(/adds .*/)?.[0] ?? r.stderr.match(/Error: .*/)?.[0]))
}

// ---- motion groups: nesting, attributes and quotes must not change a single pixel
async function motion() {
  const a = '<rect fill="#546" x="198" y="400" width="80" height="50"/>', b = '<rect fill="#546" x="198" y="450" width="80" height="14"/>', bare = s => s.replace('fill="#546" ', '')
  const forms = { flat: `<g id="sleeve-near">${a}${b}</g>`, nested: `<g id="sleeve-near"><g>${a}</g>${b}</g>`, attributes: `<g fill="#546" id='sleeve-near'><g><g>${bare(a)}</g></g>${bare(b)}</g>`, inside: `<g id="bodice"><g id="sleeve-near"><g>${a}</g>${b}</g></g>` }
  await Promise.all(['walk', 'jump'].map(async m => {
    await Promise.all(Object.entries(forms).map(([k, coat]) => design(k + m, { coat, motion: m })))
    const [flat, ...rest] = await Promise.all(Object.keys(forms).map(k => gif(k + m + '-' + m)))
    rest.forEach((g, i) => report(g.data.length > 0 && g.data.equals(flat.data), m + ' group ' + Object.keys(forms)[i + 1], 'same frames as a flat group'))
  }))
}

// ---- tight socks stay on the leg, and timing is what the motion promises
async function socks() {
  const coat = '<g id="sock-far"><path fill="#0040ff" stroke="#0040ff" stroke-width="4" d="M305 401L307 436Q308 459 337 458C361 457 369 441 368 385Z"/></g><g id="sock-near"><path fill="#0040ff" stroke="#0040ff" stroke-width="4" d="M377 394.7C407 394 406 410 405.4 437C404 459 447 476 468 449Q471 445 471.5 437L477 378Z"/></g>'
  await Promise.all(Object.entries({ idle: 64, blink: 64, walk: 32, jump: 40 }).map(async ([m, count]) => {
    await design('socks' + m, { coat, motion: m })
    const { meta, data, info } = await gif('socks' + m + '-' + m), bare = new Set()
    for (let p = 0; p < meta.pages; p++) for (let y = 426; y < 554; y++) for (let x = 306; x < 554; x++) {
      const i = ((p * 554 + y) * info.width + x) * info.channels
      if ([[255, 168, 167], [255, 210, 177]].some(q => q.every((v, k) => Math.abs(v - data[i + k]) < 25))) bare.add(p)
    }
    // GIF merges identical frames, so the total is what counts.
    const sheet = await size('socks' + m + '-check.png'), ms = meta.delay.reduce((s, n) => s + n)
    report(ms === count * 40 && meta.loop === 0, m + ' timing', ms + ' ms, loops forever')
    if (m === 'walk' || m === 'jump') report(!bare.size, m + ' tight socks', bare.size + ' frames show bare leg')
    report(sheet === '1200x1600', m + ' check sheet', sheet)
  }))
}

// ---- inputs that must work, and inputs that must be refused with a clear reason
async function inputs() {
  const cloth = '<rect x="198" y="400" width="80" height="60"/>'
  const refuse = {
    'offset text': [{ root: 'data-eyes-y="up"' }, /data-eyes-y must be a number/], 'offset empty': [{ root: 'data-nose-y=""' }, /data-nose-y must be a number/],
    'face overlap': [{ root: 'data-eyes-y="60"' }, /Check facial offsets/], 'detached sleeve': [{ coat: '<g id="sleeve-near"><rect x="400" y="100" width="40" height="40"/></g>' }, /Detached motion group: sleeve-near/],
    'sleeve not a group': [{ coat: cloth.replace('<rect', '<rect id="sleeve-near"') }, /must be a <g>/], 'empty part': [{ coat: '<g id="waistband"></g>' }, /Empty or off-canvas part: waistband/],
    'duplicate id': [{ coat: '<g id="nose">' + cloth + '</g>' }, /Duplicate SVG id: nose/], 'missing reference': [{ coat: cloth.replace('<rect', '<rect fill="url(#gone)"') }, /Missing SVG reference: gone/],
    'raster image': [{ coat: '<image href="a.png"/>' }, /Expected vector costume/],
  }
  await Promise.all([
    ...Object.entries(refuse).map(async ([name, [parts, reason]], i) => { const r = await design('refuse' + i, parts); report(!r.ok && reason.test(r.stderr), 'refuse ' + name, r.stderr.match(/Error: .*/)?.[0] ?? 'was accepted') }),
    (async () => {
      const r = await design('decimal', { root: 'data-eyes-y="-20.5" data-nose-y="4"', coat: cloth }), svg = r.ok ? await readFile(join(out, 'decimal.svg'), 'utf8') : ''
      report(r.ok && /id="eyes" transform="translate\(0 -20.5\)"/.test(svg) && /id="nose" transform="translate\(0 4\)"/.test(svg), 'offset decimal', '-20.5 and 4 applied')
      const sheet = await size('decimal-check.png')
      report(sheet === '1200x1000', 'still check sheet', sheet)
    })(),
    (async () => { const r = await render('bare', 'bare'); report(r.ok && await exists('bare.png') && !await exists('bare-check.png'), 'bare pig', 'svg and png only') })(),
  ])
}

try { await Promise.all([placement(), paint(), motion(), socks(), inputs()]) } finally { await rm(out, { recursive: true, force: true }) }
console.log(`${total - failed} of ${total} passed`)
if (failed) process.exit(1)
