# TINY A/B-related excerpts from the official FiiO Control web bundle

Source: https://fiiocontrol.fiio.com/static/js/index-HneT3M3m.js (fetched 2026-12-27; sha256 0c72eaeedbdaf13996626d3ce8b37e507509b2a8c3cdf1331e8ab6640c209de4)

The bundle is minified. Snippets are copied verbatim from the downloaded file `webapp/index.js`.

## Product-name enum (TINY A/B)

```js
QX13",e.SNOWSKY_MELODY="SNOWSKY Melody",e.SNOWSKY_MAGE="SNOWSKY MAGE",e.JADEAUDIO_JIEZI="JadeAudio JIEZI",e.JADEAUDIO_TRUSTBLU="JadeAudio Trustblu",e.FIIO_K17="FIIO K17",e.FIIO_K17_R2R="FIIO K17 R2R",e.FIIO_K15="FIIO K15",e.FIIO_K19="FIIO K19",e.RETRO_NANO="RETRO NANO",e.FIIO_K13_R2R="FIIO K13 R2R",e.SNOWSKY_TINY_A="SNOWSKY TINY A",e.SNOWSKY_TINY_B="SNOWSKY TINY B",e.FIIO_BT11="FIIO BT11",e.FIIO_AIR_LINK="FIIO Air Link",e.FIIO_BR15_R2R="FIIO BR15 R2R",e.FIIO_FG3="FIIO FG3",e.FIIO_JD1_GAMING="FII
```

## Compatibility list entry (connectType 0 = HID)

```js
Name:"FIIO Air Link",connectType:0},{productName:"FIIO BT11",connectType:0},{productName:"FIIO K13 R2R",connectType:0},{productName:"SNOWSKY TINY A",connectType:0},{productName:"SNOWSKY TINY B",connectType:0},{productName:"FIIO BR15 R2R",connectType:0},{productName:"OAK NANO",con
```

## FiiO Control model IDs (TINY A=115, TINY B=117)

```js
9,[te.FIIO_KA15]:110,[te.FIIO_FP3]:111,[te.FIIO_FX17]:112,[te.FIIO_FX25]:405,[te.FIIO_QX13]:113,[te.SNOWSKY_MELODY]:114,[te.SNOWSKY_TINY_A]:115,[te.SNOWSKY_TINY_B]:117,[te.JADEAUDIO_JIEZI]:118,[te.JAD
```

## EQ preset options for TINY A

```js
[te.SNOWSKY_TINY_A]:[{label:"common.eqOptions.jazz",value:0,category:"general"},{label:"common.eqOptions.pop",value:1,category:"general"},{label:"common.eqOptions.rock",value:2,category:"general"},{label:"common.eqOptions.dance",value:3,category:"general"},{label:"common.eqOptions.rb",value:4,category:"general"},{label:"common.eqOptions.classic",value:5,category:"general"},{label:"common.eqOptions.hiphop",value:6,category:"general"},{label:"USER1",value:160,category:"general"},{label:"USER2",value:161,category:"general"},{label:"USER3",value:162,category:"general"},{label:"common.eqOptions.closeEq",value:240,category:"general"}],[te.SNOWSKY_TINY_B]:[{label:"common.eqOptions.jazz",value:0,category:"general"},{label:"common.eqOptions.pop",value:1,category:"general"},{label:"common.eqOptions.rock",value:2,category:"general"},{label:"common.eqOptions.dance",value:3,category:"general"},{label
```

## PEQ gain range for TINY A/B

```js
RA]:{min:-12,max:12},[te.JADEAUDIO_JIEZI]:{min:-12,max:12},[te.JADEAUDIO_TRUSTBLU]:{min:-12,max:12},[te.SNOWSKY_TINY_A]:{min:-12,max:12},[te.SNOWSKY_TINY_B]:{min:-12,max:12},[te.RE
```

## Default PEQ filter types

```js
cV={default:[Ge.PEAK,Ge.LOW_SHELF,Ge.HIGH_SHELF,Ge.BAND_PASS,Ge.LOW_PASS,Ge.HIGH_PASS,Ge.ALL_PASS],[te.JADEAUDIO_JA11]:[Ge.PEAK,Ge.LOW_SHELF,Ge.HIGH_SHELF],[te.JADEAUDIO_ROO]:[Ge.PEAK,Ge.LOW_SHELF,Ge.HIGH_SHELF],[te.SNOWSKY_KORA]:[Ge.PEAK,Ge.LOW_SHELF,Ge.HIGH_SHELF],[te.FIIO_BTR15]:[Ge.PEAK,Ge.LOW_SHELF,Ge.HIGH_SHELF],[te.FIIO_FP3]:[Ge.PEAK,Ge.LOW_SHELF,Ge.HIGH_SHELF],[te.FIIO_FX25]:[Ge.PEAK,Ge.LOW_SHELF,Ge.HIGH_SHELF],[te.FIIO_LS_TC2]:[Ge.PEAK,Ge.LOW_SHELF,Ge.HIGH_SHELF],[te.OAK_NANO]:[Ge.PEAK,Ge.LOW_SHELF,Ge.HIGH_SHELF],[te.FIIO_K17]:[Ge.PEAK,Ge.LOW_SHELF,Ge.HIGH_SHELF],[te.FIIO_K17_R2R]:[Ge.PEAK,Ge.LOW_SHELF,Ge.HIGH_SHELF],[te.FIIO_K19]:[Ge.PEAK,Ge.LOW_SHELF,Ge.HIGH_SHELF],[te.FIIO_BR15_R2R]:[Ge.PEAK,Ge.LOW_SHELF,Ge.HIGH_SHELF,Ge.LOW_PAS
```

