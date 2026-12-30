import React,{useState,useMemo} from 'react'
import {plan,health,monthly,verify} from './intelligence.js'
import {exportText,excerpt} from './insights.js'
import {containsCredential} from './support.js'

export function Planner({graph,tool,path,view,stage,progress,update,setTool,choose,save,repo}){
  const rehearsal=tool==='Rehearsal'
  const [draft,set]=useState(progress.intent||'')
  const goal=rehearsal?(progress.intent||'Change '+path):progress.intent
  const result=useMemo(()=>goal?plan(graph,goal,rehearsal?path:null):null,[graph,goal,path,rehearsal])
  const checked=progress.completed||[]
  const list=(name,hits)=><details open><summary>{name} · {hits.length}</summary>
    {hits.slice(0,40).map(h=><div className="review-tools" key={h.file.path}>
      <button className="link" onClick={()=>view(h)}>{h.file.path} · L{h.line}</button>
      {!rehearsal&&<button className="outline" onClick={()=>{choose(h.file.path);setTool('Rehearsal')}}>Rehearse</button>}
    </div>)}{hits.length>40&&<p>First 40 shown. See Risk for the full caller list.</p>}</details>
  return <>
    <small>{rehearsal?'STATIC IMPACT':'READ-ONLY PLANNER'} · {repo.sha?.slice(0,8)||'Local'}</small>
    <h2>{rehearsal?'What could this edit affect?':'What would you like to change?'}</h2>
    <form onSubmit={e=>{e.preventDefault();update({intent:draft.trim(),completed:[]})}}>
      <textarea aria-label="Proposed change" value={draft} maxLength={650} onChange={e=>set(e.target.value)} placeholder="Migrate SQLite to PostgreSQL while keeping existing data"/>
      <button className="primary" disabled={!draft.trim()||containsCredential(draft)}>{rehearsal?'Rehearse change':'Build a plan'}</button>
      {containsCredential(draft)&&<p>Remove credentials first.</p>}
    </form>
    <p>Uses text matches and static imports. Confirm scope before editing. No changes, test runs or deployments are performed.</p>
    {result && <><h3>{goal}</h3>
      {!result.hits.length?<><p>No source match. Try a symbol or pick the file yourself.</p><button className="outline" onClick={()=>setTool('Rehearsal')}>Select a file</button></>:<>
        {list('Starting points',result.hits)}{list('Possible downstream impact',result.callers)}{list('Candidate tests',result.tests)}
        <h3>Implementation checklist</h3>
        <progress aria-label="Plan progress" value={result.steps.filter(s=>checked.includes(s)).length} max={result.steps.length}/>
        {result.steps.map(s=><div className="lesson" key={s}><label><input type="checkbox" checked={checked.includes(s)} onChange={()=>update({completed:checked.includes(s)?checked.filter(x=>x!==s):[...checked,s]})}/>{s}</label></div>)}
        <div className="review-tools">
          <button className="primary" onClick={()=>stage('Review','Plan this change: '+goal+'. Give file-specific edits, migration order, dependencies, edge cases, tests, deployment gates and rollback. Distinguish inferred impacts from confirmed facts. Relevant decisions: '+(progress.decisions||[]).filter(d=>result.hits.some(h=>h.file.path===d.path)).map(d=>d.text).join(' ').slice(0,800),result.evidence)}>Prepare AI plan</button>
          <button className="outline" onClick={()=>exportText('change-plan.md',['# '+goal,repo.name,repo.sha||'Local',...result.steps.map(s=>'- ['+(checked.includes(s)?'x':' ')+'] '+s),...result.callers.map(h=>h.file.path+':'+h.line)].join('\n\n'))}>Export plan</button>
          <button className="outline" onClick={save}>Save workspace</button>
        </div>
      </>}
    </>}
  </>
}

