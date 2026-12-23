import React, { useEffect, useMemo, useRef, useState } from 'react'
import C from './birthdayContent.js'
import { readDiary, sfx, useHold } from './lib.js'

const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches
const dateOf = i => new Date(Date.UTC(2026, 0, 1 + i)).toISOString().slice(0, 10)
const pretty = d => new Intl.DateTimeFormat('id-ID', { dateStyle: 'long', timeZone: 'UTC' }).format(new Date(d))
// Posisi bintang di langit (baris 15 kolom) dan bentuk hati, skala 0..1
// Titik rata di dalam bentuk hati
const heartPts = []
for (let n = 1; heartPts.length < 365; n++) {
  const x = ((n * 0.754877666) % 1) * 2.4 - 1.2, y = ((n * 0.569840291) % 1) * 2.4 - 1.1
  if ((x * x + y * y - 1) ** 3 - x * x * y ** 3 <= 0) heartPts.push([0.5 + x * 0.4, 0.5 - y * 0.35])
}
const stars = heartPts.map(([hx, hy], i) => ({ x: (i % 15 + 0.5) / 15 + Math.sin(i * 12.9) * 0.018, y: (Math.floor(i / 15) + 0.5) / 25 + Math.cos(i * 7.7) * 0.012, hx, hy }))

export function Sky({ next }) {
  const diary = useMemo(readDiary, []), notes = useMemo(() => new Map(diary.map((e, n) => [e.date, n])), [diary])
  const [phase, setPhase] = useState(0), [sel, setSel] = useState(null), canvas = useRef(), draw = useRef({ lit: 0, mix: 0 }), down = useRef(null)
  const [p, , start, stop] = useHold(7000, () => { setPhase(1); sfx('magic') }, true)
  const [q, heart] = useHold(1800, () => { setPhase(2); setSel(null); sfx('climax') })
  draw.current.lit = phase ? 365 : Math.floor(p * 365)
  draw.current.phase = phase
  draw.current.sel = sel
  useEffect(() => {
    const c = canvas.current, g = c.getContext('2d'); let raf
    const frame = () => {
      const s = draw.current, dpr = Math.min(2, devicePixelRatio || 1), w = c.clientWidth, h = c.clientHeight
      if (c.width !== Math.round(w * dpr) || c.height !== Math.round(h * dpr)) { c.width = Math.round(w * dpr); c.height = Math.round(h * dpr) }
      g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, w, h)
      s.mix = s.phase === 2 ? (reduced() ? 1 : Math.min(1, s.mix + 0.008)) : 0
      stars.forEach((st, i) => {
        const note = notes.get(dateOf(i)), m = s.mix
        const x = (st.x + (st.hx - st.x) * m) * w, y = (st.y + (st.hy - st.y) * m) * h
        g.globalAlpha = i < s.lit ? (note === undefined ? 0.45 : 1) : 0.1
        g.fillStyle = note === undefined ? '#7DE8FF' : '#FFC977'
        g.beginPath(); g.arc(x, y, note === undefined ? 1.6 : s.sel === note ? 6 : 3.8, 0, 7); g.fill()
      })
      raf = requestAnimationFrame(frame)
    }
    frame()
    return () => cancelAnimationFrame(raf)
  }, [notes])
  const tap = e => {
    const r = canvas.current.getBoundingClientRect()
    let best = null, near = 28
    diary.forEach((d, n) => {
      const st = stars[Math.round((Date.parse(d.date) - Date.UTC(2026, 0, 1)) / 864e5)]
      const dist = Math.hypot(e.clientX - r.left - st.x * r.width, e.clientY - r.top - st.y * r.height)
      if (dist < near) { near = dist; best = n }
    })
    if (best !== null) { setSel(best); sfx('tap') }
  }
  return <div className="stage sky">
    <canvas ref={canvas} className={'touch' + (phase === 2 ? ' far' : '')}
      onPointerDown={e => { down.current = e.timeStamp; if (phase === 0) start() }}
      onPointerUp={e => { stop(); if (phase === 1 && e.timeStamp - down.current < 500) tap(e) }} onPointerCancel={stop} onContextMenu={e => e.preventDefault()} />
    {phase === 0 && <p className="hint">Tahan layar untuk menyalakan bintang ({Math.floor(p * 365)}/365)</p>}
    {phase === 1 && <>
      {sel !== null ? <article className="note appear"><b>{pretty(diary[sel].date)}</b><p className="serif">{diary[sel].content}</p>
        <div><button className="ghost" disabled={!sel} onClick={() => setSel(sel - 1)}>‹ Sebelumnya</button>
          <button className="ghost" onClick={() => setSel(null)}>Tutup</button>
          <button className="ghost" disabled={sel === diary.length - 1} onClick={() => setSel(sel + 1)}>Berikutnya ›</button></div></article>
        : diary.length > 0 && <button className="ghost" onClick={() => setSel(0)}>Baca catatan pertama (atau sentuh bintang jingga)</button>}
      <button className="touch" style={{ '--p': q }} {...heart}>Tahan untuk mengumpulkan bintang {q > 0 && `${Math.round(q * 100)}%`}</button>
    </>}
    {phase === 2 && <div className="climax late">
      <p className="serif">{diary.length ? `Ada ${diary.length} hari yang sempat aku tulis. ` : ''}Yang tidak tertulis bukan berarti kosong.</p>
      <p className="serif">{C.peak}</p><h2 className="serif">Selamat ulang tahun, Tifa.</h2>
      <button onClick={next}>Simpan langitnya di amplop</button></div>}
  </div>
}

export function Ending({ restart, chapters }) {
  const [taps, setTaps] = useState(0)
  return <div className="stage">
    <div className="env folding"><div className="flap" /></div>
    <button className="laststar" aria-label="Bintang terakhir" onClick={() => { setTaps(taps + 1); sfx(taps === 2 ? 'magic' : 'tap') }}>✦</button>
    {taps >= 3 && <p className="serif appear">{C.starSecret}</p>}
    <p className="serif">{C.last}</p>
    <button onClick={restart}>Ulang dari awal</button>
    <button className="ghost" onClick={chapters}>Pilih bab</button>
  </div>
}
