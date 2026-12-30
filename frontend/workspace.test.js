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
  await assert.rejects(folder(Array.from({length:401},(_,i)=>({webkitRelativePath:'project/'+i+'.py',size:10,text:async()=>'pass'}))),/400 eligible/)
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
  assert.match(quickHelp('Why are some files missing?').answer,/400/)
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

test('individual files and local folders use inclusive byte limits',async()=>{
  const source=new File(['é'.repeat(65536)],'main.cjs')
  const limit=new File(['x'.repeat(128000)],'main.py')
  const over=new File(['x'.repeat(131073)],'big.py')
  const files=await folder([source,limit,over])
  assert.equal(files.files.length,2)
  assert.equal(files.oversized,1)
  assert.equal(files.files[0].text.length,65536)
  assert.equal(files.files[0].path,'main.cjs')
  await assert.rejects(folder([over]),/131,072/)
  const nested = await folder([{webkitRelativePath:'project/lib/thing.hpp',size:131072,text:async()=>'x'.repeat(131072)}])
  assert.equal(nested.files[0].path,'lib/thing.hpp')
  assert.equal(nested.files[0].text.length,131072)
})
test('valid files survive failed, binary, empty and excluded entries',async()=>{
  const result=await folder([new File(['FROM scratch'],'Dockerfile'),new File([''],'blank.py'),
    {name:'fail.py',size:5,text:async()=>{throw Error()}},new File(['a\0b'],'binary.txt'),
    new File(['{}'],'credentials.json'),new File(['data'],'service-account.json')])
  assert.deepEqual(result.files.map(x=>x.path),['Dockerfile'])
  assert.deepEqual(result.skippedFiles.sort(),['binary.txt','fail.py'])
  assert.equal(result.skipped,2)
})
test('GitHub file and tree URLs preserve paths, revisions and exact byte boundary',async t=>{
  const mock=t.mock.method(globalThis,'fetch',async url=>{
    if(url.endsWith('/commits/main'))return Response.json({sha:'abc'})
    if(url.includes('/git/trees/'))return Response.json({tree:[
      {type:'blob',path:'src/a b.py',size:131072},{type:'blob',path:'src/large.py',size:131073},
      {type:'blob',path:'src/test.yml',size:3},{type:'blob',path:'other/index.ts',size:4}]})
    if(url.endsWith('/src/a%20b.py'))return new Response('a'.repeat(131072))
    if(url.endsWith('/src/test.yml'))return new Response('a:b')
    throw Error('unexpected file')
  })
  const file=await github('https://github.com/me/repo/blob/main/src/a%20b.py#L3')
  assert.equal(file.files.length,1)
  assert.equal(file.files[0].text.length,131072)
  assert.equal(file.scope,'src/a b.py')
  assert.equal(file.url,'https://github.com/me/repo')
  const dir=await github('https://github.com/me/repo/tree/main/src/')
  assert.equal(dir.files.length,2)
  assert.equal(dir.oversized,1)
  assert.ok(!mock.mock.calls.some(c=>c.arguments[0].endsWith('/large.py')))
})
test('raw GitHub failure falls back to the pinned blob',async t=>{
  t.mock.method(globalThis,'fetch',async url=>{
    if(url.endsWith('/commits/HEAD'))return Response.json({sha:'abc'})
    if(url.includes('/git/trees/'))return Response.json({tree:[{type:'blob',path:'a.py',size:4,sha:'a'.repeat(40)}]})
    if(url.includes('/git/blobs/'))return new Response('pass')
    return new Response('',{status:503})
  })
  assert.equal((await github('https://github.com/me/test')).files[0].text,'pass')
})
test('projects with many small files fit while excessive total size is rejected',async()=>{
  const project=await folder(Array.from({length:400},(_,i)=>new File(['pass'],i+'.py')))
  assert.equal(project.files.length,400)
  await assert.rejects(folder(Array.from({length:129},(_,i)=>({name:i+'.py',size:131072}))),/16 MiB/)
})
test('a direct file in a truncated repository is resolved by walking its tree', async t=>{
  t.mock.method(globalThis,'fetch',async url=>{
    if(url.endsWith('/commits/main'))return Response.json({sha:'abc'})
    if(url.endsWith('/abc?recursive=1'))return Response.json({tree:[],truncated:true})
    if(url.endsWith('/trees/abc'))return Response.json({tree:[{path:'lib',type:'tree',sha:'sub'}]})
    if(url.endsWith('/trees/sub'))return Response.json({tree:[{path:'a.py',type:'blob',size:4}]})
    if(url.endsWith('/abc/lib/a.py'))return new Response('pass')
    throw Error('Unexpected URL')
  })
  const repo=await github('https://github.com/org/repo/blob/main/lib/a.py')
  assert.equal(repo.files[0].path,'lib/a.py')
  assert.equal(repo.truncated,false)
})

