import {library} from './library.js'
import {toolsList} from './intelligence.js'
import {ModelForm,SizeChoice,Shelf,GitAccess,Palette} from './Controls.jsx'
class ToolBoundary extends React.Component {
  state={failed:false}
  static getDerivedStateFromError(){return {failed:true}}
  render(){
    if(!this.state.failed)return this.props.children
    return <section className="panel" role="alert"><h3>Tool unavailable</h3>
      <p>Return to Overview and save your workspace before refreshing. A recent update or connection issue may have interrupted loading.</p>
      <button className="outline" onClick={this.props.back}>Return to Overview</button></section>
  }
}
const Studio = React.lazy(()=>import('./Studio.jsx'))
const emptyProgress=()=>({notes:'',goal:'General',done:[],focus:'',checked:[],intent:"",completed:[],decisions:[],solved:[]})
import {serverEnabled, selectedAnswer, localAnswer} from './server';
import Saved from './Saved';
import Help from './Help.jsx';
import {ThemeSwitch, Daybreak} from './Appearance';
import Terrain from './Terrain';
import Changes, {Find} from './Changes';
import Impact from './Impact';
import {permalink} from './graph.js';
import React, { useState, useEffect, useRef } from 'react';
const Markdown = React.lazy(() => import('react-markdown'));
import Start from './Start';
import { folder, github, rank, ask, language } from './workspace';

const paths = {
  Studio:'M12 2 2 7l10 5 10-5-10-5ZM2 12l10 5 10-5M2 17l10 5 10-5',
  Changes:'M5 4v16M19 4v16M2 7l3-3 3 3M16 17l3 3 3-3M9 12h6',
  Impact:'M4 4h6v6H4zM14 14h6v6h-6zM7 10v7h7M14 7h6M17 4v6',
  Overview: 'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
  Files: 'M2 6q0-2 2-2h6l2 3h8q2 0 2 2v9q0 2-2 2H4q-2 0-2-2Z',
  History: 'M3 11a9 9 0 1 1 2 7M3 4v7h6M12 7v6l4 2',
  Search: 'M18 10a8 8 0 1 1-16 0 8 8 0 1 1 16 0M16 16l6 6',
  Repository: 'M5 17V4q0-2 2-2h12v20H7a3 3 0 0 1 0-6h12M9 6h6',
  Key: 'M14 3a6 6 0 1 1-2 11L5 21H2v-4l7-7a6 6 0 0 1 5-7M16 7h.1',
  Add: 'M12 5v14M5 12h14',
  Close: 'M5 5l14 14M19 5 5 19',
  Arrow: 'M12 20V4M5 11l7-7 7 7',
  Code: 'M7 7l-5 5 5 5M17 7l5 5-5 5M14 4l-4 16',
  Next: 'M9 6l6 6-6 6',
  AI: 'M10 4Q10 13 1 13Q10 13 10 22Q10 13 19 13Q10 13 10 4ZM19 1v6M16 4h6',
  Download: 'M12 2v13M6 10l6 6 6-6M3 16v5h18v-5',
};
function Icon({ name, size = 18 }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      <path d={paths[name]} />
    </svg>
  );
}
const palette = Array.from({length:6}, (_,i) => 'var(--lang-'+i+')');
const prompts = [
  'Explain the architecture',
  'How does authentication work?',
  'Find database queries',
];
function Modal({ title, close, children }) {
  const ref = useRef();
  useEffect(() => {
    const dialog = ref.current;
    dialog.showModal();
    return () => dialog.close();
  }, []);
  return (
    <dialog
      ref={ref}
      onCancel={e => {
        e.preventDefault();
        close();
      }}
    >
      <header>
        <h2>{title}</h2>
        <button aria-label="Close" onClick={close}>
          <Icon name="Close" />
        </button>
      </header>
      {children}
    </dialog>
  );
}

