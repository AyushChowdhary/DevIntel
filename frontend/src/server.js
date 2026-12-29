// Only builds explicitly configured for the same-origin FastAPI service use this path.
export const serverEnabled = import.meta.env?.VITE_DEVINTEL_API === 'true'
const storageKey = 'devintel.session.v1'

export function sessionID(storage) {
  const id = storage.getItem(storageKey) || crypto.randomUUID()
  storage.setItem(storageKey,id)
  return id
}

export async function request(path, method, key, body) {
  const headers = {'X-DevIntel-Session-ID':sessionID(window.sessionStorage)}
  if (key) headers['X-Gemini-API-Key']=key
  if (body) headers['Content-Type']='application/json'
  const response=await fetch('/api/'+path,{
    method, headers, body:body && JSON.stringify(body), redirect:'error',
    signal:AbortSignal.timeout(60000),cache:'no-store'
  })
  if (!response.headers.get('content-type')?.includes('application/json'))
    throw Error('DevIntel backend unavailable. Check the API deployment.')
  const data=await response.json()
  if (!response.ok) throw Error(typeof data.detail==='string'?data.detail:'Request failed. Try again later.')
  return data
}

export function selectedAnswer(key,current,hits,save) {
  return request('answer','POST',key,{
    mode:current.mode,q:current.q,save,
    sources:hits.map(h=>({file:h.file.path,line:h.line,content:h.snippet}))
  })
}
