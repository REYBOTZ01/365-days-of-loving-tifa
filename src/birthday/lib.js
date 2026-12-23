import { useEffect, useRef, useState } from 'react'
export const UNLOCK = Date.parse('2026-12-24T00:00:00+07:00')
export const isOpen = () => Date.now() >= UNLOCK || import.meta.env.VITE_BIRTHDAY_PREVIEW === '1'

const read = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d } catch { return d } }
const write = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)) } catch {} }
const KEY = 'tifa-birthday-2026-progress'
export const loadProgress = () => ({ ch: 0, opened: [], done: false, vol: 0.6, mute: false, ...read(KEY, {}) })
export const saveProgress = p => write(KEY, p)

// Hanya membaca cache catatan. Tidak pernah menulis.
export function readDiary() {
  const raw = read('tifa-love-entries-v1', {}) || {}
  return Object.entries(raw).filter(([d, e]) => {
    const t = new Date(d + 'T00:00:00Z')
    return /^2026-\d\d-\d\d$/.test(d) && !isNaN(t) && t.toISOString().startsWith(d) && typeof e?.content === 'string' && e.content.trim()
  }).map(([date, e]) => ({ date, content: e.content })).sort((a, b) => a.date.localeCompare(b.date))
}

let ctx, out, music, amb = [], last = {}, level = 0.6
export function startAudio() {
  const AC = window.AudioContext || window.webkitAudioContext
  if (!AC) return
  if (ctx) return void ctx.resume()
  ctx = new AC(); out = ctx.createGain(); out.gain.value = level * 3.5; const comp = ctx.createDynamicsCompressor(); out.connect(comp).connect(ctx.destination); document.addEventListener("pointerup", () => ctx?.resume())
  const fallback = () => {
    if (!ctx || amb.length) return
    amb = [110, 164.8, 220.3].map(f => { const o = ctx.createOscillator(), g = ctx.createGain(); o.frequency.value = f; g.gain.value = 0.025; o.connect(g).connect(out); o.start(); return o })
  }
  music = new Audio('/birthday/music.mp3'); music.loop = true; music.volume = level * 0.07
  music.play().catch(fallback)
}
export function setLevel(v) { level = v; if (out) out.gain.value = v * 3.5; if (music) music.volume = v * 0.07 }
export function pauseAudio(p) { if (!ctx) return; p ? ctx.suspend() : ctx.resume(); if (music) p ? music.pause() : music.play().catch(() => {}) }
export function stopAudio() { music?.pause(); amb.forEach(o => o.stop()); ctx?.close(); ctx = out = music = null; amb = []; last = {} }

