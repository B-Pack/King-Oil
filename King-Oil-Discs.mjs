// Server only. Proposed layout v1, not a transcription. Run node King-Oil-Discs.mjs to verify.
// Map each board hole to a distinct {ring,slot} using calibrated board coordinates.
// Ring 0 innermost, slot 0 north, clockwise. Persist version and three settings per game.
import { randomInt } from 'node:crypto'
import { pathToFileURL } from 'node:url'
export const version = 'proposal-1'
export const newSettings = () => [randomInt(12),randomInt(12),randomInt(12)]
// Fixed reproducible tooling seed. Balance each 4-slot rotation class.
// Prefer gaps touching other gaps to produce short clusters.
let seed=1974
function pick(n){seed=(Math.imul(seed,1664525)+1013904223)>>>0;return Math.floor(seed/4294967296*n)}
function pattern(layer,r){
  const row=Array(48).fill(1)
  const start=pick(4)
  for(let i=0;i<[6,8,12][layer];i++){
    const phase=(start+i)%4
    const candidates=[]
    for(let j=phase;j<48;j+=4)if(row[j]){
      candidates.push(j)
      if(!row[(j+47)%48]||!row[(j+1)%48]) candidates.push(j,j,j)
    }
    row[candidates[pick(candidates.length)]]=0
  }
  return row.join('')
}
export const masks=Object.freeze([0,1,2].map(l=>Object.freeze(Array.from({length:7},(_,r)=>pattern(l,r)))))
const outcomes=['shallow','medium','deep','dry']
export const costs={shallow:2000,medium:4000,deep:6000,dry:6000}
function valid(n,max){return Number.isInteger(n)&&n>=0&&n<max}
export function drill({ring,slot},settings){
  if(!valid(ring,7)||!valid(slot,48)||!Array.isArray(settings)||settings.length!==3||![...settings].every(n=>valid(n,12)))throw Error('Invalid hole or settings')
  for(let l=0;l<3;l++)if(masks[l][ring][(slot+48-4*settings[l])%48]==='0')return outcomes[l]
  return 'dry'
}
// Supply the actual board mapping to rerun the audit on playable holes only.
export function audit(sites){
  if(!sites.length||new Set(sites.map(s=>s.ring+','+s.slot)).size!==sites.length)throw Error('Missing or duplicate sites')
  const maps=new Set(),counts=[0,0,0,0],dry=[]
  for(let a=0;a<12;a++)for(let b=0;b<12;b++)for(let c=0;c<12;c++){
    let signature='',d=0
    for(const site of sites){
      const i=outcomes.indexOf(drill(site,[a,b,c]))
      signature+=i;counts[i]++;if(i===3)d++
    }
    maps.add(signature);dry.push(d)
  }
  const total=sites.length*1728
  return {sites:sites.length,total,distinctMaps:maps.size,percent:Object.fromEntries(outcomes.map((k,i)=>[k,100*counts[i]/total])),dryRange:[Math.min(...dry),Math.max(...dry)],meanCost:counts.reduce((s,n,i)=>s+n*costs[outcomes[i]],0)/total}
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  console.log(audit(Array.from({length:336},(_,i)=>({ring:Math.floor(i/48),slot:i%48}))))
}
