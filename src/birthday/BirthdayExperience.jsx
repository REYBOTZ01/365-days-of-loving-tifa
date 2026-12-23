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

const hidden = ['Cahayaku tercecer,', 'di delapan kenangan itu.', 'Tangkap semuanya, ya.']
function DimLetter({ next }) {
  const text = `${C.opener}\n\nSisanya tersimpan di foto-foto ini. Bantu aku menyalakannya lagi.`
  const [n, setN] = useState(0), [rubbed, setRubbed] = useState([0, 0, 0]), [got, setGot] = useState([]), last = useRef(null), timer = useRef()
  const typed = n >= text.length, lit = rubbed.every(v => v >= 1)
  useEffect(() => { if (typed) return; const id = setTimeout(() => { setN(n + 1); if (n % 2 === 0 && text[n]?.trim()) sfx('type') }, 45); return () => clearTimeout(id) }, [n])
  useEffect(() => () => clearTimeout(timer.current), [])
  const rub = e => {
    const el = document.elementFromPoint(e.clientX, e.clientY), a = last.current
    last.current = { x: e.clientX, y: e.clientY }
    const i = el?.dataset.dim
    if (!a || i === undefined || rubbed[i] >= 1) return
    const v = rubbed[i] + Math.hypot(e.clientX - a.x, e.clientY - a.y) / (el.clientWidth * 1.8)
    setRubbed(rubbed.map((old, k) => k === +i ? v : old)); sfx(v >= 1 ? 'magic' : 'wipe')
  }
  const catchLight = k => {
    if (got.includes(k)) return
    sfx('ping', got.length); setGot([...got, k])
    if (got.length === 7) timer.current = setTimeout(next, 1400)
  }
  if (lit && got.length >= 0 && typed) return <div className="stage">
    <p className="serif">{hidden.join(' ')}</p>
    <div className="catch">{[[18, 14], [68, 8], [44, 30], [84, 40], [14, 52], [60, 58], [30, 80], [78, 84]].map(([x, y], k) => !got.includes(k) &&
      <button key={k} className="orb fly touch" aria-label="Tangkap cahaya" style={{ left: x + '%', top: y + '%', animationDelay: `-${k * 0.7}s` }} onPointerDown={() => catchLight(k)} />)}</div>
    <p className="hint">{got.length}/8 cahaya tertangkap</p>
  </div>
  return <div className="stage" onClick={() => setN(text.length)}>
    <div ref={el => { if (el && !typed) el.scrollTop = el.scrollHeight }} className="letter serif">{text.slice(0, n)}</div>
    {typed && <div className="touch rub" onPointerDown={e => { e.currentTarget.releasePointerCapture?.(e.pointerId); last.current = null; rub(e) }} onPointerMove={rub} onPointerUp={() => { last.current = null }}>
      {hidden.map((t, i) => <span key={i} data-dim={i} className={'serif dim' + (rubbed[i] >= 1 ? ' lit' : '')} style={{ opacity: 0.12 + Math.min(1, rubbed[i]) * 0.88 }}>{t}</span>)}
    </div>}
    <p className="hint">{typed ? 'Usap tiap baris redup sampai menyala' : 'Ketuk untuk mempercepat'}</p>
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
