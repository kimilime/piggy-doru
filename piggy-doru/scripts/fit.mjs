import sharp from 'sharp'
import {readFile} from 'node:fs/promises'

// Show one part only. Ancestor transforms still apply, and paint servers stay visible so clips, masks and patterns keep working.
const isolate=(svg,id)=>svg.replace(/<(clipPath|mask|pattern|marker)\b/g,'<$1 visibility="visible"')
  .replace('<svg ','<svg visibility="hidden" ')
  .replace(new RegExp('\\sid=["\']'+id+'["\']'),'$& visibility="visible"')

// Start and end of <g id="..."> including its matching close tag, so groups may hold groups.
export function findGroup(svg,id){
  const open=svg.match(new RegExp('<g\\b[^>]*\\sid=["\']'+id+'["\'][^>]*>'))
  if(!open||open[0].endsWith('/>'))return null
  let depth=0
  for(const tag of svg.slice(open.index).matchAll(/<(\/?)g\b[^>]*?(\/?)>/g)){
    if(tag[2])continue
    depth+=tag[1]?-1:1
    if(!depth)return [open.index,open.index+tag.index+tag[0].length]
  }
  return null
}

export function checkEdges({data,info:{width,height,channels}},frame='still'){
  const opaque=(x,y)=>data[(y*width+x+1)*channels-1]>127
  for(let i=0;i<Math.max(width,height);i++){
    if((i<width && (opaque(i,0)||opaque(i,height-1))) ||
       (i<height && (opaque(0,i)||opaque(width-1,i)))){
      console.warn('Artwork touches the canvas edge at '+frame+'. Check framing.')
      return
    }
  }
}

