// Regenerates references/anatomy.png, references/wearing.png and the gray test cases from assets/anatomy.svg.
import { readFile, writeFile, mkdir } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'
const root = join(dirname(fileURLToPath(import.meta.url)), '..'), skill = join(root, 'piggy-doru')
const sharp = createRequire(join(skill, 'package.json'))('sharp')
const anatomy = await readFile(join(skill, 'assets/anatomy.svg'), 'utf8')
const A = id => anatomy.match(new RegExp('id="' + id + '"[^>]* d="([^"]+)"'))[1]
const base = await readFile(join(skill, 'assets/piggy.svg'), 'utf8')
const pig = base.slice(base.indexOf('<g id="piggy"'), base.lastIndexOf('</svg>'))
const body = pig.match(/<path id="body" d="([^"]+)"/)[1]
const faceAt = pig.indexOf('<g fill="#e6508f">')
const font = 'font-family="Microsoft YaHei, sans-serif" font-weight="700"'
const label = (x, y, t, c = '#333', s = 17) => `<text x="${x}" y="${y}" ${font} font-size="${s}" text-anchor="middle" fill="${c}" stroke="#fff" stroke-width="5" stroke-linejoin="round" paint-order="stroke">${t}</text>`
const defs = `<defs><clipPath id="clip"><path d="${body}"/></clipPath><marker id="tip" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="4.5" markerHeight="4.5" orient="auto"><path d="M0 0L10 5L0 10Z" fill="#1c5fd6"/></marker><marker id="tipg" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="4.5" markerHeight="4.5" orient="auto"><path d="M0 0L10 5L0 10Z" fill="#7a4bc2"/></marker></defs>`
const page = (inner, w = 720, h = 760, box = '-40 -70 634 669') => `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="${box}"><rect x="-100" y="-100" width="900" height="900" fill="#fff"/>${inner}</svg>`
const png = (svg, file) => sharp(Buffer.from(svg)).png({ compressionLevel: 9 }).toFile(file)

// ---- body coordinate map
const zone = (id, c, o = .5) => `<path d="${A(id)}" fill="${c}" opacity="${o}"/>`
const ring = (id, c) => `<path d="${A(id)}" fill="none" stroke="${c}" stroke-width="6" stroke-linecap="round" stroke-dasharray="14 9"/>`
const cuff = (x0, x1, y) => `<path d="M${x0} ${y}H${x1}" stroke="#b3261e" stroke-width="5" stroke-linecap="round" stroke-dasharray="9 7"/>`
const map = defs + pig + '<g clip-path="url(#clip)">' + zone('zone-hip', '#ffa62b') + zone('zone-chest', '#35c27a', .6) + zone('zone-shoulder-far', '#8a4fd8', .65) + zone('zone-shoulder-near', '#8a4fd8', .4) + '</g>' +
  zone('zone-crown', '#e2459a', .55) + ring('neck-line', '#1c5fd6') + ring('waist-line', '#c96a00') + cuff(86, 156, 458) + cuff(201, 274, 464) + cuff(303, 370, 432) + cuff(402, 477, 432) +
  label(196, 72, '头顶佩戴区', '#b01f70') + label(290, 62, '颈线', '#1c5fd6') + label(376, 62, '腰线', '#c96a00') + label(452, 240, '臀：下装', '#a65600') + label(352, 236, '躯干', '#444', 15) + label(352, 256, '侧面', '#444', 15) +
  label(172, 424, '前胸', '#0c7a45') + label(4, 408, '远侧肩', '#6a35b5', 15) + label(318, 372, '近侧肩', '#6a35b5', 15) + label(180, 543, '前腿 = 手臂', '#333') + label(392, 492, '后腿 = 腿', '#333') + label(520, 438, '袖口、鞋口参考', '#b3261e', 14) +
  '<path d="M60 -8H470" stroke="#1c5fd6" stroke-width="5" marker-end="url(#tip)"/>' + label(265, -24, '身体轴向：照片里从头到脚 = 小猪从左到右', '#1c5fd6', 19) +
  '<path d="M564 170V330" stroke="#7a4bc2" stroke-width="5" marker-end="url(#tipg)"/>' + label(548, 352, '重力始终向下', '#7a4bc2', 15)
await png(page(map), join(skill, 'references/anatomy.png'))

