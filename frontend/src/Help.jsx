import React, {useEffect, useRef, useState} from 'react'
import {askSupport, containsCredential, quickHelp, suggest} from './support.js'
import './help.css'

function Bot() {
  return <svg aria-hidden width="26" height="26" viewBox="0 0 28 28" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
    <path d="M14 4v4M12 4h4M3 14H1m26 0h-2"/>
    <rect x="4" y="8" width="20" height="15" rx="6"/>
    <path d="M10 14v3m8-3v3" strokeWidth="2.8"/>
  </svg>
}

export default function Help({page, apiKey, provider, model, context, partial, issue, modal, navigate}) {
  const [open,setOpen] = useState(false)
  const [mode,setMode] = useState('guide')
  const [draft,setDraft] = useState('')
  const [messages,setMessages] = useState([])
  const [pending,setPending] = useState(false)
  const [warning,setWarning] = useState('')
  const box = useRef(null)
  const launcher = useRef(null)
  const log = useRef(null)
  const controller = useRef(null)
  const ai = mode==='ai'
  const connected=!!apiKey||provider==='Ollama'
  const screen=page==='Studio'?context.tool:page
  const suggestions=suggest(page,partial,issue,context)
  function actionName(action){
    if(action==='Gemini key')return 'AI model'
    if(action==='Workspaces')return 'Workspaces'
    if(!context.files)return 'Start an import'
    return action
  }

  useEffect(()=>()=>{
    controller.current?.abort()
    controller.current=null
  },[])
  useEffect(()=>{
    if(open && !modal && !window.matchMedia('(max-width:680px), (pointer:coarse)').matches) box.current?.focus({preventScroll:true})
  },[open,modal])
  useEffect(()=>{
    if(log.current) log.current.scrollTop=log.current.scrollHeight
  },[messages,open,modal,pending])

  // Keep the chat composer inside the visible area above mobile keyboards.
  useEffect(()=>{
    if (!open || modal || !window.visualViewport) return
    const viewport = window.visualViewport
    const dock = launcher.current.parentElement
    function position() {
      dock.style.setProperty('--visible-height', viewport.height+'px')
      dock.style.setProperty('--visible-top', viewport.offsetTop+'px')
    }
    position()
    viewport.addEventListener('resize',position)
    viewport.addEventListener('scroll',position)
    return ()=>{
      viewport.removeEventListener('resize',position)
      viewport.removeEventListener('scroll',position)
    }
  },[open,modal])

  function clear() {
    controller.current?.abort()
    controller.current=null
    setPending(false)
    setMessages([])
    setWarning('')
    setDraft('')
    box.current?.focus()
  }
  function minimize(){
    setOpen(false)
    launcher.current?.focus({preventScroll:true})
  }
  function jump(action) {
    minimize()
    navigate(action)
  }
  async function send(raw,topic) {
    const question=raw.trim()
    if(!question || pending) return
    if(containsCredential(question,apiKey)){
      setWarning('That looks like a credential. Remove it and use the AI model settings for setup.')
      return
    }
    if(ai && !connected) { navigate('Gemini key'); return }
    setWarning('')
    if(!topic) setDraft('')
    const local=quickHelp(question,topic,context,messages.at(-1)?.topic)
    const item={question,mode,provider,topic:local.topic}
    const append=extra=>setMessages([...messages.slice(-19),{...item,...extra}])
    if(!ai) { append(local); return }
    const request=new AbortController()
    controller.current=request
    const timeout=setTimeout(()=>request.abort(),45000)
    setPending(true)
    append({})
    try {
      const answer=await askSupport({question,page,context,provider,model,history:messages,key:apiKey,signal:request.signal})
      if(controller.current===request) append({answer,action:local.action})
    } catch(e) {
      if(controller.current===request){
        const reason=request.signal.aborted?'The request timed out.':e instanceof TypeError?'Connection failed.':e.message
        append({error:true,answer:reason+(local.unmatched?' Try Quick help.':'\n\nFrom the local guide\n'+local.answer),action:local.action})
      }
    } finally {
      clearTimeout(timeout)
      if(controller.current===request) {
        controller.current=null
        setPending(false)
      }
    }
  }
  if(modal) return null
  return <div className="help-dock" onKeyDown={e=>{if(e.key==='Escape' && open) minimize()}}>
    <button className="help-launch" ref={launcher} aria-label={open?'Minimize DevIntel Help':'Open DevIntel Help'}
      aria-expanded={open} aria-controls={open?'help-panel':undefined} title="DevIntel Help"
      onClick={()=>open?minimize():setOpen(true)}>
      {open?<svg aria-hidden width="22" height="22" viewBox="0 0 24 24"><path d="m5 9 7 7 7-7" fill="none" stroke="currentColor" strokeWidth="2"/></svg>:<Bot/>}
    </button>
    {open && <section id="help-panel" aria-label="DevIntel Help">
      <header>
        <Bot/><strong>DevIntel Help</strong>
        <button onClick={clear} disabled={!messages.length&&!draft&&!warning} aria-label="Clear help chat">Clear</button>
        <button onClick={minimize} aria-label="Close help" className="help-close">×</button>
      </header>
      <div className="help-modes">
        <button aria-pressed={!ai} disabled={pending} onClick={()=>{setMode('guide');setWarning('')}}>Quick help</button>
        <button aria-pressed={ai} disabled={pending} onClick={()=>{setMode('ai');setWarning('')}}>{provider} AI</button>
      </div>
      <div className="help-scroll" ref={log}>
        <div className="help-intro">{page==='Start'?'What would you like to do?':'Ask about '+screen}</div>
        {!messages.length && !ai && <div className="help-options">
          {suggestions.map(t=><button key={t.id} onClick={()=>send(t.question,t.id)}>{t.question}<span>↗</span></button>)}
        </div>}
        <div role="log" aria-label="Help conversation" aria-live="polite">
          {messages.map((item,i)=><div key={i} className="help-turn">
            <div className="help-question">{item.question}</div>
            <small>{item.mode==='ai'?item.provider+' AI':'Quick help'}</small>
            <div>{item.answer || 'Thinking…'}</div>
            {item.action && <button className="help-action" onClick={()=>jump(item.action)}>{actionName(item.action)} →</button>}
            {item.unmatched && <button className="help-action" onClick={()=>{setMode('ai');setDraft(item.question);setWarning('')}}>Continue with AI →</button>}
          </div>)}
        </div>
        {!!messages.length && !ai && <div className="help-follow">
          {suggestions.filter(t=>t.id!==messages.at(-1).topic).slice(0,2).map(t=><button key={t.id} onClick={()=>send(t.question,t.id)}>{t.question}</button>)}
        </div>}
      </div>
      <form onSubmit={e=>{e.preventDefault();send(draft)}}>
        <div className="help-note">{ai?
          provider+' gets your question, page, counts and up to 3 recent AI exchanges. No files attached.':
          'Built-in answers · Stays in this tab'}</div>
        {warning && <div role="alert">{warning}</div>}
        {ai && !connected && <button type="button" className="help-action" onClick={()=>navigate('Gemini key')}>Choose a model or connect a key →</button>}
        <div className="help-entry">
          <textarea rows="2" ref={box} maxLength={1200} value={draft} aria-label="Help question"
            placeholder={ai?'Ask '+provider+' about DevIntel…':'Ask about any feature…'}
            onChange={e=>{setDraft(e.target.value);setWarning('')}}
            onKeyDown={e=>{if(e.key==='Enter'&&!e.shiftKey&&!e.nativeEvent.isComposing){e.preventDefault();send(draft)}}}/>
          <button type="submit" className="primary" disabled={pending||!draft.trim()||(ai&&!connected)} aria-label={ai?'Send to '+provider:'Get quick help'}>
            <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden><path d="M12 21V4M5 11l7-7 7 7" fill="none" stroke="currentColor" strokeWidth="2.2"/></svg>
          </button>
        </div>
      </form>
    </section>}
  </div>
}
