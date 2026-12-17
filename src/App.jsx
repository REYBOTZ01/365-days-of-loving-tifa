
import { useEffect, useMemo, useState } from 'react'
import {
  ChevronLeft, ChevronRight, Heart, Cloud, LockKeyhole, LogOut,
  X, Save, Pencil, Trash2, CalendarDays, Sparkles, Check, LoaderCircle, Bell
} from 'lucide-react'
import { isSupabaseConfigured, supabase } from './supabase'

const DAY_NAMES = ['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Min']
const MONTHS = ['Januari','Februari','Maret','April','Mei','Juni','Juli','Agustus','September','Oktober','November','Desember']
const pad = n => String(n).padStart(2, '0')
const dateKey = d => `${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}`
const parseKey = key => {
  const [y,m,d] = key.split('-').map(Number)
  return new Date(y, m-1, d)
}
const prettyDate = key => new Intl.DateTimeFormat('id-ID', { weekday:'long', day:'numeric', month:'long', year:'numeric' }).format(parseKey(key))
const todayKey = () => dateKey(new Date())

const CACHE_KEY = 'tifa-love-entries-v1'
const QUEUE_KEY = 'tifa-love-sync-queue-v1'

const VAPID_PUBLIC_KEY = 'BM9ul0epSOa98FHfg27jaLj_BZCdYOhrKduE6xNwxkk97zVMgxns4VxlRH_JQAWjJ06CZ7iLBlceSeiHfDmliP0'

function urlBase64ToUint8Array(base64String) {
  const padding = '='.repeat((4 - base64String.length % 4) % 4)
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/')
  const raw = window.atob(base64)
  return Uint8Array.from([...raw].map(char => char.charCodeAt(0)))
}

const readCache = () => {
  try { return JSON.parse(localStorage.getItem(CACHE_KEY) || '{}') }
  catch { return {} }
}

const writeCache = value => {
  try { localStorage.setItem(CACHE_KEY, JSON.stringify(value)) }
  catch {}
}

const readQueue = () => {
  try { return JSON.parse(localStorage.getItem(QUEUE_KEY) || '{}') }
  catch { return {} }
}

const writeQueue = value => {
  try { localStorage.setItem(QUEUE_KEY, JSON.stringify(value)) }
  catch {}
}

const queueChange = (date, change) => {
  const queue = readQueue()
  queue[date] = change
  writeQueue(queue)
}

