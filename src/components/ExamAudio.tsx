import {useEffect,useRef,useState} from 'react'
import {defaults,encode,recordings,split,type Settings} from './examVoice'
import {readAloud} from './examLogic'

function load(id:string){
  try{return {...defaults,...JSON.parse(localStorage.getItem('huayu.audio.'+id)||'{}')} as Settings}
  catch{return defaults}
}

export default function ExamAudio({id,script,number,dispatch,disabled}:{
  id:string;script:string;number:number;dispatch?:()=>Promise<boolean>;disabled?:boolean
}){
  const [s,set]=useState(()=>load(id))
  const [message,note]=useState('')
  const [busy,wait]=useState(false)
  const [url,show]=useState('')
  const audio=useRef<HTMLAudioElement>(null)
  const task=useRef<AbortController|null>(null)
  const lines=split(script)
  function stop(){
    task.current?.abort()
    window.speechSynthesis?.cancel()
    audio.current?.pause()
    if(audio.current)audio.current.currentTime=0
  }
  useEffect(()=>{
    const control=new AbortController()
    task.current=control
    show('');note('');wait(false)
    void recordings(split(script),s.femaleFirst,false,control.signal,()=>{}).then(async parts=>{
      if(!parts||control.signal.aborted)return
      const blob=await encode(parts,s,control.signal)
      if(!control.signal.aborted){show(URL.createObjectURL(blob));note('已套用本機語音。')}
    }).catch(e=>{if(!control.signal.aborted)note(e.message)})
    return stop
  },[script,s])
  useEffect(()=>()=>{if(url)URL.revokeObjectURL(url)},[url])
  function edit(change:Partial<Settings>){
    const next={...s,...change}
    set(next)
    try{localStorage.setItem('huayu.audio.'+id,JSON.stringify(next))}catch{note('設定僅供本次使用。')}
  }
  async function make(){
    stop()
    const control=new AbortController()
    task.current=control
    const signal=control.signal
    wait(true)
    try{
      const parts=await recordings(lines,s.femaleFirst,true,signal,note)
      if(!parts||signal.aborted)return
      note('正在製作 MP3…')
      const blob=await encode(parts,s,signal)
      if(!signal.aborted){show(URL.createObjectURL(blob));note('語音已存入本機，請試聽確認讀音。')}
    }catch(e){if(!signal.aborted)note(e instanceof Error?e.message:'合成失敗，請重試。')}
    finally{if(!signal.aborted)wait(false)}
  }
  async function play(send:boolean){
    const player=audio.current
    if(!player)return
    window.speechSynthesis?.cancel()
    player.pause()
    player.currentTime=0
    if(send&&dispatch&&!await dispatch())return
    if(player!==audio.current)return
    try{await player.play()}catch{note('請直接點音訊播放器的播放鍵。')}
  }
  return <section className="exam-audio">
    <strong>臺灣華語聽力 · {lines.length} 句</strong>
    <fieldset disabled={busy||disabled}>
      <label>角色<select value={s.femaleFirst?'女男':'男女'} onChange={e=>edit({femaleFirst:e.target.value==='女男'})}>
        <option value="女男">甲女／乙男</option><option value="男女">甲男／乙女</option>
      </select></label>
      {([['rate','語速',[0.75,0.85,1,1.1,1.25],' 倍'],['gap','句間停頓',[0,0.3,0.7,1,1.5,2,3],' 秒'],
        ['times','播放次數',[1,2,3],' 次'],['rest','重播間隔',[1,2,3,5,8,10],' 秒']] as const).map(([key,name,values,unit])=>
        <label key={key}>{name}<select disabled={key==='rest'&&s.times===1} value={s[key]} onChange={e=>edit({[key]:+e.target.value})}>
          {values.map(v=><option value={v} key={v}>{v}{unit}</option>)}
        </select></label>)}
    </fieldset>
    {!url&&<small>合成會逐句將朗讀稿送至 Gemini，可能使用 API 額度。每行換人，不要輸入個資。調速及重播使用本機快取。</small>}
    <div>
      {!busy&&!url&&<button type="button" disabled={!lines.length||disabled} onClick={()=>void make()}>生成聽力 MP3</button>}
      {!busy&&!url&&<button type="button" onClick={()=>readAloud(lines.join('\n'),note)}>本機試聽原稿</button>}
      {busy&&<button type="button" onClick={()=>{stop();wait(false);note('已停止，完成的句子會保留。')}}>停止合成</button>}
      {url&&<>
        <audio ref={audio} controls src={url} preload="auto" aria-label="聽力播放器"/>
        <button type="button" onClick={()=>void play(false)}>播放聽力</button>
        {dispatch&&<button type="button" disabled={disabled} onClick={()=>void play(true)}>派送並播放</button>}
        <a href={url} download={'TOCFL-聽力-'+number+'.mp3'}>下載 MP3</a>
      </>}
    </div>
    <small aria-live="polite">{message}</small>
  </section>
}