// ---- gray wearing examples. Shapes are deliberately plain so nobody copies a style from them.
const D = '#4a505b', M = '#868d99', L = '#b9bec6', XL = '#dfe2e7'
const g = (id, inner) => `<g id="${id}">${inner}</g>`
const p = (d, f, e = '') => `<path fill="${f}" ${e} d="${d}"/>`
const line = (d, c, w) => `<path fill="none" stroke="${c}" stroke-width="${w}" stroke-linecap="butt" d="${d}"/>`
const shoes = g('sock-far', p('M303 424H371V462H296V446Z', D)) + g('sock-near', p('M402 424H476V466H393V448Z', D))
const good = {
  coat: shoes + g('lower-garment', p('M363 81C446 84 512 134 530 238C540 332 520 392 472 414Q400 426 328 409C408 328 418 172 363 81Z', M)) +
    g('bodice', p('M288 84C332 150 340 264 290 330C246 380 150 397 84 384C54 376 31 354 22 312C2 356 20 398 90 418C168 446 250 446 328 409C408 328 418 172 363 81Q326 76 288 84Z', L)) +
    g('sleeve-far', p('M84 388Q120 372 160 388L158 456H86Z', M)) + g('sleeve-near', p('M196 384Q238 366 280 384L276 462H200Z', M)) +
    g('neckline', line(A('neck-line'), XL, 18)) + p('M152 386H188L180 434H160Z', D) + g('waistband', line(A('waist-line'), D, 17)) + g('drape', p('M386 256H416L424 446H384Z', XL)),
  head: g('headwear', `<g transform="translate(196 106) rotate(-20)">` + p('M-62 0H62V12H-62ZM-38 0L-34 -52H34L38 0Z', D) + '</g>'),
}
const upright = {
  coat: shoes + g('sleeve-far', p('M84 388Q120 372 160 388L158 456H86Z', M)) + g('sleeve-near', p('M196 384Q238 366 280 384L276 462H200Z', M)) + g('bodice', p('M282 140H400L392 262H290Z', L)) + g('neckline', p('M304 124H378V146H304Z', XL)) + p('M330 150H352V256H330Z', D) +
    g('lower-garment', p('M290 270H394L404 372H350L342 330L332 372H278Z', M)) + g('waistband', p('M288 256H394V276H288Z', D)) + g('drape', p('M300 276H374L376 470H298Z', XL)),
  head: g('headwear', p('M278 108H404V122H278ZM304 108L308 52H374L378 108Z', D)),
}
const rotated = {
  coat: shoes + g('lower-garment', p('M363 81C446 84 512 134 530 238C540 332 520 392 472 414Q400 426 328 409C408 328 418 172 363 81Z', M)) + good.coat.match(/<g id="bodice">.*?<\/g>/)[0] + p('M214 338H348V380H214Z', M) + p('M330 120H440V160H330Z', M) +
    g('neckline', line(A('neck-line'), XL, 18)) + g('waistband', line(A('waist-line'), D, 17)) + g('drape', p('M400 224H566V262H400Z', XL)),
  head: g('headwear', p('M60 128H74V262H60ZM60 158L8 162V228L60 232Z', D)),
}
const fan = {
  coat: good.coat.replace(/<g id="lower-garment">.*?<\/g>/, g('lower-garment', p('M363 81L456 120L588 316L560 420L328 409C408 328 418 172 363 81Z', M) + line('M404 170L560 284M408 230L574 352M392 304L564 398', D, 5))).replace(/<g id="drape">.*?<\/g>/, ''),
  head: good.head,
}
const wear = o => defs + pig.slice(0, faceAt) + o.coat + pig.slice(faceAt, pig.lastIndexOf('</g>')) + o.head + '</g>'
const panels = [[good, '✓ 沿身体轴向穿，垂饰向下落', '#0c7a45'], [upright, '✗ 在侧腹上画了一个站着的人', '#c62828'], [rotated, '✗ 连袖子、帽子和垂饰一起横了过来', '#c62828'], [fan, '✗ 裙子像扇子甩出去，没有包住臀部', '#c62828']]
const tiles = await Promise.all(panels.map(([o, t, c]) => sharp(Buffer.from(page(wear(o) + label(277, -28, t, c, 25), 560, 591))).png().toBuffer()))
await sharp({ create: { width: 1120, height: 1182, channels: 3, background: '#fff' } }).composite(tiles.map((input, i) => ({ input, left: i % 2 * 560, top: (i >> 1) * 591 }))).png({ compressionLevel: 9 }).toFile(join(skill, 'references/wearing.png'))

await mkdir(join(root, 'tests/placement'), { recursive: true })
for (const [name, o] of [['gray-good', good], ['gray-upright', upright], ['gray-rotated', rotated], ['gray-fan', fan]])
  await writeFile(join(root, 'tests/placement', name + '.svg'), `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-30 -60 690 690">\n<!-- coat -->\n${o.coat}\n<!-- head -->\n${o.head}\n</svg>\n`)
console.log('figures ok')
