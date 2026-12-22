import { prisma } from '@/lib/prisma'
import { getNextPromotedClass } from '@/lib/marksheetHelpers'

export function normalizeClassKey(raw: string): string {
  const s = (raw || '').toLowerCase().replace(/\./g, '').replace(/\s+/g, ' ').trim()
  if (s.includes('nursery') || s.includes('nursary')) return 'nursery'
  if (s === 'lkg' || s.includes('lkg')) return 'lkg'
  if (s === 'ukg' || s.includes('ukg')) return 'ukg'
  const m = s.match(/(\d+)/)
  if (m) return `class_${parseInt(m[1], 10)}`
  return s
}

/**
 * Academic year runs 1st April -> 31st March.
 * Example: 2026-12-22 -> currentSession = "2026-27", nextSession = "2027-28", rolloverDate = "2027-04-01"
 */
export function getAcademicSessionInfo(now = new Date()) {
  const year = now.getFullYear()
  const month = now.getMonth() // 0-indexed: 3 = April
  const startYear = month >= 3 ? year : year - 1
  const endYear = startYear + 1

  const currentSession = `${startYear}-${String(endYear).slice(-2)}`
  const nextSession = `${endYear}-${String(endYear + 1).slice(-2)}`
  const prevSession = `${startYear - 1}-${String(startYear).slice(-2)}`
  const nextRolloverDate = `${endYear}-04-01`
  const currentCutoffDate = `${endYear}-03-31`

  return {
    startYear,
    endYear,
    currentSession,
    nextSession,
    prevSession,
    nextRolloverDate,
    currentCutoffDate,
  }
}

export async function runSessionBackupAndPromotion(
  tenantId: string,
  fromSession: string,
  toSession: string,
  options: { promoteStudents: boolean; createdBy?: string }
) {
  const { promoteStudents, createdBy } = options
  const startYear = parseInt(fromSession.split('-')[0], 10) || new Date().getFullYear()
  const cutoffDate = new Date(Date.UTC(startYear + 1, 2, 31, 23, 59, 59)) // 31st March

  return prisma.$transaction(async (tx) => {
    const courses = await tx.course.findMany({
      where: { tenantId, isActive: true },
      select: { id: true, name: true, fees: true, subjects: true },
    })
    const courseByKey = new Map(courses.map((c) => [normalizeClassKey(c.name), c]))

    const students = await tx.student.findMany({
      where: { tenantId },
      include: {
        course: { select: { id: true, name: true, fees: true, subjects: true } },
        batch: { select: { id: true, name: true } },
      },
      orderBy: [{ course: { name: 'asc' } }, { fullName: 'asc' }],
    })

    const marksheets = await tx.marksheet.findMany({
      where: { tenantId, session: fromSession },
      select: {
        studentId: true,
        rollNo: true,
        section: true,
        promotedTo: true,
        issueDate: true,
        marksData: true,
        isPublished: true,
      },
    })
    const marksheetByStudent = new Map(marksheets.map((m) => [m.studentId, m]))

    const snapshotStudents = students.map((s) => {
      const ms = marksheetByStudent.get(s.id)
      const targetClass = ms?.promotedTo?.trim() || getNextPromotedClass(s.course?.name || '')
      const nextCourse = targetClass ? courseByKey.get(normalizeClassKey(targetClass)) : undefined
      const pendingDue = Math.max(0, (s.totalFee || 0) - (s.paidFee || 0))

      return {
        id: s.id,
        scholarNo: s.scholarNo,
        fullName: s.fullName,
        fatherName: s.fatherName,
        motherName: s.motherName,
        phone: s.phone,
        parentPhone: s.parentPhone,
        dob: s.dob,
        gender: s.gender,
        medium: s.medium,
        address: s.address,
        aadhaarNo: s.aadhaarNo,
        samagraId: s.samagraId,
        penId: s.penId,
        aparId: s.aparId,
        courseId: s.courseId,
        courseName: s.course?.name || '',
        subjects: s.course?.subjects || [],
        batchName: s.batch?.name || '',
        totalFee: s.totalFee,
        paidFee: s.paidFee,
        previousDueFee: s.previousDueFee,
        pendingDue,
        status: s.status,
        tcGenerated: s.tcGenerated,
        promotedTo: targetClass || (s.status === 'ACTIVE' ? 'PASSED' : ''),
        nextCourseId: nextCourse?.id || null,
        nextCourseName: nextCourse?.name || null,
        nextCourseFee: nextCourse?.fees ?? null,
        nextCourseSubjects: nextCourse?.subjects || [],
        marksheet: ms || null,
      }
    })

    let promotedCount = 0

    if (promoteStudents) {
      for (const s of students) {
        if (s.status !== 'ACTIVE' || s.tcGenerated) continue

        const ms = marksheetByStudent.get(s.id)
        const targetClass = ms?.promotedTo?.trim() || getNextPromotedClass(s.course?.name || '')
        const nextCourse = targetClass ? courseByKey.get(normalizeClassKey(targetClass)) : undefined
        const unpaidCurrent = Math.max(0, (s.totalFee || 0) - (s.paidFee || 0))

        if (nextCourse) {
          await tx.student.update({
            where: { id: s.id },
            data: {
              courseId: nextCourse.id,
              batchId: null,
              previousDueFee: (s.previousDueFee || 0) + unpaidCurrent,
              totalFee: nextCourse.fees || 0,
              paidFee: 0,
            },
          })
          promotedCount++
        } else {
          // Highest class completed -> mark PASSED
          await tx.student.update({
            where: { id: s.id },
            data: {
              status: 'PASSED',
              previousDueFee: (s.previousDueFee || 0) + unpaidCurrent,
            },
          })
        }
      }
    }

    const backupPayload = {
      session: fromSession,
      nextSession: toSession,
      cutoffDate: cutoffDate.toISOString(),
      generatedAt: new Date().toISOString(),
      totalStudents: snapshotStudents.length,
      promotedCount,
      students: snapshotStudents,
    }

    const backup = await tx.sessionBackup.upsert({
      where: { tenantId_session: { tenantId, session: fromSession } },
      update: {
        nextSession: toSession,
        cutoffDate,
        studentCount: snapshotStudents.length,
        promotedCount,
        backupData: backupPayload as any,
        createdBy: createdBy || null,
      },
      create: {
        tenantId,
        session: fromSession,
        nextSession: toSession,
        cutoffDate,
        studentCount: snapshotStudents.length,
        promotedCount,
        backupData: backupPayload as any,
        createdBy: createdBy || null,
      },
    })

    return backup
  })
}

/**
 * Automatically runs on/after 1st April every year (starting 1st April 2027)
 * if the ending session's backup & promotion hasn't been executed yet.
 */
export async function ensureAnnualSessionRollover(tenantId: string) {
  const now = new Date()
  const year = now.getFullYear()
  const month = now.getMonth() // 3 = April

  // Only auto-rollover on/after April 1 starting from 2027 (2026-27 -> 2027-28)
  if (year < 2027 || month < 3) return null

  const endingSession = `${year - 1}-${String(year).slice(-2)}`
  const newSession = `${year}-${String(year + 1).slice(-2)}`

  const existing = await prisma.sessionBackup.findUnique({
    where: { tenantId_session: { tenantId, session: endingSession } },
    select: { id: true },
  })

  if (existing) return null

  return runSessionBackupAndPromotion(tenantId, endingSession, newSession, {
    promoteStudents: true,
    createdBy: 'AUTO_APRIL_1_ROLLOVER',
  })
}
