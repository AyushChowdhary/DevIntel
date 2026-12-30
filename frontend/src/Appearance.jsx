import React, {useState} from 'react'
import {flushSync} from 'react-dom'
import {applyTheme, getTheme} from './theme.js'
import './appearance.css'

export function ThemeSwitch() {
  const [theme, setTheme] = useState(() => getTheme(window))
  const light = theme === 'light'
  const label = light ? 'Switch to dark mode' : 'Switch to light mode'

  function toggle(event) {
    const next = light ? 'dark' : 'light'
    const update = () => {
      applyTheme(window, next)
      flushSync(() => setTheme(next))
    }
    if (!document.startViewTransition || window.matchMedia('(max-width: 900px), (pointer: coarse), (prefers-reduced-motion: reduce)').matches) {
      update()
      return
    }
    const rect = event.currentTarget.getBoundingClientRect()
    const x = rect.left + rect.width / 2
    const y = rect.top + rect.height / 2
    const root = document.documentElement.style
    root.setProperty('--origin', x + 'px ' + y + 'px')
    root.setProperty('--radius', Math.ceil(Math.hypot(Math.max(x,innerWidth-x),Math.max(y,innerHeight-y))) + 'px')
    document.startViewTransition(update)
  }

  return <button type="button" className="appearance" aria-label={label} onClick={toggle}>
    <svg aria-hidden width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
      <circle cx="12" cy="12" r="4"/>
      <path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5"/>
    </svg>
    <svg aria-hidden width="16" height="16" viewBox="0 0 24 24" fill="currentColor">
      <path d="M20.9 13.6A9.2 9.2 0 0 1 10.4 3.1 9.2 9.2 0 1 0 20.9 13.6Z"/>
    </svg>
  </button>
}

// Separate vector artwork keeps the light landscape sharp on high-density displays.
export const Daybreak = React.memo(function Daybreak() {
  return <svg className="terrain daybreak" aria-hidden viewBox="0 0 670 200">
    <defs>
      <linearGradient id="dawn" x2="0" y2="1">
        <stop stopColor="#f56633"/><stop offset="1" stopColor="#ffd283"/>
      </linearGradient>
      <pattern id="hatch" width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(31)">
        <path stroke="#fffcf2" strokeOpacity=".48" strokeWidth="1.5" d="M0 0V5"/>
      </pattern>
      <path id="foothill" d="M0 174 Q134 107 232 137T397 143 Q476 90 541 103T675 128V205H0Z"/>
    </defs>
    <circle cx="418" cy="76" r="53" fill="url(#dawn)"/>
    <circle cx="418" cy="76" r="62" fill="none" stroke="#f49c5e" strokeDasharray="1 5"/>
    <path stroke="#fffaf0" strokeWidth="2" d="M354 88h129m-129 7h129m-129 8h129m-129 9h129"/>
    <path fill="#ccdbea" d="M10 135 148 100 197 111 285 65 347 93 380 88 412 104 532 57 667 118V200H0Z"/>
    <path fill="#97b7da" d="M0 154 193 85 239 110 311 57 346 84 357 82 447 140 607 78 670 120V200H0Z"/>
    <path fill="#f8f6ef" d="M262 93 311 57 346 84 326 77 314 81 309 69 297 87 294 80Z"/>
    <path fill="#507bb6" d="M15 139 130 121 238 142 315 109 349 117 399 101 451 126 548 87 670 136V200H0Z"/>
    <use href="#foothill" fill="#285498"/><use href="#foothill" fill="url(#hatch)"/>
    <path fill="#193969" d="M0 168 Q110 130 239 148T418 163 Q549 116 680 126V201H0Z"/>
    <path stroke="#173966" strokeWidth="1.7" fill="none" strokeLinecap="round" d="M218 46q7-1 10 5 2-7 10-9m13-12q4 0 7 4 2-5 7-6m-4 31q5 0 8 4 1-5 7-6"/>
  </svg>
})
