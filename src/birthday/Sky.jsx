import React, { useEffect, useMemo, useRef, useState } from 'react'
import C from './birthdayContent.js'
import { readDiary, sfx, useHold } from './lib.js'

const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches
const dateOf = i => new Date(Date.UTC(2026, 0, 1 + i)).toISOString().slice(0, 10)
const pretty = d => new Intl.DateTimeFormat('id-ID', { dateStyle: 'long', timeZone: 'UTC' }).format(new Date(d))
// Posisi bintang di langit (baris 15 kolom) dan bentuk hati, skala 0..1
// Titik rata di dalam bentuk hati gemuk seperti emoji (x: -1..1, y ke bawah)
const curve = [[[0, 0.92], [-0.45, 0.66], [-1.04, 0.22], [-1, -0.34]], [[-1, -0.34], [-0.96, -0.98], [-0.24, -1.06], [0, -0.56]]]
const half = curve.flatMap(([p, q, r, t]) => Array.from({ length: 30 }, (_, i) => {
  const u = i / 29, v = 1 - u
  return [0, 1].map(k => v * v * v * p[k] + 3 * v * v * u * q[k] + 3 * v * u * u * r[k] + u * u * u * t[k])
}))
const inHeart = (x, y) => half.reduce((hit, [ax, ay], i) => {
  const [bx, by] = half[(i + 1) % half.length]
  return (ay > y) !== (by > y) && x < (bx - ax) * (y - ay) / (by - ay) + ax ? !hit : hit
}, false)
const heartPts = []
for (let n = 1; heartPts.length < 365; n++) {
  const x = ((n * 0.754877666) % 1) * 2 - 1, y = ((n * 0.569840291) % 1) * 2 - 1
  if (inHeart(-Math.abs(x), y)) heartPts.push([x, y])
}
const stars = heartPts.map(([hx, hy], i) => ({ x: (i % 15 + 0.5) / 15 + Math.sin(i * 12.9) * 0.018, y: (Math.floor(i / 15) + 0.5) / 25 + Math.cos(i * 7.7) * 0.012, hx, hy }))

// Kalimat bintang jatuh. Ganti dengan kalimatmu sendiri.
const wishes = ['Aku bersyukur dunia menghadirkanmu, dan lebih bersyukur lagi karena aku diberi kesempatan untuk mengenalmu.', 'Semoga di usia barumu, dunia selalu punya cara untuk membahagiakanmu, bahkan lewat hal-hal kecil yang mungkin tidak pernah kamu minta.', 'Dan jika suatu hari dunia terasa terlalu berat, ingatlah bahwa kamu tidak harus menghadapinya sendirian. Aku ingin tetap menjadi tempatmu pulang.']
// Titik-titik yang membentuk tulisan TIFA
const segs = [[0,0,2,0],[1,0,1,4],[3,0,3,4],[4.5,0,4.5,4],[4.5,0,6,0],[4.5,2,5.7,2],[7,4,8,0],[8,0,9,4],[7.5,2.6,8.5,2.6]]
const lens = segs.map(([a, b, c, d]) => Math.hypot(c - a, d - b)), total = lens.reduce((a, b) => a + b)
const namePts = stars.map((_, i) => {
  let at = (i + 0.5) / 365 * total, k = 0
  while (at > lens[k]) at -= lens[k++]
  const [a, b, c, d] = segs[k], f = at / lens[k]
  return [0.06 + (a + (c - a) * f) / 9 * 0.88, 0.34 + (b + (d - b) * f) / 4 * 0.24]
})
const ease = v => { const x = Math.max(0, Math.min(1, v)); return x * x * (3 - 2 * x) }

function Shooting() {
  const el = useRef(), count = useRef(0), [text, setText] = useState('')
  useEffect(() => {
    const fly = () => el.current?.animate?.([{ transform: 'translate(0,0)', opacity: 0 }, { opacity: 1, offset: 0.15 }, { opacity: 1, offset: 0.85 }, { transform: 'translate(-85vw,30vh)', opacity: 0 }], { duration: 3800 })
    const first = setTimeout(fly, 1500), id = setInterval(fly, 7000)
    return () => { clearTimeout(first); clearInterval(id) }
  }, [])
  return <>
    <button ref={el} className="touch" aria-label="Bintang jatuh" style={{ position: 'absolute', right: 0, top: '8%', width: 64, height: 64, padding: 0, border: 0, background: 'none', opacity: 0, zIndex: 2, fontSize: 26, textShadow: '0 0 12px #fff, 14px -7px 10px #7DE8FF' }}
      onPointerDown={() => { sfx('magic'); setText(wishes[count.current++ % wishes.length]) }}>✦</button>
    <p className="hint">{text || 'Ada bintang jatuh. Coba tangkap.'}</p>
  </>
}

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
      if (s.phase !== 2) s.since = 0; else if (!s.since) s.since = performance.now()
      const t = s.since ? (performance.now() - s.since) / 1000 : 0
      const toName = reduced() ? +(s.phase === 2) : ease(t / 2.5), toHeart = reduced() ? +(t > 3.5) : ease((t - 5) / 2.5)
      stars.forEach((st, i) => {
        const note = notes.get(dateOf(i)), [nx, ny] = namePts[i]
        const mx = st.x + (nx - st.x) * toName, my = st.y + (ny - st.y) * toName
        const R = Math.min(w * 0.44, h * 0.46), hx = 0.5 + st.hx * R / w, hy = 0.5 + st.hy * R / h
        const x = (mx + (hx - mx) * toHeart) * w, y = (my + (hy - my) * toHeart) * h
        g.globalAlpha = i < s.lit ? (note === undefined ? 0.45 : 1) : 0.1
        g.fillStyle = note === undefined ? '#7DE8FF' : '#FFC977'
        g.beginPath(); g.arc(x, y, note === undefined ? 1.6 + toHeart * 0.6 : s.sel === note ? 6 : 3.8, 0, 7); g.fill()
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
      {sel === null && <Shooting />}
      {sel !== null ? <article className="note appear"><b>{pretty(diary[sel].date)}</b><p className="serif">{diary[sel].content}</p>
        <div><button className="ghost" disabled={!sel} onClick={() => setSel(sel - 1)}>‹ Sebelumnya</button>
          <button className="ghost" onClick={() => setSel(null)}>Tutup</button>
          <button className="ghost" disabled={sel === diary.length - 1} onClick={() => setSel(sel + 1)}>Berikutnya ›</button></div></article>
        : diary.length > 0 && <button className="ghost" onClick={() => setSel(0)}>Baca catatan pertama (atau sentuh bintang jingga)</button>}
      <button className="touch" style={{ '--p': q }} {...heart}>Tahan untuk mengumpulkan bintang {q > 0 && `${Math.round(q * 100)}%`}</button>
    </>}
    {phase === 2 && <div className="climax late" style={{ animationDelay: '7s' }}>
      <p className="serif">{diary.length ? `Ada ${diary.length} hari yang sempat aku tulis. ` : ''}Yang tidak tertulis bukan berarti kosong.</p>
      <p className="serif">{C.peak}</p>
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
