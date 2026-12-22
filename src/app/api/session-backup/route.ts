import { NextRequest, NextResponse } from 'next/server'
import { requireAuth } from '@/app/api/middleware'
import { prisma } from '@/lib/prisma'
import { getNextPromotedClass } from '@/lib/marksheetHelpers'
import {
  ensureAnnualSessionRollover,
  getAcademicSessionInfo,
  normalizeClassKey,
  runSessionBackupAndPromotion,
} from '@/lib/sessionHelpers'

export const dynamic = 'force-dynamic'

export async function GET(req: NextRequest) {
  const { error, user } = requireAuth(req)
  if (error) return error

  try {
    // Auto-run 1st April rollover & backup if due
    await ensureAnnualSessionRollover(user!.tenantId)

    const sessionInfo = getAcademicSessionInfo()

    const backups = await prisma.sessionBackup.findMany({
      where: { tenantId: user!.tenantId },
      orderBy: { session: 'desc' },
    })

    // Live preview of current students and their next class mapping
    const [courses, students, marksheets] = await Promise.all([
      prisma.course.findMany({
        where: { tenantId: user!.tenantId, isActive: true },
        select: { id: true, name: true, fees: true, subjects: true },
      }),
      prisma.student.findMany({
        where: { tenantId: user!.tenantId, status: 'ACTIVE', tcGenerated: false },
        include: { course: { select: { id: true, name: true, fees: true, subjects: true } } },
        orderBy: [{ course: { name: 'asc' } }, { fullName: 'asc' }],
      }),
      prisma.marksheet.findMany({
        where: { tenantId: user!.tenantId, session: sessionInfo.currentSession },
        select: { studentId: true, promotedTo: true },
      }),
    ])

    const courseByKey = new Map(courses.map((c) => [normalizeClassKey(c.name), c]))
    const msByStudent = new Map(marksheets.map((m) => [m.studentId, m]))

    const promotionPreview = students.map((s) => {
      const ms = msByStudent.get(s.id)
      const targetClass = ms?.promotedTo?.trim() || getNextPromotedClass(s.course?.name || '')
      const nextCourse = targetClass ? courseByKey.get(normalizeClassKey(targetClass)) : undefined
      return {
        studentId: s.id,
        scholarNo: s.scholarNo,
        fullName: s.fullName,
        currentClass: s.course?.name || '—',
        currentFee: s.totalFee || 0,
        pendingDue: Math.max(0, (s.totalFee || 0) - (s.paidFee || 0)),
        promotedTo: nextCourse?.name || (targetClass || 'PASSED'),
        newClassFee: nextCourse?.fees ?? 0,
        newClassSubjects: nextCourse?.subjects || [],
        willGraduate: !nextCourse,
      }
    })

    return NextResponse.json({
      success: true,
      sessionInfo,
      backups,
      promotionPreview,
    })
  } catch (err) {
    console.error('Fetch session backups error:', err)
    return NextResponse.json({ error: 'Failed to load session backups' }, { status: 500 })
  }
}

export async function POST(req: NextRequest) {
  const { error, user } = requireAuth(req)
  if (error) return error

  if (user!.role !== 'SUPER_ADMIN' && user!.role !== 'COACHING_ADMIN') {
    return NextResponse.json({ error: 'Only Super Admin can run session backup & promotion' }, { status: 403 })
  }

  try {
    const body = await req.json()
    const sessionInfo = getAcademicSessionInfo()
    const fromSession = body.fromSession || sessionInfo.currentSession
    const toSession = body.toSession || sessionInfo.nextSession
    const promoteStudents = Boolean(body.promoteStudents)

    const backup = await runSessionBackupAndPromotion(user!.tenantId, fromSession, toSession, {
      promoteStudents,
      createdBy: user!.userId,
    })

    return NextResponse.json({ success: true, data: backup })
  } catch (err) {
    console.error('Create session backup error:', err)
    return NextResponse.json({ error: 'Failed to create session backup' }, { status: 500 })
  }
}
