// Local, read-only observations. Never execute repository text or send it to a model.
const topics = {
  architecture: /\b(architecture|overview|structure|what (?:does|is) (?:this |the )?(?:app|project|repo(?:sitory)?|software))\b/i,
  authentication: /\b(auth(?:entication|enticate|orization)?|log ?in|sign ?in|sessions?|jwt|passwords?)\b/i,
  database: /\b(database|sql|queries|storage|persist(?:ence)?|store[ds]?)\b/i,
  setup: /\b(install|setup|set up|run locally|start (?:the|this)|get started)\b/i,
}
export function topicFor(q){
  return Object.keys(topics).find(k=>topics[k].test(q))
}
export const signals = {
  architecture: /\b(?:FastAPI|Flask|express|createRoot|createApp|createServer|SpringApplication\.run|fetch)\s*\(/i,
  authentication: /\b(?:jwt\.(?:verify|decode|sign)|verify_password|check_password|bcrypt\.(?:compare|checkpw)|Authorization|Bearer|requireAuth|login_required|OAuth2|signInWith\w+|passport\.authenticate|session\.user|authenticate\()\b/i,
  database: /\b(?:sqlite3?\.connect|create_engine|mongoose\.connect|PrismaClient|SELECT .+ FROM|INSERT INTO|UPDATE \w+ SET|DELETE FROM|CREATE TABLE|localStorage\.(?:getItem|setItem)|indexedDB\.open)\b/i,
  setup: /(?:npm (?:run |start|install|ci)|pnpm |yarn |uvicorn |docker compose up|pip install|python manage.py runserver)/i
}
const facts = {
  architecture:[
    [/\b(?:ReactDOM\.)?createRoot\s*\(/,'React mounts the user interface in the browser.'],
    [/\bFastAPI\s*\(/,'FastAPI creates the Python web application that handles HTTP requests.'],
    [/\bFlask\s*\(/,'Flask handles incoming web requests in Python.'],
    [/\bexpress\s*\(/,'Express creates the Node.js application that routes incoming requests.'],
    [/\bfetch\s*\(|axios\.(?:get|post)\(/,'The code uses HTTP requests to exchange data with a service.'],
  ],
  authentication:[
    [/\bjwt\.verify\s*\(/i,'The code checks a signed token before relying on the identity it carries.'],
    [/\bjwt\.sign\s*\(/i,'The code signs a token so later requests can carry verifiable claims.'],
    [/\b(?:verify_password|check_password|bcrypt\.(?:compare|checkpw))\s*\(/i,'The password check compares the submitted password with a stored credential.'],
    [/\bsession\.user\s*=[^=]/i,'The application records the user in a session so later requests can identify them.'],
    [/\b(?:requireAuth|login_required)\b/,'A login guard appears to restrict access to signed-in users.'],
    [/\b(?:Bearer|Authorization)\b/i,'The code references HTTP authorization headers, which can carry credentials with a request. This alone does not show how the server verifies them.'],
    [/\bjwt\.decode\(/i,'The code decodes a token to read its claims. Decoding alone does not establish whether the signature is checked.'],
  ],
  database:[
    [/\b(?:sqlite3?\.connect|sqlite3\.Connection)\s*\(/i,'The application opens a SQLite database connection to work with relational data.'],
    [/\bmongoose\.connect\(/,'Mongoose connects the application to MongoDB.'],
    [/\bnew PrismaClient\(/,'The application uses Prisma as its interface to the database.'],
    [/\blocalStorage\.setItem\(/,'The browser saves data locally, so it can survive a page reload on this device.'],
    [/\bindexedDB\.open\(/,'The browser opens an IndexedDB database for storage on this device.'],
  ],
}
const clean=s=>s.replace(/[^\w.$/-]/g,'').slice(0,70)
const ignore=/^\s*(?:#|\/\/|\*|\/\*)/
function observation(topic,line){
  if(topic==='database'||topic==='setup')line=line.replace(/^\s*['"]+/,'')
  if(ignore.test(line)||/^\s*(?:\[?\/|['"]|\w+:\s*\/)/.test(line))return
  if(topic!=='setup'&&topic!=='database')line=line.replace(/"[^"]*"|'[^']*'|`[^`]*`/g,match=>/^['"`]Authorization/i.test(match)?'Authorization':'')
  if(topic==='database'){
    const sql=line.match(/\b(SELECT\b.{0,160}?\bFROM|INSERT INTO|DELETE FROM|UPDATE|CREATE TABLE(?: IF NOT EXISTS)?)\s+["`]?([\w.]+)/i)
    if(sql&&(/^\s*(select|update|delete|insert|create)\b/i.test(line)||/execute|query|['"](?:select|update|insert|create|delete) /i.test(line))){
      const action={SELECT:'reads rows from',INSERT:'adds rows to',DELETE:'removes rows from',UPDATE:'changes records in',CREATE:'defines'}[sql[1].split(' ')[0].toUpperCase()]
      return 'This SQL statement '+action+' the `'+sql[2]+'` table.'
    }
  }
  if(topic==='setup'&&signals.setup.test(line)){
    const cmd=line.match(/\b(npm (?:run [\w:-]+|start|install|ci)|pnpm [\w:-]+|yarn [\w:-]+|docker compose up|pip install -r [\w.\/-]+|uvicorn [\w.:]+|python manage.py runserver)\b/)
    if(cmd)return 'The project references `'+cmd[1]+'` '+(/install| ci$/.test(cmd[1])?'to install dependencies.':'as a project command. Check the project scripts before running it.')
  }
  return facts[topic]?.find(([pattern])=>pattern.test(line))?.[1]
}

function describeFunction(hit,q){
  const lines=hit.snippet.split('\n')
  for(const [i,line] of lines.entries()){
    const def=line.match(/^\s*(?:export\s+)?(?:default\s+)?(?:async\s+)?(?:function|def|func|fn|const|let)\s+(\w+)\s*(?:=\s*(?:async\s*)?)?\(([^)]{0,140})\)/)
    if(!def||!q.toLowerCase().split(/[^\w]+/).includes(def[1].toLowerCase())||def[1].length<2)continue
    if(/^(find|explain|what|how|show|get|is|can|does|this|the|return)$/i.test(def[1])&&q!==def[1])continue
    if(/\b(const|let)\b/.test(line)&&!line.includes('=>'))continue
    const args=def[2].split(',').map(s=>clean(s.split(/[:=]/)[0])).filter(Boolean)
    const body=[line.slice(def[0].length)]
    for(const next of lines.slice(i+1)){
      if((/^\S/.test(next)&&!next.startsWith('}'))||/^\s*(?:async )?(?:function|def) /.test(next))break
      if(!ignore.test(next))body.push(next)
    }
    const code=body.join('\n')
    const name='`'+def[1]+'`'
    const steps=[]
    if(/new Map\(/.test(code))steps.push('builds a lookup table')
    if(/\.filter\(/.test(code))steps.push('keeps only items that pass a condition')
    if(/\.sort\(/.test(code))steps.push('orders the items using a comparison')
    if(/\bfetch\(/.test(code))steps.push('requests data over HTTP')
    if(/JSON\.parse\(/.test(code))steps.push('converts JSON text into a value')
    const ret=code.match(/(?:\breturn\s+|=>\s*)([\w.]+\s*[+*/-]\s*[\w.]+|[\w.]+)(?=\s*(?:;|\}|$))/m)
    if(ret){
      const math=ret[1].match(/^(\w+)\s*([+*/-])\s*(\w+)$/)
      const op=math&&{'+':'sum','-':'difference','*':'product','/':'quotient'}[math[2]]
      steps.push(math?'returns the '+op+' of `'+math[1]+'` and `'+math[3]+'`':'returns `'+ret[1]+'`')
    }
    return name+(args.length?' takes '+args.map(a=>'`'+a+'`').join(', ')+'.':' is defined here.')+
      (steps.length?' The visible code '+steps.join(' and ')+'.':' The excerpt does not establish its full behavior.')
  }
}

export function explain(q,hits,mode='Ask'){
  const topic=topicFor(q)
  const notes=[]
  function add(text,hit){
    if(text&&!notes.some(n=>n.text===text)&&notes.length<3)notes.push({text,hit})
  }
  if(!hits.length&&mode!=='Debug')return [{text:'I couldn’t find evidence for this question in the indexed files. Try the exact function name, an error message or a shorter phrase, and check that the relevant folder was imported.'}]
  const sample=hits.slice(0,16)
  if(mode==='Debug'){
    if(/cannot read properties of (undefined|null)/i.test(q))add('A value was missing when the code tried to read a property. Check where that value is assigned and whether the operation runs before data has loaded.')
    if(/ModuleNotFoundError|cannot find module/i.test(q))add('The runtime could not resolve an import. Check the module name, the active environment and installed dependencies before changing the import.')
    if(/KeyError:/i.test(q))add('A lookup requested a key that was absent. Inspect the input keys and decide whether missing values should be handled or rejected.')
  }
  if(!topic||q.trim().split(/\s+/).length===1)for(const h of sample)add(describeFunction(h,q),h)
  if(topic)for(const h of sample){
    if(/\.(md|txt|css|json)$/i.test(h.file.path)&&topic!=='setup')continue
    for(const line of h.snippet.split('\n'))add(observation(topic,line),h)
  }
  if(!notes.length&&topic)for(const h of sample)add(describeFunction(h,q),h)
  if(!notes.length){
    const words=q.toLowerCase().match(/[a-z0-9_]{3,}/g)?.filter(w=>!['what','does','this','where','how','the','and','explain','work','can','why','which','with','for'].includes(w))||[]
    for(const h of sample){
      const doc=h.snippet.split('\n').find(s=>/\.md$/i.test(h.file.path)&&/^[A-Z].{25,300}[.!?]$/.test(s)&&words.some(w=>s.toLowerCase().includes(w)))
      if(doc){add('The project documentation says “'+doc+'”',h);break}
      const route=h.snippet.match(/(?:@?\b(?:app|router|api))\.(get|post|put|patch|delete)\(\s*['"]([^'"]{1,100})['"]/i)
      if(route&&words.some(w=>route[2].toLowerCase().includes(w)))add('The application registers a '+route[1].toUpperCase()+' endpoint at `'+clean(route[2])+'`. This is where the server receives requests for that route.',h)
    }
  }
  if(!hits.length&&!notes.length)add('No matching source was indexed. Include the exact error and a file or function name from the stack trace.')
  if(!notes.length)add('I found related text, but it doesn’t establish '+({authentication:'how users sign in or how credentials are verified',database:'how data is read or stored',architecture:'how the components fit together',setup:'how to start this project'}[topic]||'the behavior you asked about')+'. Review the matches and select the implementation or its tests for a deeper explanation.')
  if(mode==='Review')add('Before changing this code, test the current result with a typical input and a missing or invalid input. Compare both outcomes after the change.')
  return notes
}
