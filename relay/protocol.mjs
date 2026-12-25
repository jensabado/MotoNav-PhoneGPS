const statuses=new Set(['waiting','live','offroute','arrived','stopped']);
const kinds=new Set(['straight','left','right','uturn','roundabout','finish','other']);
export const tokenPattern=/^[a-f0-9]{64}$/;
export const ttl=15000;
export function packet(input,now=Date.now()){
  if(!input||input.v!==2||!statuses.has(input.status)||!kinds.has(input.kind)||!Number.isFinite(input.at)||Math.abs(now-input.at)>30000||!Array.isArray(input.line)||input.line.length>80)return null;
  const val=(v,max)=>v===null||(Number.isFinite(v)&&v>=0&&v<=max);
  if(!val(input.distance,1e7)||!val(input.remaining,1e7)||!val(input.seconds,1e7)||!val(input.speed,350))return null;
  if(!input.line.every(s=>Array.isArray(s)&&s.length===4&&s.every(n=>Number.isInteger(n)&&Math.abs(n)<=1000)))return null;
  // Allowlist fields; reject extra keys (e.g. latitude, longitude, or trip history).
  if(Object.keys(input).some(k=>!['v','status','at','kind','distance','remaining','seconds','speed','line'].includes(k)))return null;
  return input;
}
export function isFresh(p,now=Date.now()){return !!p&&now-p.at<=ttl&&now-p.at>=-30000}
