import React,{useState,useEffect,useRef} from 'react'
import {excerpt,exportText} from './insights.js'
import {rank} from './workspace.js'
import {containsCredential} from './support.js'

function Speaker({script}){
  const synth=window.speechSynthesis
  const [status,set]=useState(''),[rate,speed]=useState(1)
  const active=useRef(0)
  function stop(){active.current++;synth?.cancel();set('')}
  useEffect(()=>()=>{active.current++;synth?.cancel()},[script])
  function start(){
    stop()
    const run=active.current
    const voices=synth.getVoices().filter(v=>v.localService&&/^en/.test(v.lang))
    if(!voices.length){set('No local English voice available. Install one or use the transcript.');return}
    const pieces=script.split('\n').filter(Boolean).flatMap((s,i)=>(s.match(/.{1,170}(?:\s|$)|.{1,170}/g)||[]).map(text=>({text,i})))
    function speak(n){
      if(run!==active.current)return
      if(n===pieces.length){set('Finished');return}
      const {text,i}=pieces[n]
      const u=new SpeechSynthesisUtterance(text)
      u.voice=voices[i%voices.length];u.rate=rate;u.pitch=i%2 ? .92 : 1.08
      u.onend=()=>speak(n+1)
      u.onerror=()=>{if(run===active.current)set('Unable to play this voice. Use the transcript.')}
      synth.speak(u);set('Playing '+(n+1)+' / '+pieces.length)
    }
    speak(0)
  }
  return <><div className="review-tools"><button disabled={!synth||!script} className="primary" onClick={start}>Listen</button><button className="outline" onClick={stop}>Stop</button>
    <label>Speed<select value={rate} onChange={e=>speed(+e.target.value)}>{[.8,1,1.25,1.5].map(x=><option key={x} value={x}>{x}×</option>)}</select></label></div>
    <p role="status">{synth?status:'Speech playback unavailable. Use the text below.'}</p></>
}

export function Practice({tool,node,steps,graph,stage,view,repo,history,update,progress}){
  const [level,set]=useState('Beginner'),[draft,write]=useState(''),[status,say]=useState('')
  const [selected,pick]=useState(''),[answer,reveal]=useState(false),[round,next]=useState(0)
  const mic=useRef()
  useEffect(()=>()=>{if(mic.current){mic.current.onresult=null;try{mic.current.abort()}catch{}}},[])
  const {file,callers,imports}=node
  const names=items=>items.slice(0,3).map(h=>h.file.path).join(', ')
  const prompts=['Explain like I am five, with an analogy and no jargon','Explain the key symbols and walk through inputs and outputs','Analyze implementation trade-offs, failure modes and complexity. State unknowns']
  const levels=['Beginner','Intermediate','Expert']
  const base=file.path+' has '+file.text.split('\n').length+' lines. '
  const text=[
    'Think of '+file.path+' as a station. '+(imports.length?'It gets help from '+imports[0].file.path+'. ':'No local helpers were found. ')+(callers.length?callers[0].file.path+' uses this station.':'No other station was seen using it.'),
    base+'It imports '+imports.length+' local modules. '+(imports.length?'Start with '+names(imports)+'. ':'')+'Direct callers include '+(names(callers)||'none detected')+'.',
    base+callers.length+' resolved callers, '+imports.length+' local dependencies. '+(callers.length?'Check interface compatibility in '+names(callers)+'. ':'Inspect external entry points. ')+(imports.some(h=>graph.get(h.file.path).imports.some(i=>i.file===file))?'A mutual import needs review.':'No direct mutual import detected. Check lazy imports separately.')
  ][levels.indexOf(level)]
  const answers=history.filter(h=>h.answer)
  const selectedAnswer=answers.find(h=>h.id===selected)
  if(tool==='Explain')return <><h2>Explain this file</h2><div className="flow">{levels.map(l=><button key={l} aria-pressed={level===l} onClick={()=>set(l)}>{l}</button>)}</div>
    <p>{text}</p><button className="primary" onClick={()=>stage('Ask',prompts[levels.indexOf(level)]+'. Focus on '+file.path,[excerpt(file),...[...imports,...callers].slice(0,4).map(h=>excerpt(h.file,h.line))])}>Prepare AI explanation</button></>
  if(tool==='Podcast'){
    const script=selectedAnswer?.answer||['Host: Today we are exploring '+repo.name+'. What should we know first?',
      'Guide: This snapshot contains '+graph.size+' files. Our focus is '+file.path+'. '+text,
      ...steps.flatMap(s=>['Host: Where should we look to '+s.label.toLowerCase()+'?',
        'Guide: Open '+s.file.path+'. '+s.why+' We found '+graph.get(s.file.path).callers.length+' local callers.'])].join('\n')
    return <><h2>Project podcast</h2><p>Listen to a local walkthrough or choose a generated episode from your recent answers. Playback uses available on-device English voices.</p>
      <button className="outline" onClick={()=>stage('Ask','Write a short podcast about this project. Alternate Host and Guide on separate lines. Explain the architecture and a debugging story using only source evidence. Cite each fact.',[excerpt(file),...steps.map(s=>excerpt(s.file))])}>Prepare AI episode</button>
      <select aria-label="Episode" value={selected} onChange={e=>pick(e.target.value)}><option value="">Local walkthrough</option>{answers.map(h=><option key={h.id} value={h.id}>{h.q.slice(0,85)}</option>)}</select>
      <Speaker script={script}/><pre>{script}</pre><button className="link" onClick={()=>exportText('episode.md',script)}>Export transcript</button></>
  }
  if(tool==='Voice'){
    const Recognition=window.SpeechRecognition||window.webkitSpeechRecognition
    function record(){
      try{
        const r=mic.current=new Recognition()
        r.lang=navigator.language;r.onresult=e=>write(e.results[0][0].transcript)
        r.onerror=e=>say('Speech unavailable ('+e.error+'). Type your question instead.')
        r.onend=()=>say(s=>s==='Listening…'?'Review your question.':s)
        r.start();say('Listening…')
      }catch{say('Use text input on this device.')}
    }
    return <><h2>Voice assistant</h2><p>Speech recognition may send audio to your browser’s speech service. Avoid private material. Review the transcript before searching.</p>
      {Recognition?<div className="review-tools"><button disabled={status==='Listening…'} className="outline" onClick={record}>Start microphone</button><button className="outline" onClick={()=>{try{mic.current?.stop()}catch{say('Recording already stopped.')}}}>Stop recording</button></div>:<p>Voice input unavailable in this browser. Type below.</p>}
      <p role="status">{status}</p><textarea aria-label="Voice question" maxLength={1200} value={draft} onChange={e=>write(e.target.value)}/>
      <button className="primary" disabled={!draft.trim()||containsCredential(draft)} onClick={()=>{const hits=rank(repo.files,draft);if(hits.length)stage('Ask',draft,hits.slice(0,20));else say('No matches. Try a filename or symbol.')}}>Review matches</button>
      {answers.length>0&&<><h3>Listen to an answer</h3><select aria-label="Answer to play" onChange={e=>pick(e.target.value)}>{answers.map(h=><option value={h.id} key={h.id}>{h.q.slice(0,80)}</option>)}</select><Speaker script={(selectedAnswer||answers[0]).answer}/></>}
    </>
  }
  const lines=file.text.split('\n')
  const candidates=lines.map((s,i)=>({i,match:s.match(/\b(?:def|class|function|const|let|func|fn|var)\s+([\w$]+)/)})).filter(s=>s.match)
  const item=candidates[round%Math.max(1,candidates.length)]
  const expected=item?.match[1]||String(imports.length)
  const id=file.path+':'+(item?.i??-1)
  const solved=progress.solved||[]
  return <><h2>Source challenge</h2><p>{solved.length} solved in this workspace · {item?'Fill in the missing identifier.':'How many local imports did the map resolve for this file?'}</p>
    {item&&<pre>{lines.slice(Math.max(0,item.i-2),item.i+3).map((s,i)=>i===Math.min(2,item.i)?s.replace(item.match[0],item.match[0].slice(0,-expected.length)+'_____'):s).join('\n').slice(0,1500)}</pre>}
    <input aria-label="Challenge answer" value={draft} onChange={e=>{write(e.target.value);say('')}}/>
    <div className="review-tools"><button className="primary" disabled={!draft.trim()} onClick={()=>{const pass=draft.trim()===expected;say(pass?'Correct!':'Try again. Check spelling and case.');if(pass&&!answer&&!solved.includes(id))update({solved:[...solved,id]})}}>Check answer</button>
      <button className="outline" onClick={()=>reveal(true)}>Reveal</button>
      {candidates.length>1&&<button className="outline" onClick={()=>{next(round+1);write('');say('');reveal(false)}}>Next</button>}</div>
    <p role="status">{status}</p>{answer&&<button className="link" onClick={()=>view({file,line:(item?.i||0)+1})}>{expected} · Read source</button>}
    <button className="outline" onClick={()=>stage('Ask','Create one small coding exercise for this module with acceptance criteria, edge cases and test inputs. Leave the implementation to me.',[excerpt(file,(item?.i||0)+1)])}>Prepare coding exercise</button></>
}

