import {groups} from './intelligence.js'
import {Planner,Health,Deploy,Audit} from './Planner.jsx'
import {Universe,Replay,Timeline,Pulls,Monitor} from './Explore.jsx'
import {Practice,Debate} from './Practice.jsx'
import Memory from './Memory.jsx'
import React,{useState,useMemo} from 'react'
import {dependencyGraph} from './graph.js'
import {recheck,assess,learning,frames,interview,contracts,crossHits,documentation,excerpt,exportText} from './insights.js'
import {library} from './library.js'
import {rank} from './workspace.js'


function MapView({node,select,view}){
  const [expanded,expand]=useState(false)
  const related=(items,title)=> <div className="branch">
    <small>{title} · {items.length}</small>
    {items.slice(0,expanded?items.length:5).map(({file})=>
      <button key={file.path} onClick={()=>select(file.path)} title={file.path}>
        <strong>{file.path.split('/').pop()}</strong><small>{file.path.split('/').slice(0,-1).join('/')||'Root'}</small>
      </button>)}
    {!items.length && <p>None resolved</p>}
  </div>
  return <>
    <div className="network">
      {related(node.callers,'Imported by')}
      <div className="pivot">
        <small>Selected module</small><strong>{node.file.path}</strong>
        <button onClick={()=>view({file:node.file})}>Read source ↗</button>
      </div>
      {related(node.imports,'Imports')}
    </div>
    {Math.max(node.callers.length,node.imports.length)>5 && <button className="link" onClick={()=>expand(!expanded)}>{expanded?'Show fewer':'Show all connections'}</button>}
    <p>Choose a neighbor to follow its connections. Static Python and JS/TS imports only. Dynamic dependencies and aliases may be missing.</p>
  </>
}
function Bridge({repo,labels,view,stage}){
  const [other,setOther]=useState(null),[query,setQuery]=useState(''),[hits,result]=useState(null),[error,warn]=useState('')
  const shared=useMemo(()=>{
    if(!other)return []
    const b=contracts(other.files)
    return [...contracts(repo.files)].filter(([k])=>b.has(k)).map(([k,h])=>[k,h,b.get(k)])
  },[repo,other])
  return <>
    <h3>Connect two projects</h3>
    <p>Save a second workspace on this device, then select it here. Matching API path strings are clues to a connection, not proof of runtime traffic.</p>
    <select aria-label="Second workspace" defaultValue="" onChange={async e=>{
      const id=e.target.value
      setOther(null);result(null);warn('')
      if(id) try{setOther((await library('load',id)).repo)}catch{warn('Could not open that snapshot.')}
    }}>
      <option value="">Choose a saved snapshot</option>
      {labels.map(x=><option key={x.id} value={x.id}>{x.name} · {x.sha?.slice(0,8)||'Local'} · {new Date(x.time).toLocaleString()}</option>)}
    </select>
    {error && <p role="alert">{error}</p>}
    {other && <>
      <p>A · {repo.name} {repo.sha?.slice(0,8)} &nbsp; B · {other.name} {other.sha?.slice(0,8)}</p>
      <form className="review-tools" onSubmit={e=>{e.preventDefault();if(query.trim())result(crossHits(repo,other,query))}}>
        <input aria-label="Search both projects" value={query} maxLength={200} placeholder="Search both projects for a symbol" onChange={e=>{setQuery(e.target.value);result(null)}}/>
        <button className="primary" disabled={!query.trim()}>Search both</button>
      </form>
      {hits?.length===0 && <p>No matching references in either project.</p>}
      {!!hits?.length && <><p>Up to ten results per project. Review excerpts from both before sharing with a provider.</p><button className="outline" onClick={()=>stage('Ask','Trace '+query+' between A and B. Distinguish confirmed references from guesses.',hits)}>Prepare AI comparison</button>
        {hits.map(h=><button key={h.file.path} className="row" onClick={()=>view(h)}>{h.file.path} · L{h.line}</button>)}</>}
      <h3>Shared API paths · {shared.length}</h3>
      {shared.map(([k,a,b])=><div key={k} className="review-tools"><code>{k}</code>
        <button className="outline" onClick={()=>view(a)}>A · {a.file.path}:{a.line}</button>
        <button className="outline" onClick={()=>view(b)}>B · {b.file.path}:{b.line}</button>
        <button className="link" onClick={()=>{setQuery(k);result(crossHits(repo,other,k))}}>Trace path</button></div>)}
    </>}
  </>
}

