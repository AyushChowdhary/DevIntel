import React,{useState,useEffect,useRef} from 'react'
import './answer.css'
const Markdown=React.lazy(()=>import('react-markdown'))

const glyphs={
  copy:'M9 9h11v12H9z M5 15H3V3h11v2',
  done:'m4 12 5 5L20 6',
  wrap:'M3 5h18M3 11h14a4 4 0 0 1 0 8h-6m3-3-3 3 3 3M3 17h3',
  code:'m8 6-6 6 6 6m8-12 6 6-6 6m-2-15-4 18',
  edit:'m15 5 4 4M4 20l5-1L21 7l-4-4L5 15z',
  arrow:'M5 12h14m-6-6 6 6-6 6',
  file:'M5 3h9l5 5v13H5z M14 3v6h5M9 13h6m-6 4h4',
  check:'m12 2 9 4v6q0 6-9 10-9-4-9-10V6z M8 12l3 3 5-6',
  debate:'M3 4h13v10H8l-5 4z M19 9h2v12l-4-3h-6',
  listen:'M3 18v-6a9 9 0 0 1 18 0v6M3 13h4v7H3zM21 13h-4v7h4z',
  spark:'M10 3c1 7 2 8 9 9-7 1-8 2-9 9-1-7-2-8-8-9 6-1 7-2 8-9ZM19 2v5m-2.5-2.5h5',
  plus:'M4 12h16M12 4v16'
}
export function Glyph({name}){
  return <svg width="16" height="16" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.7"><path d={glyphs[name]}/></svg>
}

export function Copy({value,label='Copy'}){
  const [state,set]=useState('')
  const timer=useRef()
  useEffect(()=>()=>clearTimeout(timer.current),[])
  async function copy(){
    try{await navigator.clipboard.writeText(value);set('Copied')}
    catch{set('Select to copy')}
    clearTimeout(timer.current)
    timer.current=setTimeout(()=>set(''),2200)
  }
  return <button type="button" className="copy-action" onClick={copy} aria-live="polite"><Glyph name={state==='Copied'?'done':'copy'}/>{state||label}</button>
}

export function CodeBlock({value,language='code'}){
  const [wrap,set]=useState(true)
  const diff=/^(diff|patch)$/i.test(language)||/^@@ .*@@/m.test(value)
  const lines=value.replace(/\n$/,'').split('\n')
  const stats=diff?lines.reduce((n,s)=>{
    if(/^\+(?!\+\+ )/.test(s))n[0]++
    if(/^-(?!-- )/.test(s))n[1]++
    return n
  },[0,0]):null
  return <div className="di-code">
    <div className="code-actions">
      <span><Glyph name="code"/>{diff?'Diff':language}</span>
      {stats&&<span className="delta"><span>+{stats[0]}</span><span>−{stats[1]}</span></span>}
      <button type="button" aria-pressed={wrap} aria-label="Wrap code" title="Wrap code" onClick={()=>set(!wrap)}><Glyph name="wrap"/></button>
      <Copy value={value}/>
    </div>
    <pre tabIndex={0} aria-label={diff?'Suggested changes':language+' code'} className={wrap?'soft-wrap':''}><code>{lines.map((s,i)=>
      <span key={i} data-number={i+1} className={'di-line '+(diff?(/^\+/.test(s)?'add':/^-/.test(s)?'remove':/^@@/.test(s)?'hunk':''):'')}>{s}{i<lines.length-1?'\n':''}</span>
    )}</code></pre>
  </div>
}

function Fence({node}){
  const code=node.children[0]
  const language=code.properties?.className?.find(x=>x.startsWith('language-'))?.slice(9)
  return <CodeBlock language={language} value={code.children?.map(c=>c.value).join('')||''}/>
}

// Only turn a numeric reference in prose into a control when its excerpt exists.
export function citationPlugin(sources){
  return tree=>{
    function walk(node){
      if(!node.children||['pre','code','a'].includes(node.tagName))return
      node.children=node.children.flatMap(child=>{
        if(child.type!=='text'){walk(child);return [child]}
        const out=[]
        let start=0
        for(const match of child.value.matchAll(/(?<![\w$])\[(\d{1,5})\]/g)){
          const id=Number(match[1])
          if(!sources.has(id))continue
          out.push({type:'text',value:child.value.slice(start,match.index)},
            {type:'element',tagName:'button',properties:{value:String(id)},children:[{type:'text',value:match[0]}]})
          start=match.index+match[0].length
        }
        return [...out,{type:'text',value:child.value.slice(start)}]
      })
    }
    walk(tree)
  }
}
export function AnswerBody({text,sources=[],view}){
  const refs=new Map(sources.filter(s=>s.hit).map(s=>[s.id,s]))
  function Citation({value,children}){
    const ref=refs.get(Number(value))
    return ref?<button className="inline-ref" title={ref.file+' · L'+ref.line} aria-label={'Source '+ref.id+' '+ref.file+' line '+ref.line} onClick={()=>view(ref.hit)}>{children}</button>:children
  }
  return <div className="di-prose">
    <React.Suspense fallback={<p>Formatting answer…</p>}>
      <Markdown skipHtml disallowedElements={['img','a']} unwrapDisallowed
        rehypePlugins={refs.size?[[citationPlugin,refs]]:[]}
        components={{pre:Fence,button:Citation,h1:'h2'}}>{text}</Markdown>
    </React.Suspense>
  </div>
}
