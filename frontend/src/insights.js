import {impact} from './graph.js'
import {rank} from './workspace.js'

const tests=/(^|\/)(tests?|__tests__|spec)\/|(^|\/)test_|[._-](test|spec)\./i
const entry=/(^|\/)(main|index|server|app|cli|manage|start)\.[^.]+$/i
const short=path=>path.split('/').pop()
export function excerpt(file,line=1) {
  const lines=file.text.split('\n')
  line=Math.min(Math.max(Number(line)||1,1),lines.length)
  const prefix=lines.slice(Math.max(0,line-4),line-1).join('\n').slice(-400)
  return {file,line,snippet:((prefix?prefix+'\n':'')+lines.slice(line-1,line+10).join('\n')).slice(0,1500)}
}

export function assess(graph,path) {
  const {affected,imports}=impact(graph,path)
  const callers=affected.filter(x=>!tests.test(x.file.path))
  const direct=callers.filter(x=>x.depth===1)
  const checks=affected.filter(x=>tests.test(x.file.path))
  const stem=short(path).split('.')[0].toLowerCase()
  const candidates=[...graph.values()].filter(n=>n.file.path!==path && tests.test(n.file.path)
    && stem.length>2 && short(n.file.path).toLowerCase().split(/[._-]/).includes(stem)
    && !checks.some(x=>x.file===n.file)).map(n=>n.file)
  const score=(callers.length>=6?3:callers.length>=2?2:callers.length?1:0)
    + Number(direct.length>=3)+Number(!checks.length)+Number(entry.test(path))
  const level=score>=4?'High':score>=2?'Moderate':'Low'
  return {affected,imports,checks,candidates,callers,direct,level,entry:entry.test(path)}
}

export function learning(graph,goal) {
  const focus={Frontend:/component|view|page|\.tsx?$|\.jsx$|\.css$|\.vue$/i,
    Backend:/api|server|router|service|database|\.py$|\.go$/i,Testing:tests}[goal]
  const nodes=[...graph.values()].sort((a,b)=>b.callers.length-a.callers.length)
  const steps=[]
  function pick(label,why,filter){
    const node=nodes.find(n=>filter(n)&&!steps.some(s=>s.file===n.file))
    if(node) steps.push({label,why,file:node.file})
  }
  pick('Read the project brief','Identify the problem and the first setup step.',n=>/(^|\/)readme\.md$/i.test(n.file.path))
  if(focus) pick('Start with '+goal.toLowerCase(),'Explain the inputs and outputs of this module.',n=>focus.test(n.file.path))
  pick('Trace startup','Follow the first local import into the application.',n=>entry.test(n.file.path))
  pick('Study a shared dependency','Identify two things that rely on this code.',n=>n.callers.length>0)
  pick('Check the behavior','Describe the expectation and a missing edge case.',n=>tests.test(n.file.path))
  pick('Plan a small change','Choose one behavior to change and a way to verify it.',()=>true)
  return steps
}