function Recheck({repo,labels,view}){
  const previous=labels.filter(x=>x.name===repo.name)
  const [report,set]=useState(null)
  const [pending,wait]=useState(false)
  const [error,warn]=useState('')
  if(!previous.length)return <p>Save a snapshot with checked references, open a new revision of this project and return here to check what moved.</p>
  return <section className="panel">
    <h3>Recheck saved evidence</h3>
    <p>Compare each saved line and its neighbors against this index. Matching text does not guarantee unchanged behavior. Check that both snapshots cover the same paths.</p>
    <select disabled={pending} aria-label="Snapshot to recheck" defaultValue="" onChange={async e=>{
      const id=e.target.value
      set(null);warn('')
      if(!id)return
      wait(true)
      try{const snapshot=await library('load',id);set(recheck(snapshot.checked,repo.files))}
      catch{warn('The snapshot could not be read.')}
      finally{wait(false)}
    }}>
      <option value="">Select earlier evidence</option>
      {previous.map(x=><option key={x.id} value={x.id}>{x.sha?.slice(0,8)||'Local'} · {x.scope} · {new Date(x.time).toLocaleString()}</option>)}
    </select>
    {error && <p role="alert">{error}</p>}
    {report?.length===0 && <p>No checked references in that snapshot.</p>}
    {report?.map(({hit,status,file,line})=><div key={hit.id} className="lesson">
      <strong>{status} · {hit.file.path}</strong>
      <p>{hit.question}</p>
      <div className="review-tools"><button className="outline" onClick={()=>view(hit)}>Saved · L{hit.line}</button>
        {file && <button className="outline" onClick={()=>view({file,line})}>Current {line?'· L'+line:'file'}</button>}
      </div>
    </div>)}
  </section>
}

