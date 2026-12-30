import React, {useState} from 'react'
import {AnswerBody,Copy} from './Answer.jsx'
import {request} from './server'

export default function Saved(){
  const [rows,setRows]=useState([])
  const [status,setStatus]=useState('')
  const [loading,setLoading]=useState(false)
  async function load(remove=false,before=null){
    if(remove&&!window.confirm('Delete saved answers and reset the server index for this tab?')) return
    setLoading(true)
    try{
      const data=await request('history'+(before?'?before='+before:''),remove?'DELETE':'GET')
      setRows(remove?[]:before?[...rows,...data]:data)
      setStatus(remove?'Saved history deleted.':data.length?'':before?'No older answers.':'No saved answers in this tab.')
    }catch(e){setStatus(e.message)}
    finally{setLoading(false)}
  }
  return <section className="panel">
    <header><h3>Saved answers</h3>
      <button disabled={loading} onClick={()=>load()}>Load saved answers</button>
      <button disabled={loading} onClick={()=>load(true)}>Delete saved history</button>
    </header>
    <p>Across projects in this tab, for up to seven days. Server restarts can clear saved data. Closing the tab can remove access.</p>
    {status && <p role="status">{status}</p>}
    {rows.map(row=><details className="di-saved" key={row.request_id}>
      <summary>{row.question}</summary>
      <Copy value={row.answer} label="Copy answer"/><AnswerBody text={row.answer}/>
      {row.warning&&<p>{row.warning}</p>}
      {row.sources?.map(s=><p key={s.id}>[{s.id}] {s.file} · L{s.line}</p>)}
    </details>)}
    {!!rows.length && rows.length%25===0 && <button disabled={loading} onClick={()=>load(false,rows.at(-1).cursor)}>Older answers</button>}
  </section>
}
