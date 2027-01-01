import React, { useEffect, useRef, useState } from 'react'
import C from './birthdayContent.js'
import { sfx, useHold } from './lib.js'

export function Relight({ next }) {
  const [on, setOn] = useState([]), [drag, setDrag] = useState(null)
  const light = line => { if (on.includes(line)) return; sfx('line', on.length); setOn([...on, line]) }
  const auto = () => light([0, 1, 2, 3, 4, 5, 6, 7].find(n => !on.includes(n)))
  const end = e => { const l = document.elementFromPoint(e.clientX, e.clientY)?.closest('[data-line]'); if (drag && l) light(+l.dataset.line); setDrag(null) }
  return <div className="stage">
    <div className="letter serif">{C.lines.map((t, n) => <p key={n} data-line={n} className={'line' + (on.includes(n) ? ' lit' : '')} onClick={() => light(n)}>{t}</p>)}</div>
    <div className="orbs">{Array.from({ length: 8 - on.length }, (_, n) => <button key={n} className="orb touch" aria-label="Cahaya"
      onPointerDown={e => { e.currentTarget.setPointerCapture(e.pointerId); setDrag({ x: e.clientX, y: e.clientY }) }}
      onPointerMove={e => { if (drag) { setDrag({ x: e.clientX, y: e.clientY }); sfx('shine') } }} onPointerUp={end} onPointerCancel={() => setDrag(null)} onClick={e => e.detail === 0 && auto()} />)}</div>
    {drag && <i className="dot fixed" style={{ left: drag.x, top: drag.y }} />}
    {on.length < 8 ? <p className="hint">Seret cahaya ke baris surat, atau ketuk barisnya</p> : <button onClick={next}>Lanjut ke lilin</button>}
  </div>
}

export function Candle({ next }) {
  const [out, setOut] = useState(false), [sway, setSway] = useState(0), from = useRef(null), timer = useRef()
  const blow = () => { if (out) return; setOut(true); sfx('wind'); timer.current = setTimeout(() => sfx('out'), 700) }
  const [p, hold] = useHold(1800, blow)
  useEffect(() => () => clearTimeout(timer.current), [])
  useEffect(() => { if (out) return; const id = setInterval(() => sfx('crackle'), 260); return () => clearInterval(id) }, [out])
  const up = e => {
    hold.onPointerUp(); const a = from.current; from.current = null; setSway(0)
    if (!a) return
    const dy = a.y - e.clientY
    if (dy > 110 && dy / (performance.now() - a.t) > 0.45) blow()
  }
  return <div className={'stage touch' + (out ? ' night' : '')}
    onPointerDown={e => { if (out) return; from.current = { x: e.clientX, y: e.clientY, t: performance.now() }; e.currentTarget.setPointerCapture(e.pointerId); hold.onPointerDown() }}
    onPointerMove={e => { const a = from.current; if (!a) return; if (Math.hypot(e.clientX - a.x, e.clientY - a.y) > 20) hold.onPointerUp(); if (Math.hypot(e.clientX - a.x, e.clientY - a.y) > 8) sfx('breeze', Math.min(1, Math.abs(a.y - e.clientY) / 160)); setSway(Math.max(-30, Math.min(30, (e.clientX - a.x) / 3 + (a.y - e.clientY) / 8))) }}
    onPointerUp={up} onPointerCancel={up} onContextMenu={e => e.preventDefault()}>
    <div className="candle">{!out ? <i className="flame" style={{ '--sway': `${sway}deg`, '--p': p }} /> : <i className="smoke" />}</div>
    {out && <><i className="wind" /><p className="serif late">Harapanmu jangan diberi tahu siapa-siapa. Aku ikut mengaminkan.</p><button className="late" onClick={next}>Lihat langit</button></>}
    {!out && <p className="hint">Buat harapan, lalu usap ke atas dengan cepat.<br />Atau tahan layar.</p>}
  </div>
}
