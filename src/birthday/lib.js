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
  ctx = new AC(); out = ctx.createGain(); out.gain.value = level; out.connect(ctx.destination)
  const fallback = () => {
    if (!ctx || amb.length) return
    amb = [110, 164.8, 220.3].map(f => { const o = ctx.createOscillator(), g = ctx.createGain(); o.frequency.value = f; g.gain.value = 0.025; o.connect(g).connect(out); o.start(); return o })
  }
  music = new Audio('/birthday/music.mp3'); music.loop = true; music.volume = level * 0.5
  music.play().catch(fallback)
}
export function setLevel(v) { level = v; if (out) out.gain.value = v; if (music) music.volume = v * 0.5 }
export function pauseAudio(p) { if (!ctx) return; p ? ctx.suspend() : ctx.resume(); if (music) p ? music.pause() : music.play().catch(() => {}) }
export function stopAudio() { music?.pause(); amb.forEach(o => o.stop()); ctx?.close(); ctx = out = music = null; amb = []; last = {} }

function tone(f, dur, delay = 0, gain = 0.15, to = f) {
  const t = ctx.currentTime + delay, o = ctx.createOscillator(), g = ctx.createGain()
  o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(to, t + dur)
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(gain, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + dur)
  o.connect(g).connect(out); o.start(t); o.stop(t + dur)
}
function noise(dur, from, to, gain = 0.25) {
  const b = ctx.createBuffer(1, ctx.sampleRate * dur, ctx.sampleRate), d = b.getChannelData(0)
  for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.sin(Math.PI * i / d.length)
  const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain()
  s.buffer = b; f.type = 'bandpass'; g.gain.value = gain
  f.frequency.setValueAtTime(from, ctx.currentTime); f.frequency.exponentialRampToValueAtTime(to, ctx.currentTime + dur)
  s.connect(f).connect(g).connect(out); s.start()
}
export function sfx(name, n = 0) {
  if (!ctx || Date.now() - (last[name] || 0) < 90) return
  last[name] = Date.now()
  const chord = (a, gap, dur) => a.forEach((f, i) => tone(f, dur, i * gap, 0.1))
  if (name === 'tap') tone(660, 0.12)
  if (name === 'open') { noise(0.9, 300, 2400); chord([392, 587, 784], 0.15, 0.8) }
  if (name === 'whoosh') noise(0.5, 200, 1200, 0.15)
  if (name === 'swipe') noise(0.22, 1400, 500, 0.15)
  if (name === 'wind') noise(1.1, 900, 180, 0.5)
  if (name === 'out') chord([1568, 2093, 2637], 0.09, 0.4)
  if (name === 'magic') chord([523, 659, 988, 1319], 0.08, 0.6)
  if (name === 'line') tone(330 * 2 ** (n / 8), 0.9)
  if (name === 'climax') chord([262, 330, 392, 523, 659], 0.3, 2.5)
}

export function useHold(ms, onDone, keep = false) {
  const [p, setP] = useState(0), v = useRef(0), raf = useRef(0), cb = useRef(onDone)
  cb.current = onDone
  const stop = () => { cancelAnimationFrame(raf.current); if (!keep && v.current < 1) { v.current = 0; setP(0) } }
  const start = () => {
    cancelAnimationFrame(raf.current); let t = performance.now()
    const step = now => {
      v.current = Math.min(1, v.current + (now - t) / ms); t = now; setP(v.current)
      if (v.current < 1) raf.current = requestAnimationFrame(step); else cb.current()
    }
    raf.current = requestAnimationFrame(step)
  }
  useEffect(() => () => cancelAnimationFrame(raf.current), [])
  return [p, { onPointerDown: start, onPointerUp: stop, onPointerLeave: stop, onPointerCancel: stop, onContextMenu: e => e.preventDefault() }, start, stop]
}