export default function Studio({token,history,provider,model,configure,repo,view,stage,labels,progress,update,save,busy,tool,setTool}){
  React.useEffect(()=>{
    if(window.matchMedia('(max-width:680px)').matches){
      const frame=requestAnimationFrame(()=>document.querySelector('.studio-actions')?.scrollIntoView({block:'start'}))
      return ()=>cancelAnimationFrame(frame)
    }
  },[tool])
  const {files}=repo
  const graph=useMemo(()=>dependencyGraph(files),[files])
  const nodes=useMemo(()=>[...graph.values()].sort((a,b)=>b.callers.length-a.callers.length),[graph])
  const {goal,done,notes}=progress
  const path=progress.focus||nodes[0].file.path
  const node=graph.get(path)
  const [term,filterPath]=useState('')
  const options=term ? nodes.filter(n=>n.file.path.toLowerCase().includes(term.toLowerCase())) : nodes
  const [trace,setTrace]=useState(''),[round,next]=useState(0),[response,write]=useState(''),[show,reveal]=useState(false)
  const [resolved,setResolved]=useState(null)
  const choose=focus=>{filterPath('');update({focus});next(0);write('');reveal(false)}
  const risk=useMemo(()=>assess(graph,path),[graph,path])
  const steps=useMemo(()=>learning(graph,goal),[graph,goal])
  const readings=()=>steps.map(s=>excerpt(s.file))
  const cards=useMemo(()=>interview(graph,path),[graph,path])
  const card=cards[round]
  const reference=h=><button className="row" key={h.file.path+':'+h.line} onClick={()=>view(h)}><strong>{h.file.path}</strong><span>L{h.line} ↗</span></button>
  const prepare=(title,q,hits)=> <button className="outline" disabled={busy} onClick={()=>stage('Ask',q,hits())}>{title} ↗</button>
  const group=Object.keys(groups).find(g=>groups[g].includes(tool))||'Explore'
  const props={graph,repo,view,stage,labels,progress,update,save,tool,setTool,path,node,nodes,steps,choose,history,provider,model,configure}
  return <section className="studio">
    <div className="categories" aria-label="Tool groups">{Object.entries(groups).map(([g,list])=><button key={g} aria-pressed={g===group} onClick={()=>setTool(list[0])}>{g}</button>)}</div>
    <div className="tool-tabs" aria-label="Studio tools">
      {groups[group].map(t=>
        <button key={t} aria-pressed={tool===t} onClick={()=>setTool(t)}>{t==='Learn'?'Reading path':t}</button>)}
    </div>
    <div className="panel">
      {['Map','Risk','Interview','Rehearsal','Universe','Replay','Explain','Podcast','Challenge','Memory'].includes(tool) && <>
        <label className="studio-title" htmlFor="module">Focus file</label>
        <p className="selected-module">{path}</p>
        {nodes.length>12 && <input className="module-filter" type="search" aria-label="Filter focus files" placeholder="Filter files by path" value={term} onChange={e=>filterPath(e.target.value)}/>}
        {term&&<small role="status">{options.length} matches</small>}
        <select id="module" disabled={!options.length} value={term?'':path} onChange={e=>choose(e.target.value)}>
          {term&&<option disabled value="">{options.length?'Choose a match':'No matches'}</option>}
          {options.map(n=><option key={n.file.path}>{n.file.path}</option>)}
        </select>
      </>}
      {['Autopilot','Rehearsal'].includes(tool)&&<Planner key={tool} {...props}/>}
      {tool==='Memory'&&<Memory {...props}/>}
      {tool==='Universe'&&<Universe {...props}/>}
      {tool==='Replay'&&<Replay key={path} {...props}/>}
      {tool==='Timeline'&&<Timeline token={token} {...props}/>}
      {tool==='Pull requests'&&<Pulls token={token} {...props}/>}
      {tool==='Health'&&<><Health {...props}/><Monitor token={token} {...props}/></>}
      {tool==='Deploy'&&<Deploy {...props}/>}
      {tool==='Verify'&&<Audit {...props}/>}
      {tool==='Debate'&&<Debate {...props}/>}
      {['Explain','Podcast','Challenge','Voice'].includes(tool)&&<Practice key={tool+path} {...props}/>}
      {tool==='Map' && <>
        <MapView node={node} select={choose} view={view}/>
        <div className="review-tools"><button className="primary" onClick={()=>setTool('Risk')}>Assess this change</button>
          <button className="outline" onClick={()=>setTool('Interview')}>Practice this module</button></div>
      </>}
      {tool==='Risk' && <>
        <h2>{risk.level} review priority</h2>
        <p>{risk.direct.length} direct and {risk.callers.length-risk.direct.length} indirect non-test callers. {risk.entry?'Likely entry point. ':''}{risk.checks.length} test {risk.checks.length===1?'file':'files'} reachable through imports.</p>
        <p>This estimate uses caller counts, entry-point names and detected tests. It cannot measure production failure probability or actual test coverage.</p>
        <h3>Suggested verification</h3>
        <p>{risk.checks.length?'Run the importing tests below and check the changed behavior.':'No importing tests resolved. Add a regression test for the affected behavior.'} {risk.candidates.length?'Filename matches are also listed for inspection.':''}</p>
        {risk.checks.map(reference)}
        {risk.candidates.map(file=>reference({file,line:1}))}
        {prepare('Prepare a test plan','Create a targeted regression plan for '+path+' based on these callers. Include an edge case and how to verify the change.',()=>[excerpt(node.file),...risk.affected.slice(0,4).map(h=>excerpt(h.file,h.line))])}
        <h3>Inspect affected imports</h3>{risk.callers.map(reference)}
      </>}
      {tool==='Learn' && <>
        <h2>First contribution</h2>
        <p>Choose a goal to tailor the reading order. Mark each step after inspecting the source.</p>
        <select aria-label="Learning goal" value={goal} onChange={e=>update({goal:e.target.value})}>
          {['General','Frontend','Backend','Testing'].map(g=><option key={g}>{g}</option>)}
        </select>
        <progress aria-label="Reading progress" value={steps.filter(s=>done.includes(s.file.path)).length} max={steps.length}/>
        {steps.map((s,i)=><div key={s.file.path} className="lesson">
          <label><input type="checkbox" checked={done.includes(s.file.path)} onChange={e=>update({done:e.target.checked?[...done,s.file.path]:done.filter(p=>p!==s.file.path)})}/>{i+1}. {s.label}</label>
          <p>{s.why}</p><button className="link" onClick={()=>view({file:s.file})}>{s.file.path} ↗</button>
        </div>)}
        {prepare('Prepare AI walkthrough','Onboard me for '+goal+' work. Explain these files in order, the flow between them, then propose a small first change and checks. Flag gaps.',readings)}
      </>}
      {tool==='Debug' && <>
        <h2>Trace an error</h2>
        <p>Paste a Python or JavaScript stack trace. Remove credentials first. Matching runs locally.</p>
        <textarea aria-label="Stack trace" maxLength={1800} value={trace} onChange={e=>{setTrace(e.target.value);setResolved(null)}} placeholder="Paste stack trace or error message"/>
        <button className="primary" disabled={!trace.trim()} onClick={()=>{
          const found=frames(files,trace)
          setResolved({exact:found.length>0,hits:found.length?found:rank(files,trace).slice(0,5)})
        }}>Locate frames</button>
        {resolved && <><p>{resolved.exact?'Matched source locations':resolved.hits.length?'No exact frames. Closest text matches':'No match. Check your indexed revision and scope.'}</p>
          {resolved.hits.map(reference)}
          {!!resolved.hits.length && <button className="outline" onClick={()=>stage('Debug',trace,resolved.hits)}>Prepare AI diagnosis ↗</button>}</>}
      </>}
      {tool==='Connect' && <Bridge repo={repo} labels={labels} view={view} stage={stage}/>}
      {tool==='Docs' && <>
        <h2>Architecture notes</h2>
        <p>Generate a Markdown guide with the reading order, resolved imports, caller counts and detected API paths. Review internal paths before sharing.</p>
        <div className="review-tools">
          <button className="primary" onClick={()=>exportText('architecture.md',documentation(repo,graph,steps))}>Download Markdown</button>
          {prepare('Prepare AI documentation','Write a concise developer guide from these entry points. Include data flow, interfaces, setup only when evidenced, and unknowns.',readings)}
        </div>
        <h3>Most referenced modules</h3>
        {nodes.slice(0,8).map(n=><button className="row" key={n.file.path} onClick={()=>{choose(n.file.path);setTool('Map')}}><strong>{n.file.path}</strong><span>{n.callers.length} callers</span></button>)}
      </>}
      {tool==='Interview' && <>
        <small>QUESTION {round+1} / {cards.length}</small><h2>{card.q}</h2>
        <textarea aria-label="Your answer" value={response} maxLength={1200} onChange={e=>write(e.target.value)} placeholder="Explain it in your own words…"/>
        <div className="review-tools">
          <button className="primary" onClick={()=>reveal(!show)}>{show?'Hide hint':'Reveal hint'}</button>
          <button className="outline" onClick={()=>{next((round+1)%cards.length);reveal(false);write('')}}>Next question</button>
        </div>
        {show && <><p>{card.hint}</p>{reference(card.hit)}</>}
        {response.trim() && prepare('Prepare AI feedback',('Assess my interview response for accuracy, omissions and one follow-up. '+card.q+' My answer: '+response).slice(0,2000),()=>[card.hit,excerpt(node.file)])}
      </>}
      {tool==='Handoff' && <>
        <h2>Leave a trail for the next developer</h2>
        <p>Mark evidence in search results, then record what you verified and what still needs testing. Save the snapshot to resume later.</p>
        <textarea aria-label="Handoff notes" value={notes} maxLength={6000} onChange={e=>update({notes:e.target.value})} placeholder="What changed? What did you verify? What remains?"/>
        {progress.checked.map(h=><div key={h.id} className="review-tools"><button className="link" onClick={()=>view(h)}>{h.file.path}:{h.line}</button>
          <button onClick={()=>update({checked:progress.checked.filter(v=>v.id!==h.id)})}>Remove</button></div>)}
        <div className="review-tools"><button className="primary" onClick={()=>exportText('handoff.md',
          ['# '+repo.name,repo.sha||'Local snapshot',notes,'## Manually checked',...progress.checked.map(h=>'- '+h.file.path+':'+h.line+' — '+h.question),'## Reading completed',...done].join('\n\n'))}>Export handoff</button>
          <button className="outline" onClick={save}>Save workspace</button></div>
        <Recheck repo={repo} labels={labels} view={view}/>
      </>}
    </div>
    <p className="studio-foot">AI actions open an excerpt review first. Nothing is sent until you choose a model and submit.</p>
  </section>
}
