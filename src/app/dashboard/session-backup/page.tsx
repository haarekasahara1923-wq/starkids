'use client'
import { useState, useEffect } from 'react'
import { useAuth } from '@/contexts/AuthContext'
import * as XLSX from 'xlsx'
import { formatCurrency } from '@/lib/utils'

export default function SessionBackupPage() {
  const { token, user, tenant } = useAuth()
  const [sessionInfo, setSessionInfo] = useState<any>(null)
  const [backups, setBackups] = useState<any[]>([])
  const [preview, setPreview] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const [processing, setProcessing] = useState(false)
  const [search, setSearch] = useState('')
  const [toast, setToast] = useState('')

  const headers = { Authorization: `Bearer ${token}` }

  const showToast = (msg: string) => {
    setToast(msg)
    setTimeout(() => setToast(''), 5000)
  }

  const fetchBackups = async () => {
    if (!token) return
    setLoading(true)
    try {
      const res = await fetch('/api/session-backup', { headers })
      const d = await res.json()
      if (d.success) {
        setSessionInfo(d.sessionInfo)
        setBackups(d.backups || [])
        setPreview(d.promotionPreview || [])
      }
    } catch (err) {
      console.error(err)
    }
    setLoading(false)
  }

  useEffect(() => {
    fetchBackups()
  }, [token])

  const handleRunBackup = async (promoteStudents: boolean) => {
    if (promoteStudents) {
      const ok = confirm(
        `Are you sure you want to create the 31st March backup for Session ${sessionInfo?.currentSession} AND promote all ${preview.length} active students to Session ${sessionInfo?.nextSession} with their new class subjects & fees?`
      )
      if (!ok) return
    }
    setProcessing(true)
    try {
      const res = await fetch('/api/session-backup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...headers },
        body: JSON.stringify({
          fromSession: sessionInfo?.currentSession,
          toSession: sessionInfo?.nextSession,
          promoteStudents,
        }),
      })
      const d = await res.json()
      if (d.success) {
        showToast(
          promoteStudents
            ? `✅ Session ${sessionInfo?.currentSession} backed up & ${d.data?.promotedCount || 0} students promoted to ${sessionInfo?.nextSession}!`
            : `✅ Session ${sessionInfo?.currentSession} backup snapshot saved!`
        )
        fetchBackups()
      } else {
        showToast('❌ ' + (d.error || 'Operation failed'))
      }
    } catch {
      showToast('❌ Network error')
    }
    setProcessing(false)
  }

  const downloadBackupExcel = (backup: any) => {
    const studentsList: any[] = backup?.backupData?.students || []
    const rows = studentsList.map((s) => ({
      'Scholar No': s.scholarNo || '',
      'Student Name': s.fullName || '',
      'Father Name': s.fatherName || '',
      'Mother Name': s.motherName || '',
      'Phone': s.parentPhone || s.phone || '',
      'Class (Session)': s.courseName || '',
      'Subjects': Array.isArray(s.subjects) ? s.subjects.join(', ') : '',
      'Total Fee': s.totalFee || 0,
      'Paid Fee': s.paidFee || 0,
      'Previous Due': s.previousDueFee || 0,
      'Pending Due': s.pendingDue || 0,
      'Status': s.status || '',
      'Promoted To': s.promotedTo || '',
      'Next Class Fee': s.nextCourseFee ?? '',
      'DOB': s.dob ? new Date(s.dob).toLocaleDateString('en-IN') : '',
      'Gender': s.gender || '',
      'Medium': s.medium || '',
      'Aadhaar No': s.aadhaarNo || '',
      'Samagra ID': s.samagraId || '',
      'PEN ID': s.penId || '',
      'APAAR ID': s.aparId || '',
      'Address': s.address || '',
    }))

    const ws = XLSX.utils.json_to_sheet(rows)
    const wb = XLSX.utils.book_new()
    XLSX.utils.book_append_sheet(wb, ws, `Session_${backup.session}`)
    XLSX.writeFile(wb, `${(tenant?.name || 'School').replace(/\s+/g, '_')}_Backup_${backup.session}.xlsx`)
  }

  const downloadBackupJson = (backup: any) => {
    const blob = new Blob([JSON.stringify(backup.backupData, null, 2)], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `${(tenant?.name || 'School').replace(/\s+/g, '_')}_Backup_${backup.session}.json`
    a.click()
    URL.revokeObjectURL(url)
  }

  const filteredPreview = preview.filter((p) => {
    if (!search) return true
    const q = search.toLowerCase()
    return (
      p.fullName?.toLowerCase().includes(q) ||
      p.scholarNo?.toLowerCase().includes(q) ||
      p.currentClass?.toLowerCase().includes(q) ||
      p.promotedTo?.toLowerCase().includes(q)
    )
  })

  if (user && user.role !== 'SUPER_ADMIN' && user.role !== 'COACHING_ADMIN') {
    return (
      <div style={{ padding: '40px', textAlign: 'center', color: '#ef4444', fontWeight: '700' }}>
        Access Denied: Only Super Admin can manage Session Backups &amp; Promotions.
      </div>
    )
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
      {toast && (
        <div
          style={{
            position: 'fixed',
            top: '24px',
            left: '50%',
            transform: 'translateX(-50%)',
            background: toast.startsWith('✅') ? '#064e3b' : '#7f1d1d',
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
            💾 Session Back up &amp; Annual Promotion (1st April Rollover)
          </h1>
          <p style={{ color: 'var(--text-muted)', fontSize: '13px', margin: '4px 0 0' }}>
            Every year on 1st April, student data up to 31st March is backed up session-wise and active students are promoted to their next class with new subjects &amp; class fees.
          </p>
        </div>

        <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
          <button
            onClick={() => handleRunBackup(false)}
            disabled={processing || loading}
            className="btn btn-secondary"
            style={{ fontSize: '12px', padding: '10px 14px' }}
          >
            {processing ? '⏳ Working...' : `💾 Save ${sessionInfo?.currentSession || '2026-27'} Backup`}
          </button>
          <button
            onClick={() => handleRunBackup(true)}
            disabled={processing || loading}
            className="btn btn-primary"
            style={{ fontSize: '12px', padding: '10px 16px', background: 'linear-gradient(135deg, #6366f1, #4f46e5)' }}
          >
            {processing ? '⏳ Promoting...' : `🚀 Backup & Promote to ${sessionInfo?.nextSession || '2027-28'}`}
          </button>
        </div>
      </div>

      {/* Session Info Cards */}
      {sessionInfo && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: '14px' }}>
          <div style={{ background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: '16px', padding: '16px 20px', borderLeft: '4px solid #6366f1' }}>
            <div style={{ fontSize: '11px', color: 'var(--text-muted)', textTransform: 'uppercase' }}>Present Active Session</div>
            <div style={{ fontSize: '24px', fontWeight: '800', color: '#818cf8', marginTop: '4px' }}>{sessionInfo.currentSession}</div>
          </div>
          <div style={{ background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: '16px', padding: '16px 20px', borderLeft: '4px solid #10b981' }}>
            <div style={{ fontSize: '11px', color: 'var(--text-muted)', textTransform: 'uppercase' }}>Next Promotion Session</div>
            <div style={{ fontSize: '24px', fontWeight: '800', color: '#10b981', marginTop: '4px' }}>{sessionInfo.nextSession}</div>
          </div>
          <div style={{ background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: '16px', padding: '16px 20px', borderLeft: '4px solid #f59e0b' }}>
            <div style={{ fontSize: '11px', color: 'var(--text-muted)', textTransform: 'uppercase' }}>Auto Rollover Date</div>
            <div style={{ fontSize: '20px', fontWeight: '800', color: '#f59e0b', marginTop: '6px' }}>
              1st April {sessionInfo.endYear}
            </div>
          </div>
          <div style={{ background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: '16px', padding: '16px 20px', borderLeft: '4px solid #ec4899' }}>
            <div style={{ fontSize: '11px', color: 'var(--text-muted)', textTransform: 'uppercase' }}>Saved Session Backups</div>
            <div style={{ fontSize: '24px', fontWeight: '800', color: '#ec4899', marginTop: '4px' }}>{backups.length}</div>
          </div>
        </div>
      )}

      {/* Session-wise Backups List */}
      <div style={{ background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: '16px', padding: '18px 20px' }}>
        <h2 style={{ fontSize: '16px', fontWeight: '800', color: 'var(--text-primary)', margin: '0 0 12px' }}>
          📦 Session-Wise Backup Files (Up to 31st March)
        </h2>

        {loading ? (
          <div style={{ padding: '24px', textAlign: 'center', color: 'var(--text-muted)' }}>Loading backups...</div>
        ) : backups.length === 0 ? (
          <div style={{ padding: '28px', textAlign: 'center', border: '1px dashed var(--border)', borderRadius: '12px', color: 'var(--text-muted)', fontSize: '13px' }}>
            No session backup files created yet. Backups are generated automatically on <strong>1st April</strong> every year, or you can click <strong>&quot;Save {sessionInfo?.currentSession} Backup&quot;</strong> above.
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
            {backups.map((b) => (
              <div
                key={b.id}
                style={{
                  background: 'var(--surface-2)',
                  border: '1px solid var(--border)',
                  borderRadius: '12px',
                  padding: '14px 16px',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  flexWrap: 'wrap',
                  gap: '12px',
                }}
              >
                <div>
                  <div style={{ fontSize: '15px', fontWeight: '800', color: 'var(--text-primary)' }}>
                    Session {b.session} Backup (Cutoff: 31st March {b.cutoffDate ? new Date(b.cutoffDate).getFullYear() : ''})
                  </div>
                  <div style={{ fontSize: '12px', color: 'var(--text-muted)', marginTop: '3px' }}>
                    👥 {b.studentCount} Students Archived · 🎓 {b.promotedCount} Promoted to {b.nextSession} · Created {new Date(b.createdAt).toLocaleString('en-IN')}
                  </div>
                </div>
                <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                  <button
                    onClick={() => downloadBackupExcel(b)}
                    style={{ background: '#10b981', color: 'white', border: 'none', padding: '8px 14px', borderRadius: '8px', fontSize: '12px', fontWeight: '700', cursor: 'pointer' }}
                  >
                    📊 Download Excel (.xlsx)
                  </button>
                  <button
                    onClick={() => downloadBackupJson(b)}
                    style={{ background: '#334155', color: 'white', border: 'none', padding: '8px 14px', borderRadius: '8px', fontSize: '12px', fontWeight: '700', cursor: 'pointer' }}
                  >
                    📄 Download JSON
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Live Promotion Mapping Preview */}
      <div style={{ background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: '16px', padding: '18px 20px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px', marginBottom: '12px' }}>
          <div>
            <h2 style={{ fontSize: '16px', fontWeight: '800', color: 'var(--text-primary)', margin: 0 }}>
              🎓 Upcoming Session Promotion &amp; Fee Mapping Preview ({sessionInfo?.currentSession} → {sessionInfo?.nextSession})
            </h2>
            <p style={{ fontSize: '12px', color: 'var(--text-muted)', margin: '2px 0 0' }}>
              Based on each student&apos;s marksheet &quot;Promoted to class&quot; (or automatic next class). Unpaid dues carry forward to Previous Due.
            </p>
          </div>
          <input
            type="text"
            placeholder="🔍 Search student or class..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="input"
            style={{ width: '240px', padding: '8px 12px', borderRadius: '10px', fontSize: '12px' }}
          />
        </div>

        <div className="table-container" style={{ maxHeight: '420px', overflowY: 'auto' }}>
          <table>
            <thead>
              <tr>
                <th>Scholar No</th>
                <th>Student Name</th>
                <th>Current Class</th>
                <th>Pending Due (Carry Fwd)</th>
                <th>Promoted Next Class</th>
                <th>New Class Fee ({sessionInfo?.nextSession})</th>
              </tr>
            </thead>
            <tbody>
              {filteredPreview.length === 0 ? (
                <tr>
                  <td colSpan={6} style={{ textAlign: 'center', padding: '24px', color: 'var(--text-muted)' }}>
                    No active students to preview.
                  </td>
                </tr>
              ) : (
                filteredPreview.map((p) => (
                  <tr key={p.studentId}>
                    <td>{p.scholarNo || '—'}</td>
                    <td style={{ fontWeight: '700' }}>{p.fullName}</td>
                    <td>{p.currentClass}</td>
                    <td style={{ color: p.pendingDue > 0 ? '#f59e0b' : '#10b981', fontWeight: '700' }}>
                      {formatCurrency(p.pendingDue)}
                    </td>
                    <td style={{ fontWeight: '800', color: p.willGraduate ? '#a78bfa' : '#10b981' }}>
                      {p.willGraduate ? '🎓 Passed / Graduated' : `→ ${p.promotedTo}`}
                    </td>
                    <td style={{ fontWeight: '700' }}>
                      {p.willGraduate ? '—' : formatCurrency(p.newClassFee)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  )
}