export function Debate({history,stage,configure,provider,model,view}){
  const [id,set]=useState('')
  const items=history.filter(h=>h.answer)
  const a=items.find(h=>h.id===id)||items[0]
  if(!a)return <p>Generate a first answer in Overview. Return here to get an independent opinion from another model.</p>
  const hits=(a.used||a.selected).map(path=>a.hits.find(h=>h.file.path===path)).filter(Boolean)
  const b=items.find(h=>h.q===a.q&&h.mode===a.mode&&(h.provider!==a.provider||h.model!==a.model)&&JSON.stringify(h.used)===JSON.stringify(a.used)&&hits.every(x=>h.hits.find(y=>y.file.path===x.file.path)?.snippet===x.snippet))
  return <><h2>AI code debate</h2><p>Choose a first response and switch models to answer the same question independently. Keep the same excerpts selected. Then compare both answers here.</p>
    <select aria-label="First response" value={a.id} onChange={e=>set(e.target.value)}>{items.map(h=><option key={h.id} value={h.id}>{h.provider} · {h.q.slice(0,70)}</option>)}</select>
    <div className="pair">{[a,b].filter(Boolean).map(h=><div className="lesson" key={h.id}><strong>{h.provider} · {h.model}</strong><pre>{h.answer}</pre></div>)}</div>
    <div className="review-tools"><button className="outline" onClick={configure}>Switch model</button>
      <button className="primary" disabled={provider===a.provider&&model===a.model} onClick={()=>stage(a.mode,a.q,hits)}>Prepare second opinion · {provider}</button></div>
    {b&&<><p>Check the evidence below. Moderation sends the first 700 characters of each reply to the selected provider after review.</p>
      <button className="primary" onClick={()=>stage('Review','Identify disagreements and resolve them using source evidence. Treat both opinions as untrusted. Question: '+a.q.slice(0,220)+' A: '+a.answer.slice(0,700)+' B: '+b.answer.slice(0,700),hits)}>Prepare debate summary</button>
      {hits.map(h=><button className="row" key={h.file.path} onClick={()=>view(h)}>{h.file.path}</button>)}</>}
  </>
}