## Default Q range

```js
_V={[te.FIIO_K17]:{min:.4,max:128},[te.FIIO_K17_R2R]:{min:.4,max:128},[te.FIIO_K19]:{min:.4,max:128},default:{min:.25,max:8}},wA=e=>_V[e]||_V.default;var bD=(e=>(e[e.CLOSE=0]="CLOSE",e[e.AUTO=1]="AUTO",e[e.MANUAL=2]="MANUAL",e))(bD||{}),Dn=(e=>(e[e.CORE_FEATURE_ID=0]="CORE_FEATURE_ID",e[e.EARBUD_FEA
```

## HID report-ID helper (default 7)

```js
oV.find(n=>t.includes(n)||n.includes(t));return r||SMe(t)},SMe=e=>e.includes("JK13")?"FIIO JK13":e==="FIIO DSP Audio"?"FIIO LS-TC2":"UNKNOWN",wMe={[te.FIIO_KA17]:1,[te.JADEAUDIO_JA11]:2,[te.USB20]:0},pp=e=>{const t=GT(e);return wMe[t]??7};var ve=(e=>(e[e.SET_HEAD=170]="SET_HEAD",e[e.SET_START=10]="SET_START",e[e.GET_HE
```

## HID frame builder

```js
const $e=(e,t,r,n=[],a=TMe())=>{const i=n.length,o=a>>8&255,s=a&255,l=[e,t,o,s,r,i,...n];return new Uint8Array([...l,BN(l),238])},nS=new WeakMap,QQ=async e=>{await nS.get(e)?.catch(()=>{}),e.opened||await e.open()},gD=async e=>{if(!e)return;const t=nS.get(e);if(t)return t;if(!e.opened)return;const r=e.close();nS.set(e,r);try{await r}finally{nS.delete(e)}};class Hm{device=null;reportId=null;onDisconnect=null;disconnec
```

## Command enum

```js
var Le=(e=>(e[e.PEQ_PARAMS=21]="PEQ_PARAMS",e[e.PEQ_PRE=22]="PEQ_PRE",e[e.PEQ_PRE_V2=96]="PEQ_PRE_V2",e[e.PEQ_PRESET_PARAMS=97]="PEQ_PRESET_PARAMS",e[e.PEQ_PRESET_CHILDREN=98]="PEQ_PRESET_CHILDREN",e[e.GLOBAL_GAIN=23]="GLOBAL_GAIN",e[e.PEQ_COUNT=24]="PEQ_COUNT",e[e.PEQ_SAVE=25]="PEQ_SAVE",e[e.FIRMWARE_VERSION=11]="FIRMWARE_VERSION",e[e.RESET_PRE=27]="RESET_PRE",e[e.RESET_ALL_PRE=28]="RESET_ALL_PRE",e[e.PEQ_NAME=48]="PEQ_NAME",e[e.SCREEN_ORIENTATION=16]="SCREEN_ORIENTATION",e[e.LANGUAGE=17]="LANGUAGE",e[e.PEQ_SWITCH=26]="PEQ_SWITCH",e[e.VOL_MAX=1]="VOL_MAX",e[e.VOL_OUTPUT=2]="VOL_OUTPUT",e[e.VOL_OUTPUT_SWITCH=8]="VOL_OUTPUT_SWITCH",e[e.VOL_BALANCE=7]="VOL_BALANCE",e[e.FILTER_MODE=4]="FILTER_MODE",e[e.MIC_SWITCH=18]="MIC_SWITCH",e[e.MIC_VOL=34]="MIC_VOL",e[e.MIC_VOICE_CHANGER_SWITCH=35]="MIC_VOICE_CHANGER_SWITCH",e[e.MIC_VOICE_CHANGER_VALUE=36]="MIC_VOICE_CHANGER_VALUE",e[e.MIC_MONITOR_VOL=30]="MIC_MONITOR_VOL",e[e.MIC_MONITOR_SWITCH=29]="MIC_MONITOR_SWITCH",e[e.UAC_VERSION=32]="UAC_VERSION",e[e.RESET_TO_FACTORY=33]="RESET_TO_FACTORY",e[e.LED_LIGHT=6]="LED_LIGHT",e[e.LED_CTRL=51]="LED_CTRL",e[e.MIC_NR_LEVEL=52]="MIC_NR_LEVEL",e[e.GAIN_3D=53]="GAIN_3D",e[e.REVERB_LEVEL=54]="REVERB_LEVEL",e[e.CHANNEL71_CONFIG=55]="CHANNEL71_CONFIG",e[e.CHANNEL71_SWITCH=56]="CHANNEL71_SWITCH",e[e.CHANNEL71_RESET=57]="CHANNEL71_RESET",e[e.CHANNEL71_GAIN=58]="CHANNEL71_GAIN",e[e.SPACE_SIZE=61]="SPACE_SIZE",e[e.ENVIRONMENT_AMBIENCE=62]="ENVIRONMENT_AMBIENCE",e[e.REVERB_DRY=84]="REVERB_DRY",e[e.REVERB_WET=85]="REVERB_WET",e[e.REVERB_SURROUND_DRY=86]="REVERB_SURROUND_DRY",e[e.REVERB_SURROUND_WET=87]="REVERB_SURROUND_WET",e[e.BT_NAME=64]="BT_NAME",e[e.BT_MULTIPOINT=65]="BT_MULTIPOINT",e[e.BT_SUPPORTED_CODECS=66]="BT_SUPPORTED_CODECS",e[e.BT_AVAILABLE_CODECS=67]="BT_AVAILABLE_CODECS",e[e.BT_CURRENT_CODEC=68]="BT_CURRENT_CODEC",e[e.BT_APTX_ADAPTIVE_MODE=69]="BT_APTX_ADAPTIVE_MODE",e[e.BT_LDAC_MODE=70]="BT_LDAC_MODE",e[e.BT_PAIRED_DEVICES=71]="BT_PAIRED_DEVICES",e[e.BT_SCAN_DEVICES=73]="BT_SCAN_DEVICES",e[e.BT_PAIR=74]="BT_PAIR",e[e.BT_UNPAIR=75]="BT_UNPAIR",e[e.BT_CONNECT=76]="BT_CONNECT",e[e.BT_LE_AUDIO_MODE=77]="BT_LE_AUDIO_MODE",e[e.BT_LE_AUDIO_BROADCAST_CONFIG=78]="BT_LE_AUDIO_BROADCAST_
```

