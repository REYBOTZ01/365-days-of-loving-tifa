import React, { useRef, useState } from 'react'
import C from './birthdayContent.js'
import { sfx, useHold } from './lib.js'

const hints = ['Usap embunnya', 'Tahan sampai jernih', 'Geser senter ke sekeliling foto', 'Ketuk tiga titik bintang', 'Geser tirai ke samping', 'Gambar lingkaran di foto', 'Ketuk lima kali, seperti mengetuk pintu', 'Tarik selubung ke bawah']

function Memory({ i, opened, onOpen }) {
  const [p, setP] = useState(opened ? 1 : 0), [pos, setPos] = useState({ x: 50, y: 50 }), [hit, setHit] = useState([]), [missing, setMissing] = useState(false), [back, setBack] = useState(false), [ratio, setRatio] = useState(1)
  const from = useRef(null), value = useRef(p)
  const add = v => { if (value.current >= 1) return; value.current = Math.min(1, v); setP(value.current); if (value.current === 1) { sfx('magic'); onOpen() } }
  const [held, hold] = useHold(2000, () => add(1))
  const open = p >= 1
  const point = e => { const r = e.currentTarget.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top, w: r.width, h: r.height } }
  const move = e => {
    if (!from.current || open) return
    const a = from.current, b = point(e), dist = Math.hypot(b.x - a.x, b.y - a.y)
    setPos({ x: b.x / b.w * 100, y: b.y / b.h * 100 })
    if (i === 0) add(value.current + dist / (b.w * 5))
    if (i === 2) add(value.current + dist / (b.w * 4))
    if (i === 4) add(Math.abs(b.x - a.start.x) / (b.w * 0.6))
    if (i === 7) add((b.y - a.start.y) / (b.h * 0.6))
    if (i === 5) {
      let d = Math.atan2(b.y - b.h / 2, b.x - b.w / 2) - Math.atan2(a.y - b.h / 2, a.x - b.w / 2)
      d = Math.atan2(Math.sin(d), Math.cos(d))
      add(value.current + Math.abs(d) / (Math.PI * 1.9))
    }
    if (dist > 3 && value.current < 1) sfx(['wipe', '', 'shine', '', 'curtain', 'draw', '', 'veil'][i], value.current)
    from.current = { ...b, start: a.start }
  }
  const down = e => { const b = point(e); from.current = { ...b, start: b }; e.currentTarget.setPointerCapture(e.pointerId); if (i === 1 && !open) hold.onPointerDown(); if (i === 6 && !open) { sfx('knock'); add(value.current + 0.2) } }
  const up = () => { from.current = null; hold.onPointerUp() }
  const q = i === 1 ? Math.max(held, p) : p
  const veil = { opacity: 1 - q * 0.9 }
  if (i === 2) veil.background = `radial-gradient(circle at ${pos.x}% ${pos.y}%, transparent 18%, #07102Bf5 32%)`
  if (i === 4) veil.transform = `translateX(${p * 100}%)`
  if (i === 7) veil.transform = `translateY(${p * 100}%)`
  return <>
    <div style={{ '--r': ratio }} className="frame touch" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onContextMenu={e => e.preventDefault()}>
      {missing ? <p className="serif">Foto {i + 1}<br /><small>[taruh public/birthday/0{i + 1}.jpg]</small></p>
        : i === 2 ? <div className={'card' + (back ? ' flip' : '')}>
          <img src={`/birthday/0${i + 1}.jpg`} alt={C.photos[i].title} draggable="false" onLoad={e => setRatio(e.target.naturalWidth / e.target.naturalHeight)} onError={() => setMissing(true)} />
          <p className="back serif">{C.photoSecret}</p>
        </div>
        : <img src={`/birthday/0${i + 1}.jpg`} alt={C.photos[i].title} draggable="false" onLoad={e => setRatio(e.target.naturalWidth / e.target.naturalHeight)} onError={() => setMissing(true)} />}
      {!open && <div className={'veil v' + i} style={veil} />}
      {!open && i === 3 && [[22, 28], [74, 40], [42, 76]].map(([x, y], n) => !hit.includes(n) &&
        <button key={n} className="pin" aria-label="Titik bintang" style={{ left: x + '%', top: y + '%' }} onPointerDown={e => { e.stopPropagation(); sfx('ping', hit.length); setHit([...hit, n]); add((hit.length + 1) / 3 + 0.001) }}>✦</button>)}
    </div>
    <h2 className="serif">{open ? C.photos[i].title : hints[i]}</h2>
    <p className="story">{open ? C.photos[i].story : <progress value={q} max="1" />}</p>
    {open && i === 2 && <button className="ghost" onClick={() => { sfx('magic'); setBack(!back) }}>Balik foto</button>}
  </>
}

export default function Gallery({ next, state, set }) {
  const [i, setI] = useState(0), x = useRef(null)
  const to = n => { if (n >= 0 && n < 8 && n !== i) { sfx('swipe'); setI(n) } }
  const opened = state.opened
  return <div className="stage">
    <div key={i} className="slide appear"><Memory i={i} opened={opened.includes(i)} onOpen={() => set({ opened: [...new Set([...opened, i])] })} /></div>
    <nav className="swipe" onPointerDown={e => { x.current = e.clientX }} onPointerUp={e => { const d = e.clientX - x.current; if (Math.abs(d) > 40) to(i + (d < 0 ? 1 : -1)) }}>
      <button className="ghost" onClick={() => to(i - 1)}>‹</button>
      {hints.map((_, n) => <button key={n} aria-label={`Foto ${n + 1}`} className={'light' + (opened.includes(n) ? ' on' : '') + (n === i ? ' now' : '')} onClick={() => to(n)} />)}
      <button className="ghost" onClick={() => to(i + 1)}>›</button>
    </nav>
    <p className="hint">{opened.length}/8 cahaya kembali · geser baris ini untuk pindah foto</p>
    {opened.length === 8 && <button onClick={next}>Bawa cahayanya ke surat</button>}
  </div>
}
