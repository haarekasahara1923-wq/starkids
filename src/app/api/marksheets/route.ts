import { NextRequest, NextResponse } from 'next/server'
import { requireAuth } from '@/app/api/middleware'
import { prisma } from '@/lib/prisma'

export const dynamic = 'force-dynamic'

export async function GET(req: NextRequest) {
  const { error, user } = requireAuth(req)
  if (error) return error

  try {
    const sp = new URL(req.url).searchParams
    const courseId = sp.get('courseId')
    const session = sp.get('session') || '2026-27'

    const where: any = { tenantId: user!.tenantId, session }
    if (courseId) where.courseId = courseId

    const marksheets = await prisma.marksheet.findMany({
      where,
      include: {
        student: {
          select: {
            id: true,
            fullName: true,
            fatherName: true,
            motherName: true,
            scholarNo: true,
            dob: true,
            gender: true,
            medium: true,
            samagraId: true,
            photo: true,
          },
        },
        course: { select: { id: true, name: true, subjects: true } },
      },
      orderBy: { updatedAt: 'desc' },
    })

    return NextResponse.json({ success: true, data: marksheets })
  } catch (err) {
    console.error('Fetch marksheets error:', err)
    return NextResponse.json({ error: 'Failed to fetch marksheets' }, { status: 500 })
  }
}

export async function POST(req: NextRequest) {
  const { error, user } = requireAuth(req)
  if (error) return error

  try {
    const body = await req.json()
    const {
      studentId,
      courseId,
      batchId,
      session = '2026-27',
      classGroup,
      rollNo,
      section,
      issueDate,
      promotedTo,
      reopenDate,
      marksData,
      isPublished,
      publishDate,
    } = body

    if (!studentId || !courseId || !marksData) {
      return NextResponse.json({ error: 'studentId, courseId, and marksData are required' }, { status: 400 })
    }

    const parsedPublishDate = publishDate ? new Date(publishDate) : null
    const publishedFlag = typeof isPublished === 'boolean' ? isPublished : false

    const saved = await prisma.marksheet.upsert({
      where: {
        studentId_session: { studentId, session },
      },
      update: {
        courseId,
        batchId: batchId || null,
        classGroup: classGroup || 'PRIMARY',
        rollNo: rollNo || null,
        section: section || 'A',
        issueDate: issueDate || null,
        promotedTo: promotedTo || null,
        reopenDate: reopenDate || null,
        marksData,
        ...(typeof isPublished === 'boolean' ? { isPublished: publishedFlag } : {}),
        ...(publishDate !== undefined ? { publishDate: parsedPublishDate } : {}),
        ...(publishedFlag ? { publishedAt: new Date() } : {}),
      },
      create: {
        tenantId: user!.tenantId,
        studentId,
        courseId,
        batchId: batchId || null,
        session,
        classGroup: classGroup || 'PRIMARY',
        rollNo: rollNo || null,
        section: section || 'A',
        issueDate: issueDate || null,
        promotedTo: promotedTo || null,
        reopenDate: reopenDate || null,
        marksData,
        isPublished: publishedFlag,
        publishDate: parsedPublishDate,
        publishedAt: publishedFlag ? new Date() : null,
      },
    })

    return NextResponse.json({ success: true, data: saved })
  } catch (err) {
    console.error('Save marksheet error:', err)
    return NextResponse.json({ error: 'Failed to save marksheet' }, { status: 500 })
  }
}

export async function PATCH(req: NextRequest) {
  const { error, user } = requireAuth(req)
  if (error) return error

  try {
    const body = await req.json()
    const { studentIds, courseId, session = '2026-27', isPublished = true, publishDate } = body

    const where: any = { tenantId: user!.tenantId, session }
    if (Array.isArray(studentIds) && studentIds.length > 0) {
      where.studentId = { in: studentIds }
    } else if (courseId) {
      where.courseId = courseId
    } else {
      return NextResponse.json({ error: 'studentIds or courseId is required' }, { status: 400 })
    }

    const parsedDate = publishDate ? new Date(publishDate) : null

    const result = await prisma.marksheet.updateMany({
      where,
      data: {
        isPublished: Boolean(isPublished),
        publishDate: parsedDate,
        publishedAt: isPublished ? new Date() : null,
      },
    })

    return NextResponse.json({ success: true, count: result.count })
  } catch (err) {
    console.error('Publish marksheets error:', err)
    return NextResponse.json({ error: 'Failed to update publish status' }, { status: 500 })
  }
}