export default function App() {
  const [save, setSave] = useState(false);
  const [generation,advance]=useState(0);
  const [repo, setRepo] = useState({files:[]});
  const [page, go] = useState('Overview');
  const [modal, show] = useState('');
  const [key, setKey] = useState('');
  const [provider,setProvider]=useState('Gemini')
  const [model,setModel]=useState('')
  const [token,accessToken]=useState('')
  const [large,setLarge]=useState(false)
  const [labels,setLabels]=useState([])
  const [notice,note]=useState('')
  const [progress,setProgress]=useState(emptyProgress)
  const [tool,setTool]=useState('Map')
  const [cap,setCap]=useState(50)
  const job=useRef(null)
  const worker=useRef(null)
  const latest=useRef(0)
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState('');
  const [history, setHistory] = useState([]);
  const [current, setCurrent] = useState(null);
  const [wrapChoice, setWrap] = useState(null);
  const [narrow, setNarrow] = useState(()=>window.matchMedia('(max-width: 900px)').matches);
  useEffect(()=>{
    const media = window.matchMedia('(max-width: 900px)');
    const resize = () => setNarrow(media.matches);
    media.addEventListener('change',resize);
    return ()=>media.removeEventListener('change',resize);
  },[]);
  const wrap = wrapChoice ?? narrow;
  const [source, open] = useState(null);
  const [busy, wait] = useState('');
  const [error, warn] = useState('');
  const [mode, setMode] = useState('Ask');
  const input = useRef(null);
  const picker = useRef(null);
  const filePicker = useRef(null);
  const { files } = repo;
  const {total,languages} = React.useMemo(()=>{
    const stats = {};
    let total = 0;
    for (const f of files) {
      const count = f.text.split('\n').length;
      total += count;
      const lang = language(f.path);
      stats[lang] = (stats[lang] || 0) + count;
    }
    const languages = Object.entries(stats).sort((a, b) => b[1] - a[1]);
    return {total,languages};
  },[files]);
  const visible = React.useMemo(()=>files.filter(f =>
    f.path.toLowerCase().includes(filter.toLowerCase())
  ),[files,filter]);
  useEffect(() => {
    function shortcut(e) {
      if((e.metaKey||e.ctrlKey)&&e.shiftKey&&e.key.toLowerCase()==='k'&&!modal&&files.length&&!busy){
        e.preventDefault();show('Commands');return
      }
      if ((e.metaKey || e.ctrlKey) && e.key === 'k' && !modal) {
        e.preventDefault();
        go('Overview');
        requestAnimationFrame(() => input.current?.focus());
      }
    }
    window.addEventListener('keydown', shortcut);
    return () => window.removeEventListener('keydown', shortcut);
  }, [modal,files,busy]);
  const update=patch=>setProgress(prev=>({...prev,...patch}))
  async function refreshLabels(){
    try {setLabels((await library('list')).sort((a,b)=>b.time-a.time))}
    catch {note('Browser storage unavailable. Check private browsing settings.')}
  }
  useEffect(()=>{refreshLabels();return ()=>{worker.current?.terminate();job.current?.abort()}},[])
  useEffect(()=>{setCap(50)},[page,filter,current?.id])
  async function saveHere(){
    note('Saving…')
    try {
      if ([key,token].filter(Boolean).some(k=>JSON.stringify([progress.decisions,progress.intent,progress.notes,progress.completed]).includes(k)||history.some(h=>h.q.includes(k)||h.answer?.includes(k))||files.some(f=>f.text.includes(k))))throw Error('key')
      if (key&&progress.checked.some(h=>h.question.includes(key)))throw Error('key')
      await library('save',crypto.randomUUID(),{repo,history,...progress})
      note('Saved on this device.');await refreshLabels()
    }catch(e){note(e.message==='key'?'Remove the API key from your notes and searches.':'Could not save. Check available browser storage.')}
  }
  async function resume(id){
    try{
      const snapshot=await library('load',id)
      const {repo,history,notes,goal,done,focus,checked,intent,completed,decisions,solved}=snapshot
      change(repo);setHistory(history);setProgress({notes,goal,done,focus,checked,intent,completed,decisions,solved})
      if(history.length){setCurrent(history[0]);setMode(history[0].mode);setQuery(history[0].q);go('Search')}
    }catch{note('Could not open the selected workspace.')}
  }
  async function remove(id){
    try{await library('delete',id);note('Snapshot deleted.');await refreshLabels()}
    catch{note('Delete failed. Check browser storage.')}
  }
  function shelf(){note('');refreshLabels();show('Saved workspaces')}
  function change(next,credential="") {
    accessToken(credential)
    worker.current?.terminate();worker.current=null;latest.current++
    setTool('Map');setProgress(emptyProgress());setLarge(!!next.large)
    setMode('Ask');open(null);setCap(50)
    advance(n=>n+1);
    setRepo(next);
    window.scrollTo(0,0);
    setSave(false);
    setCurrent(null);
    setHistory([]);
    setFilter('');
    setQuery('');
    go('Overview');
    show('');
    warn('');
  }
  async function load(read,credential=""){
    if(job.current || busy)return
    const task=new AbortController()
    job.current=task
    wait('Reading source files…');warn('')
    try{
      const next=await read({large,signal:task.signal,progress:(n,count)=>wait('Reading '+n+' / '+count+' files…')})
      if(!task.signal.aborted)change(next,credential)
    }catch(e){warn(task.signal.aborted?'Import cancelled.':e.message)}
    finally{job.current=null;wait('')}
  }
  const sizeProps={large,onChange:setLarge,busy:job.current?busy:'',cancel:()=>job.current?.abort()}
  function stage(action,q,matches){
    if(busy)return
    if((key && q.includes(key))||(token&&q.includes(token))){warn('Remove your API key first.');go('Overview');return}
    latest.current++
    const unique=new Map()
    for(const hit of matches) if(!unique.has(hit.file.path))unique.set(hit.file.path,hit)
    const hits=[...unique.values()]
    const result={q:q.slice(0,2000),mode:action,hits,selected:hits.slice(0,5).map(h=>h.file.path),id:crypto.randomUUID()}
    setHistory(h=>[result,...h].slice(0,25));setCurrent(result);setQuery(result.q);setMode(action)
    go('Search');warn('');setCap(50)
    input.current?.blur()
    requestAnimationFrame(()=>document.querySelector('.results')?.scrollIntoView({block:'start'}))
  }
  function search(q) {
    if(!q.trim() || busy)return
    if((key && q.includes(key))||(token&&q.includes(token))){warn('Remove your API key before searching.');return}
    if(!repo.large || !window.Worker) return stage(mode,q,rank(files,q))
    const id=++latest.current
    const fresh=!worker.current
    try{
      if(fresh)worker.current=new Worker(new URL('./search.worker.js',import.meta.url),{type:'module'})
    }catch{return stage(mode,q,rank(files,q))}
    wait('Searching…')
    worker.current.onmessage=({data})=>{
      if(data.id!==latest.current)return
      const byPath=new Map(files.map(f=>[f.path,f]))
      wait('');stage(mode,q,data.items.map(({path,...h})=>({...h,file:byPath.get(path)})))
    }
    worker.current.onerror=()=>{worker.current?.terminate();worker.current=null;wait('');warn('Background search failed. Try a smaller scope.')}
    worker.current.postMessage({id,query:q,files:fresh?files:undefined})
  }
  function toggle(path) {
    const selected = current.selected.includes(path)
      ? current.selected.filter(p=>p!==path) : [...current.selected,path];
    const next = {...current,selected};
    setCurrent(next);
    setHistory(items=>items.map(h=>h.id===next.id?next:h));
  }
  async function generate() {
    if (!key && provider!=='Ollama') {
      show('Gemini key');
      return;
    }
    wait('Generating answer…');
    warn('');
    try {
      const hits = current.hits.filter(h=>current.selected.includes(h.file.path));
      if([key,token].filter(Boolean).some(secret=>current.q.includes(secret)||hits.some(h=>h.snippet.includes(secret)||h.file.path.includes(secret))))throw Error('Remove credentials before sharing.')
      const result = provider==='Ollama' ? await localAnswer(model,current.mode+' — '+current.q,hits) : serverEnabled
        ? await selectedAnswer(key,current,hits,save,provider,model)
        : {answer:await ask(key,current.mode+' — '+current.q,hits)};
      const updated = { ...current, warning:undefined, sources:undefined, cited:undefined, provider,model, used:hits.map(h=>h.file.path), ...result };
      setHistory(h => h.map(item => (item.id === updated.id ? updated : item)));
      setCurrent(c => (c?.id === updated.id ? updated : c));
    } catch (e) {
      warn(e.message);
    } finally {
      wait('');
    }
  }
  function view(hit) {
    setWrap(null);
    if(!hit?.file){warn('Source unavailable. Reopen the project and try again.');return}
    open({...hit,offset:Math.max(0,Math.floor(((hit.line||1)-1)/1200)*1200),count:hit.file.text.split('\n').length});
    show('Source');
    requestAnimationFrame(() =>
      document.querySelector('dialog mark')?.scrollIntoView({ block: 'center' })
    );
  }
  function download() {
    const body = '# '+repo.name+' '+(repo.sha || '')+'\n\n'+ history
      .map(
        h =>
          '## ' +
          h.q +
          '\n\n' +
          (h.answer || '') +
          '\n\n' +
          h.hits.filter(x=>(h.used || h.selected).includes(x.file.path))
            .slice(0, 5)
            .map(x => '- ' + x.file.path + ':' + x.line)
            .join('\n')
      )
      .join('\n\n');
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([body], { type: 'text/markdown' }));
    a.download = 'devintel-notes.md';
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }
  const close = () => {
    if (!job.current) {
      show('');
      warn('');
    }
  };
  const errorBox = error && <p role="alert">{error}</p>;
  return (
    <>
      <aside>
        <strong className="brand">
          <i>
            <svg viewBox="0 0 36 32" width="35" height="32" fill="currentColor"><path d="M0 27 12 5h7L7 27zm11 0L23 5h5l8 11-8 11h-8l8-11-2-3-8 14z"/></svg>
          </i>
          DevIntel
        </strong>

        {files.length>0 && <nav aria-label="Workspace">
          {['Overview', 'Files', 'Studio', 'Impact', 'Changes', 'History'].map(name => (
            <button
              key={name}
              aria-current={(page === 'Search' ? 'Overview' : page) === name ? 'page' : undefined}
              className={(page === 'Search' ? 'Overview' : page) === name ? 'active' : ''}
              onClick={() => {go(name);window.scrollTo(0,0)}}
            >
              <Icon name={name} />
              {name}
            </button>
          ))}
        </nav>}
        <div className="bottom">
          <ThemeSwitch/>

          <button className="key-control" aria-label={'AI model · '+provider} disabled={!!busy} onClick={() => show('Gemini key')}>
            <Icon name="Key" />
            <span>{provider}</span>

          </button>
          {files.length>0 && <button
            aria-label="Add repository"
            className="primary add-repo"
            disabled={!!busy}
            onClick={() => {
              warn('');
              show('Add repository');
            }}
          >
            <Icon name="Add" />
            <span>Add repository</span>
          </button>}
        </div>
      </aside>
      <main>

              <input
                hidden
                ref={picker}
                type="file"
                webkitdirectory=""
                multiple
                onChange={e => {
                  if (e.target.files.length) load(opts=>folder(e.target.files,opts));
                  e.target.value = '';
                }}
              />
        <input hidden type="file" multiple ref={filePicker} aria-label="Choose source files"
          onChange={e=>{
            const selected = Array.from(e.target.files)
            e.target.value = ''
            if (selected.length) load(opts=>folder(selected,opts))
          }}/>
        <article>
          {!files.length ? <Start sizeProps={sizeProps} shelf={shelf} count={labels.length} busy={busy} error={error} input={input}
            loadURL={(url,ref,scope,t)=>load(opts=>github(url,ref,scope,{...opts,token:t}),t)}
            chooseFiles={()=>filePicker.current.click()} chooseFolder={()=>picker.current.click()}/> : <>
          <section className="identity">
          <Terrain name={repo.name}/>
          <Daybreak/>
          <div className="eyebrow"><Icon name="Repository" size={15}/> REPOSITORY</div>
          <div className="title">
            <h1>{repo.name}</h1>

          </div>
          <div className="meta">
            <span>
              <b className="green" />
              Indexed
            </span>{' '}
            · {files.length} files · {total.toLocaleString()} lines ·{' '}
            {languages.length} languages
          </div>
          {repo.sha && <div className="revision">
            <a target="_blank" rel="noreferrer" href={'https://github.com/'+repo.name+'/tree/'+repo.sha}>{repo.ref} / {repo.sha.slice(0,8)} {repo.scope}</a>
            {repo.restricted&&!token?<button disabled={!!busy} onClick={()=>show('Add repository')}>Reconnect GitHub</button>:<button disabled={!!busy} onClick={()=>{show('Add repository');load(opts=>github(repo.url,repo.ref,repo.scope,{...opts,token}),token)}}>Refresh index</button>}
            {token&&<button disabled={!!busy} onClick={()=>accessToken('')}>Disconnect GitHub</button>}
          </div>}
          </section>
          {busy && !modal && <p role="status">{busy}</p>}
          <div className={'studio-actions '+(page==='Studio'?'in-studio':'outside-studio')}>
            {page==='Studio' ? <strong>Project studio</strong> : <>
              <button disabled={!!busy} onClick={()=>{setTool('Map');go('Studio')}}><Icon name="Studio"/>Explore studio</button>
              <button disabled={!!busy} onClick={()=>{setTool('Autopilot');go('Studio')}}>Autopilot</button>
              <button disabled={!!busy} onClick={()=>{setTool('Learn');go('Studio')}}>Learning path</button>
            </>}
            <button disabled={!!busy} title="Ctrl / ⌘ Shift K" onClick={()=>show('Commands')}>Commands<span aria-hidden="true">⌘</span></button>
            <button disabled={!!busy} onClick={shelf}>Workspaces · {labels.length}</button>
          </div>
          {page==='Studio' && <ToolBoundary back={()=>go('Overview')}><React.Suspense fallback={<p>Preparing studio…</p>}>
            <Studio key={generation} token={token} history={history} provider={provider} model={model} configure={()=>show('Gemini key')} repo={repo} view={view} stage={stage} labels={labels} progress={progress} update={update}
              save={shelf} busy={!!busy} tool={tool} setTool={setTool}/>
          </React.Suspense></ToolBoundary>}
          <div hidden={page!=='Changes'}><Changes token={token} key={generation} repo={repo} view={view}/></div>
          {page==='Impact' && <Impact files={files} view={view}/>}
          {(repo.skipped > 0 || repo.truncated) && (
            <details className="import-warning">
              <summary>Partial index · {repo.oversized} oversized · {repo.skippedFiles.length} unreadable</summary>
              <p>Files above {repo.large?'512':'128'} KiB are excluded. For failed downloads, retry with Refresh index or open the files locally.</p>
              {repo.skippedFiles.map(path=><p key={path}>{path}</p>)}
            </details>
          )}
          {['Overview', 'Search'].includes(page) && (
            <>
              <section className="hero">
                <form
                  className="composer"
                  onSubmit={e => {
                    e.preventDefault();
                    search(query);
                  }}
                >
                  <Icon name="Search" size={21}/><textarea
                    aria-label="Question" enterKeyHint="search" autoCapitalize="none"
                    ref={input}
                    value={query}
                    maxLength={2000}
                    onChange={e => setQuery(e.target.value)}
                    onKeyDown={e => {
                      if (
                        e.key === 'Enter' &&
                        !e.shiftKey &&
                        !e.nativeEvent.isComposing
                      ) {
                        e.preventDefault();
                        search(query);
                      }
                    }}
                    placeholder={
                      mode === 'Debug'
                        ? 'Paste an error or stack trace…'
                        : mode==='Review' ? 'Find code to review…' : 'Search symbols, files, or ask a question…'
                    }
                  />
                  <header>
                    <div className="modes">
                      {['Ask', 'Debug', 'Review'].map(m => (
                        <button
                          type="button"
                          aria-pressed={mode === m}
                          key={m}
                          onClick={() => setMode(m)}
                        >
                          <Icon name={{Ask:'AI',Debug:'Code',Review:'Repository'}[m]} size={15}/>{m}
                        </button>
                      ))}
                    </div>
                    <span>
                      <kbd>⌘ K</kbd>
                      <button
                        className="primary send"
                        aria-label="Search code"
                        disabled={!!busy || !query.trim()}
                      >
                        <Icon name="Arrow" />
                      </button>
                    </span>
                  </header>
                </form>
                <div className="prompts">
                  {prompts.map(q => (
                    <button
                      key={q}
                      onClick={() => {
                        setQuery(q);
                        search(q);
                      }}
                    >
                      {q}
                    </button>
                  ))}
                </div>
              </section>
              {!modal && errorBox}
            </>
          )}
          {page === 'Search' && current && (
            <section className="panel results">
              <header>
                <h3>{current.hits.length} matching files</h3>
                {current.hits.length > 0 && (
                  <button
                    className="primary"
                    disabled={!!busy || !current.selected.length}
                    onClick={generate}
                  >
                    <Icon name="AI" />
                    {busy || current.mode + ' ' + provider}
                  </button>
                )}
              </header>
              <p>{current.q}</p>
              {current.answer&&<div className="review-tools">{['Verify','Debate','Podcast'].map(t=><button key={t} className="outline" onClick={()=>{setTool(t);go('Studio')}}>{t}</button>)}</div>}
              {serverEnabled && <>
                <label hidden={provider==='Ollama'} className="context-choice"><input type="checkbox" checked={save}
                  disabled={!!busy} onChange={e=>setSave(e.target.checked)}/>
                  Save answers for this project for up to 7 days (server restarts may clear them)
                </label>
                {current.warning && <p role="status">{current.warning}</p>}
                {current.sources?.map(s=><button key={s.id} className="link"
                  onClick={()=>view(current.hits.find(h=>h.file.path===s.file))}>
                  [{s.id}] {s.file} · L{s.line}
                </button>)}
              </>}
              {current.answer && (
                <div className="answer"><small>{current.provider || 'Gemini'} · {current.model || 'Default model'}</small>
                  <React.Suspense fallback={<p>Formatting answer…</p>}>
                  <Markdown
                    skipHtml
                    disallowedElements={['img', 'a']}
                    unwrapDisallowed
                  >
                    {current.answer}
                  </Markdown>
                  </React.Suspense>
                </div>
              )}
              {current.hits.length === 0 ? (
                <p>Try a filename, function name or a shorter keyword.</p>
              ) : (
                <p>
                  {current.selected.length}/5 excerpts selected. {provider==='Ollama'?'Sent to your local Ollama instance.':('Only send excerpts you trust to '+provider+'.')}
                  {current.used && <span>Last answer used {current.used.join(', ')}</span>}
                </p>
              )}
              {current.hits.slice(0,cap).map(({ file, line, snippet,origin }, i) => (
                <div className="hit" key={file.path}>
                <label className="context-choice"><input type="checkbox" aria-label={'Include '+file.path}
                  checked={current.selected.includes(file.path)}
                  disabled={!!busy || (current.selected.length===5 && !current.selected.includes(file.path))}
                  onChange={()=>toggle(file.path)}/>Use</label>
                <details open={i === 0}>
                  <summary>
                    {file.path} · L{line}
                  </summary>
                  <pre>{snippet}</pre>
                  <button
                    className="outline"
                    onClick={() => view({ file, line })}
                  >
                    Open file
                  </button>
                  <label className="review-mark">
                    <input type="checkbox" checked={progress.checked.some(x=>x.id===current.id+':'+file.path)}
                      onChange={e=>{
                        const id=current.id+':'+file.path
                        update({checked:e.target.checked?[...progress.checked,{id,file,line,question:current.q}]:progress.checked.filter(x=>x.id!==id)})
                      }}/>Checked for handoff
                  </label>
                  {repo.sha && !origin && <a target="_blank" rel="noreferrer" href={permalink(repo,file.path,line)}>GitHub ↗</a>}
                </details></div>
              ))}
              {current.hits.length>cap && <button className="outline" onClick={()=>setCap(cap+50)}>More matches</button>}
            </section>
          )}
          {['Files', 'Overview'].includes(page) && (
            <div className={page === 'Overview' ? 'grid' : ''}>
              <section className="panel">
                <header>
                  <h3>{page === 'Files' ? 'All files' : 'Source files'}</h3>
                  {page === 'Overview' && (
                    <button className="link" onClick={() => go('Files')}>
                      View all <Icon name="Next" size={14} />
                    </button>
                  )}
                </header>
                {page === 'Files' && (
                  <input
                    placeholder="Filter by path"
                    aria-label="Filter by path"
                    value={filter}
                    onChange={e => setFilter(e.target.value)}
                  />
                )}
                {page==='Files' && <Find files={visible} view={view}/>}
                {(page === 'Files' ? visible.slice(0,cap) : files.slice(0, 5)).map(file => (
                  <button
                    className="row"
                    key={file.path}
                    onClick={() => view({ file })}
                  >
                    <Icon name="Code" />
                    <strong>{file.path}</strong>
                    <label>{file.text.split('\n').length} lines</label>
                  </button>
                ))}
                {page==='Files' && visible.length>cap && <button className="outline" onClick={()=>setCap(cap+50)}>More files · {visible.length-cap} left</button>}
                {page === 'Files' && !visible.length && (
                  <p>No paths match this filter.</p>
                )}
              </section>
              {page === 'Overview' && (
                <section className="panel">
                  <h3>Languages</h3>
                  <div className="bar">
                    {languages.map(([lang, n], i) => (
                      <div
                        key={lang}
                        style={{
                          width: (n / total) * 100 + '%',
                          background: palette[i % 6],
                        }}
                      />
                    ))}
                  </div>
                  {languages.map(([lang, n], i) => (
                    <div className="lang" key={lang}>
                      <b style={{ background: palette[i % 6] }} />
                      {lang}
                      <label>{((n / total) * 100).toFixed(1)}%</label>
                    </div>
                  ))}
                </section>
              )}
            </div>
          )}
          {page === 'History' && (
            <section className="panel">
              {serverEnabled && <Saved/>}
              <header>
                <h3>Session history</h3>
                <button disabled={!history.length} onClick={download}>
                  <Icon name="Download" />
                  Export notes
                </button>
              </header>
              <p>
                Last 25 searches. Reloading or switching repositories clears
                this list.
              </p>
              {history.map(h => (
                <button
                  className="row"
                  key={h.id}
                  onClick={() => {
                    setQuery(h.q);
                    setMode(h.mode);
                    setCurrent(h);
                    go('Search');
                  }}
                >
                  <Icon name="History" />
                  <strong>{h.q}</strong>
                  <label>{h.mode}</label>
                </button>
              ))}
            </section>
          )}
          </>}
        </article>
      </main>
      <Help page={files.length?page:'Start'} apiKey={key} provider={provider} model={model} modal={modal}
        context={{page:files.length?page:'Start',files:files.length,languages:languages.length,
          selected:current?.selected.length||0,checked:progress.checked.length,saved:labels.length,
          tool:page==='Studio'?tool:undefined,skipped:repo.skipped||0,large}}
        partial={repo.skipped > 0 || repo.truncated}
        issue={error ? (files.length?'key':'failed') : page==='Search' && !current?.hits.length ? 'search' : null}
        navigate={target=>{
          if(target==='Workspaces'){shelf();return}
          if (!files.length && target!=='Gemini key') {
            input.current?.focus();
            return;
          }
          if(toolsList.includes(target)){
            setTool(target);go('Studio');window.scrollTo(0,0);return
          }
          if (target==='Gemini key' || target==='Add repository') {
            warn('');
            show(target);
          } else {
            go(target);
            window.scrollTo(0,0);
          }
        }}/>
      {modal && (
        <Modal
          title={modal === 'Source' ? source.file.path : modal==='Gemini key'?'AI model':modal}
          close={close}
        >
          {modal==='Commands'&&<Palette items={['Overview','Files','Impact','Changes','History',...toolsList,'AI model','Workspaces','Add repository']} select={name=>{
            if(name==='AI model')return show('Gemini key')
            if(name==='Workspaces')return shelf()
            if(name==='Add repository')return show(name)
            close()
            if(toolsList.includes(name)){setTool(name);go('Studio')}else go(name)
            window.scrollTo(0,0)
          }}/>}
          {modal === 'Add repository' && (
            <>
              <SizeChoice {...sizeProps}/>
              <form
                onSubmit={e => {
                  e.preventDefault();
                  const {url,ref,scope,access} = e.target.elements;
                  const t=access.value.trim();access.value=''
                  load(opts=>github(url.value,ref.value,scope.value,{...opts,token:t}),t);
                }}
              >
                <p>GitHub URL</p><GitAccess/>
                <input
                  name="url" type="url" autoCapitalize="none" autoCorrect="off" spellCheck={false}
                  required
                  placeholder="https://github.com/owner/repository"
                />
                <input name="ref" aria-label="Branch or commit" placeholder="Branch or commit (default HEAD)" maxLength={150}/>
                <input name="scope" aria-label="Subfolder" placeholder="Optional subfolder, e.g. src/api" maxLength={300}/>
                <button disabled={!!busy} className="primary">
                  Index repository
                </button>
              </form>
              <button
                disabled={!!busy}
                className="outline"
                onClick={() => picker.current.click()}
              >
                <Icon name="Files" />
                Open local folder
              </button>
              <button className="outline" disabled={!!busy} onClick={()=>filePicker.current.click()}>Open files</button>
              <p>
                {large?'Large project mode.':'Reads up to 400 supported files, 128 KiB each, 16 MiB total.'} Local search stays in
                this tab. Switching clears history.
              </p>
              {busy && <p role="status">{busy}</p>}
              {errorBox}
              {error && <p>Check the GitHub URL, branch and path. For private projects or rate limits, try Open local folder.</p>}
            </>
          )}
          {modal==='Saved workspaces' && <Shelf labels={labels} resume={resume} remove={remove} save={saveHere} hasProject={!!files.length} notice={notice}/>}
          {modal==='Gemini key' && <ModelForm provider={provider} model={model} hasKey={!!key}
            configure={(p,m,k)=>{setProvider(p);setModel(m);setKey(k);setSave(false);close()}}/>}
          {modal === 'Source' && (
            <>
            {source.count>1200&&<div className="review-tools">
              <button disabled={!source.offset} onClick={()=>open({...source,offset:source.offset-1200})}>Previous</button>
              <span>{source.offset+1}–{Math.min(source.count,source.offset+1200)} of {source.count}</span>
              <button disabled={source.offset+1200>=source.count} onClick={()=>open({...source,offset:source.offset+1200})}>Next</button>
            </div>}
            <label className="wrap-option">
              <input type="checkbox" checked={wrap} onChange={e=>setWrap(e.target.checked)}/>
              Wrap lines
            </label>
            <pre key={source.offset} className={wrap?'source wrapped':'source'} tabIndex={0}>
              {source.file.text.split('\n').slice(source.offset,source.offset+1200).map((s, j) => {
                const i=j+source.offset
                const Tag = i + 1 === source.line ? 'mark' : 'div';
                return (
                  <Tag key={i}>
                    <small>{i + 1}</small>
                    <span>{s}</span>
                  </Tag>
                );
              })}
            </pre>
            </>
          )}
        </Modal>
      )}
    </>
  );
}
