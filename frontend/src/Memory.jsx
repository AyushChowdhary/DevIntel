import {request,serverEnabled} from './server.js'
import React,{useState} from 'react'
import {containsCredential} from './support.js'
import {exportText} from './insights.js'

export default function Memory({progress,update,repo,view,path,save,graph}){
  const [query,filter]=useState(''),[msg,say]=useState('')
  const decisions=progress.decisions||[]
  const add=items=>update({decisions:[...items,...decisions].slice(0,500)})
  async function read(file){
    try{
      if(!file||file.size>2000000)throw Error()
      const data=JSON.parse(await file.text())
      if(data.name!==repo.name||!Array.isArray(data.notes)||data.notes.some(x=>!x||typeof x.path!=='string'||!graph.has(x.path)||typeof x.text!=='string'||!x.text.trim()||x.text.length>1500||containsCredential(x.text)||typeof x.author!=='string'||x.author.length>60))throw Error()
      const fresh=data.notes.filter(n=>!decisions.some(d=>d.text===n.text&&d.path===n.path&&d.author===n.author))
      if(fresh.length+decisions.length>500)throw Error()
      add(fresh.map(({text,path,author})=>({text,path,author,id:crypto.randomUUID(),revision:String(data.sha||'Local').slice(0,40)})))
      say('Merged '+fresh.length+' notes. Verify authors and references before use.')
    }catch{say('Use a matching DevIntel notes file, under 2 MB, with known paths and up to 500 notes total.')}
  }
  return <><h2>Codebase memory</h2><p>Record decisions, investigations and open questions for this file. Save a workspace to keep them in this browser. Autopilot includes relevant notes in its review prompt.</p>
    <form onSubmit={e=>{e.preventDefault();const f=e.target.elements,text=f.note.value.trim(),author=f.author.value.trim()
      if(!text||containsCredential(text+' '+author)){say('Add a note without credentials.');return}
      add([{id:crypto.randomUUID(),text,path,author,revision:repo.sha||'Local'}]);f.note.value='';say('Added to this session.') }}>
      <input name="author" placeholder="Author (optional)" aria-label="Author" maxLength={60}/>
      <textarea aria-label="Decision" name="note" required maxLength={1500} placeholder="What did you decide, why, and what would change your mind?"/>
      <div className="review-tools"><button disabled={decisions.length>=500} className="primary">Add decision</button><button type="button" className="outline" onClick={save}>Save workspace</button></div>
    </form>
    {serverEnabled&&<Room/>}
    <h3>Team notes · {decisions.length}</h3><p>Exchange notes asynchronously. Export includes paths, project name, authors and notes. Review before sharing. No source files are attached.</p>
    <button className="outline" onClick={()=>exportText('devintel-notes.json',JSON.stringify({name:repo.name,sha:repo.sha,notes:decisions}))}>Export team notes</button>
    <label>Merge notes<input type="file" accept=".json" onChange={e=>{read(e.target.files[0]);e.target.value=''}}/></label>
    <p role="status">{msg}</p><input placeholder="Filter by topic, file or author" aria-label="Filter notes" value={query} onChange={e=>filter(e.target.value)}/>
    {decisions.filter(d=>(d.text+d.path+d.author).toLowerCase().includes(query.toLowerCase())).map(d=><div key={d.id} className="lesson">
      <button className="link" onClick={()=>view({file:graph.get(d.path).file})}>{d.path}</button><small>{d.author||'Anonymous'} · {d.revision.slice(0,8)}</small><p>{d.text}</p>
      <button className="outline" onClick={()=>update({decisions:decisions.filter(x=>x!==d)})}>Remove note</button></div>)}
  </>
}


function Room(){
  const [code,set]=useState(''),[room,update]=useState(null),[error,warn]=useState(''),[busy,wait]=useState(false)
  const [draft,write]=useState('')
  const lock=React.useRef(false)
  const current=React.useRef(0)
  async function sync(action,invite=code){
    if(lock.current)return
    const id=current.current
    lock.current=true;wait(true)
    try{
      const result=await request('rooms','POST','',{action,invite,note:action==='post'?draft:''},AbortSignal.timeout(12000))
      if(id!==current.current)return
      warn('')
      if(result.closed){set('');update(null);write('');return}
      if(result.invite)set(result.invite)
      if(action==='post')write('')
      update(result)
    }catch(e){warn(e.message)}
    finally{lock.current=false;wait(false)}
  }
  React.useEffect(()=>{
    if(!room||!code||error)return
    const id=setInterval(()=>{if(!document.hidden)sync('read',code)},10000)
    return ()=>clearInterval(id)
  },[room,code,error])
  return <section className="lesson"><h3>Shared review room</h3>
    <p>Anyone with the invite code can read and post. Only posted text goes to the DevIntel room server. Avoid secrets and private source. Rooms expire after one hour or may disappear on restart. Names are unverified. Keep the code to rejoin after leaving this screen.</p>
    {!room?<><button className="outline" disabled={busy} onClick={()=>sync('create','')}>Create room</button>
      <input aria-label="Room invite code" value={code} autoComplete="off" type="password" onChange={e=>set(e.target.value.trim())} placeholder="Paste invite code"/>
      <button className="outline" disabled={busy||code.length!==43} onClick={()=>sync('read')}>Join room</button></>:<>
      <details><summary>Show invite code</summary><code>{code}</code></details>
      <small>Expires {new Date(room.expires*1000).toLocaleTimeString()} · Updates every 10 seconds</small>
      <div className="roomlog">{room.notes.map((n,i)=><p key={i}>{i+1} · {n}</p>)}</div>
      <textarea aria-label="Shared note" value={draft} onChange={e=>write(e.target.value)} placeholder="Write a review note" maxLength={800}/>
      <div className="review-tools"><button className="primary" disabled={busy||!draft.trim()||containsCredential(draft)||draft.includes(code)} onClick={()=>sync('post')}>Post to room</button>
        <button className="outline" disabled={busy} onClick={()=>sync('read')}>Refresh</button>
        <button className="outline" onClick={()=>{current.current++;update(null);set('');write('');warn('')}}>Leave</button>
        {room.creator&&<button className="outline" disabled={busy} onClick={()=>{if(confirm('Close the room and remove shared notes for everyone?'))sync('close')}}>Close room</button>}</div>
    </>}
    {error&&<p role="alert">{error}</p>}</section>
}