function App() {
  const now = new Date()

  const [view, setView] = useState(new Date(now.getFullYear(), now.getMonth(), 1))
  const [entries, setEntries] = useState(() => readCache())
  const [online, setOnline] = useState(navigator.onLine)
  const [session, setSession] = useState(null)
  const [authReady, setAuthReady] = useState(false)
  const [modalDate, setModalDate] = useState(null)
  const [draft, setDraft] = useState('')
  const [editing, setEditing] = useState(false)
  const [loginOpen, setLoginOpen] = useState(false)
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState(null)
  const [loading, setLoading] = useState(true)
  const [pushEnabled, setPushEnabled] = useState(false)
  const [pushBusy, setPushBusy] = useState(false)

  const admin = Boolean(session)


  useEffect(() => {
    const update = () => setOnline(navigator.onLine)
    window.addEventListener('online', update)
    window.addEventListener('offline', update)

    return () => {
      window.removeEventListener('online', update)
      window.removeEventListener('offline', update)
    }
  }, [])

  useEffect(() => {
    writeCache(entries)
  }, [entries])

  useEffect(() => {
    if (!isSupabaseConfigured) {
      setLoading(false)
      return
    }

    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session)
      setAuthReady(true)
    })

    const { data: listener } = supabase.auth.onAuthStateChange((_event, next) => {
      setSession(next)
    })

    return () => listener.subscription.unsubscribe()
  }, [])

  useEffect(() => {
    if (!isSupabaseConfigured || !authReady) return

    let alive = true
    setLoading(true)

    supabase.from('love_entries')
      .select('entry_date, content, created_at, updated_at')
      .order('entry_date', { ascending: true })
      .then(({ data, error }) => {
        if (!alive) return

        if (error) {
          showNotice(error.message, 'error')
        } else {
          const remote = Object.fromEntries((data || []).map(row => [row.entry_date, row]))
          const local = readCache()
          const queue = readQueue()
          const merged = { ...remote, ...local }

          for (const [date, change] of Object.entries(queue)) {
            if (change.action === 'delete') delete merged[date]
            else merged[date] = change.row
          }

          setEntries(merged)
        }

        setLoading(false)
      })

    return () => { alive = false }
  }, [authReady, session?.user?.id])

  useEffect(() => {
    if (!admin || !online || !isSupabaseConfigured) return

    let cancelled = false

    const syncPending = async () => {
      const queue = readQueue()

      for (const [date, change] of Object.entries(queue)) {
        if (cancelled) return

        const result = change.action === 'delete'
          ? await supabase.from('love_entries').delete().eq('entry_date', date)
          : await supabase.from('love_entries').upsert(change.row, { onConflict: 'entry_date' })

        if (!result.error) {
          if (change.action === 'upsert' && change.isNew) {
            await sendNewEntryNotification(date)
          }

          const latest = readQueue()

          if (JSON.stringify(latest[date]) === JSON.stringify(change)) {
            delete latest[date]
            writeQueue(latest)
          }
        }
      }

      if (!cancelled && Object.keys(readQueue()).length === 0) {
        showNotice('Semua catatan offline sudah tersinkron. 🩵')
      }
    }

    syncPending()

    return () => { cancelled = true }
  }, [admin, online])

  useEffect(() => {
    if (!('serviceWorker' in navigator) || !('PushManager' in window)) return

    navigator.serviceWorker.ready.then(async registration => {
      const subscription = await registration.pushManager.getSubscription()
      setPushEnabled(Boolean(subscription))
    }).catch(() => {})
  }, [])

  function showNotice(message, type = 'success') {
    setNotice({ message, type })
    window.clearTimeout(showNotice.timer)
    showNotice.timer = window.setTimeout(() => setNotice(null), 4000)
  }

  async function sendNewEntryNotification(date) {
    if (!isSupabaseConfigured) return false

    const { error } = await supabase.functions.invoke('love-push', {
      body: { action: 'notify', date }
    })

    if (error) {
      console.error('Push notification error:', error)
      return false
    }

    return true
  }

  async function enableNotifications() {
    if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) {
      return showNotice('Browser ini belum mendukung push notification.', 'error')
    }

    if (!isSupabaseConfigured || !online) {
      return showNotice('Hubungkan internet terlebih dahulu.', 'error')
    }

    setPushBusy(true)

    try {
      const permission = await Notification.requestPermission()

      if (permission !== 'granted') {
        setPushBusy(false)
        return showNotice('Izin notifikasi belum diberikan.', 'error')
      }

      const registration = await navigator.serviceWorker.ready

      let subscription = await registration.pushManager.getSubscription()

      if (!subscription) {
        subscription = await registration.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: urlBase64ToUint8Array(VAPID_PUBLIC_KEY)
        })
      }

      const { error } = await supabase.functions.invoke('love-push', {
        body: {
          action: 'subscribe',
          subscription
        }
      })

      if (error) throw error

      setPushEnabled(true)
      showNotice('Notifikasi berhasil diaktifkan. 💙')
    } catch (error) {
      console.error('Notification subscription error:', error)
      showNotice('Gagal mengaktifkan notifikasi: ' + error.message, 'error')
    } finally {
      setPushBusy(false)
    }
            }


  async function saveEntry() {
    if (!modalDate || !draft.trim()) {
      return showNotice('Isi catatannya dulu.', 'error')
    }

    const isNew = !entries[modalDate]
    const row = {
      entry_date: modalDate,
      content: draft.trim(),
      updated_at: new Date().toISOString()
    }

    const updated = { ...entries, [modalDate]: row }
    setEntries(updated)
    writeCache(updated)

    const change = { action: 'upsert', row, isNew }
    queueChange(modalDate, change)

    setBusy(true)

    if (!online) {
      setBusy(false)
      setModalDate(null)
      showNotice('Catatan disimpan. Akan disinkronkan saat online.')
      return
    }

    const { error } = await supabase
      .from('love_entries')
      .upsert(row, { onConflict: 'entry_date' })

    if (error) {
      setBusy(false)
      setModalDate(null)
      showNotice('Tersimpan di perangkat, menunggu sinkronisasi.', 'error')
      return
    }

    const queue = readQueue()
    delete queue[modalDate]
    writeQueue(queue)

    if (isNew) {
      await sendNewEntryNotification(modalDate)
    }

    setBusy(false)
    setModalDate(null)
    setDraft('')
    setEditing(false)

    showNotice(isNew ? 'Catatan baru berhasil disimpan. 💙' : 'Catatan berhasil diperbarui.')
  }

  async function deleteEntry(date) {
    if (!window.confirm('Hapus catatan tanggal ini?')) return

    const updated = { ...entries }
    delete updated[date]
    setEntries(updated)
    writeCache(updated)

    queueChange(date, { action: 'delete' })

    if (online && isSupabaseConfigured) {
      const { error } = await supabase
        .from('love_entries')
        .delete()
        .eq('entry_date', date)

      if (!error) {
        const queue = readQueue()
        delete queue[date]
        writeQueue(queue)
      }
    }

    setModalDate(null)
    showNotice('Catatan berhasil dihapus.')
  }

  async function login() {
    if (!email.trim() || !password) {
      return showNotice('Isi email dan password.', 'error')
    }

    setBusy(true)

    const { error } = await supabase.auth.signInWithPassword({
      email: email.trim(),
      password
    })

    setBusy(false)

    if (error) {
      showNotice('Login gagal: ' + error.message, 'error')
    } else {
      setLoginOpen(false)
      setPassword('')
      showNotice('Berhasil masuk sebagai admin.')
    }
  }

  async function logout() {
    await supabase.auth.signOut()
    setSession(null)
    showNotice('Berhasil keluar.')
  }

  const year = view.getFullYear()
  const month = view.getMonth()

  const firstDay = new Date(year, month, 1)
  const offset = (firstDay.getDay() + 6) % 7
  const daysInMonth = new Date(year, month + 1, 0).getDate()

  const calendarDays = [
    ...Array(offset).fill(null),
    ...Array.from({ length: daysInMonth }, (_, i) => i + 1)
  ]

  const monthEntries = Object.keys(entries).filter(date => {
    const parsed = parseKey(date)
    return parsed.getFullYear() === year && parsed.getMonth() === month
  })

  const totalEntries = Object.keys(entries).length
  const today = todayKey()

  const latestDate = Object.keys(entries).sort().reverse()[0]
  const latestEntry = latestDate ? entries[latestDate] : null

  function openDate(date) {
    const existing = entries[date]

    setModalDate(date)
    setDraft(existing?.content || '')
    setEditing(Boolean(admin))
  }

  function changeMonth(amount) {
    setView(new Date(year, month + amount, 1))
    }


  return (
    <main className="app">
      <header className="topbar">
        <div className="brand">
          <Heart size={22} fill="currentColor" />
          <span>Sayang Aku Ga?</span>
        </div>

        <div className="top-actions">
          <span className="connection">
            <Cloud size={15} />
            {online ? 'Online' : 'Offline'}
          </span>

          {admin ? (
            <button className="icon-button" onClick={logout} title="Logout">
              <LogOut size={17} />
            </button>
          ) : (
            <button className="icon-button" onClick={() => setLoginOpen(true)} title="Admin">
              <LockKeyhole size={17} />
            </button>
          )}
        </div>
      </header>

      <section className="hero">
        <span className="eyebrow">365 DAYS OF LOVING TIFA</span>
        <h1>Seberapa besar kamu<br />menyayangi Tifa hari ini?</h1>
        <p>Satu hari, satu cerita, dan cinta yang terus bertambah.</p>
        <div className="hero-heart"><Heart fill="currentColor" size={24} /></div>
      </section>

      {!admin && (
        <section className="latest-card">
          <div className="latest-icon"><Bell size={18} /></div>
          <div className="latest-text">
            <span className="mini-label">LOVE NOTE NOTIFICATIONS</span>
            <h3>{pushEnabled ? 'Notifikasi sudah aktif 💙' : 'Jangan lewatkan catatan baru'}</h3>
            <p>{pushEnabled ? 'Kamu akan mendapat kabar saat ada catatan cinta baru.' : 'Aktifkan notifikasi agar tahu saat ada cerita baru dari Rey.'}</p>
          </div>
          {!pushEnabled && (
            <button className="save-button" onClick={enableNotifications} disabled={pushBusy || !online}>
              {pushBusy ? <LoaderCircle size={16} className="spin" /> : 'Aktifkan'}
            </button>
          )}
        </section>
      )}

      <section className="calendar-card">
        <div className="calendar-heading">
          <div>
            <span className="mini-label">OUR LOVE CALENDAR</span>
            <h2>{MONTHS[month]} {year}</h2>
          </div>

          <div className="month-controls">
            <button className="icon-button" onClick={() => changeMonth(-1)}><ChevronLeft size={18} /></button>
            <button className="icon-button" onClick={() => changeMonth(1)}><ChevronRight size={18} /></button>
          </div>
        </div>

        <div className="calendar-grid">
          {DAY_NAMES.map(day => <div className="day-name" key={day}>{day}</div>)}

          {calendarDays.map((day, index) => {
            if (!day) return <div className="calendar-empty" key={`empty-${index}`} />

            const date = dateKey(new Date(year, month, day))
            const hasEntry = Boolean(entries[date])
            const isToday = date === today

            return (
              <button
                key={date}
                className={`calendar-day ${hasEntry ? 'has-entry' : ''} ${isToday ? 'is-today' : ''}`}
                onClick={() => openDate(date)}
              >
                <span>{day}</span>
                {hasEntry && <Heart size={11} fill="currentColor" />}
              </button>
            )
          })}
        </div>

        <div className="calendar-legend">
          <span><Heart size={12} fill="currentColor" /> Ada catatan cinta</span>
          {admin && <span><Pencil size={12} /> Admin dapat mengedit</span>}
        </div>
      </section>

      <section className="stats-grid">
        <Stat icon={<CalendarDays size={18} />} label="Total catatan" value={totalEntries} />
        <Stat icon={<Heart size={18} />} label="Bulan ini" value={monthEntries.length} />
        <Stat icon={<Sparkles size={18} />} label="Tahun ini" value={Object.keys(entries).filter(date => parseKey(date).getFullYear() === year).length} />
      </section>

      {latestEntry && (
        <section className="latest-card">
          <div className="latest-icon"><Heart size={18} fill="currentColor" /></div>
          <div className="latest-text">
            <span className="mini-label">CATATAN TERBARU · {prettyDate(latestDate)}</span>
            <p>{latestEntry.content}</p>
          </div>
        </section>
      )}

      {loading && <p className="loading-text">Memuat catatan cinta...</p>}

      <footer className="footer">
        <p>Made with <Heart size={12} fill="currentColor" /> for Tifa, every single day.</p>
        {admin && <span>Admin mode aktif</span>}
      </footer>

      {notice && (
        <div className={`toast ${notice.type === 'error' ? 'toast-error' : ''}`}>
          {notice.message}
        </div>
      )}

      {modalDate && (
        <div className="modal-backdrop" onClick={() => setModalDate(null)}>
          <section className="entry-modal" onClick={event => event.stopPropagation()}>
            <div className="modal-header">
              <div>
                <span className="mini-label">LOVE LETTER</span>
                <h2>{prettyDate(modalDate)}</h2>
              </div>
              <button className="icon-button" onClick={() => setModalDate(null)}><X size={18} /></button>
            </div>

            {admin ? (
              <>
                <label className="entry-label">Seberapa besar kamu menyayangi Tifa hari ini?</label>
                <textarea
                  value={draft}
                  onChange={event => setDraft(event.target.value)}
                  placeholder="sayang banget..."
                  rows={6}
                />

                <div className="modal-actions">
                  <button className="save-button" onClick={saveEntry} disabled={busy}>
                    {busy ? <LoaderCircle size={16} className="spin" /> : <><Save size={16} /> Simpan catatan</>}
                  </button>

                  {entries[modalDate] && (
                    <button className="delete-button" onClick={() => deleteEntry(modalDate)}>
                      <Trash2 size={16} />
                    </button>
                  )}
                </div>
              </>
            ) : (
              <div className="entry-content">
                {entries[modalDate] ? (
                  <p>{entries[modalDate].content}</p>
                ) : (
                  <p className="empty-entry">Belum ada catatan cinta untuk tanggal ini. 💙</p>
                )}
              </div>
            )}
          </section>
        </div>
      )}

      {loginOpen && (
        <div className="modal-backdrop" onClick={() => setLoginOpen(false)}>
          <section className="entry-modal login-modal" onClick={event => event.stopPropagation()}>
            <div className="modal-header">
              <div>
                <span className="mini-label">ADMIN ACCESS</span>
                <h2>Masuk sebagai Rey</h2>
              </div>
              <button className="icon-button" onClick={() => setLoginOpen(false)}><X size={18} /></button>
            </div>

            <input
              type="email"
              value={email}
              onChange={event => setEmail(event.target.value)}
              placeholder="Email admin"
            />
            <input
              type="password"
              value={password}
              onChange={event => setPassword(event.target.value)}
              placeholder="Password"
            />

            <button className="save-button" onClick={login} disabled={busy}>
              {busy ? 'Memproses...' : 'Login'}
            </button>
          </section>
        </div>
      )}
    </main>
  )
}

function Stat({ icon, label, value }) {
  return (
    <div className="stat-card">
      <div className="stat-icon">{icon}</div>
      <span>{label}</span>
      <strong>{value}</strong>
    </div>
  )
}

export default App
