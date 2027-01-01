
import { useEffect, useMemo, useState } from 'react'
import { Capacitor } from '@capacitor/core'
import { PushNotifications } from '@capacitor/push-notifications'
import {
  ChevronLeft, ChevronRight, Heart, Cloud, LockKeyhole, LogOut,
  X, Save, Pencil, Trash2, CalendarDays, Sparkles, Check,
  LoaderCircle, Bell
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

const readCache = () => { try { return JSON.parse(localStorage.getItem(CACHE_KEY) || '{}') } catch { return {} } }
const writeCache = value => { try { localStorage.setItem(CACHE_KEY, JSON.stringify(value)) } catch {} }
const readQueue = () => { try { return JSON.parse(localStorage.getItem(QUEUE_KEY) || '{}') } catch { return {} } }
const writeQueue = value => { try { localStorage.setItem(QUEUE_KEY, JSON.stringify(value)) } catch {} }
const queueChange = (date, change) => { const queue = readQueue(); queue[date] = change; writeQueue(queue) }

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
  const [updateInfo, setUpdateInfo] = useState(null)
  const [updateDismissed, setUpdateDismissed] = useState(false)
  const [replies, setReplies] = useState([])
  const [replyDraft, setReplyDraft] = useState('')
  const [repliesLoading, setRepliesLoading] = useState(false)
  const [replyBusy, setReplyBusy] = useState(false)
  const [readReceipts, setReadReceipts] = useState([])
  const [dailyQuestion, setDailyQuestion] = useState(null)
  const [dailyAnswers, setDailyAnswers] = useState([])
  const [dailyAnswerDraft, setDailyAnswerDraft] = useState('')
  const [dailyQuestionLoading, setDailyQuestionLoading] = useState(false)
  const [dailyAnswerBusy, setDailyAnswerBusy] = useState(false)
  const [dailyArchive, setDailyArchive] = useState([])
  const [dailyArchiveOpen, setDailyArchiveOpen] = useState(false)
  const [dailyArchiveDate, setDailyArchiveDate] = useState(null)
  const [dailyArchiveAnswers, setDailyArchiveAnswers] = useState([])
  const [dailyArchiveLoading, setDailyArchiveLoading] = useState(false)

    useEffect(() => {
    if (!isSupabaseConfigured || !navigator.onLine) return

    let active = true

    const checkUpdate = async () => {
      try {
        const { data, error } = await supabase
          .from('app_releases')
          .select('version, version_code, changelog, apk_path')
          .eq('id', 1)
          .eq('published', true)
          .maybeSingle()

        if (error) throw error
        if (!active || !data || Number(data.version_code) <= 3) return
        const { data: file } = supabase.storage
          .from('apk-releases')
          .getPublicUrl(data.apk_path)

        if (active) {
          setUpdateInfo({ ...data, downloadUrl: file.publicUrl })
        }
      } catch (error) {
        console.warn('Update check failed:', error)
      }
    }

    const timer = window.setTimeout(checkUpdate, 1500)

    return () => {
      active = false
      window.clearTimeout(timer)
    }
  }, [])

  const admin = Boolean(session)

    useEffect(() => {
  if (!Capacitor.isNativePlatform() || !authReady) return

  let registrationListener
  let errorListener

  const setupPush = async () => {
    try {
      const permission = await PushNotifications.checkPermissions()
      setPushEnabled(permission.receive === 'granted')

      await PushNotifications.createChannel({
        id: 'love_notes',
        name: 'Catatan cinta',
        description: 'Notifikasi catatan cinta terbaru',
        importance: 5,
        visibility: 1,
        sound: 'default',
        vibration: true
      })

      await PushNotifications.createChannel({
        id: 'love_replies',
        name: 'Balasan cinta',
        description: 'Notifikasi balasan dari pasangan',
        importance: 5,
        visibility: 1,
        sound: 'default',
        vibration: true
      })

      registrationListener = await PushNotifications.addListener(
        'registration',
        async token => {
          const { error } = await supabase.functions.invoke('love-fcm', {
            body: {
              action: 'register',
              token: token.value,
              recipient_role: admin ? 'admin' : 'visitor'
            }
          })

          if (error) console.error('Gagal menyimpan FCM token:', error)
        }
      )

      errorListener = await PushNotifications.addListener(
        'registrationError',
        error => console.error('FCM registration error:', error)
      )

      if (permission.receive === 'granted') {
        await PushNotifications.register()
      }
    } catch (error) {
      console.error('Push setup error:', error)
    }
  }

  setupPush()

  return () => {
    registrationListener?.remove()
    errorListener?.remove()
  }
}, [admin, authReady])
  
  useEffect(() => {
    const update = () => setOnline(navigator.onLine)
    window.addEventListener('online', update)
    window.addEventListener('offline', update)
    return () => {
      window.removeEventListener('online', update)
      window.removeEventListener('offline', update)
    }
  }, [])

  useEffect(() => { writeCache(entries) }, [entries])

  useEffect(() => {
    if (!isSupabaseConfigured) {
      setLoading(false)
      return
    }
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session)
      setAuthReady(true)
    })
    const { data: listener } = supabase.auth.onAuthStateChange((_event, next) => setSession(next))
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

        if (error) showNotice(error.message, 'error')
        else {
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
    if (!authReady || !online || !isSupabaseConfigured) return

    let cancelled = false

    const loadDailyQuestion = async () => {
      setDailyQuestionLoading(true)

      try {
        const { data, error } = await supabase.rpc('get_today_daily_question')
        if (error) throw error

        const question = Array.isArray(data) ? data[0] : data
        if (!question || cancelled) return

        setDailyQuestion(question)

        const { data: answers, error: answersError } = await supabase
          .from('daily_answers')
          .select('id, question_date, author_role, answer_text, created_at, updated_at')
          .eq('question_date', question.question_date)
          .order('created_at', { ascending: true })

        if (answersError) throw answersError
        if (cancelled) return

        setDailyAnswers(answers || [])

        const myAnswer = (answers || []).find(
          answer => answer.author_role === (admin ? 'admin' : 'visitor')
        )

        setDailyAnswerDraft(myAnswer?.answer_text || '')
      } catch (error) {
        console.error('Gagal memuat pertanyaan harian:', error)
        showNotice('Pertanyaan harian gagal dimuat.', 'error')
      } finally {
        if (!cancelled) setDailyQuestionLoading(false)
      }
    }

    loadDailyQuestion()

    return () => { cancelled = true }
  }, [authReady, admin, online])

  useEffect(() => {
    if (!dailyQuestion?.question_date || !online || !isSupabaseConfigured) return

    const channel = supabase
      .channel('daily-answers-live')
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'daily_answers',
          filter: `question_date=eq.${dailyQuestion.question_date}`
        },
        async () => {
          const { data, error } = await supabase
            .from('daily_answers')
            .select('id, question_date, author_role, answer_text, created_at, updated_at')
            .eq('question_date', dailyQuestion.question_date)
            .order('created_at', { ascending: true })

          if (!error) setDailyAnswers(data || [])
        }
      )
      .subscribe()

    return () => {
      supabase.removeChannel(channel)
    }
  }, [dailyQuestion?.question_date, online])
  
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
          if (change.action === 'upsert') {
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
    if (Capacitor.isNativePlatform()) return
    if (!('serviceWorker' in navigator) || !('PushManager' in window)) return

    navigator.serviceWorker.ready.then(async registration => {
      const subscription = await registration.pushManager.getSubscription()
      setPushEnabled(Boolean(subscription))
    }).catch(() => {})
  }, [])

  function showNotice(message, type='success') {
    setNotice({ message, type })
    window.clearTimeout(showNotice.timer)
    showNotice.timer = window.setTimeout(() => setNotice(null), 3600)
  }

  
  async function sendNewEntryNotification(date) {
    if (!isSupabaseConfigured) return false

    let success = false

    const webResult = await supabase.functions.invoke('love-push', {
      body: { action: 'notify', date }
    })

    if (webResult.error) {
      console.error('Web Push notification error:', webResult.error)
    } else {
      success = true
    }

    const fcmResult = await supabase.functions.invoke('love-fcm', {
      body: { action: 'notify', date }
    })

    if (fcmResult.error) {
      console.error('FCM notification error:', fcmResult.error)
    } else {
      success = true
    }

    return success
  }

  async function enableNotifications() {
   
    if (Capacitor.isNativePlatform()) {
      if (!isSupabaseConfigured || !online) {
        return showNotice('Hubungkan internet terlebih dahulu.', 'error')
      }

      setPushBusy(true)

      try {
        const permission = await PushNotifications.requestPermissions()

        if (permission.receive !== 'granted') {
          return showNotice('Izin notifikasi belum diberikan.', 'error')
        }

        await PushNotifications.register()

        setPushEnabled(true)
        showNotice('Notifikasi berhasil diaktifkan. 💙')
      } catch (error) {
        console.error('Native notification error:', error)
        showNotice('Gagal mengaktifkan notifikasi: ' + error.message, 'error')
      } finally {
        setPushBusy(false)
      }

      return
    }
    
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
        subscription,
        recipient_role: admin ? 'admin' : 'visitor'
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


  const year = view.getFullYear()
  const month = view.getMonth()
  const daysInMonth = new Date(year, month+1, 0).getDate()
  const offset = (new Date(year, month, 1).getDay() + 6) % 7
  const cells = [...Array(offset).fill(null), ...Array.from({length: daysInMonth}, (_,i) => i+1)]

  while (cells.length % 7) cells.push(null)

  const yearEntries = Object.keys(entries).filter(k => Number(k.slice(0,4)) === year)
  const totalDays = new Date(year, 1, 29).getMonth() === 1 ? 366 : 365
  const filled = yearEntries.length
  const percent = Math.round((filled / totalDays) * 100)

  const streak = useMemo(() => {
    const set = new Set(Object.keys(entries))
    let cursor = parseKey(todayKey())

    if (!set.has(dateKey(cursor))) cursor.setDate(cursor.getDate()-1)

    let count = 0
    while (set.has(dateKey(cursor))) {
      count++
      cursor.setDate(cursor.getDate()-1)
    }
    return count
  }, [entries])

  const latest = Object.keys(entries).sort().at(-1)

  const monthlyCounts = Array.from({length:12}, (_,i) => {
    const count = Object.keys(entries).filter(k => k.startsWith(`${year}-${pad(i+1)}-`)).length
    const total = new Date(year, i+1, 0).getDate()
    return { name: MONTHS[i].slice(0,3), count, total, complete: count === total }
  })

  function openDate(day) {
    const key = `${year}-${pad(month+1)}-${pad(day)}`
    setModalDate(key)
    setDraft(entries[key]?.content || '')
    setEditing(false)
  }

  function moveMonth(delta) {
    setView(new Date(year, month+delta, 1))
  }

  async function saveEntry() {
    if (!admin || !modalDate || !draft.trim()) return

    setBusy(true)

    const isNew = !entries[modalDate]
    const row = {
      entry_date: modalDate,
      content: draft.trim(),
      updated_at: new Date().toISOString()
    }

    setEntries(prev => ({
      ...prev,
      [modalDate]: {
        ...prev[modalDate],
        ...row,
        created_at: prev[modalDate]?.created_at || row.updated_at
      }
    }))

    queueChange(modalDate, { action: 'upsert', row, isNew })

    setBusy(false)
    setEditing(false)

    if (!online) {
      return showNotice('Disimpan di perangkat. Akan tersinkron saat internet kembali.')
    }

    const { data, error } = await supabase
      .from('love_entries')
      .upsert(row, { onConflict: 'entry_date' })
      .select()
      .single()

    if (error) {
      return showNotice('Tersimpan di perangkat, sinkronisasi tertunda: ' + error.message, 'error')
    }

    const queue = readQueue()
    delete queue[modalDate]
    writeQueue(queue)

    setEntries(prev => ({ ...prev, [modalDate]: data }))

    await sendNewEntryNotification(modalDate)

    showNotice(isNew ? 'Catatan baru berhasil disimpan. 💙' : 'Catatan berhasil diperbarui. 🩵')
  }

  async function deleteEntry() {
    if (!admin || !modalDate || !window.confirm('Hapus catatan tanggal ini secara permanen?')) return

    setBusy(true)
    const date = modalDate

    setEntries(prev => {
      const next = {...prev}
      delete next[date]
      return next
    })

    queueChange(date, { action: 'delete' })

    setBusy(false)
    setModalDate(null)

    if (!online) {
      return showNotice('Dihapus dari perangkat. Penghapusan akan tersinkron saat online.')
    }

    const { error } = await supabase.from('love_entries').delete().eq('entry_date', date)

    if (error) {
      return showNotice('Dihapus dari perangkat, sinkronisasi tertunda: ' + error.message, 'error')
    }

    const queue = readQueue()
    delete queue[date]
    writeQueue(queue)

    showNotice('Catatan berhasil dihapus.')
  }
    async function sendReply(e) {
    e.preventDefault()
    if (!modalDate || !entries[modalDate] || !replyDraft.trim() || !online || replyBusy) return

    setReplyBusy(true)
    const row = {
      entry_date: modalDate,
      author_role: admin ? 'admin' : 'visitor',
      content: replyDraft.trim()
    }

    const { data, error } = await supabase
      .from('love_replies')
      .insert(row)
      .select('id, entry_date, author_role, content, created_at')
      .single()

    setReplyBusy(false)

    if (error) {
      showNotice('Balasan gagal dikirim: ' + error.message, 'error')
      return
    }

    setReplies(current => current.some(item => item.id === data.id) ? current : [...current, data])
    const pushResults = await Promise.all([
      supabase.functions.invoke('love-push', {
        body: {
          action: 'reply-notify',
          reply_id: data.id
        }
      }),
      supabase.functions.invoke('love-fcm', {
        body: {
          action: 'reply-notify',
          reply_id: data.id
        }
      })
    ])

    pushResults.forEach(({ error }) => {
      if (error) console.error('Gagal mengirim notifikasi balasan:', error)
    })
    setReplyDraft('')
    showNotice(admin ? 'Balasan untuk Tifa berhasil dikirim. 💙' : 'Balasan berhasil dikirim ke Rey. 💙')
    }

    async function submitDailyAnswer(e) {
    e.preventDefault()

    if (!dailyQuestion || !dailyAnswerDraft.trim() || !online || dailyAnswerBusy) return

    setDailyAnswerBusy(true)

    const row = {
      question_date: dailyQuestion.question_date,
      author_role: admin ? 'admin' : 'visitor',
      answer_text: dailyAnswerDraft.trim(),
      updated_at: new Date().toISOString()
    }

    const { error } = await supabase
      .from('daily_answers')
      .upsert(row, { onConflict: 'question_date,author_role' })

    if (error) {
      setDailyAnswerBusy(false)
      showNotice('Jawaban gagal disimpan: ' + error.message, 'error')
      return
    }

    const { data, error: fetchError } = await supabase
      .from('daily_answers')
      .select('id, question_date, author_role, answer_text, created_at, updated_at')
      .eq('question_date', dailyQuestion.question_date)
      .order('created_at', { ascending: true })

    setDailyAnswerBusy(false)

    if (fetchError) {
      showNotice('Jawaban tersimpan, tetapi gagal memuat hasil.', 'error')
      return
    }

    setDailyAnswers(data || [])
    showNotice('Jawaban berhasil disimpan. 💙')
    }
  async function loadDailyArchive() {
  setDailyArchiveLoading(true)

  const { data, error } = await supabase.rpc('get_daily_question_archive')

  setDailyArchiveLoading(false)

  if (error) {
    showNotice('Arsip gagal dimuat.', 'error')
    return
  }

  setDailyArchive(data || [])
  setDailyArchiveOpen(true)
}

async function openDailyArchiveDate(date) {
  setDailyArchiveDate(date)
  setDailyArchiveAnswers([])
  setDailyArchiveLoading(true)

  const { data, error } = await supabase
    .from('daily_answers')
    .select('id, author_role, answer_text, created_at')
    .eq('question_date', date)
    .order('created_at', { ascending: true })

  setDailyArchiveLoading(false)

  if (error) {
    showNotice('Jawaban arsip gagal dimuat.', 'error')
    return
  }

  setDailyArchiveAnswers(data || [])
}
  
  async function signIn(e) {
    e.preventDefault()
    if (!supabase) return

    setBusy(true)
    const { error } = await supabase.auth.signInWithPassword({ email, password })
    setBusy(false)

    if (error) {
      showNotice(`Login gagal: ${error.message}`, 'error')
    } else {
      setLoginOpen(false)
      setPassword('')
      showNotice('Mode admin aktif.')
    }
  }

  async function signOut() {
    await supabase.auth.signOut()
    showNotice('Kamu sudah keluar dari mode admin.')
  }

  async function markAsRead(targetType, replyId = null) {
  if (!modalDate || !online || !isSupabaseConfigured) return

  const readerRole = admin ? 'admin' : 'visitor'

  const { error } = await supabase
    .from('love_read_receipts')
    .insert({
      entry_date: modalDate,
      target_type: targetType,
      reply_id: replyId,
      reader_role: readerRole
    })

  if (error && error.code !== '23505') {
    console.error('Gagal menyimpan status dibaca:', error)
    return
  }

  setReadReceipts(current => {
    const exists = current.some(item =>
      item.target_type === targetType &&
      item.reply_id === replyId &&
      item.reader_role === readerRole
    )

    if (exists) return current

    return [...current, {
      entry_date: modalDate,
      target_type: targetType,
      reply_id: replyId,
      reader_role: readerRole,
      read_at: new Date().toISOString()
    }]
  })
  }

  const selectedEntry = modalDate ? entries[modalDate] : null
  const canEdit = admin && (!selectedEntry || editing)
    useEffect(() => {
    if (!modalDate || !entries[modalDate] || !isSupabaseConfigured || !online) {
      setReplies([])
      setRepliesLoading(false)
      return
    }

    let active = true
    setRepliesLoading(true)

    const loadReplies = async () => {
      const { data, error } = await supabase
        .from('love_replies')
        .select('id, entry_date, author_role, content, created_at')
        .eq('entry_date', modalDate)
        .order('created_at', { ascending: true })

      if (!active) return

      if (error) {
        showNotice('Gagal memuat balasan: ' + error.message, 'error')
      } else {
        setReplies(data || [])
      }

      setRepliesLoading(false)
    }

    loadReplies()

    const channel = supabase.channel('love-replies-' + modalDate)
      .on('postgres_changes', {
        event: 'INSERT',
        schema: 'public',
        table: 'love_replies',
        filter: 'entry_date=eq.' + modalDate
      }, payload => {
        if (!active) return

        setReplies(current =>
          current.some(item => item.id === payload.new.id)
            ? current
            : [...current, payload.new]
        )

        if (admin && payload.new.author_role === 'visitor') {
          showNotice('Tifa baru saja membalas catatan ini. 💙')
        }
      })
      .subscribe()

    return () => {
      active = false
      supabase.removeChannel(channel)
    }
    }, [modalDate, Boolean(entries[modalDate]), online, admin])

    useEffect(() => {
    if (!modalDate || !online || !isSupabaseConfigured) {
      setReadReceipts([])
      return
    }

    let active = true

    const loadReadReceipts = async () => {
      const { data, error } = await supabase
        .from('love_read_receipts')
        .select('id, entry_date, target_type, reply_id, reader_role, read_at')
        .eq('entry_date', modalDate)

      if (!active) return

      if (error) {
        console.error('Gagal memuat status dibaca:', error)
        return
      }

      setReadReceipts(data || [])
    }

    loadReadReceipts()

    const channel = supabase
      .channel('love-read-receipts-' + modalDate)
      .on('postgres_changes', {
        event: 'INSERT',
        schema: 'public',
        table: 'love_read_receipts',
        filter: 'entry_date=eq.' + modalDate
      }, payload => {
        if (!active) return

        setReadReceipts(current =>
          current.some(item => item.id === payload.new.id)
            ? current
            : [...current, payload.new]
        )
      })
      .subscribe()

    return () => {
      active = false
      supabase.removeChannel(channel)
    }
  }, [modalDate, online, isSupabaseConfigured])
  
  useEffect(() => {
    if (!modalDate || !selectedEntry || !online) return

    if (!admin) {
      markAsRead('entry')
    }

    replies
      .filter(reply => reply.author_role !== (admin ? 'admin' : 'visitor'))
      .forEach(reply => markAsRead('reply', reply.id))
  }, [modalDate, Boolean(selectedEntry), replies, online, admin])
  
  return <div className="app-shell">
    <div className="sky-glow glow-one" />
    <div className="sky-glow glow-two" />

    <header className="topbar">
      <a className="brand" href="#" aria-label="365 Days of Loving Tifa">
        <span className="brand-icon"><Heart size={17} fill="currentColor" /></span>
        <span>365 <i>Days</i> of Loving Tifa</span>
      </a>

      <div className="top-actions">
        <span className={`network-status ${online ? 'is-online' : 'is-offline'}`}>
          {online ? 'Online' : 'Offline'}
        </span>

        {admin ? (
          <button className="admin-pill" onClick={signOut}>
            <span className="online-dot"/> Admin <LogOut size={14}/>
          </button>
        ) : (
          <button className="login-link" onClick={() => setLoginOpen(true)}>
            <LockKeyhole size={14}/> Admin
          </button>
        )}
      </div>
    </header>

    <main className="main-content">
      <section className="hero">
        <div className="eyebrow"><span/> A LITTLE SKY FULL OF LOVE <span/></div>
        <h1>Every day, <em>still you.</em></h1>
        <p className="hero-copy">
          Satu hari, satu cerita. Sebuah tempat kecil untuk menyimpan<br className="desktop-break"/>
          hal-hal yang selalu ingin disampaikan kepada Tifa.
        </p>
        <div className="hero-signature">
          <span className="signature-line"/> made with <Heart size={12} fill="currentColor"/>
          and all my heart <span className="signature-line"/>
        </div>
      </section>

      {!isSupabaseConfigured && (
        <div className="setup-warning">
          <LockKeyhole size={17}/>
          <div>
            <b>Database belum terhubung.</b>
            <span>Website ini perlu konfigurasi Supabase sebelum catatan bisa disimpan. Ikuti README di paket project.</span>
          </div>
        </div>
      )}

      <section className="stats-grid">
        <Stat icon={<CalendarDays/>} label="Hari tersimpan" value={filled} detail={`dari ${totalDays} hari di ${year}`} />
        <Stat icon={<Cloud/>} label="Hari tanpa catatan" value={Math.max(0,totalDays-filled)} detail="kosong bukan berarti kurang sayang" />
        <Stat icon={<Sparkles/>} label="Perjalanan terisi" value={`${percent}%`} detail="setiap catatan punya arti" />
        <Stat icon={<Heart/>} label="Streak saat ini" value={`${streak} hari`} detail="hari berturut-turut menulis" />
      </section>

      
      {!admin && (
        <section className="latest-card">
          <div className="latest-icon"><Bell size={18}/></div>
          <div className="latest-text">
            <span className="mini-label">LOVE NOTE NOTIFICATIONS</span>
            <h3>{pushEnabled ? 'Notifikasi sudah aktif 💙' : 'Jangan lewatkan catatan baru'}</h3>
            <p>
              {pushEnabled
                ? 'Kamu akan mendapat kabar saat ada catatan cinta baru.'
                : 'Aktifkan notifikasi agar tahu saat ada cerita baru dari Rey.'}
            </p>
          </div>
          {!pushEnabled && (
            <button className="text-button" onClick={enableNotifications} disabled={pushBusy || !online}>
              {pushBusy ? <LoaderCircle size={15} className="spin"/> : 'Aktifkan'}
            </button>
          )}
        </section>
      )}

            <section className="daily-question-card">
        <div className="daily-question-header">
          <span className="mini-label">TODAY'S LITTLE QUESTION</span>
          <span className="daily-question-date">
            {dailyQuestion?.question_date || ''}
          </span>
        </div>

        <h2>Pertanyaan hari ini 💙</h2>

        {dailyQuestionLoading ? (
          <p>Menyiapkan pertanyaan...</p>
        ) : dailyQuestion ? (
          <>
            <h3>{dailyQuestion.question_text}</h3>

            <form onSubmit={submitDailyAnswer}>
              <textarea
                value={dailyAnswerDraft}
                onChange={e => setDailyAnswerDraft(e.target.value)}
                placeholder="Tulis jawabanmu di sini..."
                rows={4}
                maxLength={2000}
                disabled={!online || dailyAnswerBusy}
              />

              <div className="reply-form-bottom">
                <span>{dailyAnswerDraft.length}/2000</span>
                <button
                  className="save-button"
                  type="submit"
                  disabled={!dailyAnswerDraft.trim() || !online || dailyAnswerBusy}
                >
                  {dailyAnswerBusy
                    ? <LoaderCircle size={15} className="spin"/>
                    : <Heart size={14}/>}
                  Simpan jawaban
                </button>
              </div>
            </form>

            <div className="daily-answers">
              {dailyAnswers.length === 2 ? (
                dailyAnswers.map(answer => (
                  <article className="daily-answer-item" key={answer.id}>
                    <b>{answer.author_role === 'admin' ? 'Rey' : 'Tifa'}</b>
                    <p>{answer.answer_text}</p>
                  </article>
                ))
              ) : (
                <p className="replies-empty">
                  Jawaban pasangan masih terkunci. Keduanya harus menjawab dulu. 🩵
                </p>
              )}
            </div>
                        <button
              className="text-button"
              type="button"
              onClick={loadDailyArchive}
              disabled={dailyArchiveLoading}
            >
              {dailyArchiveLoading ? 'Memuat arsip...' : 'Lihat arsip pertanyaan'}
            </button>

            {dailyArchiveOpen && (
              <div className="daily-archive">
                <div className="daily-archive-header">
                  <h3>Arsip pertanyaan 💙</h3>
                  <button
                    type="button"
                    className="text-button"
                    onClick={() => {
                      setDailyArchiveOpen(false)
                      setDailyArchiveDate(null)
                      setDailyArchiveAnswers([])
                    }}
                  >
                    Tutup
                  </button>
                </div>

                {dailyArchive.map(item => (
                  <button
                    type="button"
                    className="daily-archive-date"
                    key={item.question_date}
                    onClick={() => openDailyArchiveDate(item.question_date)}
                  >
                    {item.question_date}
                  </button>
                ))}

                {dailyArchiveDate && (
                  <div className="daily-archive-detail">
                    <h4>
                      {dailyArchive.find(
                        item => item.question_date === dailyArchiveDate
                      )?.question_text}
                    </h4>

                    {dailyArchiveLoading ? (
                      <p>Memuat jawaban...</p>
                    ) : (
                      <>
                        {dailyArchiveAnswers.map(answer => (
                          <article
                            className="daily-answer-item"
                            key={answer.id}
                          >
                            <b>
                              {answer.author_role === 'admin' ? 'Rey' : 'Tifa'}
                            </b>
                            <p>{answer.answer_text}</p>
                          </article>
                        ))}

                        {dailyArchiveAnswers.length < 2 && (
                          <p className="replies-empty">
                            Jawaban pasangan masih terkunci. 🩵
                          </p>
                        )}
                      </>
                    )}
                  </div>
                )}
              </div>
            )}
          </>
        ) : (
          <p>Pertanyaan hari ini belum tersedia.</p>
        )}
      </section>

      <section className="calendar-section">
        <div className="section-heading">
          <div>
            <span className="mini-label">YOUR LOVE JOURNAL</span>
            <h2>Kalender kenangan</h2>
            <p>Pilih satu tanggal untuk membaca atau menulis ceritamu.</p>
          </div>
          <div className="calendar-legend">
            <span><i className="legend-filled"/> Ada cerita</span>
            <span><i className="legend-today"/> Hari ini</span>
          </div>
        </div>

        <div className="calendar-card">
          <div className="calendar-toolbar">
            <button className="month-arrow" onClick={() => moveMonth(-1)} aria-label="Bulan sebelumnya"><ChevronLeft/></button>
            <div className="month-title"><strong>{MONTHS[month]}</strong><span>{year}</span></div>
            <button className="month-arrow" onClick={() => moveMonth(1)} aria-label="Bulan berikutnya"><ChevronRight/></button>
          </div>

          <div className="calendar-grid">
            {DAY_NAMES.map(d => <div className="weekday" key={d}>{d}</div>)}

            {cells.map((day,i) => {
              if (!day) return <div className="day-cell empty" key={`e${i}`}/>

              const key = `${year}-${pad(month+1)}-${pad(day)}`
              const hasEntry = Boolean(entries[key])
              const isToday = key === todayKey()

              return (
                <button
                  key={key}
                  className={`day-cell ${hasEntry?'has-entry':''} ${isToday?'is-today':''}`}
                  onClick={() => openDate(day)}
                  aria-label={`${day} ${MONTHS[month]}${hasEntry?', sudah ada catatan':''}`}
                >
                  <span className="day-number">{day}</span>
                  {hasEntry && <span className="day-heart"><Heart size={10} fill="currentColor"/></span>}
                  {isToday && <span className="today-dot"/>}
                </button>
              )
            })}
          </div>

          <div className="calendar-footer">
            <span><Cloud size={14}/> Semua kenangan tersimpan di langit kecil ini.</span>
            <button onClick={() => setView(new Date(now.getFullYear(),now.getMonth(),1))}>Kembali ke hari ini</button>
          </div>
        </div>
      </section>

      <section className="journey-section">
        <div className="section-heading compact">
          <div>
            <span className="mini-label">A YEAR IN LITTLE MOMENTS</span>
            <h2>Jejak setiap bulan</h2>
            <p>Perjalanan rasa sayang, tanpa menghitung hari yang kosong sebagai kekurangan.</p>
          </div>
        </div>

        <div className="months-card">
          {monthlyCounts.map((m,i) => (
            <div className={`month-progress ${m.complete?'month-complete':''}`} key={m.name}>
              <div className="month-progress-top">
                <span>{m.name}</span>
                <b>{m.count}/{m.total}</b>
                {m.complete && <Check size={13}/>}
              </div>
              <div className="progress-track">
                <span style={{width:`${Math.min(100,m.count/m.total*100)}%`}}/>
              </div>
            </div>
          ))}
        </div>
      </section>

      <section className="latest-card">
        <div className="latest-icon"><Heart size={18} fill="currentColor"/></div>
        <div className="latest-text">
          <span className="mini-label">THE LATEST LITTLE LOVE NOTE</span>
          <h3>{latest ? prettyDate(latest) : 'Belum ada cerita yang ditulis'}</h3>
          <p>
            {latest
              ? (entries[latest].content.length > 150 ? `${entries[latest].content.slice(0,150)}…` : entries[latest].content)
              : 'Mungkin hari ini adalah hari pertama dari banyak cerita yang akan datang.'}
          </p>
        </div>
        {latest && (
          <button className="text-button" onClick={() => {
            setModalDate(latest)
            setDraft(entries[latest].content)
            setEditing(false)
          }}>
            Baca catatan <ChevronRight size={15}/>
          </button>
        )}
      </section>

      <footer>
        <div className="footer-heart"><Heart size={13} fill="currentColor"/></div>
        <p>Somewhere under the same sky, <b>you are loved.</b></p>
        <span>365 DAYS OF LOVING TIFA · {year}</span>
      </footer>
    </main>

    {modalDate && (
      <div className="overlay" onMouseDown={e => {
        if(e.target===e.currentTarget) setModalDate(null)
      }}>
        <div className="entry-modal">
          <button className="close-modal" onClick={() => setModalDate(null)} aria-label="Tutup">
            <X size={19}/>
          </button>

          <div className="modal-sky"><Cloud/><span>ONE DAY, ONE LITTLE STORY</span></div>
          <div className="modal-date">{prettyDate(modalDate)}</div>
          <h2>Seberapa besar kamu<br/><em>menyayangi Tifa</em> hari ini?</h2>

          {canEdit ? (
            <>
              <p className="modal-hint">Tulis saja semuanya. Tidak ada batasan untuk rasa yang ingin disampaikan.</p>
              <textarea autoFocus value={draft} onChange={e => setDraft(e.target.value)} placeholder="hari ini, aku menyayanginya..." rows={7}/>
              <div className="modal-bottom">
                <span>{draft.length.toLocaleString('id-ID')} karakter</span>
                <button className="save-button" disabled={!draft.trim() || busy || !isSupabaseConfigured} onClick={saveEntry}>
                  {busy ? <LoaderCircle className="spin" size={16}/> : <Save size={16}/>} Simpan catatan
                </button>
              </div>
            </>
          ) : (
            <>
              <article className="entry-content">{selectedEntry?.content}</article>
              <div className="entry-meta">
                Ditulis {selectedEntry?.created_at
                  ? new Intl.DateTimeFormat('id-ID',{dateStyle:'long'}).format(new Date(selectedEntry.created_at))
                  : 'pada hari itu'}
              </div>

                                {admin && readReceipts.some(receipt =>
                  receipt.target_type === 'entry' &&
                  receipt.reader_role === 'visitor'
                ) && (
                  <div className="read-status">✓ Dibaca Tifa</div>
                )}
              
                            <section className="replies-panel">
                <div className="replies-heading">
                  <div>
                    <span className="mini-label">A LITTLE SPACE FOR TWO</span>
                    <h3>Balasan untuk catatan ini</h3>
                  </div>
                  <span className="replies-count">{replies.length}</span>
                </div>

                {repliesLoading && <p className="replies-empty">Memuat percakapan...</p>}

                {!repliesLoading && replies.length === 0 && (
                  <p className="replies-empty">Belum ada balasan. Tifa bisa mulai dari sini. 🩵</p>
                )}

                <div className="replies-list">
                  {replies.map(reply => (
                    <article className={'reply-item ' + (reply.author_role === 'admin' ? 'reply-from-admin' : 'reply-from-visitor')} key={reply.id}>
                      <div className="reply-meta">
                        <b>{reply.author_role === 'admin' ? 'Rey' : 'Tifa'}</b>
                        <time>
                          {new Intl.DateTimeFormat('id-ID', {
                            day: 'numeric',
                            month: 'short',
                            hour: '2-digit',
                            minute: '2-digit'
                          }).format(new Date(reply.created_at))}
                        </time>
                      </div>
                      <p>{reply.content}</p>
                                            {readReceipts.some(receipt =>
                        receipt.target_type === 'reply' &&
                        receipt.reply_id === reply.id &&
                        receipt.reader_role === (reply.author_role === 'admin' ? 'visitor' : 'admin')
                      ) && (
                        <div className="read-status">
                          ✓ Dibaca {reply.author_role === 'admin' ? 'Tifa' : 'Rey'}
                        </div>
                      )}
                    </article>
                  ))}
                </div>

                <form className="reply-form" onSubmit={sendReply}>
                  <textarea
                    value={replyDraft}
                    onChange={e => setReplyDraft(e.target.value)}
                    placeholder={admin ? 'Tulis balasan untuk Tifa...' : 'Tulis balasan untuk Rey...'}
                    rows={3}
                    maxLength={2000}
                    disabled={!online || replyBusy}
                  />
                  <div className="reply-form-bottom">
                    <span>{replyDraft.length}/2000</span>
                    <button className="save-button" type="submit" disabled={!replyDraft.trim() || !online || replyBusy}>
                      {replyBusy ? <LoaderCircle className="spin" size={15}/> : <Heart size={14}/>}
                      Kirim balasan
                    </button>
                  </div>
                  {!online && <p className="replies-offline">Balasan membutuhkan koneksi internet.</p>}
                </form>
              </section>
              {admin && (
                <div className="admin-entry-actions">
                  <button className="edit-button" onClick={() => setEditing(true)}><Pencil size={14}/> Edit catatan</button>
                  <button className="delete-button" onClick={deleteEntry}><Trash2 size={14}/> Hapus</button>
                </div>
              )}
            </>
          )}

          {editing && selectedEntry && (
            <div className="editing-note">Mode edit aktif. Simpan untuk memperbarui catatan tanggal ini.</div>
          )}

          {!selectedEntry && !admin && (
            <p className="visitor-note">Belum ada catatan untuk tanggal ini.</p>
          )}
        </div>
      </div>
    )}

    {loginOpen && (
      <div className="overlay" onMouseDown={e => {
        if(e.target===e.currentTarget) setLoginOpen(false)
      }}>
        <form className="login-modal" onSubmit={signIn}>
          <button type="button" className="close-modal" onClick={() => setLoginOpen(false)}>
            <X size={19}/>
          </button>
          <div className="login-icon"><LockKeyhole/></div>
          <span className="mini-label">PRIVATE ACCESS</span>
          <h2>Welcome back.</h2>
          <p>Masuk untuk mengelola catatan harianmu.</p>

          <label>Email
            <input type="email" value={email} onChange={e => setEmail(e.target.value)} required placeholder="email admin"/>
          </label>
          <label>Password
            <input type="password" value={password} onChange={e => setPassword(e.target.value)} required placeholder="password"/>
          </label>

          <button className="save-button login-submit" disabled={busy}>
            {busy ? <LoaderCircle className="spin" size={16}/> : <LockKeyhole size={15}/>} Masuk sebagai admin
          </button>
        </form>
      </div>
    )}

        {updateInfo && !updateDismissed && (
      <div className="overlay">
        <div className="login-modal" role="dialog" aria-modal="true">
          <div className="login-icon"><Cloud /></div>
          <span className="mini-label">PEMBARUAN APLIKASI</span>
          <h2>Versi baru tersedia 🩵</h2>
          <p>Sayang Aku Ga? versi {updateInfo.version} sudah siap dipasang.</p>

          {updateInfo.changelog && (
            <div className="entry-content" style={{ whiteSpace: 'pre-wrap', margin: '16px 0' }}>
              {updateInfo.changelog}
            </div>
          )}

          <button
            className="save-button login-submit"
            onClick={() => window.open(updateInfo.downloadUrl, '_system')}
          >
            Update Sekarang
          </button>

          <button
            className="text-button"
            style={{ width: '100%', justifyContent: 'center', marginTop: 12 }}
            onClick={() => setUpdateDismissed(true)}
          >
            Nanti Saja
          </button>
        </div>
      </div>
    )}
    
    {notice && (
      <div className={`toast ${notice.type}`}>
        <span>{notice.type==='success'?'✓':'!'}</span>{notice.message}
      </div>
    )}

    {loading && isSupabaseConfigured && <div className="loading-bar"><span/></div>}
  </div>
}

function Stat({icon,label,value,detail}) {
  return (
    <div className="stat-card">
      <div className="stat-icon">{icon}</div>
      <div className="stat-label">{label}</div>
      <div className="stat-value">{value}</div>
      <div className="stat-detail">{detail}</div>
    </div>
  )
}

export default App
