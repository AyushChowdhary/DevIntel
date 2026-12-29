// Resolve only local files. Never evaluate imported code.
function normalize(path) {
  const parts = []
  for (const part of path.split('/')) {
    if (part === '..') {
      if (!parts.length) return null
      parts.pop()
    } else if (part && part !== '.') parts.push(part)
  }
  return parts.join('/')
}

export function dependencyGraph(files) {
  const graph = new Map(files.map(file => [file.path, { file, imports: [], callers: [] }]))
  function link(node, candidates, line) {
    const target = candidates.map(path => graph.get(path)).find(Boolean)
    if (!target || node === target || node.imports.some(e => e.file === target.file)) return
    node.imports.push({file:target.file, line:1})
    target.callers.push({file:node.file, line})
  }
  for (const node of graph.values()) {
    const {path, text} = node.file
    const dir = path.split('/').slice(0,-1)
    const py = path.endsWith('.py')
    if (!py && !/\.[cm]?[jt]sx?$/.test(path)) continue
    text.split('\n').forEach((raw, i) => {
      const line = raw.trim()
      if (py) {
        const match = line.match(/^(?:from\s+([\w.]+)\s+import\s+(\w+)|import\s+([\w.]+))/)
        if (!match) return
        const mod = match[1] || match[3]
        const dots = mod.match(/^\.+/)?.[0].length || 0
        if (dots > dir.length) return
        const roots = dots ? [dir.slice(0,dir.length-dots+1)] :
          Array.from({length:dir.length+1},(_,k)=>dir.slice(0,k))
        const candidates = roots.flatMap(root=>{
          const base = [...root,...mod.slice(dots).split('.').filter(Boolean)]
          const names = match[2] ? [[...base,match[2]],base] : [base]
          return names.flatMap(parts=>[parts.join('/')+'.py',parts.join('/')+'/__init__.py'])
        })
        link(node,candidates,i+1)
      } else {
        if (/^(\/\/|\/\*|\*)/.test(line)) return
        for (const m of line.matchAll(/(?:\bfrom\s+|\bimport\s*|\b(?:require|import)\s*\(\s*)['"](\.{1,2}\/[^'"]+)['"]/g)) {
          const base = normalize([...dir,m[1]].join('/'))
          if (!base) continue
          const extensions = ['.ts','.tsx','.js','.jsx','.mjs','.cjs']
          link(node,[base,...extensions.flatMap(ext=>[base+ext,base+'/index'+ext])],i+1)
        }
      }
    })
  }
  return graph
}

export function impact(graph, path) {
  const node = graph.get(path)
  const seen = new Set([path])
  const affected = []
  const queue = node.callers.map(hit=>({...hit,depth:1}))
  for (const hit of queue) {
    if (seen.has(hit.file.path)) continue
    seen.add(hit.file.path)
    affected.push(hit)
    for (const next of graph.get(hit.file.path).callers)
      queue.push({...next,depth:hit.depth+1})
  }
  return {imports:node.imports,affected}
}

export function permalink(repo, path, line) {
  return 'https://github.com/'+repo.name+'/blob/'+repo.sha+'/'+path.split('/').map(encodeURIComponent).join('/')+'#L'+line
}
