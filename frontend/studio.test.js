import test from 'node:test'
import assert from 'node:assert/strict'
import {createServer} from 'vite'
import React from 'react'
import {renderToStaticMarkup} from 'react-dom/server'
import {toolsList} from './src/intelligence.js'
import {suggest, quickHelp} from './src/support.js'

test('Every Studio tool renders with minimal and populated projects',async t=>{
  const vite=await createServer({server:{middlewareMode:true,hmr:false,watch:null},appType:'custom',optimizeDeps:{noDiscovery:true}})
  t.after(()=>vite.close())
  const {default:Studio}=await vite.ssrLoadModule('/src/Studio.jsx')
  globalThis.window={}
  t.after(()=>{delete globalThis.window})
  const file={path:'main.py',text:'from lib import load\nprint(load())'}
  const hit={file,line:1,snippet:file.text}
  const answer={id:'1',used:[file.path],selected:[file.path],hits:[hit],provider:'Gemini',model:'example',q:'Explain load',answer:'Uses `load` [1]'}
  for(const populated of [false,true]){
    const props={
      repo:populated?{name:'org/test',files:[file,{path:'lib.py',text:'def load(): return 1'}],sha:'a'.repeat(40)}:{name:'single',files:[{path:'a.md',text:'# Notes'}]},
      labels:[],history:populated?[answer,{...answer,id:'2',provider:'Claude'}]:[],
      progress:{goal:'General',checked:[],done:[],notes:'',intent:'load',decisions:[]}
    }
    for(const tool of toolsList){
      const html=renderToStaticMarkup(React.createElement(Studio,{...props,tool}))
      assert.match(html,/class="panel">.+<\/div>/,tool)
      const tip=suggest('Studio',false,null,{tool})[0]
      assert.equal(quickHelp('',tip.id).action,tool)
    }
  }
})
