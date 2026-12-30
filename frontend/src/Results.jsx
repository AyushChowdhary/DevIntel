import React,{useState,useEffect,useRef} from 'react'
import {AnswerBody,CodeBlock,Copy,Glyph} from './Answer.jsx'
import {explain} from './explain.js'
import {permalink} from './graph.js'
import {serverEnabled} from './server.js'

export function answerRefs(item){
  const sources=item.sources||item.used?.map((file,i)=>({id:i+1,file}))||[]
  return sources.map(s=>{
    const hit=item.hits.find(h=>h.file.path===s.file)
    return {...s,line:s.line||hit?.line,hit}
  })
}

function Path({path,line}){
  const parts=path.split('/')
  const name=parts.pop()
  return <span className="di-path"><strong>{name}</strong><span>{parts.length?parts.join('/')+' · ':''}L{line}</span></span>
}

function Matches({current,repo,cap,more,busy,view,toggle,progress,update}){
  const [filter,set]=useState('')
  const hits=current.hits.filter(h=>h.file.path.toLowerCase().includes(filter.trim().toLowerCase()))
  if(!current.hits.length)return null
  return <div className="di-matches">
    <div className="match-head"><h2>Matching files <span>{hits.length}</span></h2>
      {current.hits.length>5&&<input type="search" value={filter} aria-label="Filter matching paths" placeholder="Filter by path" onChange={e=>set(e.target.value)}/>}
    </div>
    {!hits.length&&<p>{filter?'No matching path. Try another filename.':'No matches in this index. Try a shorter phrase or a symbol name.'}</p>}
    {hits.slice(0,cap).map((h,i)=>{
      const {file,line,snippet,origin}=h
      const id=current.id+':'+file.path
      const chosen=current.selected.includes(file.path)
      return <div className="di-match" key={file.path}>
        <label title="Include this excerpt"><input type="checkbox" aria-label={'Include '+file.path} checked={chosen}
          disabled={!!busy||(!chosen&&current.selected.length>=5)} onChange={()=>toggle(file.path)}/></label>
        <details open={i===0}>
          <summary><Path path={file.path} line={line}/></summary>
          <CodeBlock language={origin==='PR diff'?'diff':file.path.split('.').pop().slice(0,16)} value={snippet}/>
          <div className="di-match-tools">
            <button onClick={()=>view(h)}><Glyph name="file"/>Open file</button>
            {repo.sha&&!origin&&<a target="_blank" rel="noreferrer" href={permalink(repo,file.path,line)}>GitHub ↗</a>}
            <label><input type="checkbox" checked={progress.checked.some(x=>x.id===id)}
              onChange={e=>update({checked:e.target.checked?[...progress.checked,{id,file,line,question:current.q}]:progress.checked.filter(x=>x.id!==id)})}/>Checked for handoff</label>
          </div>
        </details>
      </div>
    })}
    {hits.length>cap&&<button className="outline" onClick={more}>More matches</button>}
  </div>
}

function QuickAnswer({current,view}){
  const notes=React.useMemo(()=>explain(current.q,current.hits,current.mode),[current.q,current.hits,current.mode])
  return <article className="di-paper di-quick" aria-label="Quick answer">
    <div className="di-byline"><span className="di-emblem"><Glyph name="spark"/></span>
      <div><strong>Quick answer</strong><small>Local analysis</small></div>
      <Copy value={notes.map(n=>n.text+(n.hit?' ('+n.hit.file.path+':'+n.hit.line+')':'')).join('\n\n')} label="Copy answer"/>
    </div>
    <div className="di-prose">{notes.map(({text,hit},i)=><p key={i}>
      {text.split('`').map((part,j)=>j%2?<code key={j}>{part}</code>:part)}
      {hit&&<> <button className="inline-ref" title={hit.file.path+' · L'+hit.line}
        aria-label={'Open '+hit.file.path+' near line '+hit.line} onClick={()=>view(hit)}>[{current.hits.indexOf(hit)+1}]</button></>}
    </p>)}</div>
  </article>
}

