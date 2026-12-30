import {request,serverEnabled} from './server.js'
// The same product guide powers local recommendations and model-assisted answers.
const founderBio = 'Ayush Chowdhary is the founder and developer of DevIntel. He’s from Ranchi, Jharkhand, India, and was 21 in November 2026. His interests include software engineering, machine learning and generative AI. He built DevIntel to help developers understand unfamiliar codebases, trace bugs and check AI answers against source code.'
const topics = {
  privateGit: ['How do I open private GitHub code?', 'Open Private GitHub access below the URL and enter a short-lived fine-grained token limited to your repository with Contents read access. It goes directly to GitHub. Reload or switch repositories to clear it. Use a local folder to avoid tokens.', 'Add repository'],
  palette: ['How do I open Commands?', 'After importing, click Commands or press Cmd or Ctrl + Shift + K. Filter by name, use arrow keys and press Enter.'],
  vscode: ['Where is the VS Code extension?', 'Download the VSIX on the Code review guide page. In VS Code choose Extensions → Install from VSIX. Use the DevIntel commands to prefill a GitHub project or find a symbol locally.'],
  tool14: ['How do I use Voice?', 'Learn → Voice lets you dictate and review a question, then listen to recent answers. Your browser may use a remote speech service. Text input is always available.', 'Voice'],
  tool13: ['How do I use Challenge?', 'Learn → Challenge creates identifier puzzles and coding prompts from your file. Save your workspace to keep solved items.', 'Challenge'],
  tool12: ['How do I use Podcast?', 'Learn → Podcast reads a walkthrough or a generated answer using local English voices. You can export a transcript.', 'Podcast'],
  tool11: ['How do I use Explain?', 'Learn → Explain offers beginner, intermediate and expert views of a focus file.', 'Explain'],
  tool10: ['How do I use Debate?', 'Review → Debate lets a second model answer independently. Keep the excerpts identical, then return to Debate to prepare a summary.', 'Debate'],
  tool9: ['How do I use Verify?', 'Review → Verify checks numeric citations and code names in previous answers. Confirm the meaning in source.', 'Verify'],
  tool8: ['How do I use Deploy?', 'Review → Deploy checks configuration and estimates monthly costs with the prices you enter. It cannot deploy a project.', 'Deploy'],
  tool7: ['How do I use Pull requests?', 'Review → Pull requests reads the first 100 changed files for a PR number. Review patches before sending excerpts. Nothing is posted to GitHub.', 'Pull requests'],
  tool6: ['How do I use Health?', 'Review → Health summarizes review signals, debt assumptions and static imports. Watch revision checks GitHub every five minutes while open.', 'Health'],
  tool5: ['How do I use Timeline?', 'Explore → Timeline compares the active index with a saved revision or recent GitHub commit.', 'Timeline'],
  tool4: ['How do I use Replay?', 'Explore → Replay follows static imports and possible HTTP paths. Use Step or Play path. This is not a runtime trace.', 'Replay'],
  tool3: ['How do I use Universe?', 'Explore → Universe displays up to 160 modules. Rotate or drag the graph and pick a node to refocus.', 'Universe'],
  tool2: ['How do I use Memory?', 'Plan → Memory records file decisions. Save a workspace to keep them. Merge team notes from JSON or create a shared review room. Invite codes grant read and write access for up to one hour. Only explicitly posted text goes to the room.', 'Memory'],
  tool1: ['How do I use Rehearsal?', 'Plan → Rehearsal estimates callers and tests before editing the focus file. Use Risk to inspect all resolved callers.', 'Rehearsal'],
  tool0: ['How do I use Autopilot?', 'Describe the change in Studio → Plan → Autopilot. Build a plan locally, inspect the source matches, then prepare a model review. Nothing is modified.', 'Autopilot'],
  founder: ['Who created DevIntel?', founderBio],
  account: ['Do I need an account?', 'You can start without signing in. Saved workspaces live in this browser on this device. To move findings to another device, export Markdown from History or Handoff and open the repository there. Cloud models use your own provider account.', 'Workspaces'],
  overview: ['What does DevIntel do?', 'DevIntel helps you understand a project before changing it. Import a public GitHub link or local files, search for a symbol, and open its source. Studio guides you through the architecture, learning, debugging and review. You can explore without a key.','Overview'],
  map: ['How do I read the architecture map?', 'Open Studio → Map. Pick a focus file. Imported by shows files that use it. Imports shows the files it depends on. Select a neighbor to follow it or Read source to inspect the code. Only resolvable Python and JS/TS imports are included.','Map'],
  learn: ['How can I learn a new codebase?', 'In Studio → Learn, choose General, Frontend, Backend or Testing. Read each suggested file and check it off. Prepare AI walkthrough opens a review of the suggested source excerpts. Save a workspace snapshot to keep your progress.','Learn'],
  interview: ['Can I practice for an interview?', 'Open Studio → Interview and select a focus file. Explain the module, the callers and how you would test it. Type an answer, reveal a hint or prepare AI feedback. Your draft is temporary. Save important feedback in a workspace.','Interview'],
  docs: ['Can you generate documentation?', 'Studio → Docs creates a Markdown guide with reading order, imports, caller counts and detected API paths. Download Markdown works without AI. Prepare AI documentation lets you choose excerpts for a narrative explanation.','Docs'],
  risk: ['How is review priority calculated?', 'Studio → Risk estimates where to focus review. It considers direct and indirect callers, entry-point filenames and whether importing tests were found. High means inspect more carefully. Low does not guarantee safety. Select a caller or prepare a regression test plan.','Risk'],
  bridge: ['How can I search two repositories?', 'Index the first project and choose Workspaces → Save a snapshot. Open the second project, then Studio → Connect. Choose the first snapshot and search both. A is current, B is saved. Shared API paths are possible links, not proof of runtime calls.','Connect'],
  handoff: ['How can I pass my findings to a teammate?', 'Open a search result and tick Checked for handoff. In Studio → Handoff add notes and export the Markdown file. Save a snapshot first if you want to recheck references against a later revision. Review any private paths before sharing.','Handoff'],
  recheck: ['Can I check if my notes are stale?', 'Save a snapshot with checked evidence. Open the same project at a newer revision. In Studio → Handoff select the old snapshot under Recheck saved evidence. The app compares the marked line and its neighbors, identifying moves, changes, ambiguous matches and missing paths.','Handoff'],
  stack: ['Where do I paste a stack trace?', 'Open Studio → Debug. Remove secrets from a Python or JavaScript stack trace and choose Locate frames. Open matching lines to inspect them. If no frame matches, try searching the exception name. Prepare AI diagnosis lets you review the prompt before sending.','Debug'],
  models: ['Which AI models can I use?', 'On the full-stack site, use the key icon to choose Gemini, OpenAI, Claude or local Ollama. Check the model ID. Cloud models need your own provider key. Provider usage may cost money. Only one provider is active at a time.','Gemini key'],
  local: ['How do I use a local model?', 'Run Ollama on the same device as this browser, install your chosen model, and allow your DevIntel site origin. Select Ollama under AI model and enter the installed model ID. Requests use 127.0.0.1:11434. Browser network restrictions can block them.','Gemini key'],
  cost: ['Do I need to pay for AI?', 'Code search, quick help, maps, revision comparison, reading paths and local Markdown export work without a model key. Cloud AI uses your own account and your provider may bill it. DevIntel cannot see your balance or quotas. Ollama can run installed models locally.'],
  exact: ['How do I find an exact error message?', 'Open Files, narrow by path, then expand Find text. Enter the literal message and optionally choose Match case or Whole identifier. Select a result to jump to that line. Refine the query if you reach 500 lines.','Files'],
  mobile: ['How do I use DevIntel on a phone?', 'Use the bottom navigation after importing code. The robot opens full-screen help. The plus button switches repositories. Open files works when folder selection is unavailable. In the source viewer, toggle Wrap lines for long code.'],
  keyboard: ['What shortcuts can I use?', 'Cmd or Ctrl + Shift + K opens Commands. Cmd or Ctrl + K focuses the main search. Enter submits a question and Shift + Enter inserts a line break. Escape closes a dialog or minimizes focused help.'],
  cite: ['Can I trust an AI answer?', 'Numbers like [1] point to the submitted excerpts. Tap a citation to open its source. Use Copy answer for Markdown or Copy inside a code block for code only. Suggested diffs highlight additions and removals. A real citation does not guarantee correctness. Mark confirmed results for Handoff and run the suggested tests before applying a fix.','Overview'],
  compareTools: ['What is the difference between Impact, Risk and Changes?', 'Impact traces who imports a file. Studio → Risk estimates what to retest before editing. Changes compares an earlier version with your current snapshot and creates a review checklist. Start with Impact for a proposed change and Changes for an existing patch.','Impact'],
  delete: ['How can I clear stored data?', 'Open Workspaces, select Delete on the snapshot, then confirm. History → Delete saved history is separate and removes saved server answers for this tab. Clear in Help removes the conversation. Reloading clears the in-memory model key.','Workspaces'],
  languages: ['What languages are supported?', 'Text search supports Python, JavaScript, TypeScript, Java, C/C++, Go, Rust, PHP, Ruby, SQL, HTML, CSS, JSON, YAML, Markdown, notebooks and other source formats. The dependency map resolves local Python and JS/TS imports only.','Files'],
  status: ['What is in my workspace?', 'Import a project to see its indexed files, languages, selected excerpts and saved progress.','Overview'],
  next: ['What should I do next?', 'Start with a public GitHub URL or local files. Choose Index repository for a link, then open Studio → Learn.','Learn'],
  help: ['What can the assistant do?', 'Ask about setup, search, dependencies, provider settings, privacy, project reviews or learning paths. Quick help is local. Switch to AI chat for follow-up questions in your language. For questions about your actual source use Overview and select evidence.'],

  studio: ['What can I do in Studio?', 'Studio has Plan, Explore, Review and Learn groups. Choose Commands to jump directly to a tool. Save a second snapshot under Workspaces to compare two projects in Connect. Mark checked search hits for Handoff.', 'Studio'],
  snapshots: ['How do I resume a project?', 'Choose Workspaces and Save a snapshot. Open Saved workspaces in this browser to resume the indexed source, recent answers, reading progress and handoff. Saving is manual. Deleting browser data removes your snapshots.','Workspaces'],
  import: ['How do I add a repository?', 'On the start screen or under Add repository, paste a public URL like https://github.com/owner/repo, then choose Index repository. Put the branch and subfolder in their own fields. For a private project use Private GitHub access or choose Open files or Open local folder.', 'Add repository'],
  limit: ['Why are some files missing?', 'DevIntel reads up to 400 eligible source files per import, each at most 128 KiB (131,072 bytes), with 16 MiB total. Large project allows 3,000 files up to 512 KiB each and 48 MiB total. Empty files, hidden paths, generated folders, unsupported types and some sensitive filenames are skipped. Try importing a smaller subfolder or opening that folder locally.', 'Add repository'],
  failed: ['Why did my import fail?', 'Use a public repository, file or folder link. For branches with slashes, use the repository root URL and separate branch and path fields. Try leaving both optional fields empty to check the default branch. If GitHub is rate limiting requests or the project is private, open a local folder.', 'Add repository'],
  key: ['How do I connect Gemini?', 'Open the key icon and select an answer provider. Choose your cloud provider, paste your own key in the password field and select Use for this session. Never paste it into chat. Reloading clears it. If a request fails, check provider permissions and quota.', 'Gemini key'],
  changes: ['How do I compare revisions?', 'Open Changes. Enter a base branch, tag or commit, or choose an earlier local folder. Compare against the current index, open Before and After, and export your checklist before refreshing or switching repositories.', 'Changes'],
  impact: ['How do I trace a change?', 'Open Impact and select a file. Direct callers import it themselves. Level 2 callers import one of those files. Click a caller to see its import line. Only indexed local Python, JavaScript and TypeScript imports are traced. Aliases and dynamic imports can be missed.', 'Impact'],
  search: ['How do I search the code?', 'Open Overview and type a filename, symbol or question. Press Enter to search. Exact identifiers work well. Open a result to inspect the matching line. For no matches, try a shorter word or check that the file appears under Files.', 'Overview'],
  debug: ['How do I debug an error?', 'In Overview choose Debug. Enter a short error message or stack trace with secrets removed. Search, check the relevant excerpts, then choose Debug with your provider. You can also inspect the matching lines without a key.', 'Overview'],
  ask: ['How do I get an AI answer?', 'Search from Overview in Ask, Debug or Review mode. Quick answer summarizes recognizable patterns locally. For a deeper explanation select one to five relevant excerpts and use Explain with your provider in Selected excerpts. After generation, open Files to change excerpts, or Edit to revise your question. If you just added a key, click the button again. This corner chat explains DevIntel and cannot inspect your project.', 'Overview'],
  files: ['How do I open a file?', 'Open Files and filter by part of its path. Expand Find text to search within those paths. Select a row to read it. For a specific line, search for a symbol from Overview and choose Open file under the match.', 'Files'],
  history: ['How can I save my findings?', 'Open History and choose Export notes to download Markdown. History keeps the latest 25 searches in this tab. Export before refreshing the index, switching projects or reloading. Help chat is separate and is never exported.', 'History'],
  privacy: ['What gets sent to my model?', 'Local search and Quick help run in your browser. Cloud AI requests pass through the DevIntel server to your provider. Repository AI includes your question and checked excerpts. Ollama uses the local device. Help AI shares the guide, page, workspace counts and up to three prior exchanges with the selected provider. It does not automatically attach files or repository names. Avoid sharing private code or credentials. Clear chat removes this conversation from the tab.'],
  theme: ['How do I change the theme?', 'Use the sun and moon switch beside the key button. Light mode has a sunrise and dark mode has a wireframe landscape. Your preference is saved when browser storage is available. Reduced motion follows your device settings.'],
  refresh: ['How do I update my index?', 'For GitHub projects, export notes first, then use Refresh index beside the commit ID. A pinned commit stays fixed. To change revision, use Add repository with a different branch or commit. Local folders must be reopened.', 'Add repository'],
}
const rules = [
  ['privateGit',/private (github|repo)|github token/],
  ['palette',/palette|commands/],
  ['vscode',/vs ?code|vsix/],

  ['tool13',/challenge|exercise/],
  ['tool12',/podcast|audio|listen/],
  ['tool14',/voice|microphone|dictat/],
  ['tool11',/explain like|eli5|beginner|expert mode/],
  ['tool10',/debate|second opinion|compare models/],
  ['tool9',/verify|verification/],
  ['tool8',/deployment|cloud cost|readiness|hosting cost/],
  ['tool7',/pull request|pr review/],
  ['tool6',/health|tech(nical)? debt|monitor/],
  ['tool5',/time machine|timeline|commit history/],
  ['tool4',/replay|twin|data flow|request flow/],
  ['tool3',/universe|3d|galaxy/],
  ['tool2',/codebase memory|team notes|room|decision|collaborat/],
  ['tool1',/rehears|simulate.*change/],
  ['tool0',/autopilot|plan.*change|migration plan/],
  ['delete',/(delete|erase|clear|remove).*(history|data|workspace|snapshot|account)/],
  ['account',/sign.?in|log.?in|register|create.*account|need.*account|sync.*device/],
  ['compareTools',/(impact|risk).*(risk|changes|impact)|difference.*(risk|impact|changes)/],
  ['privacy',/privacy|confidential|safe to|private data|what.*(sent|shared)|who.*see/],
  ['limit',/how many.*(can|limit|support|max)|max(imum)?.*(file|size)|file size/],
  ['status',/how many|current (workspace|project|page)|what.*(indexed|selected|my workspace)|where am i/],
  ['next',/what.{0,12}next|where.*(begin|start)|first step|give me a tour/],
  ['overview',/what (is|does|can).*devintel|about.*(site|devintel)|how does (it|this) work|purpose/],
  ['help',/^(hi|hello|hey|help)[!?. ]*$|what can you|assistant|help chat/],
  ['recheck',/recheck|stale|moved|outdated (notes|references)/],
  ['handoff',/hand.?off|team.?mate|checked.*evidence|pass.*findings/],
  ['bridge',/cross.repo|connect.*(project|repo)|multiple repo|two (repo|project)|both (repo|project)|shared api|compare.*(repositories|repos|projects)/],
  ['stack',/stack.?trace|traceback|locate frame|diagnos/],
  ['interview',/interview|practi[cs]e|quiz/],
  ['learn',/learn|onboard|new (codebase|developer)|first contribution|reading (order|path)|understand.*(project|code)/],
  ['docs',/documentation|generate.*(guide|docs|readme)|architecture notes|\bdocs\b/],
  ['risk',/risk|priority|retest|regression|test plan/],
  ['map',/architecture|diagram|\bmap\b|visuali[sz]/],
  ['languages',/languages?|file (format|type)|extension/],
  ['exact',/exact|literal|case.sensitive|whole identifier/],
  ['cite',/citation|cited|hallucinat|accurate|trust.*answer|verify.*answer/],
  ['mobile',/mobile|phone|android|ios|wrap lines|tablet/],
  ['keyboard',/shortcut|keyboard|hotkey/],
  ['cost',/price|cost|free|bill|pay|without.*key|subscription/],
  ['local',/ollama|local model|offline ai/],
  ['models',/provider|openai|claude|gpt|model/],
  ['studio',/studio/],
  ['snapshots',/save.*(project|repo)|workspace|snapshot|resume/],
  ['changes',/compare|checklist|revisions|diff\b/],
  ['privacy',/privacy|private data|secure|safe|sent|send|upload.*google|share|store.*key/],
  ['theme',/theme|dark|light mode|sunrise|appearance|animation/],
  ['key',/api.?key|quota|429|401|403|connect.*gemini|gemini.*(error|fail|work|key)|invalid key|key\b/],
  ['limit',/missing|partial|large|400|128|skipp|limit.*file|not all|incomplete/],
  ['failed',/fail|rate limit|cannot import|can.t import|invalid url|could not read|import.*error/],
  ['history',/export|history|save|download|notes|previous/],
  ['refresh',/refresh|latest|update|outdated|reindex/],
  ['impact',/impact|depend|caller|affected|trace a change|level 2|break/],
  ['debug',/debug|error|stack trace|exception/],
  ['import',/github|add.*repo|local folder|branch|subfolder|import|index|private repo|project|start/],
  ['ask',/gemini|ai\b|answer|review|excerpt|context|checkbox|ask/],
  ['search',/search|symbol|no (matches|results)|find|question/],
  ['files',/file|filter|open|browse/],
]
const studioTopic={'Voice':'tool14','Challenge':'tool13','Podcast':'tool12','Explain':'tool11','Debate':'tool10','Verify':'tool9','Deploy':'tool8','Pull requests':'tool7','Health':'tool6','Timeline':'tool5','Replay':'tool4','Universe':'tool3','Memory':'tool2','Rehearsal':'tool1','Autopilot':'tool0',Learn:'learn',Map:'map',Interview:'interview',Connect:'bridge',Docs:'docs',Debug:'stack',Handoff:'handoff',Risk:'risk'}
export function suggest(page,partial,issue,context={}) {
  const first=issue||(partial&&'limit')||({Start:'overview',Overview:'import',Files:'files',Search:'ask',History:'history',Impact:'impact',Changes:'changes',Studio:studioTopic[context.tool]||'studio'})[page]||'search'
  return [...new Set([first,page==='Start'?'import':'next',page==='Start'?'cost':'status','models'])].slice(0,3)
    .map(id=>({id,question:topics[id][0]}))
}
function founderQuestion(text, previous) {
  const direct = /\b(founders?|co-?founder|ayush(?: chowdhary)?)\b|\bwho (?:is |was |has )?(?:built|created|developed|made|founded|designed|runs|owns|behind|started) (?:devintel|you|this (?:site|website|app|tool|platform|software)|it)\b|\b(?:creator|developer|maker|owner) of (?:devintel|this (?:app|site|website))\b|devintel(?:’s|'s)? (?:creator|owner|developer)\b/.test(text)
  const follow = previous==='founder' && /\b(he|him|his|hometown|age|how old|tell me more|background|where from|contact)\b/.test(text)
  if(!direct && !follow) return
  if(/\b(contact|e-?mail|phone|address|birthday|birth date|born|college|salary|family|lives?|linkedin)\b/.test(text))
    return 'That detail isn’t in the public founder profile. I can tell you about Ayush Chowdhary’s hometown, interests or work on DevIntel.'
  if(/\b(age|how old)\b/.test(text) && !/\b(from|hometown|background)\b/.test(text))
    return 'Ayush Chowdhary was 21 in November 2026. His exact current age isn’t listed.'
  if(/\b(hometown|where.*from|which city)\b/.test(text) && !/\b(age|how old)\b/.test(text))
    return 'Ayush Chowdhary is from Ranchi, Jharkhand, India.'
  return founderBio
}

export function quickHelp(question, topic, context={},previous) {
  const text=question.toLowerCase().trim()
  const bio=!topic && founderQuestion(text,previous)
  if(bio) return {answer:bio,topic:"founder"}
  let id=topic || rules.find(([,pattern])=>pattern.test(text))?.[0]
  const follow=!topic && /^(how|where|why|explain|tell me|show me).{0,12}(it|that|this|more|there)\??$/.test(text) && previous
  if(follow) id=previous
  if(!topic && /(what|how|explain).*(this page|this tab|this screen|\bhere\b)/.test(text)) id=suggest(context.page,false,null,context)[0].id
  if(!id || !topics[id]) return {answer:'I couldn’t match that to a guide entry. Try a feature name, ask “What should I do next?” or switch to AI chat for a more specific question.',unmatched:true}
  let [,answer,action] = topics[id]
  if(id==='status' && context.files)answer='You’re in '+context.page+(context.page==='Studio'?' → '+context.tool:'')+'. Indexed '+context.files+' files across '+context.languages+' languages. '+context.skipped+' oversized or unreadable. '+context.selected+' excerpts selected. '+context.checked+' references checked for handoff. '+context.saved+' snapshots saved on this device.'
  if(id==='next' && context.files){
    const next=context.page==='Search'?'cite':context.page==='Files'?'exact':context.page==='Studio'?(studioTopic[context.tool]||'studio'):'learn'
    return quickHelp('',next,context)
  }
  if(follow && id===previous){
    const related={risk:'impact',interview:'learn',map:'impact',learn:'map',import:'limit',snapshots:'delete',handoff:'recheck',ask:'cite',models:'privacy',stack:'debug',docs:'handoff',bridge:'snapshots',changes:'compareTools'}
    answer=topics[related[id]||'next'][1]
  }
  return {answer,action,topic:id}
}

export function containsCredential(message, key) {
  return Boolean(key && message.includes(key)) || /AIza[\w-]{25,}|gh[pousr]_[\w]{20,}|github_pat_|sk-[a-zA-Z0-9_-]{20,}|(?:password|api[_ -]?key|token)\s*[:=]\s*\S+/i.test(message)
}

export async function askSupport({question,page,history,key,signal,provider='Gemini',model='',context={},hosted=serverEnabled}) {
  const turns = history.filter(t=>t.mode==='ai' && (t.provider||'Gemini')===provider && t.answer && !t.error).slice(-3)
    .flatMap(t=>[{role:'user',parts:[{text:t.question}]},{role:'model',parts:[{text:t.answer.slice(0,1500)}]}])
  turns.push({role:'user',parts:[{text:question}]})
  if ((!key && provider!=='Ollama') || turns.some(t=>containsCredential(t.parts[0].text,key))) throw Error('Remove credentials or clear this chat before sending.')
  const guide = Object.values(topics).map(([q,a])=>q+' '+a).join('\n')
  const {files,languages,selected,checked,saved,tool,skipped,large}=context
  const summary='Current page: '+page+' '+JSON.stringify({files,languages,selected,checked,saved,tool,skipped,large,provider})
  const conversation=turns.map(t=>t.role+': '+t.parts[0].text).join('\n')
  const instruction='You are DevIntel Help. Answer any question about this website using the product guide, current page, and conversation. Speak the user’s language. Only discuss the founder when asked. Use only the public founder profile and keep the age dated. Never infer personal details. Give precise steps, explain concepts, ask for clarification when needed. Use plain text. Never ask for credentials, claim to see code, or invent actions, pricing, or features. '+summary+' Product guide:\n'+guide
  if(provider==='Ollama'){
    const result=await fetch('http://127.0.0.1:11434/api/chat',{method:'POST',signal,redirect:'error',credentials:'omit',
      headers:{'Content-Type':'application/json'},body:JSON.stringify({model,stream:false,messages:[
        {role:'system',content:instruction},...turns.map(t=>({role:t.role==='model'?'assistant':'user',content:t.parts[0].text}))]})})
    if(!result.ok)throw Error('Ollama failed. Check the installed model or switch to Quick help.')
    const answer=(await result.json()).message?.content?.trim()
    if(!answer)throw Error('The local model returned no answer.')
    return answer
  }
  if(hosted){
    const result=await request('assistant','POST',key,{provider,model,guide,context:summary,conversation},signal)
    return result.answer
  }
  if(provider!=='Gemini')throw Error('Choose Gemini or Ollama in this edition.')
  const response = await fetch('https://generativelanguage.googleapis.com/v1beta/models/gemini-flash-latest:generateContent',{
    method:'POST',signal,headers:{'Content-Type':'application/json','x-goog-api-key':key},
    body:JSON.stringify({
      systemInstruction:{parts:[{text:instruction}]},
      contents:turns,generationConfig:{maxOutputTokens:2048}
    })
  })
  if (!response.ok) throw Error(response.status===429?'Gemini quota reached. Try Quick help or retry later.':'Gemini could not answer. Check your key and model access, or use Quick help.')
  const data = await response.json()
  const answer = data.candidates?.[0]?.content?.parts?.filter(p=>!p.thought).map(p=>p.text).join('').trim()
  if (!answer) throw Error('No answer returned. Try a shorter question or use Quick help.')
  return answer
}
