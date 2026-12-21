'use client'
import { useState, useEffect } from 'react'
import { useAuth } from '@/contexts/AuthContext'
import Link from 'next/link'
import { openMarksheetPrintWindow, recomputeMarksheetTotals, MarksheetClassGroup } from '@/lib/marksheetHelpers'

export default function ParentMarksheetsPage() {
  const { token } = useAuth()
  const [marksheets, setMarksheets] = useState<any[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    if (!token) return
    fetch('/api/my-marksheets', { headers: { Authorization: `Bearer ${token}` } })
      .then((r) => r.json())
      .then((d) => {
        if (d.success) setMarksheets(d.data || [])
        setLoading(false)
      })
      .catch(() => setLoading(false))
  }, [token])

  if (loading) {
    return (
      <div style={{ color: 'white', textAlign: 'center', padding: '40px' }}>
        <p style={{ color: '#94a3b8', fontSize: '14px' }}>Loading marksheets...</p>
      </div>
    )
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: '12px', background: 'linear-gradient(135deg, #1e293b, #0f172a)', padding: '16px', borderRadius: '14px', border: '1px solid #334155' }}>
        <Link href="/portal/parent" style={{ color: '#94a3b8', textDecoration: 'none', fontSize: '20px' }}>
          ←
        </Link>
        <div>
          <h2 style={{ fontSize: '18px', fontWeight: 'bold', color: 'white', margin: 0 }}>📜 Marksheets &amp; Report Cards</h2>
          <p style={{ fontSize: '12px', color: '#64748b', margin: '2px 0 0' }}>
            {marksheets.length} marksheet{marksheets.length !== 1 ? 's' : ''} published
          </p>
        </div>
      </div>

      {marksheets.length === 0 ? (
        <div style={{ background: '#1e293b', padding: '40px 20px', borderRadius: '16px', textAlign: 'center', border: '1px dashed #334155' }}>
          <div style={{ fontSize: '46px', marginBottom: '12px' }}>📜</div>
          <div style={{ color: '#94a3b8', fontSize: '14px' }}>No marksheets published yet.</div>
          <div style={{ color: '#64748b', fontSize: '12px', marginTop: '6px' }}>
            Your child&apos;s official marksheet will appear here once released by the school.
          </div>
        </div>
      ) : (
        marksheets.map((ms) => {
          const cg: MarksheetClassGroup = ms.classGroup || 'PRIMARY'
          const { data } = recomputeMarksheetTotals(ms.marksData, cg)
          const annual = data.summary?.annual
          const halfYearly = data.summary?.halfYearly
          const quarterly = data.summary?.quarterly

          return (
            <div key={ms.id} style={{ background: '#1e293b', border: '1px solid #334155', borderRadius: '16px', padding: '18px', display: 'flex', flexDirection: 'column', gap: '14px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px' }}>
                <div>
                  <div style={{ fontSize: '16px', fontWeight: '800', color: 'white' }}>{ms.student?.fullName}</div>
                  <div style={{ fontSize: '12px', color: '#94a3b8', marginTop: '2px' }}>
                    {ms.course?.name} · Section {ms.section || 'A'} · Roll No: {ms.rollNo || ms.student?.scholarNo || '—'} · Session {ms.session}
                  </div>
                </div>
                <button
                  onClick={() => openMarksheetPrintWindow({ marksheet: ms, student: ms.student, course: ms.course, tenant: ms.tenant })}
                  style={{
                    background: 'linear-gradient(135deg, #6366f1, #8b5cf6)',
                    color: 'white',
                    border: 'none',
                    padding: '10px 16px',
                    borderRadius: '10px',
                    fontSize: '13px',
                    fontWeight: '700',
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '6px',
                  }}
                >
                  📥 Download / Print PDF
                </button>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: '10px' }}>
                {[
                  { label: 'Quarterly', info: quarterly },
                  { label: 'Half Yearly', info: halfYearly },
                  { label: 'Annual', info: annual },
                ].map((term) => (
                  <div key={term.label} style={{ background: '#0f172a', border: '1px solid #334155', borderRadius: '10px', padding: '10px 12px' }}>
                    <div style={{ fontSize: '11px', color: '#94a3b8', fontWeight: '700' }}>{term.label}</div>
                    <div style={{ fontSize: '16px', fontWeight: '800', color: '#10b981', marginTop: '4px' }}>
                      {term.info?.percentage ? `${term.info.percentage}%` : '—'}
                    </div>
                    <div style={{ fontSize: '11px', color: '#cbd5e1', marginTop: '2px' }}>
                      {term.info?.result || 'Pending'} {term.info?.grade ? `· Grade ${term.info.grade}` : ''}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )
        })
      )}
    </div>
  )
}
