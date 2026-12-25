import {parseDestination,validPoint,buildRoute,project,guidance,maneuverLabel,meters,bearing,xy} from './route.js';
const ENDPOINT='https://valhalla1.openstreetmap.de';
export const emptyPacket=(status='waiting',now=Date.now())=>({v:2,status,at:now,kind:'other',distance:null,remaining:null,seconds:null,speed:null,line:[]});
export function toPosition(location) {
  const c=location?.coords;
  const p={lat:c?.latitude,lon:c?.longitude};
  if(!validPoint(p)||!Number.isFinite(location?.timestamp)||Date.now()-location.timestamp>20000) return null;
  if(Number.isFinite(c.accuracy)&&c.accuracy>100) return null;
  return {...p,speed:Number.isFinite(c.speed)&&c.speed>=0?Math.round(c.speed*3.6):null,
    heading:Number.isFinite(c.heading)&&c.heading>=0?c.heading*Math.PI/180:null,at:location.timestamp};
}
export async function getRoute(origin,destination,fetcher=fetch) {
  if(!validPoint(origin)||!validPoint(destination))throw Error('Invalid route endpoints');
  const req={locations:[{lat:origin.lat,lon:origin.lon},destination],costing:'motorcycle',costing_options:{motorcycle:{use_highways:0.15,use_tolls:0.05}},units:'kilometers',language:'en-US'};
  const r=await fetcher(ENDPOINT+'/route?json='+encodeURIComponent(JSON.stringify(req)),{headers:{Accept:'application/json'}});
  if(!r.ok)throw Error('Route service unavailable');
  const j=await r.json(),trip=j.trip,leg=trip?.legs?.[0];if(!leg?.shape||!Array.isArray(leg.maneuvers))throw Error('No route');
  return {shape:leg.shape,maneuvers:leg.maneuvers.map(m=>({index:m.begin_shape_index,type:m.type,road:m.street_names?.[0]||'',instruction:m.instruction||''})),seconds:trip.summary.time,destination};
}
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
function clip(a,b) {
  let lo=0,hi=1;const dx=b[0]-a[0],dy=b[1]-a[1];
  for(const [p,q] of [[-dx,a[0]+1],[dx,1-a[0]],[-dy,a[1]+1],[dy,1-a[1]]]){
    if(!p){if(q<0)return null;continue}const r=q/p;
    if(p<0){if(r>hi)return null;lo=Math.max(lo,r)}else{if(r<lo)return null;hi=Math.min(hi,r)}
  }
  const pt=t=>[Math.round(clamp(a[0]+t*dx,-1,1)*1000),Math.round(clamp(a[1]+t*dy,-1,1)*1000)];
  return [...pt(lo),...pt(hi)];
}
export function frameRoute(route,pos,match,heading) {
  const radius=175, segments=[];
  const mapPoint=p=>{const [x,y]=xy(p,pos);return [(x*Math.cos(heading)-y*Math.sin(heading))/radius,-(x*Math.sin(heading)+y*Math.cos(heading))/radius]};
  for(let i=Math.max(0,match.segment-35);i<Math.min(route.points.length-1,match.segment+150);i++){
    const segment=clip(mapPoint(route.points[i]),mapPoint(route.points[i+1]));
    if(segment)segments.push(segment);if(segments.length>=80)break;
  }
  return segments;
}
export function advance(routeData,pos,previous={},now=Date.now()) {
  const route=buildRoute(routeData),match=project(route,pos,previous.match);
  if(!match)return {packet:emptyPacket('waiting',now),match:null,offCount:0,heading:0};
  const heading=pos.heading??(previous.pos&&meters(previous.pos,pos)>5?bearing(previous.pos,pos):previous.heading??0);
  const offCount=match.distance>70?(previous.offCount||0)+1:0;
  if(offCount>=1)return {packet:emptyPacket('offroute',now),match,offCount,heading,pos};
  const g=guidance(route,match),arrived=g.remaining<25&&meters(pos,routeData.destination)<35;
  if(arrived)return {packet:emptyPacket('arrived',now),match,offCount:0,heading,pos};
  return {match,offCount,heading,pos,packet:{
    v:2,at:now,status:'live',kind:maneuverLabel(g.next.type),
    distance:Math.round(g.distance),remaining:Math.round(g.remaining),seconds:Math.round(g.seconds),
    speed:pos.speed,line:frameRoute(route,pos,match,heading),
    // No location, street name, destination, or route history is sent to the relay.
  }};
}
export const destinationFromText=parseDestination;
function gpsFromGeocode(value){
  const chars='ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/', out=[];
  let bits=0,acc=0;
  for(const c of value){if(c==='=')break;const n=chars.indexOf(c);if(n<0)return null;acc=(acc<<6)|n;bits+=6;if(bits>=8){bits-=8;out.push((acc>>bits)&255)}}
  if(out.length<10||out[0]!==0x15||out[5]!==0x1d)return null;
  const int=i=>(out[i]|out[i+1]<<8|out[i+2]<<16|out[i+3]<<24)/1000000;
  const p={lat:int(1),lon:int(6)};return validPoint(p)?p:null;
}
export function parseExpanded(text){
  const p=parseDestination(text);if(p)return p;
  let u;try{u=new URL(String(text).trim())}catch{return null}
  if(u.protocol!=='https:'||!['maps.google.com','www.google.com','google.com','maps.google.com.ph','www.google.com.ph'].includes(u.hostname))return null;
  const d=u.searchParams.get('daddr');if(d){const match=parseDestination(d);if(match)return match}
  // Google Maps directions short-link redirects may encode the destination as
  // the final geocode entry. Do not mistake saddr (origin) for destination.
  const code=u.searchParams.get('geocode')?.split(';');if(d&&code?.length>=2)return gpsFromGeocode(code.at(-1));
  return null;
}
export async function resolveDestination(text,fetcher=fetch){
  const p=parseExpanded(text);if(p)return p;
  let u;try{u=new URL(String(text).trim())}catch{return null}
  if(u.protocol!=='https:'||u.hostname!=='maps.app.goo.gl')return null;
  try{const r=await fetcher(u.href,{method:'GET'});return parseExpanded(r.url)}catch{return null}
}
