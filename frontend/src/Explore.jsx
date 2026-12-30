import React,{useState,useEffect,useMemo,useRef} from 'react'
import {traceFrom,architecture} from './intelligence.js'
import {library} from './library.js'
import {github} from './workspace.js'
import {excerpt} from './insights.js'

export function Universe({nodes,node,choose,view,setTool}){
  const [angle,rotate]=useState(0),[spin,toggle]=useState(false)
  const [zoom,scale]=useState(1)
  const drag=useRef(null)
  useEffect(()=>{
    if(!spin)return
    const id=setInterval(()=>rotate(x=>(x+0.7)%360),45)
    return ()=>clearInterval(id)
  },[spin])
  const scene=useMemo(()=>{
    const list=[...new Set([node,...[...node.imports,...node.callers].map(h=>nodes.find(n=>n.file===h.file)),...nodes])].slice(0,160)
    const points=list.map((n,i)=>{
      if(!i)return {n,x:0,y:0,z:0}
      const t=i*2.4,r=0.45+0.55*Math.sqrt(i/list.length)
      return {n,x:260*r*Math.cos(t),z:260*r*Math.sin(t),y:145*r*Math.sin(i*1.37)}
    })
    const byFile=new Map(points.map(p=>[p.n.file,p]))
    return {points,edges:points.flatMap(p=>p.n.imports.map(h=>[p,byFile.get(h.file)]).filter(pair=>pair[1])).slice(0,600)}
  },[nodes,node])
  const a=angle*Math.PI/180
  const projected=new Map(scene.points.map(p=>{
    const z=p.z*Math.cos(a)-p.x*Math.sin(a),k=zoom*540/(650-z)
    return [p,{x:320+(p.x*Math.cos(a)+p.z*Math.sin(a))*k,y:185+(p.y+z*.18)*k,r:p.n===node?11:Math.min(11,4+p.n.callers.length)*k+2}]
  }))
  return <><h2>Code universe</h2>
    <p>Drag or rotate to explore. Pick a node to recenter. Size reflects direct callers. Up to 160 modules and 600 static imports around your focus.</p>
    <svg className="orbit" viewBox="0 0 640 370" aria-label="Rotatable dependency graph" onPointerDown={e=>{drag.current=e.clientX;toggle(false);e.currentTarget.setPointerCapture(e.pointerId)}} onPointerMove={e=>{if(drag.current!==null){rotate(x=>x+(e.clientX-drag.current)*.5);drag.current=e.clientX}}} onPointerCancel={()=>drag.current=null} onPointerUp={()=>drag.current=null}>
      {scene.edges.map(([p,q],i)=>{
        const u=projected.get(p),v=projected.get(q)
        return <line key={i} x1={u.x} y1={u.y} x2={v.x} y2={v.y} stroke={p.n===node||q.n===node?'var(--acid)':'var(--muted)'} opacity={p.n===node||q.n===node ? .9 : .24}/>
      })}
      {[...projected].map(([p,pos])=><circle key={p.n.file.path} {...pos} fill={p.n===node?'var(--acid)':p.n.callers.length?'#64b5ea':'var(--muted)'} onPointerDown={e=>e.stopPropagation()} onClick={()=>choose(p.n.file.path)}><title>{p.n.file.path}</title></circle>)}
      <text x="320" y="222" textAnchor="middle">{node.file.path.split('/').pop().slice(0,34)}</text>
    </svg>
    <details className="nearby"><summary>Connected files · {node.imports.length+node.callers.length}</summary>
      {[...node.imports,...node.callers].map((h,i)=><button className="row" key={i} onClick={()=>choose(h.file.path)}>{i<node.imports.length?'Imports':'Used by'} · {h.file.path}</button>)}
      {!node.imports.length&&!node.callers.length&&<p>No local imports resolved. Select another focus file.</p>}
    </details>
    <div className="review-tools"><button className="outline" onClick={()=>toggle(!spin)}>{spin?'Pause':'Rotate'}</button>
      <label>Zoom<input type="range" min=".5" max="2" step=".05" value={zoom} onChange={e=>scale(+e.target.value)}/></label>
      <button className="outline" onClick={()=>view({file:node.file})}>Read source</button>
      <button className="primary" onClick={()=>setTool('Replay')}>Trace flow</button></div>
  </>
}

