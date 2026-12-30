import {dependencyGraph, impact} from './graph.js'

export function compare(base, current) {
  const before = dependencyGraph(base), after = dependencyGraph(current)
  const paths = new Set([...before.keys(), ...after.keys()])
  const rows = []
  for (const path of paths) {
    const old = before.get(path)?.file, file = after.get(path)?.file
    if (old?.text === file?.text) continue
    const a = old?.text.split('\n') || [], b = file?.text.split('\n') || []
    let i=0
    while (i<Math.min(a.length,b.length) && a[i]===b[i]) i++
    const affected = new Set()
    for (const graph of [before,after]) if (graph.has(path))
      for (const hit of impact(graph,path).affected) affected.add(hit.file.path)
    rows.push({path,old,file,line:i+1,affected:[...affected].sort(),
      kind: !old ? 'Added' : !file ? 'Removed' : 'Modified'})
  }
  return rows.sort((a,b)=>b.affected.length-a.affected.length || a.path.localeCompare(b.path))
}

export function findLines(files, term, exactCase, whole) {
  if (!term) return []
  const literal = term.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')
  const pattern = new RegExp(whole ? '(?<![\\w$])'+literal+'(?![\\w$])' : literal, exactCase?'':'i')
  const matches=[]
  for (const file of files) {
    const lines=file.text.split('\n')
    for(let i=0;i<lines.length;i++) {
      const at=lines[i].search(pattern)
      if(at<0) continue
      matches.push({file,line:i+1,excerpt:lines[i].slice(Math.max(0,at-30),at+90)})
      if(matches.length===501) return matches
    }
  }
  return matches
}
