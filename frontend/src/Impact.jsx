import React, {useMemo, useState} from 'react'
import {dependencyGraph, impact} from './graph.js'

export default function Impact({files, view}) {
  const graph = useMemo(()=>dependencyGraph(files),[files])
  const paths = [...graph.keys()].sort((a,b)=>graph.get(b).callers.length-graph.get(a).callers.length)
  const [path, select] = useState(paths[0])
  const {imports,affected} = impact(graph,path)
  const group = (title,rows,empty)=>(
    <section className="panel">
      <h3>{title} · {rows.length}</h3>
      {!rows.length && <p>{empty}</p>}
      {rows.map(hit=><button className="row" key={hit.file.path} onClick={()=>view(hit)}>
        <strong>{hit.file.path}</strong>
        <span>{hit.depth ? (hit.depth===1?'Direct':'Level '+hit.depth)+' · L'+hit.line : 'Open'}</span>
      </button>)}
    </section>
  )
  return <>
    <section className="panel impact">
      <h2>What could this change affect?</h2>
      <p>Trace local imports in indexed Python, JavaScript and TypeScript files. Dynamic imports, aliases and unsupported syntax can leave gaps.</p>
      <select aria-label="File to change" value={path} onChange={e=>select(e.target.value)}>
        {paths.map(p=><option key={p}>{p}</option>)}
      </select>
      <button className="outline" onClick={()=>view({file:graph.get(path).file})}>Inspect selected file</button>
    </section>
    <div className="grid">
      {group('Potentially affected files',affected,'No indexed imports of this file found.')}
      {group('Imports',imports,'No local dependencies resolved.')}
    </div>
  </>
}