export function Replay({graph,path,view,choose}){
  const [trail,route]=useState(()=>traceFrom(graph,path)),[index,jump]=useState(0),[playing,play]=useState(false)
  const step=trail[index],node=graph.get(step.file.path)
  useEffect(()=>{
    if(!playing)return
    if(index===trail.length-1){play(false);return}
    const id=setTimeout(()=>jump(index+1),1800)
    return ()=>clearTimeout(id)
  },[playing,index,trail])
  const endpoints=useMemo(()=>{
    const out=[]
    for(const n of graph.values()){
      if(!/\.(py|[tj]sx?|go|java)$/.test(n.file.path))continue
      n.file.text.split('\n').forEach((line,i)=>{
        const m=line.match(/(?:\b(fetch|request)|\.(get|post|put|delete|patch))\s*\(\s*['"`](\/[\w.:/{\}$-]+)['"`]/i)
        if(m&&out.length<500)out.push({file:n.file,line:i+1,route:m[3],kind:m[1]||m[2]})
      })
    }
    return out
  },[graph])
  const current=endpoints.filter(h=>h.file===step.file)
  function branch(h){
    play(false)
    const before=trail.slice(0,index)
    const line=graph.get(h.file.path).callers.find(c=>c.file===step.file)?.line||1
    route([...before,{file:step.file,line},...traceFrom(graph,h.file.path).filter(v=>![...before,step].some(b=>b.file===v.file))].slice(0,20))
  }
  return <><h2>Project twin · Code replay</h2><p>Follow one possible chain of imports, up to 20 steps. Pick another branch to change the path. This static model cannot observe runtime traffic or execution order.</p>
    <div className="flow">{trail.map((h,i)=><button key={h.file.path} aria-pressed={index===i} onClick={()=>{play(false);jump(i)}}>{i+1} · {h.file.path.split('/').pop()}</button>)}</div>
    <div className="lesson" key={index}><small>STEP {index+1} / {trail.length}</small><strong>{step.file.path}</strong><code>{step.file.text.split('\n')[step.line-1]?.slice(0,240)}</code>
      <button className="link" onClick={()=>view(step)}>Inspect line {step.line}</button></div>
    <div className="review-tools"><button className="primary" disabled={trail.length<2} onClick={()=>{if(index===trail.length-1)jump(0);play(!playing)}}>{playing?'Pause':'Play path'}</button>
      <button className="outline" disabled={!index} onClick={()=>{play(false);jump(index-1)}}>Back</button>
      <button className="outline" disabled={index===trail.length-1} onClick={()=>{play(false);jump(index+1)}}>Step</button></div>
    <h3>Choose next import</h3>
    {node.imports.length===0&&<p>No further local imports resolved. Try an entry file like main or app.</p>}
    {node.imports.map(h=><button className="row" key={h.file.path} disabled={index>=19||trail.slice(0,index+1).some(x=>x.file===h.file)} onClick={()=>branch(h)}>{h.file.path}</button>)}
    <h3>Possible HTTP connections</h3><p>Matching literal paths only. Inspect method, host and payload manually.</p>
    {(current.length?current:endpoints).slice(0,15).map((h,i)=><div className="lesson" key={i}><button className="link" onClick={()=>view(h)}>{h.kind} {h.route} · {h.file.path}:{h.line}</button>
      {endpoints.filter(c=>c.route===h.route&&c.file!==h.file).slice(0,4).map((c,j)=><button className="outline" key={j} onClick={()=>choose(c.file.path)}>Follow {c.file.path} · {c.kind}</button>)}</div>)}
    {!endpoints.length&&<p>No literal requests or routes detected.</p>}
  </>
}

export function Timeline({labels,repo,graph,view,token}){
  const [past,set]=useState(null),[msg,say]=useState(''),[commits,list]=useState([]),[loading,wait]=useState(false)
  const delta=useMemo(()=>{
    if(!past)return null
    const before=architecture(past.files),after=architecture(repo.files)
    const old=new Map(past.files.map(f=>[f.path,f]))
    const files=repo.files.filter(f=>old.get(f.path)?.text!==f.text)
    return {added:[...after].filter(e=>!before.has(e)),lost:[...before].filter(e=>!after.has(e)),files,removed:past.files.filter(f=>!graph.has(f.path))}
  },[past,repo,graph])
  async function load(fn){
    say('');wait(true)
    try{await fn()}catch(e){say(e.message)}finally{wait(false)}
  }
  return <><h2>Code time machine</h2><p>Compare imports and source files against the current index. Skipped files can appear as removals. Loading a GitHub revision reads its files again.</p>
    <select disabled={loading} aria-label="Earlier workspace" defaultValue="" onChange={e=>{const id=e.target.value;if(id)load(async()=>set((await library('load',id)).repo))}}>
      <option value="">Choose a saved revision</option>{labels.filter(l=>l.name===repo.name&&l.scope===repo.scope).map(l=><option key={l.id} value={l.id}>{new Date(l.time).toLocaleString()} · {l.sha?.slice(0,8)||'Local'}</option>)}</select>
    {repo.sha&&<button className="outline" disabled={loading} onClick={()=>load(async()=>list(await gitRead(repo,'commits?per_page=10&sha='+repo.sha,token)))}>Load recent commits</button>}
    {commits.map(c=><button key={c.sha} disabled={loading||c.sha===repo.sha} className="row" onClick={()=>load(async()=>set(await github(repo.url,c.sha,repo.scope,{large:repo.large,token})))}>{c.sha.slice(0,8)} · {c.commit.message.split('\n')[0].slice(0,80)}</button>)}
    <p role="status">{loading?'Reading history…':msg}</p>
    {delta&&<><h3>{past.sha?.slice(0,8)||'Saved'} → {repo.sha?.slice(0,8)||'Open'}</h3>
      <p>{delta.files.length} added or edited · {delta.removed.length} removed · {delta.added.length} new imports · {delta.lost.length} lost imports</p>
      {[['+ ',delta.added],['− ',delta.lost]].map(([prefix,edges])=><div key={prefix}>{edges.slice(0,30).map(e=><p key={e}>{prefix}{e}</p>)}</div>)}
      {[...delta.files,...delta.removed].slice(0,40).map(f=><button key={f.path} className="row" onClick={()=>view({file:f})}>{graph.has(f.path)?'Current':'Earlier'} · {f.path}</button>)}
    </>}
  </>
}
export async function gitRead(repo,suffix,token){
  const res=await fetch('https://api.github.com/repos/'+repo.name+'/'+suffix,{redirect:'error',credentials:'omit',cache:'no-store',signal:AbortSignal.timeout(20000),headers:token?{Authorization:'Bearer '+token}:{}})
  if(!res.ok)throw Error('GitHub could not read this resource. Check permissions, number and rate limits.')
  return res.json()
}
export function Pulls({repo,graph,stage,token}){
  const [rows,set]=useState([]),[msg,say]=useState(''),[loading,wait]=useState(false)
  if(!repo.sha)return <p>Open a GitHub repository to inspect a pull request.</p>
  async function read(e){
    e.preventDefault();wait(true);set([]);say('')
    try{
      const num=Number(e.target.elements.pr.value)
      const data=await gitRead(repo,'pulls/'+num+'/files?per_page=100',token)
      const report=data.map(r=>{
        const file={path:'PR-'+num+'/'+r.filename,text:r.patch||''}
        const callers=graph.get(r.filename)?.callers||[]
        const flags=[r.status==='removed'?'Check deleted references':'',r.changes>250?'Large diff':'',!r.patch?'Patch unavailable':'',callers.length?'Check '+callers.length+' importers':'',/^[+].*(TODO|FIXME|console\.log|debugger)/m.test(r.patch||'')?'Review debug / TODO lines':''].filter(Boolean)
        return {file,flags,callers,changes:r.changes}
      })
      set(report);say('Read '+data.length+' files (first 100 only). Patches may be incomplete. Caller counts use the open index. No GitHub comments are posted.')
    }catch(e){say(e.message)}finally{wait(false)}
  }
  const evidence=rows.filter(r=>r.file.text).map(r=>({...excerpt(r.file),origin:'PR diff'}))
  return <><h2>Pull request review</h2><p>Read a PR from {repo.name}. Private repositories also need read access to pull requests.</p>
    <form onSubmit={read} className="review-tools"><input required aria-label="Pull request number" name="pr" type="number" min="1" max="999999999" placeholder="PR number"/><button className="primary" disabled={loading}>Review diff</button></form>
    <p role="status">{loading?'Reading patches…':msg}</p>
    {!!evidence.length&&<button className="outline" onClick={()=>stage('Review','Review these partial pull request patches. Prioritize regressions, missing tests and actionable comments. Line numbers refer to diff excerpts.',evidence)}>Prepare AI review</button>}
    {rows.map(r=><details key={r.file.path}><summary>{r.file.path} · {r.changes} lines · {r.flags.join(' / ')||'Inspect changes'}</summary>
      <p>{r.callers.map(c=>c.file.path).join(', ')}</p><pre>{r.file.text.slice(0,12000)}</pre></details>)}
  </>
}

export function Monitor({repo,token}){
  const [watch,set]=useState(false),[notice,say]=useState('')
  useEffect(()=>{
    if(!watch)return
    let done=false
    const check=async()=>{
      try{
        const result=await gitRead(repo,'commits/'+encodeURIComponent(repo.ref),token)
        if(!done)say(new Date().toLocaleTimeString()+' · '+(result.sha===repo.sha?'Up to date':'Revision changed to '+result.sha.slice(0,8)+'. Save your workspace before refreshing.'))
      }catch(e){if(!done){say(e.message);set(false)}}
    }
    check()
    const id=setInterval(check,300000)
    return ()=>{done=true;clearInterval(id)}
  },[watch,repo,token])
  if(!repo.sha)return null
  return <div className="lesson"><button className="outline" onClick={()=>set(!watch)}>{watch?'Stop monitoring':'Watch revision'}</button>
    <small>Checks {repo.ref} every five minutes while Health is open. Pinned commits stay fixed.</small><p role="status">{notice}</p></div>
}
