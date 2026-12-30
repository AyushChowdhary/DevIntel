import React, {useMemo,useState} from 'react'
import {github,folder} from './workspace.js'
import {compare,findLines} from './review.js'

export function Find({files,view}) {
  const [term,set]=useState(''), [exact,toggle]=useState(false), [whole,word]=useState(false)
  const [limit,more]=useState(25)
  const results=useMemo(()=>findLines(files,term,exact,whole),[files,term,exact,whole])
  return <details className="finder">
    <summary>Find text in matching files</summary>
    <input aria-label="Find text" placeholder="Symbol, error message or literal text" maxLength={180}
      value={term} onChange={e=>{set(e.target.value);more(25)}}/>
    <div className="review-tools">
      <label><input type="checkbox" checked={exact} onChange={()=>toggle(!exact)}/>Match case</label>
      <label><input type="checkbox" checked={whole} onChange={()=>word(!whole)}/>Whole identifier</label>
    </div>
    {term && <p role="status">{results.length>500?'Over 500 matching lines. Refine the path or text.':results.length+' matching lines'}</p>}
    {results.slice(0,Math.min(limit,500)).map(hit=><button className="row match-line" key={hit.file.path+':'+hit.line} onClick={()=>view(hit)}>
      <strong>{hit.file.path} · L{hit.line}</strong><code>{hit.excerpt}</code>
    </button>)}
    {limit<Math.min(500,results.length) && <button className="link" onClick={()=>more(limit+25)}>Show more matches</button>}
  </details>
}

const label = r=>r.sha?.slice(0,10) || r.name
export default function Changes({repo,view,token}) {
  const [ref,set]=useState(''), [base,update]=useState(null), [busy,wait]=useState(false)
  const [error,warn]=useState(''), [checked,mark]=useState(new Set()), [pending,filter]=useState(false)
  const rows=useMemo(()=>base?compare(base.files,repo.files):[],[repo,base])
  async function load(promise) {
    wait(true);warn('')
    try {update(await promise);mark(new Set());filter(false)}
    catch(e){warn(e.message)}
    finally {wait(false)}
  }
  function download(){
    const safe=s=>s.replace(/[^\w./ -]/g,'_')
    const text=['# Review '+safe(repo.name),label(base)+' → '+label(repo),
      'Indexed files only. Import impact is approximate.', ...rows.map(r=>
      '- ['+(checked.has(r.path)?'x':' ')+'] '+r.kind+' `'+safe(r.path)+'` · first difference L'+r.line+
      (r.affected.length?'\n  - Check callers: '+r.affected.map(safe).join(', '):''))]
    const a=document.createElement('a')
    a.href=URL.createObjectURL(new Blob([text.join('\n')],{type:'text/markdown'}))
    a.download='devintel-review.md';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000)
  }
  return <section className="panel changes">
    <h2>Review changes</h2>
    <p>Compare an earlier snapshot with your current index. Start with the files that affect the most callers. A new comparison resets the checklist.</p>
    {repo.sha ? <form className="review-tools" onSubmit={e=>{e.preventDefault();if(ref.trim()&&!busy)load(github(repo.url,ref,repo.scope,{large:repo.large,token}))}}>
      <input aria-label="Base revision" placeholder="Earlier commit, tag or branch" value={ref} onChange={e=>set(e.target.value)}/>
      <button className="primary" disabled={busy||!ref.trim()}>Compare</button>
    </form> : <label>Choose an earlier local folder<input aria-label="Earlier local folder" type="file" webkitdirectory="" multiple disabled={busy}
      onChange={e=>{if(e.target.files.length)load(folder([...e.target.files],{large:repo.large,token}));e.target.value=''}}/></label>}
    {busy && <p role="status">Reading earlier snapshot…</p>}
    {error && <p role="alert">{error}</p>}
    {base && <>
      <h3>{label(base)} → {label(repo)} · {checked.size} / {rows.length} reviewed</h3>
      <p>Indexed paths only. Renames appear as removal and addition. Caller estimates include both snapshots. {base.skipped+repo.skipped} oversized or unreadable files excluded across snapshots.</p>
      {!rows.length ? <p>No differences in indexed files.</p> : <div className="review-tools">
        <label><input type="checkbox" checked={pending} onChange={()=>filter(!pending)}/>Hide reviewed</label>
        <button className="outline" onClick={download}>Export checklist</button>
      </div>}
      {pending && checked.size===rows.length && rows.length>0 && <p>All changes reviewed.</p>}
      {rows.filter(r=>!pending||!checked.has(r.path)).map(r=><article key={r.path}>
        <label><input type="checkbox" checked={checked.has(r.path)} onChange={()=>{
          const next=new Set(checked);if(next.has(r.path))next.delete(r.path);else next.add(r.path);mark(next)
        }}/>{r.path}</label>
        <div className="review-tools"><span>{r.kind} · first difference L{r.line}</span>
          {[r.old,r.file].map((file,i)=>file && <button key={i} className="link" onClick={()=>view({file,line:Math.min(r.line,file.text.split('\n').length)})}>{i?'After':'Before'}</button>)}
        </div>
        {!!r.affected.length && <details><summary>Potentially affected · {r.affected.length}</summary>
          {r.affected.map(path=><button className="row" key={path} onClick={()=>view({file:repo.files.find(f=>f.path===path)||base.files.find(f=>f.path===path)})}>{path}</button>)}
        </details>}
      </article>)}
    </>}
  </section>
}
