import {SizeChoice,GitAccess} from './Controls.jsx'
import React from 'react'
import Terrain from './Terrain'
import {Daybreak} from './Appearance'
import './start.css'

export default function Start({sizeProps,shelf,count,busy,error,loadURL,chooseFolder,chooseFiles,input}) {
  return <section className="start">
    <div className="identity">
      <Terrain name="DevIntel"/>
      <Daybreak/>
      <div className="eyebrow">GITHUB CODE SEARCH / CODE REVIEW</div>
      <h1>DevIntel</h1>
      <p>Explore a codebase, rehearse changes and verify AI answers against source. Start with GitHub or local files.</p>
    </div>
    <form className="composer" onSubmit={event=>{
      event.preventDefault()
      const {url,ref,scope,access}=event.currentTarget.elements
      loadURL(url.value,ref.value,scope.value,access.value.trim());access.value=''
    }}>
      <label htmlFor="start-url">GitHub repository</label>
      <div className="import-line">
        <input id="start-url" ref={input} defaultValue={/^#repo=[\w-]+\/[\w.-]+$/.test(location.hash)?'https://github.com/'+location.hash.slice(6):''} name="url" type="url" autoCapitalize="none" autoCorrect="off" spellCheck={false} enterKeyHint="go" required autoComplete="off"
          placeholder="https://github.com/owner/repository" disabled={!!busy}/>
        <button className="primary" disabled={!!busy}>Index repository <span aria-hidden>→</span></button>
      </div>
      <details>
        <summary>Branch, commit or subfolder</summary>
        <div className="import-line">
          <input name="ref" autoCapitalize="none" autoCorrect="off" aria-label="Branch or commit" placeholder="Default branch" maxLength={150}/>
          <input name="scope" autoCapitalize="none" autoCorrect="off" aria-label="Subfolder" placeholder="Subfolder (optional)" maxLength={300}/>
        </div>
      </details>
      <GitAccess/>
      <SizeChoice {...sizeProps}/>
      {error && <p role="alert">{error}</p>}
      {busy && <p role="status">{busy}</p>}
    </form>
    <div className="local-import">
      <button className="outline" onClick={chooseFolder} disabled={!!busy}>
        <svg aria-hidden viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.7"><path d="M2 6q0-2 2-2h6l2 3h8q2 0 2 2v9q0 2-2 2H4q-2 0-2-2Z"/></svg>
        Open local folder
      </button>
      <button className="outline" onClick={chooseFiles} disabled={!!busy}>Open files</button>
      <p>Local search stays in this tab. AI is optional.</p>
    </div>
    <button className="link resume" disabled={!!busy} onClick={shelf}>Saved workspaces · {count} ↗</button>
    <p className="bounds">{!sizeProps.large && 'Up to 400 supported files, 128 KiB (131,072 bytes) each, 16 MiB total.'} GitHub file and folder links also work. <a className="link" href="/guide.html" target="_blank" rel="noreferrer">Guide & VS Code extension ↗</a></p>
  </section>
}
