import {getOwnerKey} from '../lib/ownerKey'
import {requireSupabase} from '../lib/supabase'

export type Settings={femaleFirst:boolean;rate:number;gap:number;times:number;rest:number}
export const defaults:Settings={femaleFirst:true,rate:1,gap:0.7,times:1,rest:3}
export const frequency=24000
export const split=(s:string)=>s.split(/\r?\n/).map(line=>line.replace(/^\s*(?:甲|乙|男|女|A|B)\s*[：:]\s*/,'').trim()).filter(Boolean)
export const voiceAt=(n:number,female:boolean)=>(n%2===0)===female?'Kore':'Orus'
let db:Promise<IDBDatabase>|undefined
async function local(key:string,value?:Int16Array){
  db??=new Promise<IDBDatabase>((resolve,reject)=>{
    const request=indexedDB.open('huayu-voice-v1',1)
    request.onupgradeneeded=()=>request.result.createObjectStore('lines')
    request.onsuccess=()=>resolve(request.result)
    request.onerror=()=>reject(request.error)
  })
  const handle=await db
  return new Promise<Int16Array|undefined>((resolve,reject)=>{
    const tx=handle.transaction('lines',value?'readwrite':'readonly')
    const store=tx.objectStore('lines')
    const request=value?store.put(value,key):store.get(key)
    tx.oncomplete=()=>resolve(value||request.result)
    tx.onabort=()=>reject(tx.error)
  })
}
export async function recordings(lines:string[],female:boolean,generate:boolean,signal:AbortSignal,progress:(v:string)=>void){
  if(!lines.length||lines.length>16||lines.some(s=>s.length>120))throw Error('請輸入 1～16 行，每行最多 120 字。')
  const result:Int16Array[]=[]
  let length=0
  for(const [i,line] of lines.entries()){
    signal.throwIfAborted()
    const voice=voiceAt(i,female)
    const key=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(voice+'|'+line)))).join('.')
    let data=await local(key)
    if(!data){
      if(!generate)return
      const ownerKey=getOwnerKey()
      if(!ownerKey)throw Error('請先在系統設定輸入教師管理金鑰，或使用本機試聽。')
      progress('正在合成第 '+(i+1)+' ／ '+lines.length+' 句')
      signal.throwIfAborted()
      const {data:reply,error}=await requireSupabase().functions.invoke('huayu-exam-voice',{body:{line,voice,ownerKey},signal})
      if(error)throw Error(error.context?.status===403?'請確認教師管理金鑰。':'無法連線至語音服務，請稍後再試。')
      if(reply?.message)throw Error(reply.message)
      if(typeof reply?.pcm!=='string'||reply.pcm.length>3000000)throw Error('無效的音訊。')
      const bytes=Uint8Array.from(atob(reply.pcm),c=>c.charCodeAt(0))
      if(bytes.length<480||bytes.length%2)throw Error('音訊不完整。')
      data=new Int16Array(bytes.buffer)
      await local(key,data)
    }
    length+=data.length
    if(length>frequency*180)throw Error('對話超過三分鐘，請拆成兩題。')
    result.push(data)
  }
  return result
}

// Time-scale speech at the original sample rate. Align each overlap by
// normalized correlation to reduce phase jumps without changing pitch.
export function stretch(x:Int16Array,rate:number){
  const hop=600,window=hop*2
  if(rate===1||x.length<window*2)return x
  const y=new Int16Array(Math.round(x.length/rate))
  y.set(x.subarray(0,window))
  for(let dst=hop;dst<y.length;dst+=hop){
    const aim=Math.round(dst*rate)
    const limit=Math.min(x.length-window,aim+200)
    let best=Math.max(0,Math.min(limit,aim-200)),score=-Infinity
    for(let pos=best;pos<=limit;pos+=2){
      let xy=0,xx=1
      for(let j=0;j<hop&&dst+j<y.length;j+=4){
        const a=x[pos+j]
        xy+=a*y[dst+j];xx+=a*a
      }
      const r=xy/Math.sqrt(xx)
      if(r>score){score=r;best=pos}
    }
    for(let j=0;j<window&&dst+j<y.length;j++){
      const f=Math.min(1,j/hop)
      y[dst+j]=Math.round(y[dst+j]*(1-f)+x[best+j]*f)
    }
  }
  return y
}
export async function encode(lines:Int16Array[],settings:Settings,signal:AbortSignal){
  const {Mp3Encoder}=await import('@breezystack/lamejs')
  const encoder=new Mp3Encoder(1,frequency,96)
  const chunks:Uint8Array<ArrayBuffer>[]=[]
  const parts=lines.map(x=>stretch(x,settings.rate))
  const silence=(seconds:number)=>new Int16Array(Math.round(seconds*frequency))
  const gap=silence(settings.gap),rest=silence(settings.rest)
  function append(data:Int16Array){
    for(let i=0;i<data.length;i+=11520){
      chunks.push(new Uint8Array(encoder.encodeBuffer(data.subarray(i,i+11520))))
    }
  }
  for(let round=0;round<settings.times;round++){
    for(const [i,part] of parts.entries()){
      await new Promise(resolve=>setTimeout(resolve,0))
      signal.throwIfAborted()
      if(i)append(gap)
      else if(round)append(rest)
      append(part)
    }
  }
  chunks.push(new Uint8Array(encoder.flush()))
  return new Blob(chunks,{type:'audio/mpeg'})
}
