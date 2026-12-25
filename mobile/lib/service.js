import * as Location from 'expo-location';
import * as TaskManager from 'expo-task-manager';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {advance,emptyPacket,getRoute,toPosition} from './engine.js';
const TASK='motonav-live-phone-gps', KEY='motonav-config-v2',STATE='motonav-state-v2',OUT='motonav-frame-v2';
let tail=Promise.resolve();
const read=async key=>{try{return JSON.parse(await AsyncStorage.getItem(key))}catch{return null}};
const save=(key,val)=>AsyncStorage.setItem(key,JSON.stringify(val));
export const getConfig=()=>read(KEY);
export const getFrame=()=>read(OUT);
export function validRelay(s){try{const u=new URL(s);return u.protocol==='https:'&&!u.username&&!u.password&&u.pathname==='/'&&!u.search&&!u.hash}catch{return false}}
const url=c=>c.relay.replace(/\/+$/,'')+'/api/session';
async function publish(c,p){
  const current=await getConfig();if(!current?.active||current.token!==c.token)return;
  await save(OUT,p);
  const response=await fetch(url(c),{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+c.token},body:JSON.stringify(p)});
  if(!response.ok)throw Error('Relay unavailable');
}
async function processFix(location){
  const c=await getConfig();if(!c?.active)return;
  const pos=toPosition(location);if(!pos){await publish(c,emptyPacket());return}
  let state=await read(STATE);
  if(!state||state.token!==c.token)state={token:c.token,route:null,lastRoute:0,previous:{}};
  const now=Date.now();
  if(!state.route&&now-state.lastRoute>=15000){
    state.lastRoute=now;await save(STATE,state);
    try{state.route=await getRoute(pos,c.destination);state.previous={};await save(STATE,state)}catch{await publish(c,emptyPacket('waiting'));return}
  }
  if(!state.route){await publish(c,emptyPacket());return}
  let next=advance(state.route,pos,state.previous);
  if(next.offCount>=3&&now-state.lastRoute>=45000){
    state.lastRoute=now;await save(STATE,state);
    try{state.route=await getRoute(pos,c.destination);next=advance(state.route,pos,{});}catch{}
  }
  state.previous={match:next.match,offCount:next.offCount,heading:next.heading,pos:next.pos};
  await save(STATE,state);
  await publish(c,next.packet);
}
function enqueue(loc){const run=tail.then(()=>processFix(loc));tail=run.catch(()=>{});return run;}
TaskManager.defineTask(TASK,async({data,error})=>{
  if(error)return;
  const loc=data?.locations?.at(-1);if(loc)try{await enqueue(loc)}catch{}
});
export async function startNavigation(c){
  if(!validRelay(c.relay)||!/^[a-f0-9]{64}$/.test(c.token))throw Error('Enter a valid HTTPS relay and pairing code.');
  if(!(await Location.requestForegroundPermissionsAsync()).granted)throw Error('Precise location permission is required.');
  if(!(await Location.requestBackgroundPermissionsAsync()).granted)throw Error('Enable Always / Allow all the time for locked-screen navigation.');
  if(!(await Location.hasServicesEnabledAsync()))throw Error('Enable location services.');
  if(await Location.hasStartedLocationUpdatesAsync(TASK))await Location.stopLocationUpdatesAsync(TASK);
  await save(KEY,{...c,active:true});await AsyncStorage.removeItem(STATE);await save(OUT,emptyPacket());
  try{
    await Location.startLocationUpdatesAsync(TASK,{accuracy:Location.Accuracy.BestForNavigation,distanceInterval:4,timeInterval:2500,
      pausesUpdatesAutomatically:false,activityType:Location.ActivityType.AutomotiveNavigation,showsBackgroundLocationIndicator:true,
      foregroundService:{notificationTitle:'MotoNav is navigating',notificationBody:'Phone GPS is sharing turn guidance with your watch.',killServiceOnDestroy:true}});
    // Begin with a fresh foreground fix without waiting for a long batch.
    Location.getCurrentPositionAsync({accuracy:Location.Accuracy.High}).then(enqueue).catch(()=>{});
  }catch(e){await save(KEY,{...c,active:false});throw e}
}
// iOS can delay background callbacks even while the app is visible. Keep the
// relay session alive with a foreground GPS fix while MotoNav is open.
export async function refreshNavigation(){
  const c=await getConfig();
  if(!c?.active)return;
  try{
    const location=await Location.getCurrentPositionAsync({accuracy:Location.Accuracy.BestForNavigation});
    await enqueue(location);
  }catch{}
}
export async function stopNavigation(){
  const c=await getConfig();if(!c)return;
  await save(KEY,{...c,active:false});
  if(await Location.hasStartedLocationUpdatesAsync(TASK))await Location.stopLocationUpdatesAsync(TASK);
  await tail.catch(()=>{});
  await AsyncStorage.multiRemove([STATE,OUT]);
  try{await fetch(url(c),{method:'DELETE',headers:{Authorization:'Bearer '+c.token}})}catch{}
}