import {assess,learning,frames,interview,contracts,crossHits,documentation} from './src/insights.js'
import {localAnswer} from './src/server.js'
const sample=[
  {path:'src/main.js',text:"import './api'\nstart()"},
  {path:'src/api.js',text:"import './core'\nfetch('/api/items/42')"},
  {path:'src/core.js',text:'export function parse(input) {\n  return input.id\n}'},
  {path:'tests/core.test.js',text:"import '../src/core'"},
  {path:'README.md',text:'Guide'}
]
test('map, risk and documentation reflect actual callers and test imports',()=>{
  const g=dependencyGraph(sample),risk=assess(g,'src/core.js')
  assert.equal(risk.direct.length,1)
  assert.equal(risk.callers.length,2)
  assert.equal(risk.checks[0].file.path,'tests/core.test.js')
  const steps=learning(g,'Testing')
  assert.equal(steps[1].file.path,'tests/core.test.js')
  const docs=documentation({files:sample,name:'example',skipped:0},g,steps)
  assert.match(docs,/src\/api.js/)
  assert.match(docs,/\/api\/items\/42/)
  assert.match(interview(g,'src/core.js')[0].q,/parse/)
})
test('JavaScript and Python stack traces jump to correct lines and reject ambiguity',()=>{
  assert.equal(frames(sample,'at resolve (/project/src/core.js:2:13)')[0].line,2)
  assert.equal(frames([{path:'lib/a.py',text:'a\nb'}],'File "/root/lib/a.py", line 2, in demo')[0].line,2)
  assert.equal(frames(sample,'main.js:888').length,0)
  assert.equal(frames([...sample,{path:'alt/main.js',text:'a'}],'main.js:1').length,0)
})
test('repository boundaries survive duplicate names and dynamic API path syntax',()=>{
  const repo={files:sample,name:'project'}
  const hits=crossHits(repo,repo,'parse')
  assert.match(hits[0].file.path,/^A\//)
  assert.match(hits[1].file.path,/^B\//)
  const urls=contracts([{path:'api.py',text:'@app.get("/api/items/{id}")'}])
  assert.equal(urls.get('/api/items/:id').line,1)
})
test('large mode reads 3000 files, honors byte budget and cancellation',async()=>{
  const files=Array.from({length:3000},(_,i)=>({name:i+'.ts',size:16,text:async()=>'const id='+i}))
  const progress=[]
  const repo=await folder(files,{large:true,progress:n=>progress.push(n)})
  assert.equal(repo.files.length,3000)
  assert.equal(progress.at(-1),3000)
  await assert.rejects(folder([...files,{name:'extra.ts',size:16}],{large:true}),/3,000/)
  await assert.rejects(folder(files,{large:true,signal:AbortSignal.abort()}),/abort/i)
  assert.equal((await folder([new File(['x'.repeat(524288)],'file.js')],{large:true})).files.length,1)
  await assert.rejects(folder(Array.from({length:97},(_,i)=>({name:i+'.py',size:524288})),{large:true}),/48 MiB/)
})
test('Ollama is loopback only with no credentials and only selected content',async t=>{
  const mock=t.mock.method(globalThis,'fetch',async()=>Response.json({message:{content:'Look here [1]'}}))
  const answer=await localAnswer('example','question',[{file:sample[0],line:1,snippet:'single excerpt'}])
  assert.equal(answer.sources[0].id,1)
  const [url,opts]=mock.mock.calls[0].arguments
  assert.equal(url,'http://127.0.0.1:11434/api/chat')
  assert.equal(opts.credentials,'omit')
  assert.doesNotMatch(opts.body,/start\(\)/)
})

import {recheck} from './src/insights.js'
test('saved evidence distinguishes changed, shifted, repeated and missing anchors',()=>{
  const file={path:'a.js',text:'before\nchecked\nafter'}
  const check=text=>recheck([{file,line:2}],[{path:file.path,text}])[0]
  assert.equal(check(file.text).status,'Same context')
  assert.equal(check('prefix\n'+file.text).line,3)
  assert.equal(check('prefix\n'+file.text+'\n'+file.text).status,'Ambiguous')
  assert.equal(check('replacement').status,'Changed')
  assert.equal(recheck([{file,line:2}],[])[0].status,'Outside current index')
})
test('assistant guides users across DevIntel and explains current workspace state',()=>{
  const context={page:'Studio',tool:'Learn',files:321,languages:4,saved:2,selected:3,checked:1,skipped:0}
  assert.match(quickHelp('how many files?',null,context).answer,/321/)
  assert.equal(quickHelp('where do I practice interview questions?').action,'Interview')
  assert.equal(quickHelp('how do I compare two repositories?').action,'Connect')
  assert.equal(quickHelp('how do I use this page?',null,context).action,'Learn')
  assert.equal(quickHelp('How do I generate documentation?').action,'Docs')
  assert.equal(quickHelp('how can I check stale references?').action,'Handoff')
  assert.equal(quickHelp('What is Ollama?').action,'Gemini key')
  assert.equal(quickHelp('what does DevIntel do?').topic,'overview')
  assert.equal(quickHelp('show me more',null,context,'risk').action,'Risk')
})
test('hosted AI chat excludes filenames, unrelated provider conversations and source text',async t=>{
  globalThis.window={sessionStorage:{getItem:()=>crypto.randomUUID(),setItem:()=>{}}}
  t.after(()=>{delete globalThis.window})
  const mock=t.mock.method(globalThis,'fetch',async()=>Response.json({answer:'Try Learn.'}))
  const a=await askSupport({question:'How do I learn?',page:'Studio',history:[
    {mode:'ai',provider:'Claude',question:'isolated',answer:'provider-only'}],
    provider:'OpenAI',key:'stub-private-key',model:'test-model',hosted:true,
    context:{files:24,tool:'Learn',path:'sensitive.py',text:'sensitive content'}})
  const [url,opts]=mock.mock.calls[0].arguments
  assert.equal(a,'Try Learn.')
  assert.equal(url,'/api/assistant')
  assert.match(opts.body,/Learn/)
  assert.doesNotMatch(opts.body,/sensitive.py|sensitive content|stub-private-key|provider-only/)
  assert.match(JSON.parse(opts.body).guide,/Ayush Chowdhary.*Ranchi, Jharkhand/)
  assert.ok(JSON.parse(opts.body).guide.length<20000)
})

test('founder profile answers direct questions and scoped follow-ups',()=>{
  for(const q of ['Who founded DevIntel?', 'Who made this website?', 'Who is Ayush?', 'Tell me about the founder']){
    const result=quickHelp(q)
    assert.equal(result.topic,'founder')
    assert.match(result.answer,/Ayush Chowdhary.*Ranchi, Jharkhand.*21 in November 2026.*machine learning/)
  }
  const follow=q=>quickHelp(q,null,{},'founder').answer
  assert.match(follow('Where is he from?'),/Ranchi/)
  assert.match(follow('How old is he?'),/21 in November 2026/)
  assert.match(follow('What is his phone number?'),/isn’t in the public/)
  assert.equal(quickHelp('How do I import a repo?',null,{},'founder').topic,'import')
  assert.equal(quickHelp('What does DevIntel do?').topic,'overview')
})

import {plan,health,traceFrom,architecture,verify,monthly,toolsList} from './src/intelligence.js'
const modules=[
  {path:'store.js',text:'export const store = "sqlite"'},
  {path:'service.js',text:"import {store} from './store.js'\n// TODO check migration"},
  {path:'test_service.js',text:"import './service.js'"},
  {path:'app.js',text:"import './service.js'"}
]
test('autopilot plans, traces transitive consumers and finds tests',()=>{
  const g=dependencyGraph(modules)
  const p=plan(g,'Migrate SQLite to PostgreSQL')
  assert.equal(p.hits[0].file.path,'store.js')
  assert.equal(p.callers.length,2)
  assert.equal(p.tests[0].file.path,'test_service.js')
  assert.match(p.steps.join(' '),/restore/)
  assert.equal(plan(g,'zxzxyy').hits.length,0)
  assert.equal(plan(g,'zxzxyy','store.js').hits.length,1)
  assert.deepEqual(traceFrom(g,'app.js').map(x=>x.file.path),['app.js','service.js','store.js'])
})
test('health estimates, cycles, timeline and monthly rates',()=>{
  const g=dependencyGraph(modules), h=health(g)
  assert.equal(h.tests,1);assert.equal(h.minutes,15)
  assert.equal(architecture(modules).size,3)
  const cycle=dependencyGraph([{path:'a.js',text:"import './b'"},{path:'b.js',text:"import './a'"}])
  assert.equal(traceFrom(cycle,'a.js').length,2)
  assert.equal(health(cycle).minutes,60)
  assert.equal(monthly([[730,.1],[10,.2]]),75)
})
test('answer verification checks only supplied evidence',()=>{
  const hits=[{file:modules[0],snippet:modules[0].text}]
  assert.deepEqual(verify('`store` [1]\n`other` [1]\nText [5]\nUncited',hits).map(x=>x.status),
    ['Citation located','Name absent from excerpt','Invalid citation','No citation'])
})
test('private import keeps token out of workspace and uses only the GitHub API',async t=>{
  const token='test-private-github-credential'
  const mock=t.mock.method(globalThis,'fetch',async (url,opts)=>{
    assert.equal(new URL(url).origin,'https://api.github.com')
    assert.equal(opts.redirect,'error')
    assert.equal(opts.headers.Authorization,'Bearer '+token)
    if(url.includes('/commits/'))return Response.json({sha:'abc'})
    if(url.includes('/trees/'))return Response.json({tree:[{path:'a.js',sha:'a'.repeat(40),size:3,type:'blob'}]})
    return new Response('abc')
  })
  const repo=await github('https://github.com/person/repo','','',{token})
  assert.equal(repo.files.length,1);assert.ok(!JSON.stringify(repo).includes(token))
  assert.equal(mock.mock.calls.length,3)
  await assert.rejects(github('https://github.com.other.net/person/repo','','',{token}))
  assert.equal(mock.mock.calls.length,3)
})

test('help routes new features to commands and avoids guessing about unrelated input',()=>{
  for(const [question,name] of [['private GitHub access','Add repository'],['How do I use Autopilot?','Autopilot'],['Can I join a room?','Memory'],['How do I calculate cloud costs?','Deploy'],['Show me the 3D universe','Universe'],['How do I listen to a podcast?','Podcast']]){
    assert.equal(quickHelp(question).action,name)
  }
  assert.equal(new Set(toolsList).size,toolsList.length)
})
test('ignore code array indexing when checking numeric citations',()=>{
  assert.equal(verify('Use `items[0]` or items[1]',[])[0].status,'No citation')
})

import {explain} from './src/explain.js'
test('quick answers describe behavior with a matching source without a provider',()=>{
  const files=[{path:'math.py',text:'def multiply(a, b):\n    return a * b'}]
  const q='What does multiply do?'
  const [note]=explain(q,rank(files,q))
  assert.match(note.text,/product/)
  assert.equal(note.hit.file,files[0])
})
test('architecture and authentication distinguish code from mentions',()=>{
  const files=[{path:'ui.jsx',text:'createRoot(root).render(<App/>)'},
    {path:'main.py',text:'from fastapi import FastAPI\n'+'\n'.repeat(50)+'app = FastAPI()'},
    {path:'auth.js',text:'// jwt.verify(token)\nconst headers = {Authorization: token}' }]
  const q='Explain the architecture'
  const notes=explain(q,rank(files,q))
  assert.ok(notes.some(n=>n.text.includes('React')))
  assert.ok(notes.some(n=>n.text.includes('FastAPI')&&n.hit.line===52))
  const auth='How does authentication work?'
  assert.match(explain(auth,rank(files,auth))[0].text,/does not show/)
  files.push({path:'verify.js',text:'jwt.verify(token, secret)'})
  assert.ok(explain(auth,rank(files,auth)).some(n=>n.text.includes('checks a signed token')))
})
test('queries explain operations and unknown requests acknowledge missing evidence',()=>{
  const files=[{path:'query.sql',text:'SELECT id FROM invoices'}]
  const q='Find database queries'
  assert.match(explain(q,rank(files,q))[0].text,/reads rows from the `invoices`/)
  assert.match(explain('missing',[])[0].text,/couldn’t find evidence/)
  assert.match(explain('KeyError: account',[],'Debug')[0].text,/absent/)
})