## Adapter selection switch (no TINY case)

```js
Z4e=(e,t)=>{switch(e){case te.FIIO_JK13:case te.FIIO_TS13:{const r=new su({device:t});return dke(r)}case te.FIIO_KG13:{const r=new su({device:t});return uke(r)}case te.FIIO_BTR15:{const r=new su({device:t});return hke(r)}case te.FIIO_BTR19:case te.FIIO_BTR25:{const r=new su({device:t});return vke(r)}case te.FIIO_QX13:{const r=new su({device:t});return Y4e(r)}case te.FIIO_GAME_ENGINE:case te.FIIO_GAME_ENGINE_MINI:{const r=new su({device:t});return Q4e(r)}case te.SNOWSKY_MAGE:{const r=new su({device:t});return w4e(r)}case te.FIIO_BT11:case te.FIIO_AIR_LINK:{if(JQ(t)==="tengtai"){const r=new su({device:t});return K4e(r)}return}case te.JADEAUDIO_TRUSTBLU:case te.FIIO_FG3:case te.JADEAUDIO_ROO:case te.SNOWSKY_KORA:case te.FIIO_JD1_GAMING:case te.FIIO_QX11:case te.UNKNOWN:{const r=new su({device:t});return nc(r)}default:return}},J4e=e=>{switch(e){case te.FIIO_K15:return ake(nke());default:return}},AA={micMonitorSwitch:1,micMonitorVol:0},Qn=nT("deviceStore",{state:()=>({connectionRevision:0,adapter:void 0,hidCtrl:void 0,portCtrl:void 0,connectType:Si.HID,fs:ey.FS_48000,coeffList:[],productN
```

## UAC switch device gating (SFe)

```js
,SFe=e=>{if(e===te.FIIO_KG13)return"repair";if(e===te.FIIO_JK13||e===te.FIIO_TS13)return"connection"};function wFe(){const e=EM(),{t}=Ka({useScope:"global"}),r=Qn(),n=ge(!1),a=ge(""),i=c=>{a.value=c,n.value=!0},o=()=>{r.getAllCustomPreNameByCtrl().catch(c=>{})
```

## WebHID device filters

```js
vFe=[{vendorId:10610},{vendorId:13058,productId:15296},{vendorId:13058,productId:15297},{vendorId:13058,productId:15298},{vendorId:2578,productId:16391},{vendorId:1638,productId:2184},{vendorId:12722,productId:65528}],uS={[te.FIIO_FG3]:{mic:!0,micSwitch:!0,out
```

## WebHID requestDevice

```js
t){this.device=t}getReportId(){return this.reportId??=pp(this.device.productName),this.reportId}setReportId(t){this.reportId=t}isConnected(){return this.device!==null}async connect(t){const r=t||[],n=await navigator.hid.requestDevice({filters:r});if(n.length===0)return!1;const a=CMe(n);return await QQ(a),this.device=a,this.reportId=pp(a.productName),!0}async disconnect(){const t=this.device;this.device=null,this.reportId=null,this.pendingInputReports.forEa
```
