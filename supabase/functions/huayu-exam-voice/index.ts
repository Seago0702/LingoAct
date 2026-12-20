import {isOwner} from '../_shared/owner.ts'
import {corsHeaders,jsonResponse} from '../_shared/ai.ts'

// One utterance per request so the teacher can change gaps and repeat locally.
Deno.serve(async (req:Request)=>{
  if(req.method==='OPTIONS')return new Response('ok',{headers:corsHeaders})
  if(req.method!=='POST')return jsonResponse({},405)
  const body=await req.json().catch(()=>null)
  if(!body||!isOwner(body))return jsonResponse({},403)
  const {line,voice}=body
  if(typeof line!=='string'||!line.trim()||line.length>120||/[\r\n]/.test(line)||
    !['Kore','Orus'].includes(voice))return jsonResponse({},400)
  const key=Deno.env.get('GEMINI_API_KEY')
  if(!key)return jsonResponse({message:'後端尚未設定 Gemini 金鑰。'})
  const models=[Deno.env.get('GEMINI_TTS_MODEL')||'gemini-3.8-flash-tts',
    Deno.env.get('GEMINI_TTS_FALLBACK_MODEL')||'gemini-3.8-flash-lite-tts']
  const style='以臺灣華語自然對話的語調清楚朗讀，適合華語學習者。只讀原文，不加角色名稱、旁白、音效或翻譯。'
  for(const model of new Set(models)){
    try{
      const res=await fetch('https://generativelanguage.googleapis.com/v1beta/interactions',{
        method:'POST',signal:AbortSignal.timeout(30000),
        headers:{'x-goog-api-key':key,'Content-Type':'application/json'},
        body:JSON.stringify({model,store:false,input:[{type:'user_input',content:[
          {type:'text',text:line,annotations:[{type:'speech_metadata',style}]}]}],
          response_format:{type:'audio',mime_type:'audio/l16',sample_rate:24000},
          generation_config:{speech_config:[{voice}]}})
      })
      if([401,403,429].includes(res.status))break
      if(!res.ok)continue
      const output=await res.json()
      const audio=(output.steps||[]).flatMap((s:{content?:unknown[]})=>s.content||[])
        .find((part:{type:string;data?:string})=>part.type==='audio'&&part.data)
      if(typeof audio?.data==='string'&&audio.data.length<3000000)return jsonResponse({pcm:audio.data})
    }catch{ /* do not expose provider diagnostics */ }
  }
  return jsonResponse({message:'語音合成失敗，請確認 Gemini 語音模型及額度，或稍後重試。'})
})
