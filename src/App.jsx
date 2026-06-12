import './App.css'
import { useEffect, useMemo, useRef, useState } from 'react'

const STORAGE_KEY = 'study-tracker:v1'
const LANG_KEY = 'study-tracker:lang'

const STRINGS = {
  en: {
    appTitle: 'Study Tracker',
    appSubtitle: 'Timer + notes with localStorage persistence.',
    spaceHint: 'Space: start/finish',
    clear: 'Clear',
    clearAllTitle: 'Clear all saved data',

    todaySessions: "Today’s sessions",
    logged: 'logged',
    emptyToday: 'No sessions yet today. Start the timer to log one.',
    delete: 'Delete',
    noNotes: '— No notes —',

    timer: 'Timer',
    thisWeek: 'This week',
    running: 'Running',
    idle: 'Idle',
    enterNotesWhileRunning: 'Enter notes while the timer runs',
    finishAndLog: 'Finish and log this session',
    startTimer: 'Start timer',
    finish: 'Finish',
    start: 'Start',
    reset: 'Reset',
    resetTitle: 'Reset timer / clear draft',
    log: 'Log',
    finishSessionTitle: 'Finish session',

    notes: 'Notes',
    notesPlaceholder: 'What did you study? Key ideas, problems solved, links…',

    tags: 'Tags (comma-separated)',
    tagsPlaceholder: 'e.g. math, biology, chapter 3',

    selectedSession: 'Selected session',
    stats: 'Stats',
    totalWeek: 'Total week',
    studiedToday: 'Studied today',
    sessionsToday: 'Sessions today',
    studiedThisWeek: 'Studied this week',
    sessionsWeek: 'Sessions week',
    tip: 'Tip: Click a session to preview details. Timer persists across refresh.',
  },
  ar: {
    appTitle: 'متتبع الدراسة',
    appSubtitle: 'مؤقت + ملاحظات مع حفظ تلقائي في localStorage.',
    spaceHint: 'مسافة: بدء/إيقاف',
    clear: 'مسح',
    clearAllTitle: 'مسح كل البيانات المحفوظة',

    todaySessions: 'جلسات اليوم',
    logged: 'تم تسجيلها',
    emptyToday: 'لا توجد جلسات حتى الآن اليوم. ابدأ المؤقت لتسجيل واحدة.',
    delete: 'حذف',
    noNotes: '— لا توجد ملاحظات —',

    timer: 'المؤقت',
    thisWeek: 'هذا الأسبوع',
    running: 'يعمل',
    idle: 'متوقف',
    enterNotesWhileRunning: 'أدخل الملاحظات أثناء تشغيل المؤقت',
    finishAndLog: 'إيقاف وتسجيل هذه الجلسة',
    startTimer: 'بدء المؤقت',
    finish: 'إنهاء',
    start: 'بدء',
    reset: 'إعادة ضبط',
    resetTitle: 'إعادة ضبط المؤقت / مسح المسودة',
    log: 'تسجيل',
    finishSessionTitle: 'إنهاء الجلسة',

    notes: 'ملاحظات',
    notesPlaceholder: 'ماذا درست؟ أفكار رئيسية، مسائل محلولة، روابط…',

    tags: 'وسوم (مفصولة بفواصل)',
    tagsPlaceholder: 'مثال: رياضيات، أحياء، الفصل 3',

    selectedSession: 'الجلسة المحددة',
    stats: 'الإحصائيات',
    totalWeek: 'إجمالي الأسبوع',
    studiedToday: 'تمت الدراسة اليوم',
    sessionsToday: 'عدد الجلسات اليوم',
    studiedThisWeek: 'تمت الدراسة هذا الأسبوع',
    sessionsWeek: 'عدد الجلسات هذا الأسبوع',
    tip: 'نصيحة: اضغط على جلسة لعرض التفاصيل. يبقى المؤقت محفوظًا بعد تحديث الصفحة.',
  },
}