export async function verifyFit(svg){
  const ids=new Set()
  for(const [,id] of svg.matchAll(/\sid=["']([^"']+)["']/g)){
    if(ids.has(id))throw Error('Duplicate SVG id: '+id)
    ids.add(id)
  }
  for(const [,id] of svg.matchAll(/(?:href=["']#|url\(#)([^"')]+)[)"']/g)){
    if(!ids.has(id))throw Error('Missing SVG reference: '+id)
  }
  const render=src=>sharp(Buffer.from(src)).ensureAlpha().raw().toBuffer({resolveWithObject:true})
  const full=await render(svg)
  checkEdges(full)
  async function mask(id){
    const {data,info}=await render(isolate(svg,id))
    const pixels=new Uint8Array(info.width*info.height)
    let area=0
    for(let i=0;i<pixels.length;i++){
      if(data[(i+1)*info.channels-1]>8){pixels[i]=1;area++}
    }
    if(!area)throw Error('Empty or off-canvas part: '+id)
    return pixels
  }
  const overlap=(a,b)=>a.some((on,i)=>on&&b[i])
  const [eyes,nose,body]=await Promise.all(['eyes','nose','body'].map(mask))
  if(!overlap(eyes,body)||!overlap(nose,body)||overlap(eyes,nose))
    throw Error('Check facial offsets: eyes and nose should sit separately on the body')
  for(const [part,end] of [['sleeve','front'],['sock','back']])for(const side of ['far','near']){
    const group=part+'-'+side
    if(!ids.has(group))continue
    if(!findGroup(svg,group))throw Error('Motion group must be a <g> with artwork inside: '+group)
    const [cloth,leg]=await Promise.all([group,'leg-'+side+'-'+end].map(mask))
    if(!overlap(cloth,leg))throw Error('Detached motion group: '+group)
  }
  await checkPlacement(svg,ids,mask)
}

// Dark: the bare pig. Red: what the outfit adds outside it. Numbers are information, not limits.
export async function silhouette(svg,bare){
  const size=554
  const mask=async src=>{
    const {data,info}=await sharp(Buffer.from(src)).ensureAlpha().raw().toBuffer({resolveWithObject:true})
    return Uint8Array.from({length:info.width*info.height},(_,i)=>data[(i+1)*info.channels-1]>127?1:0)
  }
  const [full,pig]=await Promise.all([mask(svg),mask(bare)])
  const pixels=Buffer.alloc(size*size*3,255)
  let added=0,own=0
  for(let i=0;i<pig.length;i++){
    if(pig[i])own++
    else if(full[i])added++
    else continue
    pixels.set(pig[i]?[70,74,86]:[226,90,70],i*3)
  }
  let text='Silhouette: outfit adds '+Math.round(added/own*100)+'% outside the bare pig'
  if(/\sid=["']lower-garment["']/.test(svg)){
    const [vx,vy,vw]=svg.match(/viewBox="([^"]+)"/)[1].split(/[ ,]+/).map(Number), k=size/vw
    const [cloth,body]=await Promise.all(['lower-garment','body'].map(id=>mask(isolate(svg,id))))
    const reach=(m,a)=>{
      let far=0
      for(let r=0;r<400;r++){
        const x=Math.round((400+r*Math.cos(a)-vx)*k), y=Math.round((250+r*Math.sin(a)-vy)*k)
        if(x>=0&&y>=0&&x<size&&y<size&&m[y*size+x])far=r
      }
      return far
    }
    const past=[0,10,20,30,40,50,60].map(d=>d*Math.PI/180).map(a=>reach(cloth,a)-reach(body,a))
    text+='; lower-garment reaches '+Math.min(...past)+' to '+Math.max(...past)+' units past the hip'
  }
  console.log(text)
  return sharp(pixels,{raw:{width:size,height:size,channels:3}}).png().toBuffer()
}

// One picture for the visual review: white and dark backgrounds, silhouette, sticker sizes, then motion key frames.
export async function checkSheet(svg,outline,frames=[]){
  const white='#ffffff', dark='#23263a', art=Buffer.from(svg)
  const fit=(size,background)=>sharp(art,{density:144}).resize(size,size).flatten({background}).png().toBuffer()
  const block=(width,height,background)=>({create:{width,height,channels:3,background}})
  const place=async(input,left,top)=>({input:await input,left,top})
  const small=(left,background)=>[
    place(sharp(block(400,400,background)).png().toBuffer(),left,600),
    place(fit(160,background),left+50,720), place(fit(80,background),left+260,760)]
  const rows=Math.ceil(frames.length/4)
  return sharp(block(1200,1000+300*rows,white)).composite(await Promise.all([
    place(fit(600,white),0,0), place(fit(600,dark),600,0),
    place(sharp(outline).resize(400,400).png().toBuffer(),0,600), ...small(400,white), ...small(800,dark),
    ...frames.map(({data,info},i)=>place(sharp(data,{raw:info}).resize(300,300).png().toBuffer(),i%4*300,1000+300*Math.floor(i/4)))
  ])).png().toBuffer()
}

// Placement checks only warn: long skirts, wide brims and open necklines are valid designs.
const parts=['headwear','neckline','bodice','waistband','lower-garment','drape']

function sample(d,n=60){
  const v=d.match(/-?[0-9.]+/g).map(Number), segments=(v.length-2)/6
  return Array.from({length:n+1},(_,i)=>{
    const s=Math.min(segments-1,Math.floor(i/n*segments)), t=i/n*segments-s, u=1-t, p=v.slice(s*6,s*6+8)
    return [0,1].map(k=>u*u*u*p[k]+3*u*u*t*p[k+2]+3*u*t*t*p[k+4]+t*t*t*p[k+6])
  })
}

export async function checkPlacement(svg,ids,mask){
  const tagged=parts.filter(id=>ids.has(id))
  if(!tagged.length)return
  const anatomy=await readFile(new URL('../assets/anatomy.svg',import.meta.url),'utf8')
  const shape=id=>anatomy.match(new RegExp('id="'+id+'"[^>]* d="([^"]+)"'))[1]
  const box=svg.match(/viewBox="([^"]+)"/)[1]
  const [vx,vy,vw]=box.split(/[ ,]+/).map(Number), size=554, k=size/vw
  async function zone(id){
    const src='<svg xmlns="http://www.w3.org/2000/svg" width="554" height="554" viewBox="'+box+'"><path d="'+shape(id)+'"/></svg>'
    const {data,info}=await sharp(Buffer.from(src)).ensureAlpha().raw().toBuffer({resolveWithObject:true})
    return Uint8Array.from({length:info.width*info.height},(_,i)=>data[(i+1)*info.channels-1]>8?1:0)
  }
  // Share of a that lies inside b.
  const share=(a,b)=>{let all=0,hit=0;a.forEach((on,i)=>{if(on){all++;if(b[i])hit++}});return all?hit/all:0}
  // Share of a body ring that has cloth within reach, in body units.
  const follows=(m,line,rx,ry)=>{
    const points=sample(shape(line))
    return points.filter(([x,y])=>{
      const cx=(x-vx)*k, cy=(y-vy)*k
      for(let py=Math.max(0,Math.ceil(cy-ry*k));py<=Math.min(size-1,cy+ry*k);py++)
        for(let px=Math.max(0,Math.ceil(cx-rx*k));px<=Math.min(size-1,cx+rx*k);px++)if(m[py*size+px])return true
      return false
    }).length/points.length
  }
  const m=Object.fromEntries(await Promise.all(tagged.map(async id=>[id,await mask(id)])))
  const warnings=[], pct=n=>Math.round(n*100)+'%'
  const expect=(ok,text)=>{if(!ok)warnings.push(text)}
  if(m.headwear){
    const n=share(m.headwear,await zone('zone-head'))
    expect(n>=.5,'headwear: only '+pct(n)+' is over the head. The head ends at the neck line, left of the back.')
  }
  if(m.neckline){
    const n=follows(m.neckline,'neck-line',36,36)
    expect(n>=.4,'neckline: follows only '+pct(n)+' of the neck line, which runs behind the near ear and under the snout.')
  }
  for(const id of ['waistband','lower-garment'])if(m[id]){
    const n=follows(m[id],'waist-line',60,2)
    expect(n>=.6,id+': wraps only '+pct(n)+' of the waist line, which runs from the back to the belly.')
  }
  if(m.bodice)for(const side of ['far','near']){
    const area=await zone('zone-shoulder-'+side), cloth=m.neckline?m.bodice.map((on,i)=>on||m.neckline[i]):m.bodice
    const n=share(area,cloth)
    expect(n>=.25,'bodice: covers only '+pct(n)+' of the '+side+' shoulder.')
  }
  if(m.drape){
    let x0=size,x1=0,y0=size,y1=0
    m.drape.forEach((on,i)=>{if(on){const x=i%size,y=(i-x)/size;x0=Math.min(x0,x);x1=Math.max(x1,x);y0=Math.min(y0,y);y1=Math.max(y1,y)}})
    expect(x1-x0<=1.3*(y1-y0),'drape: wider than it is long. Hanging pieces fall down from their anchor, whatever the body axis.')
    const body=await mask('body')
    for(const id of ['leg-far-back','leg-near-back','leg-far-front','leg-near-front']){
      const leg=(await mask(id)).map((on,i)=>on&&!body[i]?1:0), n=share(leg,m.drape)
      expect(n<.9,'drape: hides '+pct(n)+' of '+id+'.')
    }
  }
  const missing=parts.filter(id=>!ids.has(id))
  console.log('Placement checked: '+tagged.join(', ')+(missing.length?'. Not tagged: '+missing.join(', '):''))
  for(const text of warnings)console.warn('Placement warning: '+text)
}
