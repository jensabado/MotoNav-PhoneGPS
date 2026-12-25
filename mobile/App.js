import React,{useEffect,useState} from 'react';
import {ActivityIndicator,Alert,Pressable,ScrollView,StyleSheet,Text,TextInput,View} from 'react-native';
import {SafeAreaView} from 'react-native';
import * as Crypto from 'expo-crypto';
import * as Clipboard from 'expo-clipboard';
import Svg,{Circle,Line} from 'react-native-svg';
import {resolveDestination} from './lib/engine.js';
import {getConfig,getFrame,refreshNavigation,startNavigation,stopNavigation} from './lib/service.js';
const C={bg:'#101923',panel:'#192a36',border:'#2d4554',white:'#eff9f9',muted:'#9ab5c0',accent:'#42d7b7'};
const turn={left:'↰',right:'↱',straight:'↑',uturn:'⤺',roundabout:'⟳',finish:'●',other:'—'};
const dist=x=>x==null?'—':x>=1000?(x/1000).toFixed(1)+' km':Math.round(x)+' m';
const makeToken=async()=>Array.from(await Crypto.getRandomBytesAsync(32),x=>x.toString(16).padStart(2,'0')).join('');
function Button({title,onPress,secondary=false,disabled=false}){
 return <Pressable disabled={disabled} onPress={onPress} style={[s.button,secondary&&s.secondary,disabled&&{opacity:.45}]}><Text style={[s.buttonText,secondary&&{color:C.white}]}>{title}</Text></Pressable>
}
export default function App(){
 const [dest,setDest]=useState(''),[relay,setRelay]=useState(''),[token,setToken]=useState(''),[active,setActive]=useState(false),[busy,setBusy]=useState(false),[frame,setFrame]=useState(null);
 useEffect(()=>{let mounted=true;(async()=>{const c=await getConfig();if(!mounted)return;if(c){setDest(c.text||'');setRelay(c.relay||'');setToken(c.token||'');setActive(!!c.active)}else setToken(await makeToken())})();const timer=setInterval(async()=>{if(mounted)setFrame(await getFrame())},1500);return()=>{mounted=false;clearInterval(timer)}},[]);
 useEffect(()=>{
  if(!active)return;
  let cancelled=false;
  const tick=async()=>{await refreshNavigation();if(!cancelled)setFrame(await getFrame())};
  tick();
  const timer=setInterval(tick,5000);
  return()=>{cancelled=true;clearInterval(timer)};
 },[active]);
 const start=async()=>{setBusy(true);try{const p=await resolveDestination(dest);if(!p)throw Error('Paste decimal coordinates or an expanded Maps place link. If a short link cannot be resolved, use coordinates.');await startNavigation({destination:p,text:dest,relay:relay.trim(),token});setActive(true)}catch(e){Alert.alert('Cannot start',String(e.message||e))}finally{setBusy(false)}};
 const stop=async()=>{setBusy(true);try{await stopNavigation();setActive(false);setFrame(null)}catch(e){Alert.alert('Stop',String(e.message||e))}finally{setBusy(false)}};
 const fresh=active&&frame&&Date.now()-frame.at<15000;
 return <SafeAreaView style={s.safe}><ScrollView contentContainerStyle={s.main} keyboardShouldPersistTaps="handled">
  <Text style={s.brand}>MotoNav</Text><Text style={s.caption}>Phone GPS · Active 2 Round</Text>
  <View style={s.panel}><View style={s.row}><Text style={s.heading}>Watch preview</Text><Text style={[s.status,{color:fresh&&frame.status==='live'?C.accent:C.muted}]}>{fresh?frame.status.toUpperCase():active?'WAITING':'STOPPED'}</Text></View>
   <View style={s.nav}><View style={s.turn}><Text style={s.arrow}>{fresh?turn[frame.kind]:'—'}</Text><Text style={s.metric}>{fresh?dist(frame.distance):'—'}</Text></View>
    <Svg width="170" height="170" viewBox="0 0 200 200">
    <Circle cx="100" cy="100" r="98" fill="#101923" stroke="#304757"/>
    {fresh&&frame.line.map((l,i)=><Line key={i} x1={100+l[0]*.095} y1={100+l[1]*.095} x2={100+l[2]*.095} y2={100+l[3]*.095} stroke="#62b9ff" strokeWidth="5" strokeLinecap="round"/>)}
    <Circle cx="100" cy="100" r="7" fill={fresh?'#42d7b7':'#667c88'}/>
    </Svg></View>
   <View style={s.row}><Text style={s.caption}>{fresh&&frame.remaining!=null?dist(frame.remaining):'—'} left</Text><Text style={s.caption}>{fresh&&frame.seconds!=null?Math.ceil(frame.seconds/60)+' min est.':'—'}</Text><Text style={s.caption}>{fresh&&frame.speed!=null?frame.speed+' km/h':'—'}</Text></View>
  </View>
  <View style={s.panel}><Text style={s.heading}>Destination</Text>
   <TextInput value={dest} onChangeText={setDest} editable={!active} multiline placeholder="Coordinates or Google Maps link" placeholderTextColor={C.muted} style={[s.input,{minHeight:66}]}/>
   <Button secondary disabled={active} title="Paste from Maps" onPress={async()=>setDest(await Clipboard.getStringAsync())}/>
  </View>
  <View style={s.panel}><Text style={s.heading}>Pair with your watch</Text><Text style={s.caption}>Copy the private pairing code into MotoNav Settings in Zepp. Use the same relay address on both devices.</Text>
   <TextInput value={relay} onChangeText={setRelay} editable={!active} autoCapitalize="none" autoCorrect={false} keyboardType="url" placeholder="https://your-relay.example" placeholderTextColor={C.muted} style={s.input}/>
   <Button secondary title={token?'Copy pairing code':'Generate pairing code'} disabled={active||busy} onPress={async()=>{const t=token||await makeToken();setToken(t);await Clipboard.setStringAsync(t);Alert.alert('Copied','Paste the code into MotoNav settings in Zepp. Keep it private.')}}/>
  </View>
  <Button title={busy?'Please wait…':active?'Stop navigation':'Start navigation'} onPress={active?stop:start} disabled={busy||(!active&&(!dest||!relay||!token))}/>
  {busy&&<ActivityIndicator color={C.accent}/>}
  <Text style={s.caption}>Active navigation uses phone GPS and internet. The routing provider receives your starting point and selected destination; the relay receives only short-lived, relative guidance. Stop navigation to clear the relay. No direct Google Maps screen mirroring. Test while stopped; do not rely on this beta as your sole navigation.</Text>
 </ScrollView></SafeAreaView>
}
const s=StyleSheet.create({safe:{flex:1,backgroundColor:C.bg},main:{padding:22,gap:16},brand:{fontSize:34,fontWeight:'800',color:C.white},caption:{fontSize:14,lineHeight:21,color:C.muted},panel:{backgroundColor:C.panel,borderColor:C.border,borderWidth:1,borderRadius:20,padding:16,gap:12},row:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:8},heading:{fontSize:19,fontWeight:'700',color:C.white},status:{fontSize:12,fontWeight:'700'},nav:{flexDirection:'row',justifyContent:'space-around',alignItems:'center'},turn:{alignItems:'center'},arrow:{fontSize:64,fontWeight:'700',color:C.accent},metric:{fontSize:30,fontWeight:'700',color:C.white},input:{borderColor:C.border,borderWidth:1,borderRadius:12,padding:12,color:C.white,backgroundColor:C.bg,fontSize:15},button:{padding:14,borderRadius:12,alignItems:'center',backgroundColor:C.accent},secondary:{backgroundColor:'#233c48'},buttonText:{fontSize:16,fontWeight:'700',color:'#0b2825'}});
