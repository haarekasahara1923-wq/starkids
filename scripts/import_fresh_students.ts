/**
 * scripts/import_fresh_students.ts
 * Maps the attached Excel file (Sheet1) column-wise and classwise into the Student table.
 *
 * Usage:
 *   npx tsx scripts/import_fresh_students.ts --dry-run
 *   npx tsx scripts/import_fresh_students.ts
 */

import 'dotenv/config'
import fs from 'fs'
import path from 'path'
import * as xlsx from 'xlsx'
import { PrismaClient } from '@prisma/client'
import { Pool } from 'pg'
import { PrismaPg } from '@prisma/adapter-pg'

const DEFAULT_EXCEL_DIR =
  'C:/Users/baba/.gemini/antigravity/brain/dd0759b4-34fd-4151-a22f-c500867cc514/.user_uploaded'

function findExcelFile(): string {
  const argPath = process.argv.find((a) => a.endsWith('.xlsx'))
  if (argPath && fs.existsSync(argPath)) return argPath
  if (fs.existsSync(DEFAULT_EXCEL_DIR)) {
    const files = fs.readdirSync(DEFAULT_EXCEL_DIR).filter((f) => f.endsWith('.xlsx'))
    if (files.length > 0) return path.join(DEFAULT_EXCEL_DIR, files[0])
  }
  throw new Error('Excel (.xlsx) file not found')
}

function normalizeClassKey(raw: string): string {
  const s = (raw || '').toLowerCase().replace(/\./g, '').replace(/\s+/g, ' ').trim()
  if (s.includes('nursery') || s.includes('nursary')) return 'nursery'
  if (s === 'lkg' || s.includes('lkg')) return 'lkg'
  if (s === 'ukg' || s.includes('ukg')) return 'ukg'
  const m = s.match(/(\d+)/)
  if (m) return `class_${parseInt(m[1], 10)}`
  return s
}

function parseExcelDate(val: unknown): Date | null {
  if (val === undefined || val === null || val === '') return null
  if (typeof val === 'number') {
    const epoch = new Date(Date.UTC(1899, 11, 30))
    const d = new Date(epoch.getTime() + val * 86400000)
    return isNaN(d.getTime()) ? null : d
  }
  // Fix double slashes like "11/07//2025"
  const s = String(val).trim().replace(/\/+/g, '/')
  if (!s) return null
  const m = s.match(/^(\d{1,3})[\/\-\.](\d{1,2})[\/\-\.](\d{2,4})$/)
  if (m) {
    let day = parseInt(m[1], 10)
    const month = parseInt(m[2], 10)
    let year = parseInt(m[3], 10)
    if (m[3].length === 2) year = year > 50 ? 1900 + year : 2000 + year
    // Handle typo like "069/07/2022" -> day 6
    if (day > 31) day = parseInt(String(day).slice(0, 2), 10)
    if (day > 31) day = parseInt(String(day).slice(0, 1), 10)
    const dt = new Date(Date.UTC(year, month - 1, day))
    return isNaN(dt.getTime()) ? null : dt
  }
  const parsed = new Date(s)
  return isNaN(parsed.getTime()) ? null : parsed
}

const ones = [
  '', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine',
  'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen',
  'Seventeen', 'Eighteen', 'Nineteen',
]
const tens = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety']
const daysWords = [
  '', 'First', 'Second', 'Third', 'Fourth', 'Fifth', 'Sixth', 'Seventh', 'Eighth', 'Ninth',
  'Tenth', 'Eleventh', 'Twelfth', 'Thirteenth', 'Fourteenth', 'Fifteenth', 'Sixteenth',
  'Seventeenth', 'Eighteenth', 'Nineteenth', 'Twentieth', 'Twenty First', 'Twenty Second',
  'Twenty Third', 'Twenty Fourth', 'Twenty Fifth', 'Twenty Sixth', 'Twenty Seventh',
  'Twenty Eighth', 'Twenty Ninth', 'Thirtieth', 'Thirty First',
]
const months = [
  '', 'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
]

function convertDateToWords(date: Date | null): string | null {
  if (!date || isNaN(date.getTime())) return null
  const d = date.getUTCDate()
  const m = date.getUTCMonth() + 1
  const y = date.getUTCFullYear()

  let yearWord = ''
  if (y < 2000) {
    const f = Math.floor(y / 100)
    const s = y % 100
    yearWord =
      (f < 20 ? ones[f] : tens[Math.floor(f / 10)] + (f % 10 ? ' ' + ones[f % 10] : '')) +
      ' Hundred'
    if (s > 0) {
      yearWord +=
        ' ' + (s < 20 ? ones[s] : tens[Math.floor(s / 10)] + (s % 10 ? ' ' + ones[s % 10] : ''))
    }
  } else {
    const thousands = Math.floor(y / 1000)
    const rem = y % 1000
    yearWord = ones[thousands] + ' Thousand'
    if (rem > 0) {
      if (rem < 20) yearWord += ' ' + ones[rem]
      else if (rem < 100) {
        yearWord += ' ' + tens[Math.floor(rem / 10)] + (rem % 10 ? ' ' + ones[rem % 10] : '')
      } else {
        const h = Math.floor(rem / 100)
        const r2 = rem % 100
        yearWord += ' ' + ones[h] + ' Hundred'
        if (r2 > 0) {
          yearWord +=
            ' ' +
            (r2 < 20 ? ones[r2] : tens[Math.floor(r2 / 10)] + (r2 % 10 ? ' ' + ones[r2 % 10] : ''))
        }
      }
    }
  }
  return `${daysWords[d] || d} ${months[m] || ''} ${yearWord}`.trim()
}

