import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
const sourceFiles=['workspace.js','graph.js','App.jsx','Help.jsx','support.js','Impact.jsx'].map(name=>({
  path:'src/'+name,text:readFileSync(new URL('./src/'+name,import.meta.url),'utf8')
}))
import {rank, folder, supported, github, ask} from './src/workspace.js'
test('search ranks source lines and ignores empty matches',()=>{
  const [first]=rank(sourceFiles,'dependencyGraph')
  assert.equal(first.file.path,'src/graph.js')
  assert.match(first.file.text.split('\n')[first.line-1],/dependencyGraph/)
  assert.equal(rank(sourceFiles,'zxqw987654').length,0)
})
test('filter files and enforce limits',async()=>{
  for(const path of ['.env','lib/secrets.py','.git/config.js','node_modules/a.js','dist/demo.ts','src/bundle.min.js'])
    assert.equal(supported(path),false)
  await assert.rejects(folder(Array.from({length:130},(_,i)=>({webkitRelativePath:'project/'+i+'.py',size:10,text:async()=>'pass'}))),/120 eligible/)
})
test('GitHub input validation and pinned blob',async t=>{
  await assert.rejects(github('https://example.com/me/test'))
  const mock=t.mock.method(globalThis,'fetch',async url=>{
    if(url.endsWith('/commits/HEAD'))return Response.json({sha:'abc'})
    if(url.includes('/git/trees/abc'))return Response.json({tree:[{type:'blob',path:'a.py',size:4}]})
    return new Response('pass')
  })
  const repo=await github('https://github.com/me/test.git')
  assert.equal(repo.name,'me/test')
  assert.equal(mock.mock.calls[2].arguments[0],'https://raw.githubusercontent.com/me/test/abc/a.py')
})
test('provider receives only selected excerpts, never puts key in URL or body',async t=>{
  const mock=t.mock.method(globalThis,'fetch',async()=>Response.json({candidates:[{content:{parts:[{text:'Answer'}]}}]}))
  assert.equal(await ask('test-token','explain',sourceFiles.map(file=>({file,line:1,snippet:file.path}))), 'Answer')
  const [url,opts]=mock.mock.calls[0].arguments
  assert.equal(opts.headers['x-goog-api-key'],'test-token')
  assert.doesNotMatch(url+opts.body,/test-token|Impact.jsx/)
})
test('exact symbol matches outrank related words and definitions come first',()=>{
  const files=['from core import retrieve_context','def retrieve_context(q):','context = None'].map((text,i)=>({text,path:i+'.py'}))
  assert.deepEqual(rank(files,'retrieve_context').map(h=>h.file.path),['1.py','0.py'])
})

import {dependencyGraph, impact, permalink} from './src/graph.js'
test('impact traces imports through cycles once with source locations',()=>{
  const graph=dependencyGraph([
    {path:'a.ts',text:"import './b'"},
    {path:'b.ts',text:"\nimport './a'"},
    {path:'pages/c.jsx',text:"const b=require('../b')"}
  ])
  assert.deepEqual(impact(graph,'a.ts').affected.map(h=>[h.file.path,h.line,h.depth]),[['b.ts',2,1],['pages/c.jsx',1,2]])
})
test('resolve python imports from nested source roots',()=>{
  const files=[{path:'backend/app/main.py',text:'from app.services.rag import retrieve_context'},
  {path:'backend/app/services/rag.py',text:'from .embedding import embed'},
  {path:'backend/app/services/embedding.py',text:'def embed(): pass'}]
  assert.deepEqual(impact(dependencyGraph(files),files[2].path).affected.map(h=>h.depth),[1,2])
})
test('scope GitHub imports to folder on branch and encode links',async t=>{
  const mock=t.mock.method(globalThis,'fetch',async url=>{
    if(url.includes('/commits/'))return Response.json({sha:'abc'})
    if(url.includes('/git/trees/'))return Response.json({tree:['lib/a.py','lib2/b.py'].map(path=>({type:'blob',path,size:4}))})
    return new Response('pass')
  })
  const repo=await github('https://github.com/org/repo','feat/test','lib/')
  assert.equal(repo.files.length,1)
  assert.match(mock.mock.calls[0].arguments[0],/feat%2Ftest/)
  assert.equal(permalink(repo,'lib/a b.py',9),'https://github.com/org/repo/blob/abc/lib/a%20b.py#L9')
})

import {getTheme,applyTheme,themeKey} from './src/theme.js'
test('dark by default, explicit choice persists and unrelated data is untouched',()=>{
  const saved = new Map([['other','value']])
  const browser = {document:{documentElement:{dataset:{}}}, localStorage:{
    getItem:k=>saved.get(k), setItem:(k,v)=>saved.set(k,v)
  }}
  assert.equal(getTheme(browser),'dark')
  for (const choice of ['light','dark']){
    applyTheme(browser,choice)
    assert.equal(browser.document.documentElement.dataset.theme,choice)
    assert.equal(getTheme(browser),choice)
  }
  assert.equal(saved.get('other'),'value')
  saved.set(themeKey,'unknown')
  assert.equal(getTheme(browser),'dark')
})
test('theme switch still works when storage is denied',()=>{
  const browser = {document:{documentElement:{dataset:{}}}, get localStorage(){throw Error('blocked')}}
  assert.equal(getTheme(browser),'dark')
  applyTheme(browser,'light')
  assert.equal(browser.document.documentElement.dataset.theme,'light')
})

