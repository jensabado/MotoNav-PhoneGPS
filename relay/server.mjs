// Personal HTTPS relay prototype. Run behind an HTTPS reverse proxy.
// Only the newest relative navigation packet is stored in memory; no raw GPS.
import http from 'node:http';
import {createHash} from 'node:crypto';
import {packet,isFresh,tokenPattern} from './protocol.mjs';
const frames=new Map(), limit=256;
export function handler(req,res){
  const send=(code,obj)=>{res.writeHead(code,{'Content-Type':'application/json','Cache-Control':'no-store'});res.end(JSON.stringify(obj));};
  if(req.url!=='/api/session')return send(404,{error:'Not found'});
  const token=String(req.headers.authorization||'').replace(/^Bearer /,'');
  if(!tokenPattern.test(token))return send(401,{error:'Pairing token required'});
  const key=createHash('sha256').update(token).digest('hex');
  for(const [k,v] of frames)if(!isFresh(v))frames.delete(k);
  if(req.method==='GET'){const p=frames.get(key);return send(p?200:404,p||{error:'Waiting for phone'});}
  if(req.method==='DELETE'){frames.delete(key);return send(200,{ok:true});}
  if(req.method!=='POST')return send(405,{error:'Unsupported'});
  let bytes=0,body='';req.on('data',c=>{bytes+=c.length;if(bytes>12000){req.destroy();return}body+=c;});
  req.on('end',()=>{let p;try{p=packet(JSON.parse(body));}catch{}if(!p)return send(400,{error:'Invalid frame'});
    if(frames.size>=limit&&!frames.has(key))return send(429,{error:'Relay busy'});
    const prior=frames.get(key);if(prior&&p.at<prior.at)return send(409,{error:'Old update'});
    frames.set(key,p);send(200,{ok:true});});
}
if(process.argv[1]&&import.meta.url===new URL('file:'+process.argv[1]).href)http.createServer(handler).listen(Number(process.env.PORT||8080),process.env.HOST||'127.0.0.1',()=>console.log('MotoNav relay listening'));
