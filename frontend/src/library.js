// Explicit local snapshots. No provider configuration, keys or server tokens.
function connect(){
  return new Promise((resolve,reject)=>{
    const r=indexedDB.open('devintel-workspaces',1)
    r.onupgradeneeded=()=>{
      r.result.createObjectStore('snapshots')
      r.result.createObjectStore('labels')
    }
    r.onsuccess=()=>resolve(r.result)
    r.onerror=()=>reject(r.error)
  })
}
export async function library(action,id,data){
  const db=await connect()
  try {
    return await new Promise((resolve,reject)=>{
      const tx=db.transaction(['snapshots','labels'],['save','delete'].includes(action)?'readwrite':'readonly')
      const docs=tx.objectStore('snapshots'),labels=tx.objectStore('labels')
      let req
      tx.oncomplete=()=>resolve(req?.result)
      tx.onabort=()=>reject(tx.error)
      if(action==='save'){
        const {repo,history,notes,goal,done,focus,checked,intent,completed,decisions,solved}=data
        docs.put({repo,history,notes,goal,done,focus,checked,intent,completed,decisions,solved},id)
        labels.put({id,name:repo.name,sha:repo.sha,scope:repo.scope,time:Date.now(),count:repo.files.length},id)
      } else if(action==='delete'){
        docs.delete(id);labels.delete(id)
      } else req=action==='load'?docs.get(id):labels.getAll()
    })
  } finally {db.close()}
}
