import * as ui from '@zos/ui'
import {setPageBrightTime,resetPageBrightTime,setWakeUpRelaunch} from '@zos/display'
import {BasePage} from '../compat/zml-page.js'
const C={bg:0x09151c,panel:0x172b36,white:0xf6faf9,muted:0x9cb6c4,accent:0x41d7b7,blue:0x60b8ff,warn:0xffb85c}
function txt(x,y,w,h,size,color,value){return ui.createWidget(ui.widget.TEXT,{x,y,w,h,text_size:size,color,text:value,align_h:ui.align.CENTER_H,align_v:ui.align.CENTER_V,text_style:ui.text_style.ELLIPSIS})}
function label(w,s){w.setProperty(ui.prop.TEXT,String(s))}
function dist(m){if(m==null||!isFinite(m))return '--';return m>=1000?(m/1000).toFixed(1)+' km':Math.round(m/10)*10+' m'}
function line(c,a,b,color,width){c.setPaint({color:color,line_width:width});c.drawLine({x1:Math.round(a[0]),y1:Math.round(a[1]),x2:Math.round(b[0]),y2:Math.round(b[1]),color:color})}
function path(c,points,color,width){for(let i=1;i<points.length;i++)line(c,points[i-1],points[i],color,width)}
function arrow(c,kind){
 c.clear({x:0,y:0,w:88,h:80})
 let p=null
 if(kind==='left')p=[[59,70],[59,34],[21,34]]
 else if(kind==='right')p=[[28,70],[28,34],[66,34]]
 else if(kind==='uturn')p=[[58,70],[58,21],[23,21],[23,54]]
 else if(kind==='straight')p=[[44,69],[44,17]]
 else if(kind==='finish'){c.drawCircle({center_x:44,center_y:37,radius:23,color:C.accent});return}
 else if(kind==='roundabout'){c.setPaint({color:C.accent,line_width:7});c.strokeCircle({center_x:44,center_y:38,radius:22,color:C.accent});return}
 else return
 path(c,p,C.accent,8)
 const a=p[p.length-2],b=p[p.length-1],d=Math.atan2(b[1]-a[1],b[0]-a[0])
 for(let s=-1;s<=1;s+=2)line(c,b,[b[0]-19*Math.cos(d+s*.7),b[1]-19*Math.sin(d+s*.7)],C.accent,7)
}
Page(BasePage({
 build(){
  this.active=false;this.busy=false;this.frame=null;this.error='Tap Connect';this.seq=0;this.lastPoll=0;this.lastLight=0;this.dead=false
  ui.createWidget(ui.widget.FILL_RECT,{x:0,y:0,w:466,h:466,color:C.bg})
  this.status=txt(75,26,316,36,20,C.accent,'MOTONAV / PHONE GPS')
  this.arrow=ui.createWidget(ui.widget.CANVAS,{x:70,y:65,w:88,h:80})
  this.distance=txt(158,63,242,82,48,C.white,'--')
  this.road=txt(47,145,372,30,22,C.white,'Phone GPS display')
  ui.createWidget(ui.widget.FILL_RECT,{x:42,y:181,w:382,h:165,color:C.panel,radius:20})
  this.map=ui.createWidget(ui.widget.CANVAS,{x:48,y:185,w:370,h:157})
  this.info=txt(58,207,350,110,20,C.muted,'Tap Connect')
  this.meta=txt(65,349,336,33,22,C.white,'-- km   /   -- min')
  this.speed=txt(90,378,286,21,17,C.muted,'Speed --  ·  © OSM')
  this.connect=ui.createWidget(ui.widget.BUTTON,{x:111,y:403,w:150,h:39,radius:20,normal_color:0x1c806e,press_color:0x266d61,text:'CONNECT',text_size:16,click_func:()=>this.start()})
  ui.createWidget(ui.widget.BUTTON,{x:270,y:403,w:85,h:39,radius:20,normal_color:0x283d4c,press_color:0x344f61,text:'STOP',text_size:16,click_func:()=>this.stop()})
  this.timer=setInterval(()=>this.tick(),1000)
  try{setWakeUpRelaunch(true)}catch(e){}
  this.tick()
 },
 start(){this.active=true;this.error='Waiting for phone';this.frame=null;this.seq++;this.busy=false;this.lastPoll=0;this.tick()},
 stop(){this.active=false;this.seq++;this.busy=false;this.frame=null;this.error='Tap Connect';try{resetPageBrightTime()}catch(e){}this.tick()},
 pull(){
  this.busy=true;this.lastPoll=Date.now();const seq=this.seq
  this.request({method:'PULL'},{timeout:10000}).then(r=>{
   if(this.dead||seq!==this.seq)return
   if(!r||!r.ok)throw Error(r&&r.error||'Connect Zepp on phone')
   this.frame=r.frame;this.error='';this.busy=false;this.draw()
  }).catch(e=>{if(this.dead||seq!==this.seq)return;this.frame=null;this.error=String(e.message||e||'Connection lost');this.busy=false;this.draw()})
 },
 tick(){
  if(this.dead)return
  const now=Date.now()
  if(this.active&&!this.busy&&now-this.lastPoll>=3000)this.pull()
  if(this.active&&now-this.lastLight>45000){try{setPageBrightTime({brightTime:60000})}catch(e){}this.lastLight=now}
  this.draw()
 },
 draw(){
  const p=this.frame,age=p?Date.now()-p.at:1e9
  const fresh=this.active&&p&&age<=15000&&age>=-30000
  const live=fresh&&p.status==='live';let road='Phone GPS display',detail=this.error||'Waiting for phone'
  if(fresh){if(p.status==='live'){road='Follow route';detail=''}else if(p.status==='offroute'){road='Off route';detail='Phone is recalculating'}else if(p.status==='arrived'){road='Destination reached';detail='Navigation finished'}else{road='Waiting for GPS / route';detail='Check your phone'}}
  else if(this.active){road='Connection waiting';if(p)detail='Phone update expired'}
  label(this.status,live?'MOTONAV / PHONE LIVE':'MOTONAV / PHONE GPS')
  label(this.road,road);label(this.info,detail);label(this.distance,live?dist(p.distance):'--')
  label(this.meta,live?dist(p.remaining)+'   /   '+Math.ceil(p.seconds/60)+' min':'-- km   /   -- min')
  label(this.speed,live&&p.speed!=null?p.speed+' km/h  ·  © OSM':'Speed --  ·  © OSM')
  try{
    arrow(this.arrow,live?p.kind:'other')
    this.map.clear({x:0,y:0,w:370,h:157})
    if(live){
      for(let i=0;i<p.line.length&&i<80;i++){const a=p.line[i];if(Array.isArray(a)&&a.length===4)line(this.map,[185+a[0]*.077,78+a[1]*.077],[185+a[2]*.077,78+a[3]*.077],C.blue,6)}
      this.map.drawCircle({center_x:185,center_y:78,radius:10,color:C.accent})
    }
  }catch(e){}
 },
 onDestroy(){this.dead=true;this.seq++;if(this.timer)clearInterval(this.timer);try{resetPageBrightTime();setWakeUpRelaunch(false)}catch(e){}}
}))