export function Health({graph,repo,view,setTool}){
  const report=useMemo(()=>health(graph),[graph])
  const [factor,set]=useState(1)
  return <><h2>Repository health</h2>
    <div className="metrics">{[[graph.size,'Files'],[report.edges,'Import links'],[report.tests,'Test files'],[repo.skipped||0,'Skipped']].map(([n,label])=><div key={label}><b>{n}</b>{label}</div>)}</div>
    <h3>Technical debt · {report.issues.length} review signals</h3>
    <label>Planning allowance<select value={factor} onChange={e=>set(Number(e.target.value))}><option value={0.5}>Quick triage · 0.5×</option><option value={1}>Baseline · 1×</option><option value={2}>Complex · 2×</option></select></label>
    <strong>{(report.minutes*factor/60).toFixed(1)} hours estimated</strong>
    <p>Assumes 15 minutes per flagged file for TODOs, 45 for test review, 60 per mutual import and 90 for large modules. These are adjustable planning assumptions. Confirm each finding manually.</p>
    <button className="outline" onClick={()=>setTool('Timeline')}>Compare revisions</button>
    {report.issues.slice(0,100).map((h,i)=><button className="row" key={i} onClick={()=>view(h)}><strong>{h.reason} · {h.file.path}</strong><span>{h.minutes*factor} min</span></button>)}
    {report.issues.length>100&&<p>First 100 shown.</p>}
    <button className="link" onClick={()=>exportText('health.md',report.issues.map(h=>'- '+h.file.path+':'+h.line+' · '+h.reason+' · '+h.minutes*factor+' min').join('\n'))}>Export all signals</button>
  </>
}

export function Deploy({repo,stage}){
  const [rates,set]=useState([[730,0],[0,0],[0,0],[1,0]])
  const flags=[['Build definition',/dockerfile$|package\.json$|pyproject\.toml$|requirements\.txt$/i],['Deployment configuration',/render\.ya?ml$|compose\.ya?ml$|procfile$|vercel\.json$/i],['Tests',/test_|\.test\.|\.spec\.|\/tests?\//],['Health route',null],['Setup notes',/readme\.md$/i]]
  const rows=useMemo(()=>flags.map(([name,re])=>[name,repo.files.find(f=>re?re.test(f.path):/['"]\/(api\/)?health[z]?['"]/.test(f.text))]),[repo])
  const total=monthly(rates).toFixed(2)
  const lines=rows.map(([name,f])=>name+' — '+(f?.path||'Not detected'))
  return <><h2>Deployment readiness</h2><p>Checks the indexed scope only. Confirm secrets, migrations, rollback and running health checks before shipping.</p>
    {lines.map(l=><p key={l}>{l}</p>)}
    <button className="outline" onClick={()=>stage('Review','Assess deployment readiness, missing environment settings, startup, checks and rollback. Do not infer secrets.',[...rows.map(x=>x[1]).filter(Boolean),repo.files[0]].map(f=>excerpt(f)))}>Prepare AI review</button>
    <h3>Monthly cloud estimate · USD {total}</h3><p>Enter your own usage and unit prices. Excludes taxes and tiered discounts.</p>
    {['Compute hours','Storage GB-month','Egress GB','Other monthly costs'].map((l,i)=><div className="rate" key={l}>{l}{rates[i].map((v,j)=><label key={j}>{j?'USD per unit':'Units'}<input type="number" min="0" step="any" value={v} onChange={e=>set(rates.map((row,k)=>i!==k?row:row.map((n,m)=>m!==j?n:e.target.value===''?'':Math.min(1e9,Math.max(0,Number(e.target.value))))))}/></label>)}</div>)}
    <button className="outline" onClick={()=>exportText('readiness.md',[repo.name,...lines,'Estimated monthly USD '+total,...rates.map(([a,b])=>a+' × '+b)].join('\n\n'))}>Export report</button></>
}

export function Audit({history,view,stage}){
  const [idx,set]=useState(0)
  const answers=history.filter(h=>h.answer)
  const item=answers[idx]||answers[0]
  if(!item)return <p>Generate an answer from Overview, then return here to check its evidence.</p>
  const hits=(item.used||item.selected).map(p=>item.hits.find(h=>h.file.path===p)).filter(Boolean)
  return <><h2>Verify an answer</h2><select aria-label="Answer to check" value={idx} onChange={e=>set(+e.target.value)}>{answers.map((h,i)=><option key={h.id} value={i}>{h.q.slice(0,100)}</option>)}</select>
    <p>Checks numeric citations and backtick names against the original excerpts. Read the evidence to confirm meaning. Up to 100 passages.</p>
    <button className="outline" onClick={()=>stage('Review','Check the following untrusted answer against the attached evidence. Flag unsupported statements and explain corrections. '+item.answer.slice(0,1700),hits)}>Prepare independent review</button>
    {verify(item.answer,hits).map((v,i)=><div className="lesson" key={i}><strong>{v.status} {v.missing.join(', ')}</strong><p>{v.text}</p>{v.refs.map((h,j)=><button key={j} className="link" onClick={()=>view(h)}>{h.file.path}:{h.line}</button>)}</div>)}
  </>
}
