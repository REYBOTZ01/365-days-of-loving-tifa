import React, { Suspense, lazy, useEffect, useState } from 'react'
import { UNLOCK, isOpen } from './lib.js'
const Experience = lazy(() => import('./BirthdayExperience.jsx'))
const style = { position: 'fixed', right: 14, bottom: 'calc(14px + env(safe-area-inset-bottom, 0px))', zIndex: 5, border: '1px solid #3D7BFF', borderRadius: 99, padding: '12px 16px', background: '#07102B', color: '#EAF4FF', font: '600 12px sans-serif', boxShadow: '0 0 18px #3D7BFF66' }

export default function BirthdayEntry() {
  const [show, setShow] = useState(false), [, tick] = useState(0)
  useEffect(() => { if (isOpen()) return; const id = setInterval(() => tick(n => n + 1), 1000); return () => clearInterval(id) }, [])
  if (window.location.pathname === '/update-admin') return null
  const s = Math.max(0, Math.ceil((UNLOCK - Date.now()) / 1000))
  const left = `${Math.floor(s / 86400)}h ${Math.floor(s / 3600) % 24}j ${Math.floor(s / 60) % 60}m ${s % 60}d`
  return <>
    {!show && <button style={style} disabled={!isOpen()} onClick={() => setShow(true)}>{isOpen() ? '✉ Ada surat untukmu' : `🔒 Surat terkunci · ${left}`}</button>}
    {show && <Suspense fallback={null}><Experience onClose={() => setShow(false)} /></Suspense>}
  </>
}