function clamp(n, min, max) {
  return Math.max(min, Math.min(max, n))
}

function formatHMS(totalSec) {
  const sec = Math.max(0, Math.floor(totalSec))
  const h = Math.floor(sec / 3600)
  const m = Math.floor((sec % 3600) / 60)
  const s = sec % 60
  if (h > 0) return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
  return `${m}:${String(s).padStart(2, '0')}`
}

function pad2(n) {
  return String(n).padStart(2, '0')
}

function formatDate(ts) {
  const d = new Date(ts)
  const yyyy = d.getFullYear()
  const mm = pad2(d.getMonth() + 1)
  const dd = pad2(d.getDate())
  return `${yyyy}-${mm}-${dd}`
}

function startOfLocalDay(ts = Date.now()) {
  const d = new Date(ts)
  d.setHours(0, 0, 0, 0)
  return d.getTime()
}

function startOfLocalWeek(ts = Date.now()) {
  // Monday-based week
  const d = new Date(ts)
  const day = d.getDay() // 0 Sun ... 6 Sat
  const diff = (day === 0 ? -6 : 1) - day
  d.setDate(d.getDate() + diff)
  d.setHours(0, 0, 0, 0)
  return d.getTime()
}

function safeJsonParse(value, fallback) {
  try {
    return JSON.parse(value)
  } catch {
    return fallback
  }
}

function uid() {
  return Math.random().toString(16).slice(2) + Date.now().toString(16)
}

function normalizeTags(input) {
  const parts = String(input)
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)
  // Deduplicate while preserving order
  const seen = new Set()
  const out = []
  for (const p of parts) {
    const key = p.toLowerCase()
    if (!seen.has(key)) {
      seen.add(key)
      out.push(p)
    }
  }
  return out
}

