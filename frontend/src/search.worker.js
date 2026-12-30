import {rank} from './workspace.js'
self.onmessage = ({data})=>{
  if(data.files) self.files=data.files
  const matches=rank(self.files,data.query)
  self.postMessage({id:data.id,items:matches.map(({file,...hit})=>({...hit,path:file.path}))})
}
