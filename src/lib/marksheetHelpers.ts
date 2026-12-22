import {
  AlignmentType,
  BorderStyle,
  Document,
  Packer,
  Paragraph,
  Table,
  TableCell,
  TableRow,
  TextRun,
  WidthType,
} from 'docx'
import { saveAs } from 'file-saver'

export type MarksheetClassGroup = 'PRE_PRIMARY' | 'PRIMARY' | 'MIDDLE'
export type ExamTermKey = 'quarterly' | 'halfYearly' | 'annual'

export interface PrePrimarySubjectMark {
  written: string
  oral: string
}

export interface StandardSubjectMark {
  maxMarks: string
  obtained: string
}

export interface ExamTermSummary {
  result: string
  percentage: string
  division: string
  grade: string
  rank: string
  remarks: string
}

export interface MarksheetMarksData {
  academicSubjects: string[]
  coCurricularSubjects: string[]
  prePrimaryMarks: Record<string, Record<ExamTermKey, PrePrimarySubjectMark>>
  standardMarks: Record<string, Record<ExamTermKey, StandardSubjectMark>>
  coCurricularGrades: Record<string, Record<ExamTermKey, string>>
  summary: Record<ExamTermKey, ExamTermSummary>
}

export function detectMarksheetClassGroup(courseName: string): MarksheetClassGroup {
  const s = (courseName || '').toLowerCase().replace(/\./g, '').trim()
  if (s.includes('nursery') || s.includes('nursary') || s.includes('lkg') || s.includes('ukg')) {
    return 'PRE_PRIMARY'
  }
  const m = s.match(/(\d+)/)
  if (m) {
    const n = parseInt(m[1], 10)
    if (n >= 1 && n <= 5) return 'PRIMARY'
    return 'MIDDLE'
  }
  return 'PRIMARY'
}

export function getNextPromotedClass(courseName: string): string {
  const s = (courseName || '').toLowerCase().replace(/\./g, '').trim()
  if (s.includes('nursery') || s.includes('nursary')) return 'L.K.G'
  if (s.includes('lkg')) return 'U.K.G'
  if (s.includes('ukg')) return '1st'
  const m = s.match(/(\d+)/)
  if (m) {
    const n = parseInt(m[1], 10)
    const next = n + 1
    if (next === 2) return '2nd'
    if (next === 3) return '3rd'
    return `${next}th`
  }
  return ''
}

export function splitCourseSubjects(
  rawSubjects: string[] | undefined | null,
  classGroup: MarksheetClassGroup
): { academicSubjects: string[]; coCurricularSubjects: string[] } {
  const coKeywords = ['drawing', 'dance', 'music', 'computer', 'gk', 'g.k', 'art', 'craft', 'pt', 'sports']
  const cleaned = (rawSubjects || [])
    .map((s) => s.replace(/\.$/, '').trim())
    .filter(Boolean)

  const academicSet = new Set<string>()
  const coSet = new Set<string>()

  for (const subj of cleaned) {
    // Strip (O) / (W) oral/written suffixes for Pre-Primary so subjects unify cleanly
    const base = subj.replace(/\s*\((O|W|o|w)\)\s*$/i, '').trim()
    const lower = base.toLowerCase()
    if (coKeywords.some((kw) => lower === kw || lower.includes(kw))) {
      coSet.add(base)
    } else {
      academicSet.add(base)
    }
  }

  const academicSubjects =
    academicSet.size > 0
      ? Array.from(academicSet)
      : classGroup === 'PRE_PRIMARY'
        ? ['English', 'Hindi', 'Maths', 'E.V.S.']
        : ['English', 'Hindi', 'Maths', 'Science', 'Social St.', 'Sanskrit']

  const coCurricularSubjects =
    coSet.size > 0
      ? Array.from(coSet)
      : classGroup === 'PRE_PRIMARY'
        ? ['Drawing', 'Dance', 'Music']
        : ['Computer', 'Drawing', 'G.K.', 'Music']

  return { academicSubjects, coCurricularSubjects }
}

export function calculateGradeFromPercentage(pct: number): string {
  if (pct >= 90) return 'A+'
  if (pct >= 80) return 'A'
  if (pct >= 70) return 'B+'
  if (pct >= 60) return 'B'
  if (pct >= 50) return 'C+'
  if (pct >= 40) return 'C'
  if (pct >= 33) return 'D'
  return 'F'
}

