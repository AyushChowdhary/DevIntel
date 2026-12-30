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

test('response references preserve the original ordering after excerpt selection changes',async t=>{
  const vite=await createServer({server:{middlewareMode:true,hmr:false,watch:null},appType:'custom',optimizeDeps:{noDiscovery:true}})
  t.after(()=>vite.close())
  const {answerRefs,default:Results}=await vite.ssrLoadModule('/src/Results.jsx')
  const hits=['one.js','two.js'].map((path,i)=>({file:{path},line:i+1,snippet:'return 1'}))
  const current={id:'a',mode:'Ask',hits,used:['two.js','one.js'],selected:['one.js'],q:'How does this work?'}
  const refs=answerRefs(current)
  assert.equal(refs[0].hit,hits[1])
  assert.equal(refs[1].line,1)
  const html=renderToStaticMarkup(React.createElement(Results,{current,progress:{checked:[]},repo:{},cap:50}))
  assert.match(html,/Matching files/)
  assert.match(html,/Include one.js/)
  assert.match(html,/Open file/)
  assert.match(html,/New search/)
})

test('only references to available excerpts become links and diffs render as escaped text',async t=>{
  const vite=await createServer({server:{middlewareMode:true,hmr:false,watch:null},appType:'custom',optimizeDeps:{noDiscovery:true}})
  t.after(()=>vite.close())
  const {citationPlugin,CodeBlock}=await vite.ssrLoadModule('/src/Answer.jsx')
  const tree={children:[{type:'text',value:'Evidence [1] then [99] and array[1]'},{tagName:'code',children:[{type:'text',value:'[1]'}]}]}
  citationPlugin(new Map([[1,{}]]))(tree)
  assert.equal(tree.children.filter(n=>n.tagName==='button').length,1)
  assert.equal(tree.children.at(-1).children[0].type,'text')
  const html=renderToStaticMarkup(React.createElement(CodeBlock,{language:'diff',value:'- old\n+ <script>alert(1)</script>'}))
  assert.match(html,/di-line add/)
  assert.match(html,/di-line remove/)
  assert.doesNotMatch(html,/<script>/)
})
