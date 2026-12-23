import React, { useEffect, useRef, useState } from 'react'
import C from './birthdayContent.js'
import { loadProgress, saveProgress, startAudio, stopAudio, pauseAudio, setLevel, sfx, useHold } from './lib.js'
import Gallery from './Gallery.jsx'
import { Relight, Candle } from './Finale.jsx'
import { Sky, Ending } from './Sky.jsx'
import './birthday.css'

function Night({ next }) {
  const [dot, setDot] = useState(null)
  const move = e => { const r = e.currentTarget.getBoundingClientRect(); setDot({ x: e.clientX - r.left, y: e.clientY - r.top }) }
  return <div className="stage touch" onPointerDown={e => { move(e); sfx('tap') }} onPointerMove={e => e.buttons && move(e)}>
    <p className="serif">Ada sesuatu yang cuma bisa dibuka olehmu.</p>
    {dot ? <button className="env small appear" aria-label="Buka amplop" onClick={next} /> : <p className="hint">Sentuh layar</p>}
    {dot && <p className="hint">Ikuti cahayanya ke amplop</p>}
    {dot && <i className="dot" style={{ left: dot.x, top: dot.y }} />}
  </div>
}

function Envelope({ next }) {
  const [warm, setWarm] = useState(false), [open, setOpen] = useState(false), y = useRef(null), timer = useRef()
  const [p, hold] = useHold(1200, () => setWarm(true))
  const go = () => { if (open) return; setOpen(true); sfx('open'); timer.current = setTimeout(next, 2400) }
  useEffect(() => () => clearTimeout(timer.current), [])
  return <div className="stage">
    <div className={'env' + (open ? ' open' : '')}>
      <div className="paper serif">Untuk Tifa.</div><div className="flap" />
      {!open && <button className="seal touch" aria-label="Segel" style={{ '--p': warm ? 1 : p }} {...hold}
        onPointerDown={e => { y.current = e.clientY; e.currentTarget.setPointerCapture(e.pointerId); if (!warm) hold.onPointerDown() }}
        onPointerUp={e => { hold.onPointerUp(); if (warm && y.current - e.clientY > 50) go() }}>✦</button>}
    </div>
    <p className="hint">{open ? '' : warm ? 'Segelnya hangat. Geser ke atas.' : 'Tahan segelnya'}</p>
  </div>
}

function DimLetter({ next }) {
  const text = `${C.opener}\n\nSisanya tersimpan di foto-foto ini. Bantu aku menyalakannya lagi.`
  const [n, setN] = useState(0), [lit, setLit] = useState([]), [fly, setFly] = useState(false), timer = useRef()
  useEffect(() => { if (n >= text.length) return; const id = setTimeout(() => { setN(n + 1); if (n % 2 === 0 && text[n]?.trim()) sfx('type') }, 45); return () => clearTimeout(id) }, [n])
  useEffect(() => () => clearTimeout(timer.current), [])
  const rub = e => { const i = document.elementFromPoint(e.clientX, e.clientY)?.dataset.dim; if (i && !lit.includes(i)) { setLit([...lit, i]); sfx('tap') } }
  return <div className="stage" onClick={() => setN(text.length)}>
    <div ref={el => { if (el && n < text.length) el.scrollTop = el.scrollHeight }} className="letter serif">{text.slice(0, n)}
      {n >= text.length && <div className="touch" onPointerMove={rub} onPointerDown={e => { e.currentTarget.releasePointerCapture?.(e.pointerId); rub(e) }}>
        {[0, 1, 2].map(i => <span key={i} data-dim={i} className={'dim' + (lit.includes(String(i)) ? ' lit' : '')}>· · · — · · — · · ·</span>)}
      </div>}
    </div>
    {fly && Array.from({ length: 8 }, (_, i) => <i key={i} className="spark" style={{ '--a': `${i * 45}deg` }} />)}
    <p className="hint">{n < text.length ? 'Ketuk untuk mempercepat' : 'Usap bagian yang redup'}</p>
    {n >= text.length && <button disabled={fly} onClick={() => { setFly(true); sfx('whoosh'); timer.current = setTimeout(next, 1300) }}>Lepaskan delapan cahaya</button>}
  </div>
}

const chapters = [Night, Envelope, DimLetter, Gallery, Relight, Candle, Sky, Ending]
const names = ['Malam', 'Amplop', 'Surat redup', 'Delapan cahaya', 'Surat menyala', 'Lilin', 'Langit', 'Penutup']

export default function BirthdayExperience({ onClose }) {
  const [s, setS] = useState(loadProgress), [menu, setMenu] = useState(false)
  const set = patch => setS(old => ({ ...old, ...patch }))
  const go = ch => { sfx('whoosh'); setMenu(false); set({ ch, done: s.done || ch === 7 }) }
  useEffect(() => saveProgress(s), [s])
  useEffect(() => { setLevel(s.mute ? 0 : s.vol) }, [s.vol, s.mute])
  useEffect(() => {
    const vis = () => pauseAudio(document.hidden), prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'; document.addEventListener('visibilitychange', vis)
    return () => { document.body.style.overflow = prev; document.removeEventListener('visibilitychange', vis); stopAudio() }
  }, [])
  const Chapter = chapters[s.ch] || Night
  return <div className="bday" role="dialog" aria-label="Birthday Experience" onPointerDownCapture={() => { startAudio(); setLevel(s.mute ? 0 : s.vol) }}>
    <div className="stars" />
    <header>
      <button className="ghost" onClick={onClose}>✕</button>
      {s.done && <button className="ghost" onClick={() => setMenu(!menu)}>Bab</button>}
      <span />
      <button className="ghost" aria-label="Bisukan" onClick={() => set({ mute: !s.mute })}>{s.mute ? '🔇' : '🔊'}</button>
      <input type="range" aria-label="Volume" min="0" max="1" step="0.1" value={s.vol} onChange={e => set({ vol: +e.target.value })} />
    </header>
    {menu ? <div className="stage">{names.map((n, i) => <button key={n} onClick={() => go(i)}>{i + 1}. {n}</button>)}
      <button className="ghost" onClick={() => { set({ opened: [] }); go(0) }}>Ulang dari awal</button></div>
      : <Chapter key={s.ch} next={() => go(s.ch + 1)} state={s} set={set} restart={() => { set({ opened: [] }); go(0) }} chapters={() => setMenu(true)} />}
  </div>
}