export default function App() {
  const [sessions, setSessions] = useState([])
  const [lang, setLang] = useState(() => {
    const raw = localStorage.getItem(LANG_KEY)
    return raw === 'ar' || raw === 'en' ? raw : 'en'
  })

  const [running, setRunning] = useState({ startedAt: null })
  const [notes, setNotes] = useState('')
  const [tagInput, setTagInput] = useState('')
  const [startError, setStartError] = useState('')

  const [selectedId, setSelectedId] = useState(null)
  const [nowTick, setNowTick] = useState(Date.now())

  const intervalRef = useRef(null)

  useEffect(() => {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return
    const parsed = safeJsonParse(raw, null)
    if (!parsed) return


    if (Array.isArray(parsed.sessions)) setSessions(parsed.sessions)

    // If an old session draft existed, keep it. Categories/Tags gating is enforced on start.

    // Restore an in-progress session (best-effort)

    if (parsed.running && typeof parsed.running.startedAt === 'number') {
      setRunning({ startedAt: parsed.running.startedAt })
      setNotes(parsed.running.notes || '')
      setTagInput(parsed.running.tagsInput || '')
    }

  }, [])

  useEffect(() => {
    const payload = {
      sessions,
      running: running.startedAt
        ? {
            startedAt: running.startedAt,
            notes,
            tagsInput: tagInput,
          }
        : null,
    }

    localStorage.setItem(STORAGE_KEY, JSON.stringify(payload))
  }, [sessions, running, notes, tagInput])

  useEffect(() => {
    localStorage.setItem(LANG_KEY, lang)
    document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr'
    document.documentElement.lang = lang
  }, [lang])


  useEffect(() => {
    if (running.startedAt) {
      if (intervalRef.current) return
      intervalRef.current = window.setInterval(() => setNowTick(Date.now()), 250)
    } else {
      if (intervalRef.current) {
        window.clearInterval(intervalRef.current)
        intervalRef.current = null
      }
    }
    return () => {
      if (intervalRef.current) {
        window.clearInterval(intervalRef.current)
        intervalRef.current = null
      }
    }
  }, [running.startedAt])

  const runningElapsedSec = useMemo(() => {
    if (!running.startedAt) return 0
    return (nowTick - running.startedAt) / 1000
  }, [nowTick, running.startedAt])

  const todayStart = useMemo(() => startOfLocalDay(nowTick), [nowTick])
  const weekStart = useMemo(() => startOfLocalWeek(nowTick), [nowTick])

  const { totalTodaySec, totalWeekSec, sessionsTodayCount, sessionsWeekCount } = useMemo(() => {
    let tToday = 0
    let tWeek = 0
    let cToday = 0
    let cWeek = 0

    for (const s of sessions) {
      const endTs = typeof s.endedAt === 'number' ? s.endedAt : s.startedAt
      const duration = typeof s.durationSec === 'number' ? s.durationSec : 0
      if (endTs >= todayStart) {
        cToday += 1
        tToday += duration
      }
      if (endTs >= weekStart) {
        cWeek += 1
        tWeek += duration
      }
    }
    return {
      totalTodaySec: tToday,
      totalWeekSec: tWeek,
      sessionsTodayCount: cToday,
      sessionsWeekCount: cWeek,
    }
  }, [sessions, todayStart, weekStart])

  const selectedSession = useMemo(() => sessions.find((s) => s.id === selectedId) || null, [sessions, selectedId])

  function startTimer() {
    if (running.startedAt) return

    const categories = normalizeTags(tagInput)
    if (!categories.length) {
      setStartError(lang === 'ar' ? 'أضف وسمًا/وسومًا قبل البدء.' : 'Add at least one tag before starting.')
      return
    }

    setStartError('')
    const startedAt = Date.now()
    setRunning({ startedAt })
    setNotes((prev) => prev) // keep any draft notes
    setTagInput((prev) => prev)
  }


  function pauseTimer() {
    if (!running.startedAt) return
    // Treat pause as finishing a session (simple UX)
    finishSession()
  }

  function resetTimer() {
    if (!running.startedAt) {
      setNotes('')
      setTagInput('')
      setStartError('')
      setSelectedId(null)
      return
    }
    setRunning({ startedAt: null })
    setNotes('')
    setTagInput('')
    setStartError('')
  }


  function finishSession() {
    const startedAt = running.startedAt
    if (!startedAt) return

    const endedAt = Date.now()
    const durationSec = clamp((endedAt - startedAt) / 1000, 0, 24 * 3600)

    const newSession = {
      id: uid(),
      startedAt,
      endedAt,
      durationSec,
      notes: notes.trim(),
      tags: normalizeTags(tagInput),
    }


    setSessions((prev) => [newSession, ...prev].slice(0, 500))
    setSelectedId(newSession.id)
    setRunning({ startedAt: null })
    setNotes('')
    setTagInput('')
    setNowTick(Date.now())
  }

  function clearAll() {
    const ok = window.confirm('Clear all study sessions and timer drafts?')
    if (!ok) return
    setSessions([])
    setRunning({ startedAt: null })
    setNotes('')
    setTagInput('')
    setSelectedId(null)
    localStorage.removeItem(STORAGE_KEY)
  }

  function deleteSession(id) {
    setSessions((prev) => prev.filter((s) => s.id !== id))
    if (selectedId === id) setSelectedId(null)
  }

  const sessionsSorted = useMemo(() => sessions.slice().sort((a, b) => b.endedAt - a.endedAt), [sessions])
  const todaySessions = useMemo(() => sessionsSorted.filter((s) => (s.endedAt ?? s.startedAt) >= todayStart), [sessionsSorted, todayStart])

  const t = STRINGS[lang]

  return (
    <div className="app" dir={lang === 'ar' ? 'rtl' : 'ltr'} lang={lang}>

      <div className="shell">
        <div className="header">
          <div className="brand">
              <div className="brandTitle">
              <span className="logoDot" aria-hidden="true" />
              <h1>{t.appTitle}</h1>
            </div>
            <p className="brandSubtitle">{t.appSubtitle}</p>
          </div>
          <div className="headerActions">
            <span className="kbdHint">{t.spaceHint}</span>
            <button
              className="btn"
              onClick={() => setLang((prev) => (prev === 'ar' ? 'en' : 'ar'))}
              title="Toggle language"
              aria-label="Toggle language"
              style={{ padding: '10px 12px' }}
            >
              {lang === 'ar' ? 'English' : 'العربية'}
            </button>
            <button className="btn btnDanger" onClick={clearAll} title={t.clearAllTitle}>
              {t.clear}
            </button>
          </div>
        </div>


        <div className="grid">
          {/* Left: session list */}
          <section className="card">
            <div className="cardInner">
              <div className="cardHeader">
                <h2 className="cardTitle">Today’s sessions</h2>
                <span className="pill">{sessionsTodayCount} logged</span>
              </div>

              <div className="list" role="list">
                {todaySessions.length === 0 ? (
                  <div className="empty">{t.emptyToday}</div>
                ) : (
                  todaySessions.map((s) => {

                    const isSelected = s.id === selectedId
                    return (
                      <div
                        key={s.id}
                        className={`sessionItem ${isSelected ? 'sessionItemSelected' : ''}`}
                        role="listitem"
                        tabIndex={0}
                        onClick={() => setSelectedId(s.id)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') setSelectedId(s.id)
                        }}
                      >
                        <div className="sessionTop">
                          <div className="sessionMeta">
                            <div className="sessionDate">{formatDate(s.endedAt)}</div>
                          <div className="sessionDuration">{formatHMS(s.durationSec)} {t.logged}</div>

                          </div>
                          <button
                            className="btn btnSmall"
                            onClick={(e) => {
                              e.stopPropagation()
                              deleteSession(s.id)
                            }}
                            title="Delete session"
                          >
                            Delete
                          </button>
                        </div>
                        <div className="notesPreview">{s.notes ? s.notes : t.noNotes}</div>

                        {s.tags?.length ? (
                          <div className="tags" aria-label="tags">
                            {s.tags.slice(0, 6).map((t) => (
                              <span key={t} className="tag">
                                {t}
                              </span>
                            ))}
                          </div>
                        ) : null}
                      </div>
                    )
                  })
                )}
              </div>
            </div>
          </section>

          {/* Middle: timer + notes */}
          <section className="card">
            <div className="cardInner">
              <div className="cardHeader">
                <h2 className="cardTitle">{t.timer}</h2>
                <span className="pill">{t.thisWeek}: {sessionsWeekCount} {sessionsWeekCount === 1 ? 'session' : 'sessions'}</span>

              </div>

              <div className="timerWrap">
                <div className="timerFace">
                  <div className="timerFaceInner">
                    <div className="timeText" aria-live="polite">
                      {formatHMS(running.startedAt ? runningElapsedSec : 0)}
                    </div>
                    <div className="status">
                      <div className="statusRow">
                        <span className={`liveDot ${running.startedAt ? 'liveDotLive' : ''}`} aria-hidden="true" />
                        <span>{running.startedAt ? t.running : t.idle}</span>

                      </div>
                      <div className="kbdHint">{t.enterNotesWhileRunning}</div>

                    </div>
                  </div>
                </div>

                <div className="controls">
                  <button
                    className="btn btnPrimary"
                    onClick={running.startedAt ? pauseTimer : startTimer}
                    disabled={false}
                    title={running.startedAt ? t.finishAndLog : t.startTimer}
                  >
                    {running.startedAt ? t.finish : t.start}

                  </button>
                  <button className="btn" onClick={resetTimer} title={t.resetTitle}>
                    {t.reset}
                  </button>
                  <button

                    className="btn"
                    onClick={() => {
                      if (!running.startedAt) return
                      finishSession()
                    }}
                    disabled={!running.startedAt}
                    title={t.finishSessionTitle}
                  >
                    {t.log}
                  </button>

                </div>

                <div>
                <div className="miniRow" style={{ marginBottom: 10 }}>
                    <div style={{ flex: 1 }}>
                      <div className="cardTitle" style={{ marginBottom: 6 }}>
                        {t.notes}
                      </div>

                      <textarea
                        className="textArea"
                        value={notes}
                        onChange={(e) => setNotes(e.target.value)}
                        placeholder={t.notesPlaceholder}

                      />
                    </div>
                  </div>

                  <div className="miniRow">
                    <div style={{ flex: 1 }}>
                      <div className="cardTitle" style={{ marginBottom: 6 }}>
                        Tags (comma-separated)
                      </div>
                      {startError ? (
                        <div style={{ color: 'rgba(255, 77, 109, 0.95)', fontSize: 12, marginBottom: 8 }}>
                          {startError}
                        </div>
                      ) : null}
                      <input
                        className="input"
                        value={tagInput}
                        onChange={(e) => {
                          setStartError('')
                          setTagInput(e.target.value)
                        }}
                        placeholder="e.g. math, biology, chapter 3"

                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            // Keep Enter from submitting forms (there are none) and allow smooth typing.
                            e.preventDefault()
                          }
                        }}
                      />
                    </div>
                  </div>
                </div>

                {selectedSession ? (
                  <div className="card" style={{ background: 'transparent', boxShadow: 'none', borderRadius: 18 }}>
                    <div className="cardInner" style={{ padding: 0 }}>
                      <div style={{ color: 'var(--muted)', fontSize: 12, marginTop: 6 }}>Selected session</div>
                      <div style={{ fontWeight: 800, marginTop: 4 }}>
                        {formatDate(selectedSession.endedAt)} · {formatHMS(selectedSession.durationSec)}
                      </div>
                      {selectedSession.notes ? (
                        <div style={{ marginTop: 8, color: 'rgba(255,255,255,0.78)', fontSize: 13 }}>
                          {selectedSession.notes}
                        </div>
                      ) : null}
                    </div>
                  </div>
                ) : null}
              </div>
            </div>
          </section>

          {/* Right: stats */}
          <aside className="card">
            <div className="cardInner">
              <div className="cardHeader">
                <h2 className="cardTitle">Stats</h2>
                <span className="pill">Total week</span>
              </div>

              <div className="statGrid">
                <div className="stat">
                  <div className="statLabel">Studied today</div>
                  <div className="statValue">{formatHMS(totalTodaySec)}</div>
                </div>
                <div className="stat">
                  <div className="statLabel">Sessions today</div>
                  <div className="statValue">{sessionsTodayCount}</div>
                </div>
                <div className="stat">
                  <div className="statLabel">Studied this week</div>
                  <div className="statValue">{formatHMS(totalWeekSec)}</div>
                </div>
                <div className="stat">
                  <div className="statLabel">Sessions week</div>
                  <div className="statValue">{sessionsWeekCount}</div>
                </div>
              </div>

              <div style={{ marginTop: 10, color: 'var(--muted)', fontSize: 13 }}>
                Tip: Click a session to preview details. Timer persists across refresh.
              </div>
            </div>
          </aside>
        </div>
      </div>

      {/* Keyboard shortcuts */}
      <KeyShortcuts
        enabled={true}
        running={!!running.startedAt}
        onPrimary={() => {
          if (running.startedAt) finishSession()
          else startTimer()
        }}
      />
    </div>
  )
}

function KeyShortcuts({ enabled, running, onPrimary }) {
  useEffect(() => {
    if (!enabled) return
    const handler = (e) => {
      const tag = (e.target && e.target.tagName) || ''
      const isTyping = tag === 'INPUT' || tag === 'TEXTAREA'
      if (isTyping) return

      if (e.key === ' ' || e.code === 'Space') {
        e.preventDefault()
        onPrimary()
      }
    }
    window.addEventListener('keydown', handler)
    return () => window.removeEventListener('keydown', handler)
  }, [enabled, running, onPrimary])

  return null
}

