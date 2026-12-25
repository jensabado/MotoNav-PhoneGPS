import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import {parseExpanded,resolveDestination,getRoute,advance,toPosition,emptyPacket} from '../mobile/lib/engine.js';
import {buildRoute} from '../mobile/lib/route.js';
import {packet,isFresh} from '../relay/protocol.mjs';
import {handler} from '../relay/server.mjs';
// Synthetic geometry near (0,0), not an actual route or real person's location.
const origin={lat:0,lon:0},dest={lat:0.002,lon:0.002};
function encodeShape(points){
 let prev=[0,0], result='';
 for(const point of points) for(let i=0;i<2;i++){
  const value=Math.round(point[i]*1e6),delta=value-prev[i];prev[i]=value;
  let n=delta<0?~(delta<<1):delta<<1;
  while(n>=32){result+=String.fromCharCode((32|(n&31))+63);n>>=5}
  result+=String.fromCharCode(n+63);
 }
 return result;
}
const fixture={trip:{summary:{time:90},legs:[{
 shape:encodeShape([[0,0],[0.001,0],[0.002,0],[0.002,0.002]]),
 maneuvers:[{type:3,begin_shape_index:0,instruction:'Start'},{type:10,begin_shape_index:2,instruction:'Turn right'},{type:4,begin_shape_index:3,instruction:'Arrive'}]
}]}};
const fetcher=async()=>({ok:true,json:async()=>fixture});
test('accept exact coordinates and reject camera center',()=>{
 assert.deepEqual(parseExpanded('0.001, 0.002'),{lat:0.001,lon:0.002});
 assert.equal(parseExpanded('https://maps.google.com/maps/@0.0,0.0,15z'),null);
});
test('expand a Maps short redirect, select destination not origin',async()=>{
 const encode=p=>{const b=Buffer.alloc(10);b[0]=0x15;b[5]=0x1d;b.writeInt32LE(Math.round(p.lat*1e6),1);b.writeInt32LE(Math.round(p.lon*1e6),6);return b.toString('base64')};
 const redirected='https://maps.google.com/?geocode='+encodeURIComponent(encode(origin)+';'+encode(dest))+'&daddr=Example';
 assert.deepEqual(parseExpanded(redirected),dest);
 assert.deepEqual(await resolveDestination('https://maps.app.goo.gl/test',async()=>({url:redirected})),dest);
});
test('create map packet with synthetic Valhalla fixture; no GPS in serialized relay packet',async()=>{
 const data=await getRoute(origin,dest,fetcher),route=buildRoute(data);
 const now=Date.now(),state=advance(data,{...route.points[0],heading:0,speed:23}, {},now);
 assert.equal(state.packet.status,'live');assert.ok(state.packet.line.length>0);assert.equal(state.packet.speed,23);
 assert.ok(packet(state.packet,now));assert.ok(!JSON.stringify(state.packet).includes('lat'));
 assert.equal(packet({...state.packet,latitude:0},now),null);
 assert.equal(isFresh(state.packet,now+16000),false);
 const off=advance(data,{lat:0.01,lon:0.01,heading:0,speed:20},state,now);
 assert.equal(off.packet.status,'offroute');assert.equal(off.packet.line.length,0);
});
test('reject stale or inaccurate fixes',()=>{
 assert.equal(toPosition({timestamp:Date.now()-30000,coords:{latitude:0,longitude:0}}),null);
 assert.equal(toPosition({timestamp:Date.now(),coords:{latitude:0,longitude:0,accuracy:150}}),null);
});
test('relay isolates tokens, rejects invalid packets and expires frames logically',async()=>{
 const s=http.createServer(handler);await new Promise(resolve=>s.listen(0,'127.0.0.1',resolve));
 const url='http://127.0.0.1:'+s.address().port+'/api/session', a='a'.repeat(64),b='b'.repeat(64);
 const req=(method,t,p)=>fetch(url,{method,headers:{Authorization:'Bearer '+t,'Content-Type':'application/json'},...(p?{body:JSON.stringify(p)}:{})});
 try{
 assert.equal((await req('GET','bad')).status,401);
 assert.equal((await req('POST',a,emptyPacket())).status,200);
 assert.equal((await req('GET',a)).status,200);
 assert.equal((await req('GET',b)).status,404);
 assert.equal((await req('POST',a,{...emptyPacket(),lat:0})).status,400);
 assert.equal((await req('POST',a,emptyPacket('waiting',Date.now()-16000))).status,409);
 assert.equal((await req('DELETE',a)).status,200);
 assert.equal((await req('GET',a)).status,404);
 }finally{s.close()}
});
