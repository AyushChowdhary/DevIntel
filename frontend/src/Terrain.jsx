import React from 'react'

// Layered topographic sections. The filename hash gives each repo its own profile.
export default React.memo(function Terrain({name}) {
  const seed = [...name].reduce((n,c)=>n+c.charCodeAt(0),0) % 13
  const peak = (x,y,a,b,w,h) => Math.exp(-(((x-a)/w)**2+((y-b)/h)**2))
  function point(i,j) {
    const x=i*5, y=j/46
    const z=96*peak(x,y,324+seed,.39,77,.32)+50*peak(x,y,455,.62,100,.25)
      +44*peak(x,y,188,.55,83,.22)+23*peak(x,y,540,.3,67,.24)
    return [x+58*y, 77+110*y-z*(1+.06*Math.sin(x*.052+y*7)+.024*Math.cos(x*.15-y*7))]
      .map(v=>v.toFixed(1))
  }
  const rows = Array.from({length:47},(_,j)=>Array.from({length:123},(_,i)=>point(i,j)))
  return <svg className="terrain" aria-hidden viewBox="0 0 670 200">
    <defs>
      <linearGradient id="ridge"><stop stopColor="#407761"/><stop offset=".46" stopColor="#c2ff82"/><stop offset=".85" stopColor="#64ddb5"/><stop offset="1" stopColor="#315c56"/></linearGradient>
    </defs>
    {rows.map((row,j)=><path key={j} d={'M'+row.join(' L')+' V210 H0 Z'} stroke="url(#ridge)" fill="#0c100f" strokeWidth=".85" strokeOpacity={.9-j*.013}/>)}
    {rows[0].map((_,i)=>i%3===0&&<polyline key={i} points={rows.map(row=>row[i]).join(' ')} fill="none" stroke="#cfff98" strokeOpacity=".2" strokeWidth=".7"/>)}
    {[[36,24],[65,17],[88,29],[105,15]].map(([i,j])=>{
      const [x,y]=rows[j][i]
      return <g key={i}><circle cx={x} cy={y} r="7" fill="#caff7933"/><circle cx={x} cy={y} r="2.8" fill="#dbffa8"/></g>
    })}
  </svg>
})