export default function Results(props){
  const {current,provider,view,busy,save,setSave,generate,launch,edit}=props
  const [matches,show]=useState(false)
  const [full,setFull]=useState(false)
  const root=useRef(null)
  const {answer,q,mode,selected,warning}=current
  const reading=!!answer&&!matches
  const refs=answerRefs(current)
  const pending=busy==='Generating answer…'
  useEffect(()=>{if(props.error)top()},[props.error])
  const long=q.length>250||q.split('\n').length>4
  const cut=q.split('\n').slice(0,4).join('\n').slice(0,250)
  function top(){root.current?.scrollIntoView({block:'start'})}
  useEffect(()=>{if(answer){show(false);top()}},[answer,current.provider,current.model,current.generatedAt])
  const label=mode==='Review'?'Code review':mode==='Debug'?'Diagnosis':'Answer'
  const settings=<div className="di-options">
    <div className="di-count"><strong>Selected excerpts</strong><span>{selected.length} / 5</span></div>
    <div className="di-meter" aria-hidden>{[1,2,3,4,5].map(i=><span key={i} className={i<=selected.length?'filled':''}/>)}</div>
    <p>{provider==='Ollama'?'Uses your local Ollama model.':'Review your question and selected code before sending them to '+provider+'.'}</p>
    {serverEnabled&&provider!=='Ollama'&&<label><input type="checkbox" checked={save} disabled={!!busy} onChange={e=>setSave(e.target.checked)}/>Save answers on server for up to 7 days. Restarts may clear them.</label>}
    <button className="primary" disabled={!!busy||!selected.length} onClick={generate}><Glyph name="spark"/>{pending?'Generating…':(answer?'Regenerate with ':'Explain with ')+provider}</button>
  </div>
  return <section className="results di-results" ref={root} aria-label="Repository response">
    <div className="di-question">
      <div className="di-top"><span className="di-kicker">{mode==='Review'?'Review request':mode==='Debug'?'Reported issue':'Your question'}</span>
        <button onClick={()=>edit(false)} disabled={!!busy}><Glyph name="edit"/>Edit</button>
        <button onClick={()=>edit(true)} disabled={!!busy}><Glyph name="plus"/>New search</button></div>
      <div className="di-query">{long&&!full?cut+'…':q}</div>
      {long&&<button className="di-expand" onClick={()=>setFull(!full)} aria-expanded={full}>{full?'Show less':'Read full request'}</button>}
    </div>
    {!answer&&<QuickAnswer current={current} view={view}/>}
    {answer&&<div className="di-tabs">
      <button aria-pressed={reading} onClick={()=>show(false)}>{label}</button>
      <button aria-pressed={!reading} onClick={()=>show(true)}>Files · {current.hits.length}</button>
    </div>}
    {props.error&&<p role="alert" className="di-warning">{props.error}</p>}
    {pending&&<div className="di-loading" role="status">Preparing your {label.toLowerCase()} with {provider}…</div>}
    <div className={'di-layout '+(reading?'is-reading':'is-matching')}>
      {reading?<div className="di-paper">
        <div className="di-byline"><span className="di-emblem"><Glyph name="spark"/></span>
          <div><strong>{current.provider||'Gemini'}</strong>{current.model&&<small>{current.model}</small>}</div>
          <Copy value={answer} label="Copy answer"/></div>
        {warning&&<p className="di-warning" role="status">{warning}</p>}
        <AnswerBody text={answer} sources={refs} view={view}/>
        <div className="di-actions">{[['Verify','check'],['Debate','debate'],['Podcast','listen']].map(([name,icon])=>
          <button key={name} onClick={()=>launch(name)}><Glyph name={icon}/>{name}</button>)}</div>
      </div>:<Matches {...props}/>}
      {reading?<div className="di-rail">
        <div className="di-sources"><h3>Answer sources <span>{refs.length}</span></h3>
          {refs.map(s=><button key={s.id} disabled={!s.hit} onClick={()=>view(s.hit)}><span className="di-number">{s.id}</span><Path path={s.file} line={s.line}/></button>)}
          {!refs.length&&<p>No source list saved.</p>}
          <button className="di-change" onClick={()=>{show(true);top()}}>Review excerpts <Glyph name="arrow"/></button>
        </div>
        <p>Numbers link to the original excerpts. Check suggested edits before applying them.</p>
      </div>:!!current.hits.length&&<div className="di-rail">{settings}</div>}
    </div>
  </section>
}
