'use client'
import { useState, useEffect, useMemo } from 'react'
import { useAuth } from '@/contexts/AuthContext'
import { generateClassRollNo } from '@/lib/admitCardHelpers'
import {
  MarksheetClassGroup,
  MarksheetMarksData,
  ExamTermKey,
  detectMarksheetClassGroup,
  getNextPromotedClass,
  createBlankMarksData,
  recomputeMarksheetTotals,
  calculateGradeFromPercentage,
  openMarksheetPrintWindow,
  downloadMarksheetDocx,
} from '@/lib/marksheetHelpers'

const SESSIONS = ['2026-27', '2027-28', '2028-29', '2025-26']
const GRADE_OPTIONS = ['', 'A+', 'A', 'B+', 'B', 'C+', 'C', 'D']

export default function DashboardMarksheetsPage() {
  const { token, tenant } = useAuth()
  const [courses, setCourses] = useState<any[]>([])
  const [selectedCourseId, setSelectedCourseId] = useState('')
  const [session, setSession] = useState('2026-27')
  const [students, setStudents] = useState<any[]>([])
  const [marksheetsByStudent, setMarksheetsByStudent] = useState<Record<string, any>>({})
  const [loading, setLoading] = useState(false)
  const [searchQuery, setSearchQuery] = useState('')
  const [toast, setToast] = useState('')

  // Bulk Publish State
  const [bulkPublishDate, setBulkPublishDate] = useState(new Date().toISOString().split('T')[0])
  const [publishingBulk, setPublishingBulk] = useState(false)

  // Selected Student Editor State
  const [activeStudent, setActiveStudent] = useState<any | null>(null)
  const [rollNo, setRollNo] = useState('')
  const [section, setSection] = useState('A')
  const [issueDate, setIssueDate] = useState(new Date().toISOString().split('T')[0])
  const [promotedTo, setPromotedTo] = useState('')
  const [reopenDate, setReopenDate] = useState('1st April')
  const [publishDate, setPublishDate] = useState(new Date().toISOString().split('T')[0])
  const [marksData, setMarksData] = useState<MarksheetMarksData | null>(null)
  const [saving, setSaving] = useState(false)

  const headers = { Authorization: `Bearer ${token}` }

  const showToast = (msg: string) => {
    setToast(msg)
    setTimeout(() => setToast(''), 4000)
  }

  useEffect(() => {
    if (!token) return
    fetch('/api/courses', { headers })
      .then((r) => r.json())
      .then((d) => {
        if (d.success) setCourses(d.data || [])
      })
      .catch(console.error)
  }, [token])

  const selectedCourse = useMemo(
    () => courses.find((c) => c.id === selectedCourseId) || null,
    [courses, selectedCourseId]
  )

  const classGroup: MarksheetClassGroup = useMemo(
    () => detectMarksheetClassGroup(selectedCourse?.name || ''),
    [selectedCourse]
  )

  const loadClassData = async (courseId: string, sess: string) => {
    if (!courseId || !token) {
      setStudents([])
      setMarksheetsByStudent({})
      return
    }
    setLoading(true)
    try {
      const [stuRes, msRes] = await Promise.all([
        fetch(`/api/students?courseId=${courseId}&status=ACTIVE`, { headers }).then((r) => r.json()),
        fetch(`/api/marksheets?courseId=${courseId}&session=${encodeURIComponent(sess)}`, { headers }).then((r) => r.json()),
      ])

      if (stuRes.success) {
        const list = (stuRes.data || [])
          .filter((s: any) => !s.tcGenerated)
          .sort((a: any, b: any) => (a.fullName || '').localeCompare(b.fullName || ''))
        setStudents(list)
      }
      if (msRes.success) {
        const map: Record<string, any> = {}
        for (const ms of msRes.data || []) {
          map[ms.studentId] = ms
        }
        setMarksheetsByStudent(map)
      }
    } catch (err) {
      console.error(err)
    }
    setLoading(false)
  }

  useEffect(() => {
    if (selectedCourseId && token) {
      setActiveStudent(null)
      loadClassData(selectedCourseId, session)
    }
  }, [selectedCourseId, session, token])

  const openStudentMarksheet = (stu: any, idx: number) => {
    const existing = marksheetsByStudent[stu.id]
    const defaultRoll = generateClassRollNo(selectedCourse?.name || '', idx)
    setActiveStudent(stu)
    setRollNo(existing?.rollNo || defaultRoll)
    setSection(existing?.section || stu.batchName || 'A')
    setIssueDate(existing?.issueDate || new Date().toISOString().split('T')[0])
    setPromotedTo(existing?.promotedTo || getNextPromotedClass(selectedCourse?.name || ''))
    setReopenDate(existing?.reopenDate || '1st April')
    setPublishDate(
      existing?.publishDate
        ? new Date(existing.publishDate).toISOString().split('T')[0]
        : new Date().toISOString().split('T')[0]
    )

    if (existing?.marksData) {
      setMarksData(existing.marksData)
    } else {
      setMarksData(createBlankMarksData(selectedCourse?.subjects || [], classGroup))
    }
  }

  const computed = useMemo(() => {
    if (!marksData) return null
    return recomputeMarksheetTotals(marksData, classGroup)
  }, [marksData, classGroup])

  const updatePrePrimaryMark = (subj: string, term: ExamTermKey, field: 'written' | 'oral', val: string) => {
    if (!marksData) return
    setMarksData({
      ...marksData,
      prePrimaryMarks: {
        ...marksData.prePrimaryMarks,
        [subj]: {
          ...marksData.prePrimaryMarks[subj],
          [term]: {
            ...(marksData.prePrimaryMarks[subj]?.[term] || { written: '', oral: '' }),
            [field]: val,
          },
        },
      },
    })
  }

  const updateStandardMark = (subj: string, term: ExamTermKey, field: 'maxMarks' | 'obtained', val: string) => {
    if (!marksData) return
    setMarksData({
      ...marksData,
      standardMarks: {
        ...marksData.standardMarks,
        [subj]: {
          ...marksData.standardMarks[subj],
          [term]: {
            ...(marksData.standardMarks[subj]?.[term] || { maxMarks: '100', obtained: '' }),
            [field]: val,
          },
        },
      },
    })
  }

  const updateCoGrade = (subj: string, term: ExamTermKey, val: string) => {
    if (!marksData) return
    setMarksData({
      ...marksData,
      coCurricularGrades: {
        ...marksData.coCurricularGrades,
        [subj]: {
          ...(marksData.coCurricularGrades[subj] || { quarterly: '', halfYearly: '', annual: '' }),
          [term]: val,
        },
      },
    })
  }

  const updateSummaryField = (term: ExamTermKey, field: 'rank' | 'remarks', val: string) => {
    if (!marksData) return
    setMarksData({
      ...marksData,
      summary: {
        ...marksData.summary,
        [term]: {
          ...(marksData.summary?.[term] || { result: '', percentage: '', division: '', grade: '', rank: '', remarks: '' }),
          [field]: val,
        },
      },
    })
  }

  const handleSaveMarksheet = async (publishNow?: boolean) => {
    if (!activeStudent || !selectedCourse || !computed) return
    setSaving(true)
    try {
      const existing = marksheetsByStudent[activeStudent.id]
      const isPub = publishNow !== undefined ? publishNow : Boolean(existing?.isPublished)
      const res = await fetch('/api/marksheets', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...headers },
        body: JSON.stringify({
          studentId: activeStudent.id,
          courseId: selectedCourse.id,
          batchId: activeStudent.batchId || null,
          session,
          classGroup,
          rollNo,
          section,
          issueDate,
          promotedTo,
          reopenDate,
          marksData: computed.data,
          isPublished: isPub,
          publishDate: isPub ? publishDate : existing?.publishDate || null,
        }),
      })
      const d = await res.json()
      if (d.success) {
        setMarksheetsByStudent((prev) => ({ ...prev, [activeStudent.id]: d.data }))
        showToast(
          publishNow
            ? `✅ Marksheet saved & scheduled for Parent Portal (${publishDate})!`
            : '✅ Marksheet saved successfully!'
        )
      } else {
        showToast('❌ ' + (d.error || 'Failed to save marksheet'))
      }
    } catch {
      showToast('❌ Network error while saving marksheet')
    }
    setSaving(false)
  }

  const handleBulkPublish = async () => {
    if (!selectedCourseId) return
    const savedCount = Object.keys(marksheetsByStudent).length
    if (savedCount === 0) {
      showToast('⚠️ No saved marksheets found in this class to publish.')
      return
    }
    setPublishingBulk(true)
    try {
      const res = await fetch('/api/marksheets', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', ...headers },
        body: JSON.stringify({
          courseId: selectedCourseId,
          session,
          isPublished: true,
          publishDate: bulkPublishDate,
        }),
      })
      const d = await res.json()
      if (d.success) {
        showToast(`🚀 ${d.count} Marksheet(s) scheduled/published to Parent Portal for ${bulkPublishDate}!`)
        loadClassData(selectedCourseId, session)
      } else {
        showToast('❌ ' + (d.error || 'Failed to publish'))
      }
    } catch {
      showToast('❌ Network error')
    }
    setPublishingBulk(false)
  }

  const filteredStudents = students.filter((s) => {
    if (!searchQuery) return true
    const q = searchQuery.toLowerCase()
    return (
      s.fullName?.toLowerCase().includes(q) ||
      s.scholarNo?.toLowerCase().includes(q) ||
      s.fatherName?.toLowerCase().includes(q)
    )
  })

  const classGroupLabel =
    classGroup === 'PRE_PRIMARY'
      ? 'Pre-Primary Template (Nursery / LKG / UKG — Written 75 + Oral 25)'
      : classGroup === 'PRIMARY'
        ? 'Primary Template (Class 1st–5th — Max 100 / Obtained / Grade)'
        : 'Middle Template (Class 6th–8th — Max 100 / Obtained / Grade)'

  const currentMarksheetPayload = activeStudent && computed && selectedCourse
    ? {
        session,
        classGroup,
        rollNo,
        section,
        issueDate,
        promotedTo,
        reopenDate,
        marksData: computed.data,
      }
    : null

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
      {toast && (
        <div
          style={{
            position: 'fixed',
            top: '24px',
            left: '50%',
            transform: 'translateX(-50%)',
            background: toast.startsWith('✅') || toast.startsWith('🚀') ? '#064e3b' : toast.startsWith('⚠️') ? '#78350f' : '#7f1d1d',
            color: 'white',
            padding: '12px 24px',
            borderRadius: '12px',
            zIndex: 99999,
            fontSize: '13px',
            fontWeight: '700',
            boxShadow: '0 8px 32px rgba(0,0,0,0.5)',
          }}
        >
          {toast}
        </div>
      )}

      {/* Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '12px' }}>
        <div>
          <h1 style={{ fontSize: '22px', fontWeight: '800', color: 'var(--text-primary)', margin: 0 }}>
            📜 Student Marksheets (Class-Group Templates)
          </h1>
          <p style={{ color: 'var(--text-muted)', fontSize: '13px', margin: '4px 0 0' }}>
            Select a class → Click any student → Fill Quarterly, Half Yearly &amp; Annual marks → Save, Download PDF / DOCX &amp; Send to Parent Portal
          </p>
        </div>
      </div>

      {/* Controls Bar */}
      <div
        style={{
          background: 'var(--surface)',
          border: '1px solid var(--border)',
          borderRadius: '16px',
          padding: '16px 20px',
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
          gap: '14px',
          alignItems: 'end',
        }}
      >
        <div>
          <label style={{ fontSize: '12px', fontWeight: '700', color: 'var(--text-muted)', display: 'block', marginBottom: '6px' }}>
            Select Class *
          </label>
          <select
            value={selectedCourseId}
            onChange={(e) => setSelectedCourseId(e.target.value)}
            className="input"
            style={{ width: '100%', padding: '10px 12px', borderRadius: '10px' }}
          >
            <option value="">-- Choose Class --</option>
            {courses.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label style={{ fontSize: '12px', fontWeight: '700', color: 'var(--text-muted)', display: 'block', marginBottom: '6px' }}>
            Academic Session
          </label>
          <select
            value={session}
            onChange={(e) => setSession(e.target.value)}
            className="input"
            style={{ width: '100%', padding: '10px 12px', borderRadius: '10px' }}
          >
            {SESSIONS.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label style={{ fontSize: '12px', fontWeight: '700', color: 'var(--text-muted)', display: 'block', marginBottom: '6px' }}>
            Search Student
          </label>
          <input
            type="text"
            placeholder="🔍 Name, Scholar No..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="input"
            style={{ width: '100%', padding: '10px 12px', borderRadius: '10px' }}
          />
        </div>

        {selectedCourseId && (
          <div style={{ display: 'flex', gap: '8px', alignItems: 'end' }}>
            <div style={{ flex: 1 }}>
              <label style={{ fontSize: '11px', fontWeight: '700', color: 'var(--text-muted)', display: 'block', marginBottom: '6px' }}>
                Parent Portal Send Date
              </label>
              <input
                type="date"
                value={bulkPublishDate}
                onChange={(e) => setBulkPublishDate(e.target.value)}
                className="input"
                style={{ width: '100%', padding: '9px 10px', borderRadius: '10px', fontSize: '12px' }}
              />
            </div>
            <button
              onClick={handleBulkPublish}
              disabled={publishingBulk}
              className="btn btn-primary"
              style={{ padding: '10px 14px', fontSize: '12px', background: 'linear-gradient(135deg, #10b981, #059669)', whiteSpace: 'nowrap' }}
            >
              {publishingBulk ? '⏳...' : '🚀 Send All to Parents'}
            </button>
          </div>
        )}
      </div>

      {selectedCourse && (
        <div
          style={{
            background: 'rgba(99,102,241,0.1)',
            border: '1px solid rgba(99,102,241,0.3)',
            borderRadius: '12px',
            padding: '10px 16px',
            fontSize: '12px',
            fontWeight: '700',
            color: '#a5b4fc',
            display: 'flex',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: '8px',
          }}
        >
          <span>🎨 Active Template: {classGroupLabel}</span>
          <span>📚 Subjects from Class: {(selectedCourse.subjects || []).filter(Boolean).join(', ') || 'Default'}</span>
        </div>
      )}

      {/* Main Split View: Student List + Marksheet Editor */}
      {!selectedCourseId ? (
        <div style={{ background: 'var(--surface-2)', border: '1px dashed var(--border)', borderRadius: '16px', padding: '50px 20px', textAlign: 'center', color: 'var(--text-muted)' }}>
          <div style={{ fontSize: '42px', marginBottom: '10px' }}>📜</div>
          <div style={{ fontSize: '15px', fontWeight: '700', color: 'var(--text-primary)' }}>Select a Class to Load Students</div>
          <div style={{ fontSize: '13px', marginTop: '4px' }}>Marksheet template will automatically adapt to Pre-Primary, Primary, or Middle class group.</div>
        </div>
      ) : loading ? (
        <div style={{ textAlign: 'center', padding: '40px', color: 'var(--text-muted)' }}>Loading class students &amp; marksheets...</div>
      ) : (
        <div style={{ display: 'grid', gridTemplateColumns: activeStudent ? '320px 1fr' : '1fr', gap: '18px', alignItems: 'start' }}>
          {/* Student List */}
          <div style={{ background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: '16px', overflow: 'hidden' }}>
            <div style={{ padding: '14px 16px', borderBottom: '1px solid var(--border)', fontWeight: '800', fontSize: '13px', display: 'flex', justifyContent: 'space-between' }}>
              <span>👨‍🎓 {selectedCourse?.name} Students ({filteredStudents.length})</span>
              <span style={{ color: '#10b981' }}>{Object.keys(marksheetsByStudent).length} Saved</span>
            </div>
            <div style={{ maxHeight: '72vh', overflowY: 'auto', display: 'flex', flexDirection: 'column' }}>
              {filteredStudents.map((stu, idx) => {
                const ms = marksheetsByStudent[stu.id]
                const isActive = activeStudent?.id === stu.id
                const statusBadge = ms?.isPublished
                  ? ms.publishDate && new Date(ms.publishDate) > new Date()
                    ? { label: `Scheduled ${new Date(ms.publishDate).toLocaleDateString('en-IN')}`, color: '#f59e0b', bg: 'rgba(245,158,11,0.15)' }
                    : { label: 'Published ✓', color: '#10b981', bg: 'rgba(16,185,129,0.15)' }
                  : ms
                    ? { label: 'Saved Draft', color: '#6366f1', bg: 'rgba(99,102,241,0.15)' }
                    : { label: 'Pending', color: '#94a3b8', bg: 'rgba(148,163,184,0.12)' }

                return (
                  <button
                    key={stu.id}
                    type="button"
                    onClick={() => openStudentMarksheet(stu, idx)}
                    style={{
                      textAlign: 'left',
                      padding: '12px 14px',
                      border: 'none',
                      borderBottom: '1px solid var(--border)',
                      background: isActive ? 'rgba(99,102,241,0.15)' : 'transparent',
                      cursor: 'pointer',
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      gap: '10px',
                    }}
                  >
                    <div>
                      <div style={{ fontSize: '13px', fontWeight: '800', color: 'var(--text-primary)' }}>{stu.fullName}</div>
                      <div style={{ fontSize: '11px', color: 'var(--text-muted)', marginTop: '2px' }}>
                        Adm: {stu.scholarNo || '—'} · Roll: {ms?.rollNo || generateClassRollNo(selectedCourse?.name || '', idx)}
                      </div>
                    </div>
                    <span
                      style={{
                        fontSize: '10px',
                        fontWeight: '800',
                        color: statusBadge.color,
                        background: statusBadge.bg,
                        padding: '3px 8px',
                        borderRadius: '12px',
                        whiteSpace: 'nowrap',
                      }}
                    >
                      {statusBadge.label}
                    </span>
                  </button>
                )
              })}
            </div>
          </div>

          {/* Marksheet Editor & Template View */}
          {activeStudent && marksData && computed && currentMarksheetPayload && (
            <div style={{ background: '#fefce8', color: '#0f172a', borderRadius: '16px', border: '2px solid #334155', padding: '18px 22px', boxShadow: '0 10px 30px rgba(0,0,0,0.25)' }}>
              {/* Action Toolbar */}
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px', marginBottom: '16px', paddingBottom: '12px', borderBottom: '2px dashed #cbd5e1' }}>
                <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                  <button
                    type="button"
                    onClick={() => handleSaveMarksheet(false)}
                    disabled={saving}
                    style={{ background: '#1e3a8a', color: 'white', border: 'none', padding: '9px 14px', borderRadius: '8px', fontSize: '12px', fontWeight: '800', cursor: 'pointer' }}
                  >
                    {saving ? '⏳ Saving...' : '💾 Save Marksheet'}
                  </button>
                  <button
                    type="button"
                    onClick={() => openMarksheetPrintWindow({ marksheet: currentMarksheetPayload, student: activeStudent, course: selectedCourse, tenant })}
                    style={{ background: '#b91c1c', color: 'white', border: 'none', padding: '9px 14px', borderRadius: '8px', fontSize: '12px', fontWeight: '800', cursor: 'pointer' }}
                  >
                    🖨️ Download / Print PDF
                  </button>
                  <button
                    type="button"
                    onClick={() => downloadMarksheetDocx({ marksheet: currentMarksheetPayload, student: activeStudent, course: selectedCourse, tenant })}
                    style={{ background: '#0f766e', color: 'white', border: 'none', padding: '9px 14px', borderRadius: '8px', fontSize: '12px', fontWeight: '800', cursor: 'pointer' }}
                  >
                    📄 Download DOCX
                  </button>
                </div>

                <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' }}>
                  <input
                    type="date"
                    value={publishDate}
                    onChange={(e) => setPublishDate(e.target.value)}
                    style={{ padding: '7px 10px', borderRadius: '8px', border: '1px solid #94a3b8', fontSize: '12px', background: 'white', color: '#0f172a' }}
                    title="Decided date to show on Parent Portal"
                  />
                  <button
                    type="button"
                    onClick={() => handleSaveMarksheet(true)}
                    disabled={saving}
                    style={{ background: '#059669', color: 'white', border: 'none', padding: '9px 14px', borderRadius: '8px', fontSize: '12px', fontWeight: '800', cursor: 'pointer' }}
                  >
                    🚀 Send to Parent Portal
                  </button>
                </div>
              </div>

              {/* School Branding Header */}
              <div style={{ display: 'flex', alignItems: 'center', gap: '14px', marginBottom: '10px' }}>
                <div style={{ width: '58px', height: '58px', borderRadius: '50%', border: '2px solid #b91c1c', background: '#fff', overflow: 'hidden', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                  {tenant?.logo ? <img src={tenant.logo} alt="Logo" style={{ width: '100%', height: '100%', objectFit: 'contain' }} /> : <span style={{ fontSize: '26px' }}>🏫</span>}
                </div>
                <div style={{ flex: 1, textAlign: 'center' }}>
                  <div style={{ fontSize: '20px', fontWeight: '900', color: '#b91c1c', textTransform: 'uppercase' }}>{tenant?.name || 'STAR KIDS PUBLIC SCHOOL'}</div>
                  {tenant?.address && <div style={{ fontSize: '11px', fontWeight: '600', color: '#334155' }}>{tenant.address}</div>}
                  <div style={{ fontSize: '13px', fontWeight: '800', color: '#1e3a8a', textDecoration: 'underline', marginTop: '2px' }}>Session-{session}</div>
                  <div style={{ display: 'inline-block', background: '#334155', color: '#fff', fontSize: '10px', fontWeight: '800', padding: '2px 12px', borderRadius: '4px', marginTop: '4px' }}>MARK-SHEET</div>
                </div>
                <div style={{ width: '58px' }} />
              </div>

              {/* Roll No / Date of Marksheet / Class / Section */}
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '10px', marginBottom: '8px', fontSize: '12px', fontWeight: '700', flexWrap: 'wrap' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <span>Roll No.</span>
                  <input value={rollNo} onChange={(e) => setRollNo(e.target.value)} style={{ width: '90px', padding: '3px 8px', border: '1.5px solid #334155', borderRadius: '4px', fontWeight: '800', background: 'white' }} />
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <span>Date of Marksheet</span>
                  <input type="date" value={issueDate} onChange={(e) => setIssueDate(e.target.value)} style={{ padding: '3px 8px', border: '1.5px solid #334155', borderRadius: '4px', fontWeight: '700', background: 'white' }} />
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                  <span>Class: <strong>{selectedCourse?.name}</strong></span>
                  <span>Section</span>
                  <input value={section} onChange={(e) => setSection(e.target.value)} style={{ width: '48px', padding: '3px 8px', border: '1.5px solid #334155', borderRadius: '4px', fontWeight: '800', textAlign: 'center', background: 'white' }} />
                </div>
              </div>

              {/* Student Details Grid */}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '6px 14px', background: '#fff', border: '1px solid #475569', padding: '10px 12px', borderRadius: '6px', marginBottom: '12px', fontSize: '12px' }}>
                <div><strong>Student&apos;s Name:</strong> {activeStudent.fullName}</div>
                <div><strong>Adm No:</strong> {activeStudent.scholarNo || '—'}</div>
                <div><strong>Father&apos;s Name:</strong> {activeStudent.fatherName || '—'}</div>
                <div><strong>Mother&apos;s Name:</strong> {activeStudent.motherName || '—'}</div>
                <div><strong>Medium:</strong> {activeStudent.medium || 'English'}</div>
                <div><strong>Samagra ID:</strong> {activeStudent.samagraId || '—'}</div>
                <div><strong>Date of Birth:</strong> {activeStudent.dob ? new Date(activeStudent.dob).toLocaleDateString('en-IN') : '—'}</div>
                <div><strong>Gender:</strong> {activeStudent.gender || '—'}</div>
              </div>

              {/* Marks Table */}
              <div style={{ overflowX: 'auto', marginBottom: '12px' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '11.5px', background: '#fff' }}>
                  <thead>
                    <tr style={{ background: '#e2e8f0', color: '#b91c1c' }}>
                      <th rowSpan={2} style={{ border: '1px solid #334155', padding: '6px', textAlign: 'left', minWidth: '110px' }}>SUBJECTS</th>
                      <th colSpan={3} style={{ border: '1px solid #334155', padding: '5px' }}>QUARTERLY EXAM</th>
                      <th colSpan={3} style={{ border: '1px solid #334155', padding: '5px' }}>HALF YEARLY EXAM</th>
                      <th colSpan={3} style={{ border: '1px solid #334155', padding: '5px' }}>ANNUAL EXAM</th>
                    </tr>
                    <tr style={{ background: '#f1f5f9', color: '#1e3a8a', fontSize: '10px' }}>
                      {(['quarterly', 'halfYearly', 'annual'] as ExamTermKey[]).map((t) =>
                        classGroup === 'PRE_PRIMARY' ? (
                          <>
                            <th key={`${t}-w`} style={{ border: '1px solid #334155', padding: '4px' }}>Written (75)</th>
                            <th key={`${t}-o`} style={{ border: '1px solid #334155', padding: '4px' }}>Oral (25)</th>
                            <th key={`${t}-t`} style={{ border: '1px solid #334155', padding: '4px' }}>Total (100)</th>
                          </>
                        ) : (
                          <>
                            <th key={`${t}-m`} style={{ border: '1px solid #334155', padding: '4px' }}>Max</th>
                            <th key={`${t}-ob`} style={{ border: '1px solid #334155', padding: '4px' }}>Obtained</th>
                            <th key={`${t}-g`} style={{ border: '1px solid #334155', padding: '4px' }}>Grade</th>
                          </>
                        )
                      )}
                    </tr>
                  </thead>
                  <tbody>
                    {marksData.academicSubjects.map((subj) => (
                      <tr key={subj}>
                        <td style={{ border: '1px solid #334155', padding: '5px 8px', fontWeight: '800', color: '#b91c1c' }}>{subj}</td>
                        {(['quarterly', 'halfYearly', 'annual'] as ExamTermKey[]).map((term) => {
                          if (classGroup === 'PRE_PRIMARY') {
                            const entry = marksData.prePrimaryMarks?.[subj]?.[term] || { written: '', oral: '' }
                            const tot = entry.written !== '' || entry.oral !== '' ? Number(entry.written || 0) + Number(entry.oral || 0) : ''
                            return (
                              <>
                                <td key={`${subj}-${term}-w`} style={{ border: '1px solid #334155', padding: '2px' }}>
                                  <input
                                    type="number"
                                    min={0}
                                    max={75}
                                    value={entry.written}
                                    onChange={(e) => updatePrePrimaryMark(subj, term, 'written', e.target.value)}
                                    style={{ width: '48px', textAlign: 'center', padding: '3px', border: '1px solid #cbd5e1', borderRadius: '4px' }}
                                  />
                                </td>
                                <td key={`${subj}-${term}-o`} style={{ border: '1px solid #334155', padding: '2px' }}>
                                  <input
                                    type="number"
                                    min={0}
                                    max={25}
                                    value={entry.oral}
                                    onChange={(e) => updatePrePrimaryMark(subj, term, 'oral', e.target.value)}
                                    style={{ width: '48px', textAlign: 'center', padding: '3px', border: '1px solid #cbd5e1', borderRadius: '4px' }}
                                  />
                                </td>
                                <td key={`${subj}-${term}-t`} style={{ border: '1px solid #334155', padding: '4px', textAlign: 'center', fontWeight: '800', background: '#f8fafc' }}>
                                  {tot}
                                </td>
                              </>
                            )
                          }
                          const entry = marksData.standardMarks?.[subj]?.[term] || { maxMarks: '100', obtained: '' }
                          const grade =
                            entry.obtained !== ''
                              ? calculateGradeFromPercentage((Number(entry.obtained) / Number(entry.maxMarks || 100)) * 100)
                              : ''
                          return (
                            <>
                              <td key={`${subj}-${term}-m`} style={{ border: '1px solid #334155', padding: '2px', textAlign: 'center' }}>
                                <input
                                  type="number"
                                  min={1}
                                  value={entry.maxMarks}
                                  onChange={(e) => updateStandardMark(subj, term, 'maxMarks', e.target.value)}
                                  style={{ width: '48px', textAlign: 'center', padding: '3px', border: '1px solid #cbd5e1', borderRadius: '4px' }}
                                />
                              </td>
                              <td key={`${subj}-${term}-ob`} style={{ border: '1px solid #334155', padding: '2px', textAlign: 'center' }}>
                                <input
                                  type="number"
                                  min={0}
                                  max={Number(entry.maxMarks || 100)}
                                  value={entry.obtained}
                                  onChange={(e) => updateStandardMark(subj, term, 'obtained', e.target.value)}
                                  style={{ width: '52px', textAlign: 'center', padding: '3px', border: '1px solid #94a3b8', borderRadius: '4px', fontWeight: '700' }}
                                />
                              </td>
                              <td key={`${subj}-${term}-g`} style={{ border: '1px solid #334155', padding: '4px', textAlign: 'center', fontWeight: '800', color: '#1e3a8a', background: '#f8fafc' }}>
                                {grade}
                              </td>
                            </>
                          )
                        })}
                      </tr>
                    ))}

                    {/* Grand Total */}
                    <tr style={{ background: '#fef3c7', fontWeight: '900', color: '#1e3a8a' }}>
                      <td style={{ border: '1px solid #334155', padding: '6px 8px' }}>{classGroup === 'PRE_PRIMARY' ? 'TOTAL' : 'GRAND TOTAL'}</td>
                      {(['quarterly', 'halfYearly', 'annual'] as ExamTermKey[]).map((t) =>
                        classGroup === 'PRE_PRIMARY' ? (
                          <>
                            <td key={`tot-${t}-1`} style={{ border: '1px solid #334155' }} />
                            <td key={`tot-${t}-2`} style={{ border: '1px solid #334155' }} />
                            <td key={`tot-${t}-3`} style={{ border: '1px solid #334155', textAlign: 'center', padding: '5px' }}>
                              {computed.totals[t].hasAny ? computed.totals[t].obtained : ''}
                            </td>
                          </>
                        ) : (
                          <>
                            <td key={`tot-${t}-m`} style={{ border: '1px solid #334155', textAlign: 'center', padding: '5px' }}>{computed.totals[t].max}</td>
                            <td key={`tot-${t}-o`} style={{ border: '1px solid #334155', textAlign: 'center', padding: '5px' }}>
                              {computed.totals[t].hasAny ? computed.totals[t].obtained : ''}
                            </td>
                            <td key={`tot-${t}-g`} style={{ border: '1px solid #334155' }} />
                          </>
                        )
                      )}
                    </tr>

                    {/* Co-Curricular Grades Header */}
                    <tr style={{ background: '#dbeafe', fontWeight: '800', color: '#1e3a8a', textAlign: 'center' }}>
                      <td style={{ border: '1px solid #334155', padding: '4px' }} />
                      <td colSpan={3} style={{ border: '1px solid #334155', padding: '4px' }}>GRADE</td>
                      <td colSpan={3} style={{ border: '1px solid #334155', padding: '4px' }}>GRADE</td>
                      <td colSpan={3} style={{ border: '1px solid #334155', padding: '4px' }}>GRADE</td>
                    </tr>

                    {marksData.coCurricularSubjects.map((subj) => (
                      <tr key={`co-${subj}`}>
                        <td style={{ border: '1px solid #334155', padding: '5px 8px', fontWeight: '800', color: '#b91c1c' }}>{subj.toUpperCase()}</td>
                        {(['quarterly', 'halfYearly', 'annual'] as ExamTermKey[]).map((t) => (
                          <>
                            <td key={`co-${subj}-${t}-1`} style={{ border: '1px solid #334155' }} />
                            <td key={`co-${subj}-${t}-2`} style={{ border: '1px solid #334155' }} />
                            <td key={`co-${subj}-${t}-g`} style={{ border: '1px solid #334155', padding: '2px', textAlign: 'center' }}>
                              <select
                                value={marksData.coCurricularGrades?.[subj]?.[t] || ''}
                                onChange={(e) => updateCoGrade(subj, t, e.target.value)}
                                style={{ padding: '3px', borderRadius: '4px', border: '1px solid #cbd5e1', fontWeight: '700' }}
                              >
                                {GRADE_OPTIONS.map((g) => (
                                  <option key={g} value={g}>
                                    {g || '—'}
                                  </option>
                                ))}
                              </select>
                            </td>
                          </>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Summary Table */}
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '11.5px', background: '#fff', marginBottom: '12px' }}>
                <thead>
                  <tr style={{ background: '#e2e8f0', color: '#b91c1c' }}>
                    <th style={{ border: '1px solid #334155', padding: '5px', textAlign: 'left', width: '140px' }} />
                    <th style={{ border: '1px solid #334155', padding: '5px' }}>QUARTERLY RESULT</th>
                    <th style={{ border: '1px solid #334155', padding: '5px' }}>HALF YEARLY RESULT</th>
                    <th style={{ border: '1px solid #334155', padding: '5px' }}>ANNUAL RESULT</th>
                  </tr>
                </thead>
                <tbody>
                  {(['result', 'percentage', 'division', 'grade'] as const).map((field) => (
                    <tr key={field}>
                      <td style={{ border: '1px solid #334155', padding: '5px 8px', fontWeight: '800', color: '#b91c1c', textTransform: 'uppercase' }}>{field}</td>
                      {(['quarterly', 'halfYearly', 'annual'] as ExamTermKey[]).map((t) => (
                        <td key={`${field}-${t}`} style={{ border: '1px solid #334155', padding: '5px', textAlign: 'center', fontWeight: '700' }}>
                          {computed.data.summary?.[t]?.[field] || '—'}
                        </td>
                      ))}
                    </tr>
                  ))}
                  <tr>
                    <td style={{ border: '1px solid #334155', padding: '5px 8px', fontWeight: '800', color: '#b91c1c' }}>RANK</td>
                    {(['quarterly', 'halfYearly', 'annual'] as ExamTermKey[]).map((t) => (
                      <td key={`rank-${t}`} style={{ border: '1px solid #334155', padding: '3px', textAlign: 'center' }}>
                        <input
                          value={marksData.summary?.[t]?.rank || ''}
                          onChange={(e) => updateSummaryField(t, 'rank', e.target.value)}
                          placeholder="e.g. 1st"
                          style={{ width: '80px', textAlign: 'center', padding: '3px', border: '1px solid #cbd5e1', borderRadius: '4px' }}
                        />
                      </td>
                    ))}
                  </tr>
                  <tr>
                    <td style={{ border: '1px solid #334155', padding: '5px 8px', fontWeight: '800', color: '#b91c1c' }}>REMARKS</td>
                    {(['quarterly', 'halfYearly', 'annual'] as ExamTermKey[]).map((t) => (
                      <td key={`rem-${t}`} style={{ border: '1px solid #334155', padding: '3px', textAlign: 'center' }}>
                        <input
                          value={marksData.summary?.[t]?.remarks ?? computed.data.summary?.[t]?.remarks ?? ''}
                          onChange={(e) => updateSummaryField(t, 'remarks', e.target.value)}
                          placeholder="Remarks..."
                          style={{ width: '95%', textAlign: 'center', padding: '3px', border: '1px solid #cbd5e1', borderRadius: '4px', fontSize: '11px' }}
                        />
                      </td>
                    ))}
                  </tr>
                </tbody>
              </table>

              {/* Footer Promotion & Signatures */}
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px', fontSize: '12px', fontWeight: '700', color: '#1e3a8a', marginBottom: '12px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <span>Promoted to class:</span>
                  <input value={promotedTo} onChange={(e) => setPromotedTo(e.target.value)} style={{ width: '110px', padding: '4px 8px', border: '1px solid #94a3b8', borderRadius: '4px', background: 'white' }} />
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <span>School Will Reopen on:</span>
                  <input value={reopenDate} onChange={(e) => setReopenDate(e.target.value)} style={{ width: '120px', padding: '4px 8px', border: '1px solid #94a3b8', borderRadius: '4px', background: 'white' }} />
                </div>
              </div>

              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', paddingTop: '10px', borderTop: '1px solid #cbd5e1', fontSize: '11px', fontWeight: '800', color: '#b91c1c' }}>
                <div>CLASS TEACHER</div>
                <div style={{ textAlign: 'center' }}>
                  {tenant?.directorSign && <img src={tenant.directorSign} alt="Principal Signature" style={{ maxHeight: '36px', display: 'block', margin: '0 auto 2px' }} />}
                  <div>HEAD MASTER / PRINCIPAL</div>
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  )
}
