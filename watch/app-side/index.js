import {BaseSideService} from '../compat/zml-side.js'
function read(key){
 let v=settings.settingsStorage.getItem(key)
 if(typeof v!=='string')return ''
 try{let j=JSON.parse(v);if(typeof j==='string')return j}catch(e){}
 return v
}
async function pull(){
 const endpoint=read('relayV2').trim().replace(/\/+$/,'')
 const token=read('tokenV2').trim()
 if(!/^https:\/\/[a-z0-9.-]+(?::\d+)?$/i.test(endpoint)||!/^[a-f0-9]{64}$/.test(token))throw Error('Pair phone in Zepp')
 const r=await fetch({url:endpoint+'/api/session',method:'GET',headers:{Authorization:'Bearer '+token,Accept:'application/json'}})
 if(r.status===404)throw Error('Start navigation on phone')
 if(r.status>=400)throw Error('Phone relay unavailable')
 const p=typeof r.body==='string'?JSON.parse(r.body):r.body
 if(!p||p.v!==2||typeof p.at!=='number'||!Array.isArray(p.line))throw Error('Invalid phone update')
 return p
}
AppSideService(BaseSideService({
 onRequest(req,res){
  if(req.method!=='PULL'){res(null,{ok:false,error:'Unknown request'});return}
  pull().then(frame=>res(null,{ok:true,frame})).catch(e=>res(null,{ok:false,error:String(e.message||'Relay unavailable').slice(0,70)}))
 }
}))