import {quickHelp, suggest, askSupport, containsCredential} from './src/support.js'
test('help suggests contextual local answers and navigation without network',t=>{
  const fetch=t.mock.method(globalThis,'fetch',()=>assert.fail('Unexpected request'))
  assert.equal(suggest('Impact',false)[0].id,'impact')
  assert.equal(suggest('Files',true)[0].id,'limit')
  assert.equal(quickHelp('Why did my import fail?').action,'Add repository')
  assert.equal(quickHelp('How can I export notes?').action,'History')
  assert.match(quickHelp('Why are some files missing?').answer,/120/)
  assert.match(quickHelp('How do I change the theme?').answer,/moon/)
  assert.match(quickHelp('What are quantum numbers?').answer,/couldn’t match/)
  assert.equal(fetch.mock.calls.length,0)
})
test('Gemini help limits conversation and excludes local chat and repo data',async t=>{
  const mock=t.mock.method(globalThis,'fetch',async()=>Response.json({candidates:[{content:{parts:[{thought:true,text:'hidden'},{text:'Use Files.'}]}}]}))
  const history=Array.from({length:5},(_,i)=>({question:'question'+i,answer:'answer'+i,mode:'ai'}))
  history.push({mode:'guide',question:'local-only',answer:'private'})
  const answer=await askSupport({key:'test-key-value',page:'Files',question:'More detail?',history,repo:{files:['never-send']}})
  assert.equal(answer,'Use Files.')
  const [url,opts]=mock.mock.calls[0].arguments
  assert.doesNotMatch(url+opts.body,/test-key-value|local-only|never-send|question0|question1/)
  assert.equal(JSON.parse(opts.body).contents.length,7)
  assert.match(opts.body,/Current page: Files/)
  assert.equal(opts.headers['x-goog-api-key'],'test-key-value')
})
test('help rejects pasted keys and missing authentication before calling Gemini',async t=>{
  const mock=t.mock.method(globalThis,'fetch',()=>assert.fail('Unexpected request'))
  assert.equal(containsCredential('API key: example',''),true)
  await assert.rejects(askSupport({key:'sample-token',question:'my sample-token',history:[]}),/credentials/)
  await assert.rejects(askSupport({key:'',question:'help',history:[]}),/credentials/)
  assert.equal(mock.mock.calls.length,0)
})
test('help provides a local fallback for quota errors',async t=>{
  t.mock.method(globalThis,'fetch',async()=>new Response('untrusted error',{status:429}))
  await assert.rejects(askSupport({key:'test-key',question:'help',history:[],page:'Overview'}),/Quick help/)
})

import {selectedAnswer} from './src/server.js'
test('same-origin backend only gets selected excerpts, with explicit history choice',async t=>{
  const store=new Map()
  globalThis.window={sessionStorage:{getItem:k=>store.get(k),setItem:(k,v)=>store.set(k,v)}}
  t.after(()=>{delete globalThis.window})
  const mock=t.mock.method(globalThis,'fetch',async()=>Response.json({answer:'[1]'}))
  const hit={file:{path:'file.py',text:'unselected code'},line:10,snippet:'selected snippet'}
  for(const save of [false,true]) await selectedAnswer('test-api-key',{q:'Explain',mode:'Ask'},[hit],save)
  const [url,opts]=mock.mock.calls[0].arguments
  assert.equal(url,'/api/answer')
  assert.equal(JSON.parse(opts.body).save,false)
  assert.equal(JSON.parse(mock.mock.calls[1].arguments[1].body).save,true)
  assert.doesNotMatch(opts.body,/test-api-key|unselected code/)
  assert.equal(store.size,1)
  assert.equal(opts.headers['X-DevIntel-Session-ID'],mock.mock.calls[1].arguments[1].headers['X-DevIntel-Session-ID'])
})

import {compare,findLines} from './src/review.js'
test('Review includes previous and current consumers and excludes unchanged files',()=>{
  const a={path:'a.js',text:'one\ntwo'}, b={path:'b.js',text:"import './a'"}
  const c={path:'c.js',text:"import './a'"}, d={path:'d.js',text:"import './b'"}
  const rows=compare([a,b,d],[{...a,text:'one\nthree'},c,d])
  assert.deepEqual(rows[0].affected,['b.js','d.js','c.js'].sort())
  assert.equal(rows[0].line,2)
  assert.deepEqual(rows.map(r=>r.kind),['Modified','Removed','Added'])
  assert.deepEqual(compare([a],[a]),[])
})
test('Find text handles punctuation literally, case, whole symbols and large results',()=>{
  const files=[{path:'foo.py',text:'fooBar\nFOO\nfoo()\n.*[x]'}]
  assert.deepEqual(findLines(files,'foo',false,true).map(x=>x.line),[2,3])
  assert.deepEqual(findLines(files,'foo',true,true).map(x=>x.line),[3])
  assert.equal(findLines(files,'.*[x]',false,false)[0].line,4)
  assert.equal(findLines([{text:'a\n'.repeat(1000)}],'a').length,501)
})