export function frames(files,trace) {
  const results=[]
  for(const raw of trace.replaceAll('\\','/').split('\n')){
    const match=raw.match(/File ["'](.+?)["'], line (\d+)/i) || raw.match(/(?:^|[\s(])([^\s()]+?):(\d+)(?::\d+)?(?:\)|$|\s)/)
    if(!match)continue
    const path=match[1].replace(/^\.\//,'')
    const matches=files.filter(f=>f.path===path || path.endsWith('/'+f.path) || f.path.endsWith('/'+path))
    const best=matches.find(f=>f.path===path) || (matches.length===1?matches[0]:null)
    if(best && +match[2]>0 && +match[2]<=best.text.split('\n').length)
      results.push(excerpt(best,+match[2]))
  }
  return results.filter((h,i)=>results.findIndex(x=>x.file===h.file && x.line===h.line)===i)
}

export function contracts(files) {
  const endpoints=new Map()
  for(const file of files){
    if(!/\.(?:[cm]?[tj]sx?|py|go|java|rb|php)$/i.test(file.path)) continue
    file.text.split('\n').forEach((line,i)=>{
      for(const m of line.matchAll(/["'`](\/(?:api|v\d+|graphql)\b[\w./:{}$-]*)["'`?]/g)){
        const key=m[1].replace(/\$?\{[^/]+?\}|:\w+/g,':id').replace(/\/$/,'')
        if(!endpoints.has(key))endpoints.set(key,{file,line:i+1})
      }
    })
  }
  return endpoints
}

export function crossHits(left,right,q){
  function tagged(repo,tag) {
    return rank(repo.files,q).slice(0,10).map(h=>({...h,origin:repo.name,
      file:{...h.file,path:tag+'/'+repo.name+'/'+h.file.path},originalPath:h.file.path}))
  }
  const a=tagged(left,'A'),b=tagged(right,'B')
  return a.flatMap((item,i)=>[item,b[i]]).concat(b.slice(a.length)).filter(Boolean)
}

export function interview(graph,path) {
  const n=graph.get(path)
  const lines=n.file.text.split('\n')
  const idx=lines.findIndex(l=>/^\s*(?:export\s+)?(?:async\s+)?(?:class|function|def|fn|func|const)\s+\w+/.test(l))
  const symbol=idx<0?short(path):lines[idx].trim().slice(0,95)
  return [
    {q:'What responsibility does '+symbol+' have?',hint:'Trace one input to an output or side effect. Explain why that boundary matters.',hit:excerpt(n.file,idx+1)},
    {q:'What could break if you changed '+short(path)+'?',hint:n.callers.length?'Start with '+n.callers[0].file.path+' and explain the expected contract.':'No direct caller resolved. Check runtime loading and external consumers.',hit:n.callers[0]?excerpt(n.callers[0].file,n.callers[0].line):excerpt(n.file)},
    {q:'How would you isolate '+short(path)+' in a test?',hint:n.imports.length?'Consider replacing '+n.imports[0].file.path+' with a controlled dependency and test the failure path.':'Choose a boundary input, assert the result, and describe a regression case.',hit:excerpt(n.file,idx+1)}
  ]
}
export function documentation(repo,graph,steps){
  const safe=s=>String(s).replace(/[\r\n<>`]/g,' ')
  const lines=['# '+safe(repo.name),'','Revision: '+(repo.sha||'Local snapshot'),'Scope: '+safe(repo.scope||'Root'),
    repo.files.length+' indexed files, '+repo.skipped+' oversized or unreadable.','',
    '## Reading order',...steps.map(s=>'- '+s.label+' — `'+safe(s.file.path)+'`: '+s.why),
    '','## Module dependencies','Static local imports only. Dynamic imports and aliases may be missing.','']
  for(const {file,imports,callers} of graph.values()){
    lines.push('### `'+safe(file.path)+'`',callers.length+' direct callers · '+file.text.split('\n').length+' lines')
    if(imports.length)lines.push('Imports: '+imports.map(h=>'`'+safe(h.file.path)+'`').join(', '))
  }
  lines.push('','## API paths found in source')
  for(const [route,hit] of contracts(repo.files)) lines.push('- `'+safe(route)+'` — `'+safe(hit.file.path)+':'+hit.line+'`')
  return lines.join('\n')
}
export function exportText(name,text) {
  const a=document.createElement('a')
  a.href=URL.createObjectURL(new Blob([text],{type:'text/markdown'}))
  a.download=name
  a.click()
  setTimeout(()=>URL.revokeObjectURL(a.href),1000)
}

// Match the checked line plus its neighbors. A repeated anchor cannot establish a move.
export function recheck(checked,files) {
  const byPath=new Map(files.map(f=>[f.path,f]))
  return checked.map(hit=>{
    const file=byPath.get(hit.file.path)
    if(!file) return {hit,status:'Outside current index'}
    const old=hit.file.text.split('\n'), next=file.text.split('\n')
    const start=Math.max(0,hit.line-2)
    const anchor=old.slice(start,hit.line+1)
    const matches=i=>anchor.every((line,j)=>line===next[i+j])
    if(matches(start)) return {hit,status:'Same context',file,line:hit.line}
    let found
    for(let i=0;i<=next.length-anchor.length;i++){
      if(!matches(i))continue
      if(found!==undefined)return {hit,status:'Ambiguous',file}
      found=i
    }
    if(found===undefined)return {hit,status:'Changed',file}
    return {hit,status:'Moved',file,line:found+hit.line-start}
  })
}
