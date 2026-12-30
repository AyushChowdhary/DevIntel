import React,{useState} from 'react'
import {serverEnabled} from './server.js'

export function ModelForm({provider,model,configure,hasKey}){
  const [choice,set]=useState(provider)
  const local=choice==='Ollama'
  const defaults={Gemini:'gemini-flash-latest',OpenAI:'gpt-4.1-mini',Claude:'claude-sonnet-4-6',Ollama:'qwen2.5-coder:7b'}
  return <form onSubmit={e=>{
    e.preventDefault()
    const fields=e.currentTarget.elements
    configure(choice,fields.model.value.trim()||defaults[choice],local?'':fields.token.value.trim())
  }}>
    <label>Answer provider<select aria-label="Answer provider" value={choice} onChange={e=>set(e.target.value)}>
      {Object.keys(defaults).filter(n=>serverEnabled || n==='Ollama' || n==='Gemini').map(n=><option key={n}>{n}</option>)}
    </select></label>
    <label>Model ID<input name="model" key={choice} maxLength={100} required pattern={local?undefined:'[a-zA-Z0-9_.\\-]+'}
      defaultValue={choice===provider && model?model:defaults[choice]} disabled={!serverEnabled&&!local}/></label>
    {local?<p>Uses Ollama on this device at 127.0.0.1:11434. Install the model and allow this exact site origin. Some browsers block local connections.</p>:<>
      <p>Keys stay in tab memory until reload. {serverEnabled?'Your question, selected excerpts and key pass through the DevIntel server to '+choice+'.':'This browser contacts Google directly.'} Provider fees may apply. AI chat uses this provider too.</p>
      <input key={'token'+choice} name="token" type="password" aria-label={choice+' API key'} autoComplete="off" minLength={10} maxLength={256} required placeholder={choice+' API key'}/>
    </>}
    <button className="primary">Use for this session</button>
    {(hasKey || provider==='Ollama') && <button type="button" onClick={()=>configure('Gemini','','')}>Disconnect model</button>}
  </form>
}

export function SizeChoice({large,onChange,busy,cancel}){
  return <div className="size-choice">
    <label><input type="checkbox" checked={large} disabled={!!busy} onChange={e=>onChange(e.target.checked)}/>Large project</label>
    {large && <p>Up to 3,000 files · 512 KiB each · 48 MiB total. A desktop browser is recommended. GitHub may limit downloads.</p>}
    {busy && <button type="button" onClick={cancel}>Cancel import</button>}
  </div>
}
export function Shelf({labels,resume,remove,save,hasProject,notice}){
  const [confirm,set]=useState('')
  return <section className="shelf">
    <h3>Workspaces on this device</h3>
    <p>Saving stores a copy of source files, up to 25 searches and answers including matched files from connected projects, plans, decisions, challenge progress, reading progress and handoff notes in this browser. No account sync. Clear saved copies on shared devices. Model settings and keys are excluded.</p>
    {hasProject && <button className="primary" onClick={save}>Save a snapshot</button>}
    {notice && <p role="status">{notice}</p>}
    {!labels.length && <p>No saved projects yet.</p>}
    {labels.map(item=><div className="shelf-item" key={item.id}>
      <strong>{item.name} {item.scope}</strong>
      <p>{item.count} files · {item.sha?.slice(0,8)||'Local'} · {new Date(item.time).toLocaleString()}</p>
      {confirm===item.id?<><button onClick={()=>{remove(item.id);set('')}}>Delete permanently</button>
        <button onClick={()=>set('')}>Cancel</button></>:<>
        <button className="outline" onClick={()=>resume(item.id)}>Resume</button>
        <button onClick={()=>set(item.id)}>Delete</button></>}
    </div>)}
  </section>
}

export function GitAccess(){
  return <details className="gitaccess"><summary>Private GitHub access</summary>
    <p>Use a short-lived fine-grained token limited to this repository with Contents read access. Add Pull requests read access only for PR review. The browser sends the token directly to GitHub and keeps it in memory for this open project. Reload or switch projects to clear it. Never paste it into chat.</p>
    <input name="access" type="password" autoComplete="off" aria-label="GitHub read token" placeholder="Fine-grained token" pattern="github_pat_[A-Za-z0-9_]+" maxLength={256}/>
  </details>
}

export function Palette({items,select}){
  const [q,set]=useState('')
  const [active,move]=useState(0)
  const filtered=items.filter(s=>s.toLowerCase().includes(q.toLowerCase()))
  return <div className="palette">
    <input autoFocus placeholder="Find a tool or page" aria-label="Find command" value={q} onChange={e=>{set(e.target.value);move(0)}} onKeyDown={e=>{
      if(!filtered.length)return
      if(e.key==='Enter'){e.preventDefault();select(filtered[active])}
      if(['ArrowDown','ArrowUp'].includes(e.key)){
        e.preventDefault()
        const next=(active+(e.key==='ArrowDown'?1:-1)+filtered.length)%filtered.length
        move(next);e.target.parentElement.querySelectorAll('button')[next]?.scrollIntoView({block:'nearest'})
      }
    }}/>
    {!filtered.length&&<p>No matching tool.</p>}
    {filtered.map((name,i)=><button key={name} className="row" aria-current={active===i} onClick={()=>select(name)}>{name} ↗</button>)}
  </div>
}
