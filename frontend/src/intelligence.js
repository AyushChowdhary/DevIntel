import {assess,excerpt} from './insights.js'
import {rank} from './workspace.js'
import {dependencyGraph} from './graph.js'

export const groups={
  Plan:['Autopilot','Rehearsal','Risk','Memory','Handoff'],
  Explore:['Map','Universe','Replay','Timeline','Connect'],
  Review:['Health','Pull requests','Deploy','Verify','Debate','Debug'],
  Learn:['Learn','Explain','Podcast','Challenge','Interview','Docs','Voice']
}
export const toolsList=Object.values(groups).flat()
export const testFile=p=>/(^|\/)(tests?|__tests__|spec)\/|(^|\/)test_|[._-](test|spec)\./i.test(p)

export function plan(graph,goal,focus){
  const files=[...graph.values()].map(n=>n.file)
  const terms=goal.replace(/\b(i|would|want|to|please|add|change|replace|migrate|my|this|the|with|from|into|using|for|and|in|on|new|support)\b/gi,' ').trim()
  const matches=terms?rank(files,terms):[]
  const hits=focus?[excerpt(graph.get(focus).file)]:matches.filter(h=>!testFile(h.file.path)).slice(0,4)
  if(!hits.length && matches.length)hits.push(matches[0])
  const affected=new Map(),checks=new Map()
  for(const h of hits){
    const r=assess(graph,h.file.path)
    for(const c of r.callers)if(!hits.some(a=>a.file===c.file))affected.set(c.file.path,c)
    for(const c of [...r.checks,...r.candidates.map(file=>({file,line:1}))])checks.set(c.file.path,c)
  }
  for(const h of matches.filter(h=>testFile(h.file.path)).slice(0,5))checks.set(h.file.path,h)
  const tests=[...checks.values()],callers=[...affected.values()]
  const db=/database|sqlite|postgres|schema|migration/i.test(goal)
  const api=/api|endpoint|route|response/i.test(goal)
  const steps=[
    'Record current behavior at '+(hits[0]?.file.path||'the target')+' on a clean revision and capture a failing example for “'+goal+'”.',
    db?'Back up data and verify restore in staging. Map types, constraints, queries and connection settings before migrating a copy.':api?'Capture request and response examples. Keep existing consumers working during rollout.':'Define the smallest interface change and document the old and new behavior.',
    ...hits.map(h=>'Inspect '+h.file.path+':'+h.line+' and confirm the match before editing.'),
    callers.length?'Check downstream imports starting with '+callers.slice(0,3).map(c=>c.file.path).join(', ')+'.':'Check external callers and dynamic references manually.',
    tests.length?'Run candidate tests in '+tests.slice(0,5).map(c=>c.file.path).join(', ')+' and add a failure case.':'Add a regression test for the desired result and one failure case.',
    db?'Compare row counts and representative queries. Test concurrent writes and failed transactions.':'Check the old behavior, new behavior and invalid input in staging.',
    'Deploy to a small audience first. Compare error rate and latency with the baseline before expanding.',
    db?'Rollback if data diverges. Pause writes, reconcile new records and restore the previous connection and verified data.':'If checks fail, restore the previous build and configuration, then rerun the baseline.'
  ]
  return {hits,tests,callers,steps,evidence:[...hits.slice(0,3),...tests.slice(0,1),...callers.slice(0,2),...hits.slice(3)].map(h=>h.snippet?h:excerpt(h.file,h.line))}
}

export function health(graph){
  const issues=[]
  let tests=0,edges=0
  for(const {file,imports,callers} of graph.values()){
    edges+=imports.length
    if(testFile(file.path))tests++
    const lines=file.text.split('\n')
    const add=(reason,line,minutes)=>issues.push({file,reason,line,minutes})
    if(lines.length>500 && /\.(py|[tj]sx?|go|java|rs)$/i.test(file.path))add('Review module boundaries · '+lines.length+' lines',1,90)
    const i=lines.findIndex(l=>/\b(TODO|FIXME|HACK)\b/.test(l))
    if(i>=0)add('Triage first TODO / FIXME / HACK',i+1,15)
    if(callers.length>=3&&!callers.some(h=>testFile(h.file.path)))add('Check test coverage · '+callers.length+' callers, no direct test import',1,45)
    for(const h of imports)if(file.path<h.file.path && graph.get(h.file.path).imports.some(v=>v.file===file))
      add('Mutual import with '+h.file.path,callers.find(c=>c.file===h.file)?.line||1,60)
  }
  return {issues:issues.sort((a,b)=>b.minutes-a.minutes),minutes:issues.reduce((s,x)=>s+x.minutes,0),tests,edges}
}

export function architecture(files){
  const graph=dependencyGraph(files)
  const edges=new Set()
  for(const n of graph.values())for(const h of n.imports)edges.add(n.file.path+' → '+h.file.path)
  return edges
}

export function verify(answer,hits){
  return answer.split(/\n+|(?<=[.!?])\s+(?=[A-Z])/).filter(x=>x.trim()).slice(0,100).map(text=>{
    const prose=text.replace(/`[^`]*`/g,'')
    const ids=[...prose.matchAll(/(?<![\w$])\[(\d+)\]/g)].map(m=>Number(m[1]))
    const refs=ids.map(i=>hits[i-1]).filter(Boolean)
    const symbols=[...text.matchAll(/`([\w.$/-]{2,100})(?:\(\))?`/g)].map(m=>m[1])
    const missing=symbols.filter(s=>!refs.some(h=>h.snippet.includes(s)||h.file.path.includes(s)))
    const status=!ids.length?'No citation':refs.length!==ids.length?'Invalid citation':missing.length?'Name absent from excerpt':'Citation located'
    return {text,status,refs,missing}
  })
}

export function traceFrom(graph,start){
  const path=[],seen=new Set()
  let n=graph.get(start)
  while(n && !seen.has(n.file.path)&&path.length<20){
    seen.add(n.file.path)
    const h=n.imports.find(x=>!seen.has(x.file.path))
    const target=h&&graph.get(h.file.path)
    path.push({file:n.file,line:target?.callers.find(x=>x.file===n.file)?.line||1})
    n=target
  }
  return path
}
export function monthly(rates){
  return rates.reduce((sum,[amount,rate])=>sum+Number(amount)*Number(rate),0)
}
