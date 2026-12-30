// The same product guide powers the offline responses and grounds Gemini.
const topics = {
  import: ['How do I add a repository?', 'On the start screen or under Add repository, paste a public URL like https://github.com/owner/repo, then choose Index repository. Put the branch and subfolder in their own fields. For a private project, choose Open files or Open local folder.', 'Add repository'],
  limit: ['Why are some files missing?', 'DevIntel reads up to 400 eligible source files per import, each at most 128 KiB (131,072 bytes), with 16 MiB total. Empty files, hidden paths, generated folders, unsupported types and some sensitive filenames are skipped. Try importing a smaller subfolder or opening that folder locally.', 'Add repository'],
  failed: ['Why did my import fail?', 'Use a public repository, file or folder link. For branches with slashes, use the repository root URL and separate branch and path fields. Try leaving both optional fields empty to check the default branch. If GitHub is rate limiting requests or the project is private, open a local folder.', 'Add repository'],
  key: ['How do I connect Gemini?', 'Open Gemini key, paste your own API key in the password field and choose Use key for this session. Never paste it into chat. Reloading clears it. If Google rejects a request, check model access, quota and the key in Google AI Studio.', 'Gemini key'],
  changes: ['How do I compare revisions?', 'Open Changes. Enter a base branch, tag or commit, or choose an earlier local folder. Compare against the current index, open Before and After, and export your checklist before refreshing or switching repositories.', 'Changes'],
  impact: ['How do I trace a change?', 'Open Impact and select a file. Direct callers import it themselves. Level 2 callers import one of those files. Click a caller to see its import line. Only indexed local Python, JavaScript and TypeScript imports are traced. Aliases and dynamic imports can be missed.', 'Impact'],
  search: ['How do I search the code?', 'Open Overview and type a filename, symbol or question. Press Enter to search. Exact identifiers work well. Open a result to inspect the matching line. For no matches, try a shorter word or check that the file appears under Files.', 'Overview'],
  debug: ['How do I debug an error?', 'In Overview choose Debug. Enter a short error message or stack trace with secrets removed. Search, check the relevant excerpts, then choose Debug Gemini. You can also inspect the matching lines without a key.', 'Overview'],
  ask: ['How do I get an AI answer?', 'Search from Overview in Ask, Debug or Review mode. Select one to five relevant excerpts and use the Gemini button above the results. If you just added a key, click the button again. This corner chat explains DevIntel and cannot inspect your project.', 'Overview'],
  files: ['How do I open a file?', 'Open Files and filter by part of its path. Expand Find text to search within those paths. Select a row to read it. For a specific line, search for a symbol from Overview and choose Open file under the match.', 'Files'],
  history: ['How can I save my findings?', 'Open History and choose Export notes to download Markdown. History keeps the latest 25 searches in this tab. Export before refreshing the index, switching projects or reloading. Help chat is separate and is never exported.', 'History'],
  privacy: ['What gets sent to Gemini?', 'Local search and Quick help run in your browser. Repository AI sends your question and checked excerpts to Google. Help AI sends the page name and recent AI chat messages only, with your key in the request header. Avoid sharing private code or credentials. Clear chat removes this conversation from the tab.'],
  theme: ['How do I change the theme?', 'Use the sun and moon switch beside the key button. Light mode has a sunrise and dark mode has a wireframe landscape. Your preference is saved when browser storage is available. Reduced motion follows your device settings.'],
  refresh: ['How do I update my index?', 'For GitHub projects, export notes first, then use Refresh index beside the commit ID. A pinned commit stays fixed. To change revision, use Add repository with a different branch or commit. Local folders must be reopened.', 'Add repository'],
}
const rules = [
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
export function suggest(page, partial, issue) {
  const first = issue || (partial && 'limit') || ({
    Overview:'import', Files:'files', Search:'ask', History:'history', Impact:'impact', Changes:'changes'
  })[page] || 'search'
  return [...new Set([first, page==='Search'?'debug':'search','key','privacy'])].slice(0,3)
    .map(id=>({id,question:topics[id][0]}))
}

export function quickHelp(question, topic) {
  const id = topic || rules.find(([,pattern])=>pattern.test(question.toLowerCase()))?.[0]
  if (!id) return {answer:'I couldn’t match that to a help topic. Try “import failed”, “trace a change” or “export notes”. For a more specific question, switch to Gemini AI.'}
  const [,answer,action] = topics[id]
  return {answer,action}
}

export function containsCredential(message, key) {
  return Boolean(key && message.includes(key)) || /AIza[\w-]{25,}|gh[pousr]_[\w]{20,}|github_pat_|sk-[a-zA-Z0-9_-]{20,}|(?:password|api[_ -]?key|token)\s*[:=]\s*\S+/i.test(message)
}

export async function askSupport({question, page, history, key, signal}) {
  const turns = history.filter(t=>t.mode==='ai' && t.answer && !t.error).slice(-3)
    .flatMap(t=>[{role:'user',parts:[{text:t.question}]},{role:'model',parts:[{text:t.answer.slice(0,1500)}]}])
  turns.push({role:'user',parts:[{text:question}]})
  if (!key || turns.some(t=>containsCredential(t.parts[0].text,key))) throw Error('Remove credentials or clear this chat before sending.')
  const guide = Object.values(topics).map(([q,a])=>q+' '+a).join('\n')
  const response = await fetch('https://generativelanguage.googleapis.com/v1beta/models/gemini-flash-latest:generateContent',{
    method:'POST',signal,headers:{'Content-Type':'application/json','x-goog-api-key':key},
    body:JSON.stringify({
      systemInstruction:{parts:[{text:'You are DevIntel Help. Answer only questions about using this app, in the user’s language, in under 120 words. Use plain text, specific steps and actual control labels. Ask a clarifying question if needed. Never ask for credentials. You cannot see code, inspect errors or take actions. Do not invent features or links. Current page: '+page+'. Product guide:\n'+guide}]},
      contents:turns,generationConfig:{maxOutputTokens:2048}
    })
  })
  if (!response.ok) throw Error(response.status===429?'Gemini quota reached. Try Quick help or retry later.':'Gemini could not answer. Check your key and model access, or use Quick help.')
  const data = await response.json()
  const answer = data.candidates?.[0]?.content?.parts?.filter(p=>!p.thought).map(p=>p.text).join('').trim()
  if (!answer) throw Error('No answer returned. Try a shorter question or use Quick help.')
  return answer
}
