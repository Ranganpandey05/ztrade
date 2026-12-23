import React, {useState} from 'react';
import {Platform, SafeAreaView, View, Text, TouchableOpacity, StyleSheet, Linking} from 'react-native';
import {WebView} from 'react-native-webview';
import {BASE_URL} from '../endpoint';

export default function StrategyLab({onMarkets}) {
  const url = BASE_URL + '/neo/';
  const [failed,setFailed]=useState(false);
  return <SafeAreaView style={s.page}>
    <View style={s.bar}>
      <Text style={s.label}>STRATEGY LAB   /   PAPER</Text>
      <TouchableOpacity accessibilityRole="button" onPress={onMarkets} style={s.button}>
        <Text style={s.action}>Market workspace  →</Text>
      </TouchableOpacity>
    </View>
    {failed ? <View style={{padding:20}}>
      <Text style={s.label}>Start the local FastAPI app. Android needs adb reverse tcp:8000 tcp:8000.</Text>
      <TouchableOpacity style={s.button} onPress={()=>setFailed(false)}><Text style={s.action}>Retry</Text></TouchableOpacity>
    </View> : Platform.OS==='web'
      ? <iframe title="ZTradeNeo strategy simulator" style={{flex:1,width:'100%',border:0}} src={url}/>
      : <WebView source={{uri:url}} originWhitelist={[BASE_URL]} style={s.page}
         onError={()=>setFailed(true)} onHttpError={()=>setFailed(true)}
         onShouldStartLoadWithRequest={req=>req.url.startsWith(url)}
         onFileDownload={({nativeEvent})=>{if(nativeEvent.downloadUrl.startsWith(url))Linking.openURL(nativeEvent.downloadUrl);}}/>}
  </SafeAreaView>;
}
const s=StyleSheet.create({
  page:{flex:1,backgroundColor:'#081516'},
  bar:{paddingVertical:10,paddingHorizontal:16,flexDirection:'row',flexWrap:'wrap',gap:8,alignItems:'center',justifyContent:'space-between',borderBottomWidth:1,borderColor:'#294544'},
  label:{fontWeight:'700',fontSize:11,letterSpacing:1.2,color:'#acd0ca'},
  button:{backgroundColor:'#b0f3d7',paddingVertical:10,paddingHorizontal:14,borderRadius:9,alignSelf:'flex-start'},
  action:{fontSize:13,fontWeight:'700',color:'#082725'}
});
