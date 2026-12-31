import { verifyFit, checkEdges, silhouette, checkSheet, findGroup } from './fit.mjs'
import sharp from 'sharp'
import { readFile, writeFile, mkdir } from 'node:fs/promises'
import { resolve, dirname } from 'node:path'

const [outfit='bare', motion='still', output='out/piggy'] = process.argv.slice(2)
if (!['idle','walk','jump','blink','still'].includes(motion)) throw Error('Use still, idle, blink, walk or jump')
if(outfit!=='bare' && !/\.svg$/i.test(outfit)) throw Error('Expected a design SVG path or bare')
let base = (await readFile(new URL('../assets/piggy.svg',import.meta.url),'utf8')).trim()
const design = outfit==='bare' ? new URL('../assets/blank.svg',import.meta.url) : resolve(outfit)
const costume = await readFile(design,'utf8')
const parts = costume.slice(costume.indexOf('>',costume.indexOf('<svg'))+1,costume.lastIndexOf('</svg>')).split(/<!-- (?:coat|head) -->/)
if(parts.length!==3 || /<(image|script|foreignObject)\b/i.test(costume)) throw Error('Expected vector costume with coat and head markers')
const [defs,coat,head] = parts
const viewBox=costume.match(/viewBox="([^"]+)"/)?.[1]
if(viewBox) base=base.replace('viewBox="0 0 554 554"','viewBox="'+viewBox+'"')
const bodyStart = base.indexOf('<path id="body"')
const faceStart = base.indexOf('<g fill="#e6508f">')
const legs = [...base.matchAll(/<path id="(leg-[^"]+|tail)"[^>]+\/>/g)]
const header=base.slice(0,base.indexOf('<g id="piggy"')).replace('<svg ','<svg xmlns:xlink="http://www.w3.org/1999/xlink" ')+defs
const face=base.slice(faceStart,base.lastIndexOf('</g>'))
const root=costume.match(/<svg\b[^>]*>/)?.[0] || ''
function placeFace(svg,part){
  const value=root.match(new RegExp('data-'+part+'-y=["\']([^"\']*)["\']'))?.[1]
  if(value===undefined) return svg
  const dy=Number(value)
  if(!value.trim() || !Number.isFinite(dy)) throw Error('data-'+part+'-y must be a number, got "'+value+'"')
  return dy?svg.replace('<g id="'+part+'"','<g id="'+part+'" transform="translate(0 '+dy+')"'):svg
}
const body=base.slice(bodyStart,faceStart)+coat+placeFace(placeFace(face,'eyes'),'nose')+head
const walk=motion==='walk', jump=motion==='jump', idle=motion==='idle'
const count=walk?32:jump?40:64
const round=n=>Math.round(n*1000)/1000
// Sample the same local transforms for SMIL and raster frames.
function draw(frame) {
  function move(content,type,fn){
    const at=i=>fn(2*Math.PI*(i%count)/count).map(round).join(' ')
    if(frame===null) return content
    const animated=frame==='svg'
    const values=animated ? Array.from({length:count+1},(_,i)=>at(i)) : []
    const anim=animated && new Set(values).size>1 ? '<animateTransform attributeName="transform" type="'+type+'" dur="'+count/25+'s" repeatCount="indefinite" values="'+values.join(';')+'"/>' : ''
    return '<g transform="'+type+'('+at(animated?0:frame)+')">'+anim+content+'</g>'
  }
  function scaleAt(content,x,y,fn){
    return '<g transform="translate('+x+' '+y+')">'+move('<g transform="translate('+(-x)+' '+(-y)+')">'+content+'</g>','scale',fn)+'</g>'
  }
  const air=t=>jump?Math.max(0,-Math.cos(t))**1.6:0
  const bob=t=>walk?-5*Math.sin(2*t)**2:0
  const squash=t=>idle?1+.016*Math.sin(t):jump?1-.055*Math.max(0,Math.sin(t*2))**4:1
  let torso=body.replace(/<ellipse id="eye-(left|right)"[^>]+\/>/g,(eye,side)=>
    scaleAt(eye,side==='left'?99:228,side==='left'?260.6:286.7,t=>[1,1-.928*Math.max(0,1-Math.abs(t-Math.PI)/.29)]))
  let feet=''
  for(const [path,id] of legs){
    if(id==='tail'){
      torso=move(path,'rotate',t=>[(idle||walk||jump)?11*Math.sin(2*t):0,454,124])+torso
      continue
    }
    const front=id.endsWith('front'), near=id.includes('near')
    const sign=front===near?1:-1
    const x=front?(near?236:122):(near?440:336)
    const y=front?412:383
    const hinge=piece=>move(move(piece,'rotate',t=>[walk?sign*14*Math.sin(t):air(t)*(front?12:-12),x,y]),
      'translate',t=>[0,walk?-14*Math.max(0,sign*Math.cos(t))**2:air(t)*8])
    feet+=hinge(path)
    // Socks cover the foot, so undo the torso bob and squash to stay on the leg.
    const grounded=piece=>scaleAt(move(hinge(piece),'translate',t=>[0,-bob(t)]),280,420,t=>[1,1/squash(t)])
    const group=(front?'sleeve-':'sock-')+(near?'near':'far')
    const at=findGroup(torso,group)
    if(at) torso=torso.slice(0,at[0])+(front?hinge:grounded)(torso.slice(...at))+torso.slice(at[1])
  }
  torso=scaleAt(torso,280,420,t=>[1,squash(t)])
  const pig=move(feet+move(torso,'translate',t=>[0,bob(t)]),'translate',t=>[0,-42*air(t)])
  return header+'<g id="piggy" fill="#ffd2b1">'+pig+'</g></svg>'
}
await mkdir(dirname(output),{recursive:true})
const src=draw(null)
await verifyFit(src)
await writeFile(output+'.svg',src)
const keyFrames=[]
await sharp(Buffer.from(src),{density:144}).png().toFile(output+'.png')
if(motion!=='still'){
  await writeFile(output+'-'+motion+'.svg',draw('svg'))
  const frames=[]
  for(let i=0;i<count;i++){
    const frame=await sharp(Buffer.from(draw(i))).ensureAlpha().raw().toBuffer({resolveWithObject:true})
    checkEdges(frame,i)
    frames.push(await sharp(frame.data,{raw:frame.info}).flatten({background:'#ffffff'}).removeAlpha().raw().toBuffer())
    if(i%(count/8)===0) keyFrames.push({data:frames[i],info:{width:554,height:554,channels:3}})
  }
  await sharp(Buffer.concat(frames),{raw:{width:554,height:554*count,pageHeight:554,channels:3}})
    .gif({loop:0,delay:Array(count).fill(40),dither:0,effort:4}).toFile(output+'-'+motion+'.gif')
}
if(outfit!=='bare') await writeFile(output+'-check.png',await checkSheet(src,await silhouette(src,base),keyFrames))