function tone(f, dur, delay = 0, gain = 0.15, to = f, type = 'sine') {
  const t = ctx.currentTime + delay, o = ctx.createOscillator(), g = ctx.createGain()
  o.type = type; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(to, t + dur)
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(gain, t + 0.015); g.gain.exponentialRampToValueAtTime(0.0001, t + dur)
  o.connect(g).connect(out); o.start(t); o.stop(t + dur)
}
function noise(dur, from, to, gain = 0.25, q = 1, delay = 0) {
  const t = ctx.currentTime + delay, b = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * dur), ctx.sampleRate), d = b.getChannelData(0)
  for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.sin(Math.PI * i / d.length)
  const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain()
  s.buffer = b; f.type = 'bandpass'; f.Q.value = q; g.gain.value = gain
  f.frequency.setValueAtTime(from, t); f.frequency.exponentialRampToValueAtTime(to, t + dur)
  s.connect(f).connect(g).connect(out); s.start(t)
}
// jeda minimum (ms) supaya suara gerakan tidak menumpuk
const gap = { wipe: 110, curtain: 100, shine: 120, draw: 90, veil: 110, breeze: 160, charge: 90, type: 85, crackle: 120 }
export function sfx(name, n = 0) {
  if (!ctx || Date.now() - (last[name] || 0) < (gap[name] || 90)) return
  last[name] = Date.now()
  const r = () => Math.random()
  const chord = (a, step, dur) => a.forEach((f, i) => tone(f, dur, i * step, 0.14))
  if (name === 'tap') { tone(880, 0.09, 0, 0.2, 520) }
  if (name === 'open') { noise(0.25, 3500, 1800, 0.5, 0.8); noise(0.35, 2500, 4500, 0.4, 0.8, 0.18); noise(1.1, 300, 2600, 0.3, 1, 0.3); chord([392, 587, 784, 1175], 0.14, 1) }
  if (name === 'whoosh') noise(0.6, 250, 1600, 0.4)
  if (name === 'swipe') { noise(0.25, 2200, 600, 0.4); tone(700, 0.12, 0.05, 0.08, 1000) }
  // usap kaca: decit halus
  if (name === 'wipe') { const f = 1700 + r() * 900; noise(0.14, f, f * 1.35, 0.55, 9); tone(f / 2, 0.08, 0, 0.03, f / 1.7) }
  // tirai: gesekan kain + denting cincin
  if (name === 'curtain') { noise(0.18, 600 + r() * 300, 350, 0.6, 0.7); tone(2400 + r() * 800, 0.05, 0.03, 0.06, 2000, 'triangle') }
  if (name === 'veil') noise(0.2, 900 + r() * 400, 300, 0.55, 0.6)
  if (name === 'shine') { tone(1400 + r() * 1200, 0.25, 0, 0.07); tone(2800 + r() * 900, 0.2, 0.05, 0.04) }
  if (name === 'draw') tone(300 + n * 700, 0.16, 0, 0.12, 340 + n * 760, 'triangle')
  if (name === 'charge') tone(180 + n * 520, 0.14, 0, 0.08 + n * 0.1, 200 + n * 560, 'triangle')
  if (name === 'knock') { tone(170, 0.14, 0, 0.6, 70); noise(0.06, 900, 400, 0.5, 1.5) }
  if (name === 'ping') { tone(880 * 2 ** (n / 4), 0.5, 0, 0.18); tone(1760 * 2 ** (n / 4), 0.35, 0.02, 0.06) }
  if (name === 'type') tone(1800 + r() * 500, 0.03, 0, 0.035, 1200, 'triangle')
  if (name === 'crackle') noise(0.03, 2500 + r() * 2500, 1500, 0.1 + r() * 0.15, 2)
  // hembusan napas saat jari mengusap
  if (name === 'breeze') noise(0.35, 500 + n * 500, 280, 0.25 + n * 0.45, 0.8)
  // tiupan angin: hembusan rendah, desir, dan siulan tipis
  if (name === 'wind') { noise(2, 700, 160, 1.1, 0.6); noise(1.3, 2000, 500, 0.45, 1.2, 0.08); noise(1.5, 900, 420, 0.5, 8, 0.2); noise(1.2, 300, 120, 0.7, 0.8, 0.5) }
  if (name === 'out') { noise(0.7, 5000, 2500, 0.18, 1.5); chord([1568, 2093, 2637, 3136], 0.09, 0.5) }
  if (name === 'magic') chord([523, 659, 988, 1319, 1568], 0.08, 0.7)
  if (name === 'line') { tone(330 * 2 ** (n / 8), 1.1, 0, 0.18); tone(660 * 2 ** (n / 8), 0.8, 0.04, 0.07) }
  if (name === 'climax') { noise(2.5, 200, 3000, 0.15); chord([262, 330, 392, 523, 659, 784], 0.3, 2.8) }
}

export function useHold(ms, onDone, keep = false) {
  const [p, setP] = useState(0), v = useRef(0), raf = useRef(0), cb = useRef(onDone)
  cb.current = onDone
  const stop = () => { cancelAnimationFrame(raf.current); if (!keep && v.current < 1) { v.current = 0; setP(0) } }
  const start = () => {
    cancelAnimationFrame(raf.current); let t = performance.now()
    const step = now => {
      v.current = Math.min(1, v.current + (now - t) / ms); t = now; setP(v.current); if (v.current < 1) sfx('charge', v.current)
      if (v.current < 1) raf.current = requestAnimationFrame(step); else cb.current()
    }
    raf.current = requestAnimationFrame(step)
  }
  useEffect(() => () => cancelAnimationFrame(raf.current), [])
  return [p, { onPointerDown: start, onPointerUp: stop, onPointerLeave: stop, onPointerCancel: stop, onContextMenu: e => e.preventDefault() }, start, stop]
}