export function calculateDivisionFromPercentage(pct: number): string {
  if (pct >= 60) return 'First'
  if (pct >= 45) return 'Second'
  if (pct >= 33) return 'Third'
  return 'Fail'
}

export function defaultRemarksFromPercentage(pct: number): string {
  if (pct >= 85) return 'Excellent Performance, Keep it up'
  if (pct >= 70) return 'Very Good Performance'
  if (pct >= 55) return 'Good, Can do better'
  if (pct >= 33) return 'Satisfactory, Work hard'
  return 'Needs Improvement'
}

export function createBlankMarksData(
  courseSubjects: string[] | undefined | null,
  classGroup: MarksheetClassGroup
): MarksheetMarksData {
  const { academicSubjects, coCurricularSubjects } = splitCourseSubjects(courseSubjects, classGroup)
  const terms: ExamTermKey[] = ['quarterly', 'halfYearly', 'annual']

  const prePrimaryMarks: MarksheetMarksData['prePrimaryMarks'] = {}
  const standardMarks: MarksheetMarksData['standardMarks'] = {}
  for (const subj of academicSubjects) {
    prePrimaryMarks[subj] = {
      quarterly: { written: '', oral: '' },
      halfYearly: { written: '', oral: '' },
      annual: { written: '', oral: '' },
    }
    standardMarks[subj] = {
      quarterly: { maxMarks: '100', obtained: '' },
      halfYearly: { maxMarks: '100', obtained: '' },
      annual: { maxMarks: '100', obtained: '' },
    }
  }

  const coCurricularGrades: MarksheetMarksData['coCurricularGrades'] = {}
  for (const subj of coCurricularSubjects) {
    coCurricularGrades[subj] = { quarterly: '', halfYearly: '', annual: '' }
  }

  const summary: MarksheetMarksData['summary'] = {} as any
  for (const t of terms) {
    summary[t] = { result: '', percentage: '', division: '', grade: '', rank: '', remarks: '' }
  }

  return {
    academicSubjects,
    coCurricularSubjects,
    prePrimaryMarks,
    standardMarks,
    coCurricularGrades,
    summary,
  }
}

export function recomputeMarksheetTotals(
  data: MarksheetMarksData,
  classGroup: MarksheetClassGroup
): {
  totals: Record<ExamTermKey, { max: number; obtained: number; pct: number; hasAny: boolean }>
  data: MarksheetMarksData
} {
  const terms: ExamTermKey[] = ['quarterly', 'halfYearly', 'annual']
  const nextSummary: Record<ExamTermKey, ExamTermSummary> = { ...data.summary }
  const totals: Record<ExamTermKey, { max: number; obtained: number; pct: number; hasAny: boolean }> = {
    quarterly: { max: 0, obtained: 0, pct: 0, hasAny: false },
    halfYearly: { max: 0, obtained: 0, pct: 0, hasAny: false },
    annual: { max: 0, obtained: 0, pct: 0, hasAny: false },
  }

  for (const term of terms) {
    let maxSum = 0
    let obtSum = 0
    let hasAny = false

    for (const subj of data.academicSubjects) {
      if (classGroup === 'PRE_PRIMARY') {
        const entry = data.prePrimaryMarks?.[subj]?.[term]
        const w = parseFloat(entry?.written || '')
        const o = parseFloat(entry?.oral || '')
        if (!isNaN(w) || !isNaN(o)) {
          hasAny = true
          obtSum += (isNaN(w) ? 0 : w) + (isNaN(o) ? 0 : o)
        }
        maxSum += 100
      } else {
        const entry = data.standardMarks?.[subj]?.[term]
        const m = parseFloat(entry?.maxMarks || '100')
        const o = parseFloat(entry?.obtained || '')
        maxSum += isNaN(m) ? 100 : m
        if (!isNaN(o)) {
          hasAny = true
          obtSum += o
        }
      }
    }

    const pct = maxSum > 0 && hasAny ? Number(((obtSum / maxSum) * 100).toFixed(1)) : 0
    totals[term] = { max: maxSum, obtained: obtSum, pct, hasAny }

    if (hasAny) {
      const prev = nextSummary[term] || { result: '', percentage: '', division: '', grade: '', rank: '', remarks: '' }
      nextSummary[term] = {
        result: pct >= 33 ? 'Pass' : 'Fail',
        percentage: pct.toFixed(1),
        division: calculateDivisionFromPercentage(pct),
        grade: calculateGradeFromPercentage(pct),
        rank: prev.rank || '',
        remarks: prev.remarks || defaultRemarksFromPercentage(pct),
      }
    }
  }

  return {
    totals,
    data: { ...data, summary: nextSummary },
  }
}