function cleanText(val: unknown): string | null {
  if (val === undefined || val === null) return null
  const s = String(val).replace(/\s+/g, ' ').trim()
  return s || null
}

function cleanDigits(val: unknown): string | null {
  if (val === undefined || val === null) return null
  const s = String(val).replace(/[-\s]/g, '').trim()
  if (!s || s === '0') return null
  return s
}

function cleanPhone(val: unknown): string {
  const d = cleanDigits(val)
  return d || '0000000000'
}

async function main() {
  const isDryRun = process.argv.includes('--dry-run')
  const excelPath = findExcelFile()
  console.log(`📄 Reading Excel: ${excelPath}`)

  const wb = xlsx.readFile(excelPath)
  const ws = wb.Sheets[wb.SheetNames[0]]
  const rawRows = xlsx.utils.sheet_to_json<any[]>(ws, { header: 1 })

  // Filter out header (row 0) and empty separator rows
  const studentRows = rawRows.slice(1).filter((r) => {
    if (!r || r.length === 0) return false
    const name = cleanText(r[1])
    const cls = cleanText(r[10])
    return Boolean(name && cls)
  })

  console.log(`📊 Found ${studentRows.length} valid student rows in Excel.`)

  const classCounts: Record<string, number> = {}
  const parsedStudents = studentRows.map((r) => {
    const classRaw = cleanText(r[10]) || ''
    const classKey = normalizeClassKey(classRaw)
    classCounts[classRaw] = (classCounts[classRaw] || 0) + 1

    const dob = parseExcelDate(r[8])
    const admissionDate = parseExcelDate(r[11]) || new Date()

    return {
      scholarNo: cleanText(r[0]),
      fullName: cleanText(r[1])!,
      fatherName: cleanText(r[2]),
      motherName: cleanText(r[3]),
      phone: cleanPhone(r[4]),
      parentPhone: cleanDigits(r[4]),
      caste: cleanText(r[5]),
      medium: cleanText(r[6]) || 'English',
      address: cleanText(r[7]),
      dob,
      dobInWords: convertDateToWords(dob),
      firstAdmissionClass: cleanText(r[9]),
      classRaw,
      classKey,
      admissionDate,
      aadhaarNo: cleanDigits(r[12]),
      samagraId: cleanDigits(r[13]),
      penId: cleanDigits(r[14]),
      aparId: cleanDigits(r[15]),
      bankName: cleanText(r[16]),
      bankAccountNo: cleanDigits(r[17]),
      ifsc: cleanText(r[18]) === '0' ? null : cleanText(r[18]),
    }
  })

  console.log('📚 Classwise breakdown:', classCounts)

  const pool = new Pool({ connectionString: process.env.DATABASE_URL })
  const prisma = new PrismaClient({ adapter: new PrismaPg(pool) })

  try {
    const tenants = await prisma.tenant.findMany({ select: { id: true, name: true } })
    console.log(`🏫 Tenants found: ${tenants.map((t) => `${t.name} (${t.id})`).join(', ')}`)

    for (const tenant of tenants) {
      const courses = await prisma.course.findMany({
        where: { tenantId: tenant.id, isActive: true },
        select: { id: true, name: true, fees: true },
      })

      const courseByKey = new Map<string, { id: string; name: string; fees: number }>()
      for (const c of courses) {
        courseByKey.set(normalizeClassKey(c.name), c)
      }

      const missingClasses = new Set<string>()
      for (const s of parsedStudents) {
        if (!courseByKey.has(s.classKey)) missingClasses.add(`${s.classRaw} (${s.classKey})`)
      }

      if (missingClasses.size > 0) {
        console.warn(`⚠️  [${tenant.name}] Missing courses for:`, Array.from(missingClasses))
      }

      if (isDryRun) {
        console.log(`✅ [DRY-RUN] [${tenant.name}] Ready to insert ${parsedStudents.length} students.`)
        continue
      }

      const dataToInsert = parsedStudents
        .filter((s) => courseByKey.has(s.classKey))
        .map((s) => {
          const course = courseByKey.get(s.classKey)!
          return {
            tenantId: tenant.id,
            courseId: course.id,
            scholarNo: s.scholarNo,
            fullName: s.fullName,
            fatherName: s.fatherName,
            motherName: s.motherName,
            phone: s.phone,
            parentPhone: s.parentPhone,
            caste: s.caste,
            medium: s.medium,
            address: s.address,
            dob: s.dob,
            dobInWords: s.dobInWords,
            firstAdmissionClass: s.firstAdmissionClass,
            admissionDate: s.admissionDate,
            aadhaarNo: s.aadhaarNo,
            samagraId: s.samagraId,
            penId: s.penId,
            aparId: s.aparId,
            bankName: s.bankName,
            bankAccountNo: s.bankAccountNo,
            ifsc: s.ifsc,
            totalFee: course.fees || 0,
            paidFee: 0,
            status: 'ACTIVE' as const,
            tcGenerated: false,
          }
        })

      const result = await prisma.student.createMany({ data: dataToInsert })
      console.log(`✅ [${tenant.name}] Inserted ${result.count} students classwise!`)
    }
  } finally {
    await prisma.$disconnect()
    await pool.end()
  }
}

main().catch((e) => {
  console.error('❌ Import failed:', e)
  process.exit(1)
})
