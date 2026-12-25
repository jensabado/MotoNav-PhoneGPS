// Pure JavaScript, shared by Zepp device, side service and host tests.
export const R = 6371000
const rad = Math.PI / 180
export function validPoint(p) {
  return !!p && Number.isFinite(p.lat) && Number.isFinite(p.lon) &&
    p.lat >= -90 && p.lat <= 90 && p.lon >= -180 && p.lon <= 180
}
export function meters(a,b) {
  const dLat=(b.lat-a.lat)*rad, dLon=(b.lon-a.lon)*rad
  const v=Math.sin(dLat/2)**2+Math.cos(a.lat*rad)*Math.cos(b.lat*rad)*Math.sin(dLon/2)**2
  return 2*R*Math.asin(Math.min(1,Math.sqrt(Math.max(0,v))))
}
export function xy(p,origin) {
  return [(p.lon-origin.lon)*rad*R*Math.cos(origin.lat*rad),(p.lat-origin.lat)*rad*R]
}
export function bearing(a,b) {
  const [x,y]=xy(b,a);return Math.atan2(x,y)
}
export function decodeShape(s) {
  if (typeof s !== 'string' || s.length > 180000) throw Error('Route too large')
  let i=0, lat=0,lon=0; const result=[]
  function next() {
    let value=0,shift=0,b
    do {
      if(i>=s.length || shift>30) throw Error('Invalid route geometry')
      b=s.charCodeAt(i++)-63
      if(b<0 || b>63) throw Error('Invalid route geometry')
      value|=(b&31)<<shift; shift+=5
    }while(b>=32)
    return value&1?~(value>>1):value>>1
  }
  while(i<s.length) {
    lat+=next();lon+=next()
    const p={lat:lat/1e6,lon:lon/1e6}
    if(!validPoint(p))throw Error('Invalid route coordinate')
    result.push(p)
  }
  if(result.length<2)throw Error('Empty route')
  return result
}
function getCoord(str) {
  const m=String(str).trim().match(/^([-+]?\d{1,3}(?:\.\d+)?)\s*,\s*([-+]?\d{1,3}(?:\.\d+)?)$/)
  if(!m)return null
  const p={lat:Number(m[1]),lon:Number(m[2])}
  return validPoint(p)?p:null
}
export function parseDestination(input) {
  const s=String(input||'').trim()
  let p=getCoord(s)
  if(p)return p
  if(!/^https:\/\/(?:www\.|maps\.)?google\.(?:com|com\.ph)\/|^https:\/\/maps\.app\.goo\.gl\//i.test(s))return null
  let u=s;try{u=decodeURIComponent(s.replace(/\+/g,' '))}catch(e){}
  const q=u.match(/[?&](?:destination|query|q)=([^&#]+)/i)
  if(q && (p=getCoord(q[1]))) return p
  const d=u.match(/!3d([-+]?\d+(?:\.\d+)?)!4d([-+]?\d+(?:\.\d+)?)/)
  // A place pin's coordinates are distinct from @lat,lon map camera center.
  if(d && /\/maps\/place\//i.test(u))return getCoord(d[1]+','+d[2])
  const direct=u.match(/\/maps\/search\/([-+]?\d+(?:\.\d+)?),([-+]?\d+(?:\.\d+)?)(?:[/?#]|$)/i)
  if(direct)return getCoord(direct[1]+','+direct[2])
  return null
}
export function buildRoute(data) {
  const points=decodeShape(data.shape)
  const cumulative=[0]
  for(let i=1;i<points.length;i++)cumulative.push(cumulative[i-1]+meters(points[i-1],points[i]))
  const maneuvers=(data.maneuvers||[]).filter(m=>Number.isInteger(m.index)&&m.index>=0&&m.index<points.length).map(m=>({...m,at:cumulative[m.index]})).sort((a,b)=>a.at-b.at)
  if(!maneuvers.length)throw Error('No guidance')
  return {points,cumulative,maneuvers,total:cumulative[cumulative.length-1],seconds:Math.max(0,Number(data.seconds)||0),destination:data.destination}
}
export function project(route,pos,prev) {
  let best=null
  // Search near last matched progress first to avoid jumping to overlapping roads.
  const start=prev?Math.max(0,prev.segment-35):0
  const end=prev?Math.min(route.points.length-1,prev.segment+160):route.points.length-1
  function search(lo,hi) {
    for(let i=lo;i<hi;i++){
      const a=xy(route.points[i],pos),b=xy(route.points[i+1],pos)
      const dx=b[0]-a[0],dy=b[1]-a[1],den=dx*dx+dy*dy
      const t=den?Math.max(0,Math.min(1,-(a[0]*dx+a[1]*dy)/den)):0
      const distance=Math.hypot(a[0]+t*dx,a[1]+t*dy)
      const progress=route.cumulative[i]+(route.cumulative[i+1]-route.cumulative[i])*t
      const score=distance+(prev&&progress<prev.progress-45?30:0)
      if(!best||score<best.score)best={distance,progress,segment:i,score}
    }
  }
  search(start,end)
  if(!best || best.distance>140)search(0,route.points.length-1)
  return best
}
export function guidance(route,match) {
  const p=match.progress, remaining=Math.max(0,route.total-p)
  // Do not advance past a maneuver until the matched point has crossed it.
  const next=route.maneuvers.find(m=>m.at>p+7)||route.maneuvers[route.maneuvers.length-1]
  const seconds=route.total>0?route.seconds*remaining/route.total:0
  return {next,distance:Math.max(0,next.at-p),remaining,seconds}
}
export function fmtDist(m){
  return m>=1000?(m/1000).toFixed(m<10000?1:0)+' km':Math.round(m/10)*10+' m'
}
export function maneuverLabel(type){
  if([9,10,11,18,20,23,37].includes(type))return 'right'
  if([14,15,16,19,21,24,38].includes(type))return 'left'
  if(type===12||type===13)return 'uturn'
  if([1,2,3,7,8,17,22,25].includes(type))return 'straight'
  if(type===26||type===27)return 'roundabout'
  if(type===4||type===5||type===6)return 'finish'
  return 'other'
}