export function buildMarksheetPrintHTML(opts: {
  marksheet: any
  student: any
  course: any
  tenant: any
}): string {
  const { marksheet, student, course, tenant } = opts
  const classGroup: MarksheetClassGroup = marksheet.classGroup || detectMarksheetClassGroup(course?.name || '')
  const rawData: MarksheetMarksData = marksheet.marksData
  const { totals, data } = recomputeMarksheetTotals(rawData, classGroup)

  const schoolName = tenant?.name || 'STAR KIDS PUBLIC SCHOOL'
  const schoolAddress = tenant?.address || ''
  const schoolLogo = tenant?.logo || ''
  const directorSign = tenant?.directorSign || ''
  const session = marksheet.session || '2026-27'
  const issueDateStr = marksheet.issueDate
    ? new Date(marksheet.issueDate).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })
    : ''
  const dobStr = student?.dob ? new Date(student.dob).toLocaleDateString('en-IN') : '—'
  const genderStr = student?.gender === 'FEMALE' ? 'F' : student?.gender === 'MALE' ? 'M' : (student?.gender || '—')

  const marksRowsHtml = data.academicSubjects
    .map((subj) => {
      if (classGroup === 'PRE_PRIMARY') {
        const q = data.prePrimaryMarks?.[subj]?.quarterly || { written: '', oral: '' }
        const h = data.prePrimaryMarks?.[subj]?.halfYearly || { written: '', oral: '' }
        const a = data.prePrimaryMarks?.[subj]?.annual || { written: '', oral: '' }
        const qTot = q.written !== '' || q.oral !== '' ? (Number(q.written || 0) + Number(q.oral || 0)) : ''
        const hTot = h.written !== '' || h.oral !== '' ? (Number(h.written || 0) + Number(h.oral || 0)) : ''
        const aTot = a.written !== '' || a.oral !== '' ? (Number(a.written || 0) + Number(a.oral || 0)) : ''
        return `
        <tr>
          <td class="subj-cell">${subj}</td>
          <td>${q.written}</td><td>${q.oral}</td><td class="tot-cell">${qTot}</td>
          <td>${h.written}</td><td>${h.oral}</td><td class="tot-cell">${hTot}</td>
          <td>${a.written}</td><td>${a.oral}</td><td class="tot-cell">${aTot}</td>
        </tr>`
      } else {
        const q = data.standardMarks?.[subj]?.quarterly || { maxMarks: '100', obtained: '' }
        const h = data.standardMarks?.[subj]?.halfYearly || { maxMarks: '100', obtained: '' }
        const a = data.standardMarks?.[subj]?.annual || { maxMarks: '100', obtained: '' }
        const gQ = q.obtained !== '' ? calculateGradeFromPercentage((Number(q.obtained) / Number(q.maxMarks || 100)) * 100) : ''
        const gH = h.obtained !== '' ? calculateGradeFromPercentage((Number(h.obtained) / Number(h.maxMarks || 100)) * 100) : ''
        const gA = a.obtained !== '' ? calculateGradeFromPercentage((Number(a.obtained) / Number(a.maxMarks || 100)) * 100) : ''
        return `
        <tr>
          <td class="subj-cell">${subj.toUpperCase()}</td>
          <td>${q.maxMarks || 100}</td><td class="tot-cell">${q.obtained}</td><td>${gQ}</td>
          <td>${h.maxMarks || 100}</td><td class="tot-cell">${h.obtained}</td><td>${gH}</td>
          <td>${a.maxMarks || 100}</td><td class="tot-cell">${a.obtained}</td><td>${gA}</td>
        </tr>`
      }
    })
    .join('')

  const coRowsHtml = data.coCurricularSubjects
    .map((subj) => {
      const g = data.coCurricularGrades?.[subj] || { quarterly: '', halfYearly: '', annual: '' }
      return `
      <tr>
        <td class="subj-cell">${subj.toUpperCase()}</td>
        <td></td><td></td><td class="tot-cell">${g.quarterly || ''}</td>
        <td></td><td></td><td class="tot-cell">${g.halfYearly || ''}</td>
        <td></td><td></td><td class="tot-cell">${g.annual || ''}</td>
      </tr>`
    })
    .join('')

  const summaryRows = [
    { label: 'RESULT', key: 'result' as const },
    { label: 'PERCENTAGE', key: 'percentage' as const },
    { label: 'DIVISION', key: 'division' as const },
    { label: 'GRADE', key: 'grade' as const },
    { label: 'RANK', key: 'rank' as const },
    { label: 'REMARKS', key: 'remarks' as const },
  ]

  const summaryRowsHtml = summaryRows
    .map(
      (r) => `
      <tr>
        <td class="sum-lbl">${r.label}</td>
        <td>${data.summary?.quarterly?.[r.key] || ''}</td>
        <td>${data.summary?.halfYearly?.[r.key] || ''}</td>
        <td>${data.summary?.annual?.[r.key] || ''}</td>
      </tr>`
    )
    .join('')

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8"/>
<title>Marksheet – ${student?.fullName || 'Student'}</title>
<style>
@import url('https://fonts.googleapis.com/css2?family=Inter:wght@400;600;700;800;900&display=swap');
*{box-sizing:border-box;margin:0;padding:0}
body{font-family:'Inter',sans-serif;background:#e2e8f0;padding:14px;-webkit-print-color-adjust:exact;print-color-adjust:exact;}
.page{width:210mm;min-height:286mm;margin:0 auto;background:#fefce8;border:2px solid #334155;padding:14px 18px;position:relative;display:flex;flex-direction:column;justify-content:space-between;}
.watermark{position:absolute;top:52%;left:50%;transform:translate(-50%,-50%) rotate(-18deg);font-size:48px;font-weight:900;color:rgba(185,28,28,0.05);pointer-events:none;white-space:nowrap;z-index:0;text-align:center;}
.content{position:relative;z-index:1;}
.header{display:flex;align-items:center;gap:14px;margin-bottom:6px;}
.logo-box{width:64px;height:64px;border-radius:50%;border:2px solid #b91c1c;background:#fff;display:flex;align-items:center;justify-content:center;overflow:hidden;flex-shrink:0;}
.logo-box img{width:100%;height:100%;object-fit:contain;}
.school-head{flex:1;text-align:center;}
.school-name{font-size:23px;font-weight:900;color:#b91c1c;letter-spacing:0.6px;text-transform:uppercase;}
.school-addr{font-size:11px;color:#1e293b;font-weight:600;margin-top:2px;}
.session-line{font-size:14px;font-weight:800;color:#1e3a8a;text-decoration:underline;margin-top:4px;}
.ms-pill{display:inline-block;background:#334155;color:#fff;font-size:11px;font-weight:800;padding:3px 14px;border-radius:4px;margin:6px auto 8px;letter-spacing:1.2px;}
.top-meta{display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;font-size:11px;font-weight:700;}
.box-val{border:1.5px solid #334155;padding:3px 12px;background:#fff;border-radius:3px;min-width:64px;text-align:center;display:inline-block;}
.info-table{width:100%;border-collapse:collapse;margin-bottom:10px;font-size:11px;background:#fff;}
.info-table td{border:1px solid #475569;padding:4px 8px;}
.info-lbl{font-weight:700;color:#475569;width:110px;}
.info-val{font-weight:700;color:#0f172a;}
.marks-table{width:100%;border-collapse:collapse;font-size:11px;background:rgba(255,255,255,0.92);margin-bottom:10px;}
.marks-table th,.marks-table td{border:1px solid #334155;padding:4px 6px;text-align:center;}
.marks-table thead th{background:#e2e8f0;color:#b91c1c;font-weight:800;}
.subhead th{background:#f1f5f9 !important;color:#1e3a8a !important;font-size:10px;font-weight:700;}
.subj-cell{text-align:left !important;font-weight:700;color:#b91c1c;padding-left:8px !important;}
.tot-cell{font-weight:800;color:#0f172a;}
.grand-row td{background:#fef3c7;font-weight:900;color:#1e3a8a;}
.grade-band td{background:#dbeafe;font-weight:800;color:#1e3a8a;font-size:10.5px;}
.sum-table{width:100%;border-collapse:collapse;font-size:11px;background:#fff;margin-bottom:10px;}
.sum-table th,.sum-table td{border:1px solid #334155;padding:4px 8px;text-align:center;}
.sum-table th{background:#e2e8f0;color:#b91c1c;font-weight:800;}
.sum-lbl{text-align:left !important;font-weight:800;color:#b91c1c;width:150px;}
.footer-promo{display:flex;justify-content:space-between;font-size:11.5px;font-weight:700;color:#1e3a8a;margin:6px 0 12px;}
.congrats{text-align:center;font-size:13px;font-weight:800;color:#15803d;margin-bottom:4px;}
.sigs{display:flex;justify-content:space-between;align-items:flex-end;margin-top:16px;padding:0 12px;}
.sig-blk{text-align:center;min-width:170px;}
.sig-img{height:38px;display:flex;align-items:flex-end;justify-content:center;margin-bottom:2px;}
.sig-img img{max-height:36px;max-width:140px;object-fit:contain;}
.sig-line{border-top:1.5px solid #334155;padding-top:4px;font-size:10.5px;font-weight:800;color:#b91c1c;}
.sig-sub{font-size:9.5px;color:#1e3a8a;font-weight:700;}
@media print{
  body{background:#fff;padding:0;}
  .page{width:100%;min-height:282mm;margin:0;border:2px solid #334155;}
  @page{size:A4 portrait;margin:5mm;}
}
</style>
</head>
<body>
<div class="page">
  <div class="watermark">${schoolName.toUpperCase()}</div>
  <div class="content">
    <div class="header">
      <div class="logo-box">
        ${schoolLogo ? `<img src="${schoolLogo}" alt="Logo"/>` : '<span style="font-size:28px;">🏫</span>'}
      </div>
      <div class="school-head">
        <div class="school-name">${schoolName.toUpperCase()}</div>
        ${schoolAddress ? `<div class="school-addr">${schoolAddress}</div>` : ''}
        <div class="session-line">Session-${session}</div>
        <div class="ms-pill">MARK-SHEET</div>
      </div>
      <div style="width:64px;"></div>
    </div>

    <div class="top-meta">
      <div>Roll No. <span class="box-val">${marksheet.rollNo || student?.scholarNo || '—'}</span></div>
      ${issueDateStr ? `<div>Date: <span class="box-val">${issueDateStr}</span></div>` : ''}
      <div>
        Class <span class="box-val">${course?.name || '—'}</span> &nbsp;
        Section <span class="box-val" style="min-width:36px;">${marksheet.section || 'A'}</span>
      </div>
    </div>

    <table class="info-table">
      <tr>
        <td class="info-lbl">Student's Name</td>
        <td class="info-val" colspan="3">${student?.fullName || '—'}</td>
      </tr>
      <tr>
        <td class="info-lbl">Father's Name</td>
        <td class="info-val">${student?.fatherName || '—'}</td>
        <td class="info-lbl">Mother's Name</td>
        <td class="info-val">${student?.motherName || '—'}</td>
      </tr>
      <tr>
        <td class="info-lbl">Medium</td>
        <td class="info-val">${student?.medium || 'English'}</td>
        <td class="info-lbl">Samagra ID</td>
        <td class="info-val">${student?.samagraId || '—'}</td>
      </tr>
      <tr>
        <td class="info-lbl">Date of Birth</td>
        <td class="info-val">${dobStr}</td>
        <td class="info-lbl">Gender / Adm No.</td>
        <td class="info-val">${genderStr} &nbsp;|&nbsp; Adm No: ${student?.scholarNo || '—'}</td>
      </tr>
    </table>

    <table class="marks-table">
      <thead>
        <tr>
          <th rowspan="2" style="width:20%;">SUBJECTS</th>
          <th colspan="3">QUARTERLY EXAM</th>
          <th colspan="3">HALF YEARLY EXAM</th>
          <th colspan="3">ANNUAL EXAM</th>
        </tr>
        <tr class="subhead">
          ${classGroup === 'PRE_PRIMARY' ? `
            <th>Written<br/>(75)</th><th>Oral<br/>(25)</th><th>Total<br/>(100)</th>
            <th>Written<br/>(75)</th><th>Oral<br/>(25)</th><th>Total<br/>(100)</th>
            <th>Written<br/>(75)</th><th>Oral<br/>(25)</th><th>Total<br/>(100)</th>
          ` : `
            <th>MAX.<br/>Marks</th><th>Obtained<br/>Marks</th><th>GRADE</th>
            <th>MAX.<br/>Marks</th><th>Obtained<br/>Marks</th><th>GRADE</th>
            <th>MAX.<br/>Marks</th><th>Obtained<br/>Marks</th><th>GRADE</th>
          `}
        </tr>
      </thead>
      <tbody>
        ${marksRowsHtml}
        <tr class="grand-row">
          <td class="subj-cell">${classGroup === 'PRE_PRIMARY' ? 'TOTAL' : 'GRAND TOTAL'}</td>
          ${classGroup === 'PRE_PRIMARY' ? `
            <td></td><td></td><td>${totals.quarterly.hasAny ? totals.quarterly.obtained : ''}</td>
            <td></td><td></td><td>${totals.halfYearly.hasAny ? totals.halfYearly.obtained : ''}</td>
            <td></td><td></td><td>${totals.annual.hasAny ? totals.annual.obtained : ''}</td>
          ` : `
            <td>${totals.quarterly.max}</td><td>${totals.quarterly.hasAny ? totals.quarterly.obtained : ''}</td><td></td>
            <td>${totals.halfYearly.max}</td><td>${totals.halfYearly.hasAny ? totals.halfYearly.obtained : ''}</td><td></td>
            <td>${totals.annual.max}</td><td>${totals.annual.hasAny ? totals.annual.obtained : ''}</td><td></td>
          `}
        </tr>
        <tr class="grade-band">
          <td></td>
          <td colspan="3">GRADE</td>
          <td colspan="3">GRADE</td>
          <td colspan="3">GRADE</td>
        </tr>
        ${coRowsHtml}
      </tbody>
    </table>

    <table class="sum-table">
      <thead>
        <tr>
          <th></th>
          <th>QUARTERLY RESULT</th>
          <th>HALF YEARLY RESULT</th>
          <th>ANNUAL RESULT</th>
        </tr>
      </thead>
      <tbody>
        ${summaryRowsHtml}
      </tbody>
    </table>
  </div>

  <div class="content">
    <div class="congrats">Congratulation!</div>
    <div class="footer-promo">
      <div>Promoted to class: <u>${marksheet.promotedTo || '____________'}</u></div>
      <div>School Will Reopen on: <u>${marksheet.reopenDate || '____________'}</u></div>
    </div>

    <div class="sigs">
      <div class="sig-blk">
        <div class="sig-img"></div>
        <div class="sig-line">CLASS TEACHER</div>
      </div>
      <div class="sig-blk">
        <div class="sig-img">
          ${directorSign ? `<img src="${directorSign}" alt="Principal Signature"/>` : ''}
        </div>
        <div class="sig-line">HEAD MASTER / PRINCIPAL</div>
        <div class="sig-sub">${schoolName}</div>
      </div>
    </div>
  </div>
</div>
<script>window.onload=function(){window.print()}</script>
</body>
</html>`
}

export function openMarksheetPrintWindow(opts: {
  marksheet: any
  student: any
  course: any
  tenant: any
}) {
  const html = buildMarksheetPrintHTML(opts)
  const win = window.open('', '_blank', 'width=920,height=820')
  if (!win) {
    alert('Please allow popups to download / print Marksheet PDF.')
    return
  }
  win.document.open()
  win.document.write(html)
  win.document.close()
}

export async function downloadMarksheetDocx(opts: {
  marksheet: any
  student: any
  course: any
  tenant: any
}) {
  const { marksheet, student, course, tenant } = opts
  const classGroup: MarksheetClassGroup = marksheet.classGroup || detectMarksheetClassGroup(course?.name || '')
  const { totals, data } = recomputeMarksheetTotals(marksheet.marksData, classGroup)
  const schoolName = (tenant?.name || 'STAR KIDS PUBLIC SCHOOL').toUpperCase()
  const session = marksheet.session || '2026-27'
  const issueDateStr = marksheet.issueDate
    ? new Date(marksheet.issueDate).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })
    : ''

  const cellBorder = {
    top: { style: BorderStyle.SINGLE, size: 4, color: '334155' },
    bottom: { style: BorderStyle.SINGLE, size: 4, color: '334155' },
    left: { style: BorderStyle.SINGLE, size: 4, color: '334155' },
    right: { style: BorderStyle.SINGLE, size: 4, color: '334155' },
  }

  const mkCell = (text: string, bold = false, align: any = AlignmentType.CENTER) =>
    new TableCell({
      borders: cellBorder,
      children: [
        new Paragraph({
          alignment: align,
          children: [new TextRun({ text: text || '', bold, size: 18 })],
        }),
      ],
    })

  const marksHeaderRow = new TableRow({
    children: [
      mkCell('SUBJECT', true, AlignmentType.LEFT),
      mkCell(classGroup === 'PRE_PRIMARY' ? 'Q. Written (75)' : 'Q. Max', true),
      mkCell(classGroup === 'PRE_PRIMARY' ? 'Q. Oral (25)' : 'Q. Obt', true),
      mkCell(classGroup === 'PRE_PRIMARY' ? 'Q. Total' : 'Q. Grade', true),
      mkCell(classGroup === 'PRE_PRIMARY' ? 'HY Written (75)' : 'HY Max', true),
      mkCell(classGroup === 'PRE_PRIMARY' ? 'HY Oral (25)' : 'HY Obt', true),
      mkCell(classGroup === 'PRE_PRIMARY' ? 'HY Total' : 'HY Grade', true),
      mkCell(classGroup === 'PRE_PRIMARY' ? 'Annual Written' : 'Annual Max', true),
      mkCell(classGroup === 'PRE_PRIMARY' ? 'Annual Oral' : 'Annual Obt', true),
      mkCell(classGroup === 'PRE_PRIMARY' ? 'Annual Total' : 'Annual Grade', true),
    ],
  })

  const subjectRows = data.academicSubjects.map((subj) => {
    if (classGroup === 'PRE_PRIMARY') {
      const q = data.prePrimaryMarks?.[subj]?.quarterly || { written: '', oral: '' }
      const h = data.prePrimaryMarks?.[subj]?.halfYearly || { written: '', oral: '' }
      const a = data.prePrimaryMarks?.[subj]?.annual || { written: '', oral: '' }
      const qT = q.written !== '' || q.oral !== '' ? String(Number(q.written || 0) + Number(q.oral || 0)) : ''
      const hT = h.written !== '' || h.oral !== '' ? String(Number(h.written || 0) + Number(h.oral || 0)) : ''
      const aT = a.written !== '' || a.oral !== '' ? String(Number(a.written || 0) + Number(a.oral || 0)) : ''
      return new TableRow({
        children: [
          mkCell(subj, true, AlignmentType.LEFT),
          mkCell(q.written), mkCell(q.oral), mkCell(qT, true),
          mkCell(h.written), mkCell(h.oral), mkCell(hT, true),
          mkCell(a.written), mkCell(a.oral), mkCell(aT, true),
        ],
      })
    }
    const q = data.standardMarks?.[subj]?.quarterly || { maxMarks: '100', obtained: '' }
    const h = data.standardMarks?.[subj]?.halfYearly || { maxMarks: '100', obtained: '' }
    const a = data.standardMarks?.[subj]?.annual || { maxMarks: '100', obtained: '' }
    const gQ = q.obtained !== '' ? calculateGradeFromPercentage((Number(q.obtained) / Number(q.maxMarks || 100)) * 100) : ''
    const gH = h.obtained !== '' ? calculateGradeFromPercentage((Number(h.obtained) / Number(h.maxMarks || 100)) * 100) : ''
    const gA = a.obtained !== '' ? calculateGradeFromPercentage((Number(a.obtained) / Number(a.maxMarks || 100)) * 100) : ''
    return new TableRow({
      children: [
        mkCell(subj.toUpperCase(), true, AlignmentType.LEFT),
        mkCell(q.maxMarks || '100'), mkCell(q.obtained, true), mkCell(gQ),
        mkCell(h.maxMarks || '100'), mkCell(h.obtained, true), mkCell(gH),
        mkCell(a.maxMarks || '100'), mkCell(a.obtained, true), mkCell(gA),
      ],
    })
  })

  const grandRow = new TableRow({
    children: [
      mkCell('GRAND TOTAL', true, AlignmentType.LEFT),
      mkCell(classGroup === 'PRE_PRIMARY' ? '' : String(totals.quarterly.max), true),
      mkCell(classGroup === 'PRE_PRIMARY' ? '' : (totals.quarterly.hasAny ? String(totals.quarterly.obtained) : ''), true),
      mkCell(classGroup === 'PRE_PRIMARY' && totals.quarterly.hasAny ? String(totals.quarterly.obtained) : '', true),
      mkCell(classGroup === 'PRE_PRIMARY' ? '' : String(totals.halfYearly.max), true),
      mkCell(classGroup === 'PRE_PRIMARY' ? '' : (totals.halfYearly.hasAny ? String(totals.halfYearly.obtained) : ''), true),
      mkCell(classGroup === 'PRE_PRIMARY' && totals.halfYearly.hasAny ? String(totals.halfYearly.obtained) : '', true),
      mkCell(classGroup === 'PRE_PRIMARY' ? '' : String(totals.annual.max), true),
      mkCell(classGroup === 'PRE_PRIMARY' ? '' : (totals.annual.hasAny ? String(totals.annual.obtained) : ''), true),
      mkCell(classGroup === 'PRE_PRIMARY' && totals.annual.hasAny ? String(totals.annual.obtained) : '', true),
    ],
  })

  const doc = new Document({
    sections: [
      {
        children: [
          new Paragraph({
            alignment: AlignmentType.CENTER,
            children: [new TextRun({ text: schoolName, bold: true, size: 32, color: 'B91C1C' })],
          }),
          new Paragraph({
            alignment: AlignmentType.CENTER,
            children: [new TextRun({ text: tenant?.address || '', size: 20 })],
          }),
          new Paragraph({
            alignment: AlignmentType.CENTER,
            spacing: { after: 180 },
            children: [new TextRun({ text: `MARK-SHEET  |  Session ${session}${issueDateStr ? `  |  Date: ${issueDateStr}` : ''}`, bold: true, size: 24, color: '1E3A8A' })],
          }),
          new Paragraph({
            spacing: { after: 120 },
            children: [
              new TextRun({ text: `Student: ${student?.fullName || '—'}   |   Class: ${course?.name || '—'} (${marksheet.section || 'A'})   |   Roll No: ${marksheet.rollNo || student?.scholarNo || '—'}`, bold: true, size: 20 }),
            ],
          }),
          new Paragraph({
            spacing: { after: 180 },
            children: [
              new TextRun({ text: `Father: ${student?.fatherName || '—'}   |   Mother: ${student?.motherName || '—'}   |   Adm No: ${student?.scholarNo || '—'}`, size: 18 }),
            ],
          }),
          new Table({
            width: { size: 100, type: WidthType.PERCENTAGE },
            rows: [marksHeaderRow, ...subjectRows, grandRow],
          }),
          new Paragraph({
            spacing: { before: 200, after: 100 },
            children: [new TextRun({ text: 'EXAMINATION RESULT SUMMARY', bold: true, size: 22, color: '1E3A8A' })],
          }),
          new Table({
            width: { size: 100, type: WidthType.PERCENTAGE },
            rows: [
              new TableRow({
                children: [mkCell('METRIC', true, AlignmentType.LEFT), mkCell('QUARTERLY', true), mkCell('HALF YEARLY', true), mkCell('ANNUAL', true)],
              }),
              ...(['result', 'percentage', 'division', 'grade', 'rank', 'remarks'] as const).map(
                (k) =>
                  new TableRow({
                    children: [
                      mkCell(k.toUpperCase(), true, AlignmentType.LEFT),
                      mkCell(data.summary?.quarterly?.[k] || ''),
                      mkCell(data.summary?.halfYearly?.[k] || ''),
                      mkCell(data.summary?.annual?.[k] || ''),
                    ],
                  })
              ),
            ],
          }),
          new Paragraph({
            spacing: { before: 260 },
            children: [
              new TextRun({ text: `Promoted to Class: ${marksheet.promotedTo || '________'}     |     School Will Reopen on: ${marksheet.reopenDate || '________'}`, bold: true, size: 20 }),
            ],
          }),
          new Paragraph({
            spacing: { before: 420 },
            children: [
              new TextRun({ text: 'CLASS TEACHER                                                      HEAD MASTER / PRINCIPAL', bold: true, size: 20 }),
            ],
          }),
        ],
      },
    ],
  })

  const blob = await Packer.toBlob(doc)
  saveAs(blob, `Marksheet_${(student?.fullName || 'Student').replace(/\s+/g, '_')}.docx`)
}
