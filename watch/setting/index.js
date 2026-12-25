AppSettingsPage({
  build(props){
    const store=props.settingsStorage
    return Section({},[
      Section({title:'MotoNav Phone GPS'},Text({style:{color:'#777'}},['Use the MotoNav Phone app to start navigation. No GPS is needed on the watch.'])),
      Section({title:'Relay address'},TextInput({label:'HTTPS relay URL',settingsKey:'relayV2',placeholder:'https://your-relay.example'})),
      Section({title:'Pairing'},TextInput({label:'Private pairing code',settingsKey:'tokenV2',placeholder:'Paste code from MotoNav Phone'})),
      Section({},Button({label:'Forget pairing',onClick:()=>store.removeItem('tokenV2')})),
      Section({},Text({},['Open MotoNav on the watch and tap Connect. Keep Zepp connected and the phone online.']))
    ])
  }
})
