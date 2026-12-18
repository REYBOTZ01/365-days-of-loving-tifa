
import { useEffect, useState } from 'react'
import { supabase, isSupabaseConfigured } from './supabase'

const BUCKET = 'apk-releases'

export default function UpdateAdmin() {
  const [session, setSession] = useState(null)
  const [loading, setLoading] = useState(true)
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [version, setVersion] = useState('')
  const [versionCode, setVersionCode] = useState('')
  const [changelog, setChangelog] = useState('')
  const [apk, setApk] = useState(null)
  const [current, setCurrent] = useState(null)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')

  useEffect(() => {
    if (!supabase) {
      setLoading(false)
      return
    }

    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session)
      setLoading(false)
    })

    const { data } = supabase.auth.onAuthStateChange((_event, next) => {
      setSession(next)
    })

    return () => data.subscription.unsubscribe()
  }, [])

  useEffect(() => {
    if (!session) return

    const role = session.user.app_metadata?.role
    if (role !== 'admin') {
      setMessage('Akun ini belum memiliki akses admin.')
      return
    }

    loadRelease()
  }, [session])

  async function loadRelease() {
    const { data, error } = await supabase
      .from('app_releases')
      .select('*')
      .eq('id', 1)
      .maybeSingle()

    if (error) {
      setMessage(error.message)
      return
    }

    setCurrent(data)
    if (data) {
      setVersion(data.version)
      setVersionCode(String(data.version_code))
      setChangelog(data.changelog || '')
    }
  }

  async function login(event) {
    event.preventDefault()
    setBusy(true)
    setMessage('')

    const { error } = await supabase.auth.signInWithPassword({
      email,
      password
    })

    setBusy(false)
    if (error) setMessage(error.message)
  }

  async function publish(event) {
    event.preventDefault()

    if (!apk || !version.trim() || !versionCode) {
      setMessage('Lengkapi versi, kode versi, dan file APK.')
      return
    }

    if (!apk.name.toLowerCase().endsWith('.apk')) {
      setMessage('File harus berformat APK.')
      return
    }

    if (apk.size > 50 * 1024 * 1024) {
      setMessage('Ukuran APK maksimal 50 MB.')
      return
    }

    const code = Number(versionCode)
    if (!Number.isInteger(code) || code < 1) {
      setMessage('Kode versi harus angka bulat positif.')
      return
    }

    setBusy(true)
    setMessage('Mengunggah APK...')

    try {
      const path = `releases/${code}-${Date.now()}.apk`

      const { error: uploadError } = await supabase.storage
        .from(BUCKET)
        .upload(path, apk, {
          contentType: 'application/vnd.android.package-archive',
          upsert: false
        })

      if (uploadError) throw uploadError

      setMessage('APK terunggah. Menerbitkan informasi versi...')

      const { error: saveError } = await supabase
        .from('app_releases')
        .upsert({
          id: 1,
          version: version.trim(),
          version_code: code,
          changelog: changelog.trim(),
          apk_path: path,
          published: true,
          updated_at: new Date().toISOString()
        })

      if (saveError) throw saveError

      setMessage('Update berhasil diterbitkan.')
      setApk(null)
      await loadRelease()
    } catch (error) {
      setMessage(`Gagal: ${error.message}`)
    } finally {
      setBusy(false)
    }
  }

  async function logout() {
    await supabase.auth.signOut()
    setCurrent(null)
    setMessage('')
  }

  const isAdmin = session?.user?.app_metadata?.role === 'admin'

  if (!isSupabaseConfigured) {
    return <main style={page}><h2>Konfigurasi Supabase belum tersedia.</h2></main>
  }

  if (loading) {
    return <main style={page}>Memuat...</main>
  }

  if (!session) {
    return (
      <main style={page}>
        <section style={panel}>
          <h1>SAK Update Center</h1>
          <p>Login administrator untuk mengelola update APK.</p>
          <form onSubmit={login}>
            <input style={field} type="email" placeholder="Email admin" value={email} onChange={e => setEmail(e.target.value)} required />
            <input style={field} type="password" placeholder="Password" value={password} onChange={e => setPassword(e.target.value)} required />
            <button style={button} disabled={busy}> {busy ? 'Memproses...' : 'Login'} </button>
          </form>
          {message && <p>{message}</p>}
        </section>
      </main>
    )
  }

  if (!isAdmin) {
    return (
      <main style={page}>
        <section style={panel}>
          <h2>Akses ditolak</h2>
          <p>Akun ini belum memiliki role admin di Supabase.</p>
          <button style={button} onClick={logout}>Logout</button>
        </section>
      </main>
    )
  }

  return (
    <main style={page}>
      <section style={panel}>
        <h1>SAK Update Center</h1>
        <p>Dashboard penerbitan update Sayang Aku Ga?</p>

        <h3>Versi yang sedang diterbitkan</h3>
        {current ? (
          <p>Versi {current.version} · kode {current.version_code}</p>
        ) : (
          <p>Belum ada update yang diterbitkan.</p>
        )}

        <form onSubmit={publish}>
          <h3>Terbitkan update baru</h3>
          <label>Nama versi</label>
          <input style={field} value={version} onChange={e => setVersion(e.target.value)} placeholder="Contoh: 1.1.0" required />

          <label>Kode versi</label>
          <input style={field} type="number" min="1" value={versionCode} onChange={e => setVersionCode(e.target.value)} placeholder="Contoh: 2" required />

          <label>Catatan perubahan</label>
          <textarea style={{ ...field, minHeight: 100 }} value={changelog} onChange={e => setChangelog(e.target.value)} placeholder="Apa saja yang diperbaiki?" />

          <label>File APK (maksimal 50 MB)</label>
          <input style={field} type="file" accept=".apk,application/vnd.android.package-archive" onChange={e => setApk(e.target.files?.[0] || null)} required />

          {apk && <p>File dipilih: {apk.name}</p>}

          <button style={button} disabled={busy}>
            {busy ? 'Sedang menerbitkan...' : 'Terbitkan Update'}
          </button>
        </form>

        {message && <p style={{ marginTop: 18 }}>{message}</p>}
        <button style={secondary} onClick={logout}>Logout</button>
      </section>
    </main>
  )
}

const page = {
  minHeight: '100vh',
  background: '#eaf4ff',
  padding: 20,
  display: 'flex',
  justifyContent: 'center',
  alignItems: 'center',
  color: '#17365d',
  fontFamily: 'Arial, sans-serif'
}

const panel = {
  background: 'white',
  padding: 24,
  borderRadius: 18,
  width: '100%',
  maxWidth: 480,
  boxShadow: '0 8px 30px #17365d18'
}

const field = {
  display: 'block',
  width: '100%',
  boxSizing: 'border-box',
  padding: 12,
  margin: '8px 0 16px',
  border: '1px solid #c5d9ee',
  borderRadius: 9,
  fontSize: 15
}

const button = {
  width: '100%',
  padding: 13,
  border: 0,
  borderRadius: 9,
  background: '#2878d0',
  color: 'white',
  fontWeight: 'bold',
  fontSize: 15,
  cursor: 'pointer'
}

const secondary = {
  ...button,
  marginTop: 12,
  background: '#718096'
      }
        
