/**
 * scripts/clear-students-only.ts
 * Run with: npx tsx scripts/clear-students-only.ts
 *
 * Removes all Student records and student-dependent data (fees, payments,
 * attendances, exam results, mock test results, homework submissions,
 * transport logs, admit cards, parent profiles, and STUDENT/PARENT user accounts)
 * while preserving Tenants, Courses/Classes, Batches, Teachers, and Admin accounts.
 */

import 'dotenv/config'
import { PrismaClient } from '@prisma/client'
import { Pool } from 'pg'
import { PrismaPg } from '@prisma/adapter-pg'

const pool = new Pool({ connectionString: process.env.DATABASE_URL })
const adapter = new PrismaPg(pool)
const prisma = new PrismaClient({ adapter })

async function main() {
  console.log('🧹 Clearing all student data from database (preserving classes, teachers, and admins)...\n')

  const beforeCount = await prisma.student.count()
  console.log(`📊 Current student count: ${beforeCount}`)

  const deletedAdmitCards = await prisma.admitCard.deleteMany({})
  console.log(`  ✓ Deleted AdmitCards: ${deletedAdmitCards.count}`)

  const deletedHomeworkSubs = await prisma.homeworkSubmission.deleteMany({})
  console.log(`  ✓ Deleted HomeworkSubmissions: ${deletedHomeworkSubs.count}`)

  const deletedExamResults = await prisma.examResult.deleteMany({})
  console.log(`  ✓ Deleted ExamResults: ${deletedExamResults.count}`)

  const deletedResults = await prisma.result.deleteMany({})
  console.log(`  ✓ Deleted MockTest Results: ${deletedResults.count}`)

  const deletedTransportLogs = await prisma.transportLog.deleteMany({})
  console.log(`  ✓ Deleted TransportLogs: ${deletedTransportLogs.count}`)

  const deletedAttendances = await prisma.attendance.deleteMany({
    where: { studentId: { not: null } },
  })
  console.log(`  ✓ Deleted Student Attendances: ${deletedAttendances.count}`)

  const deletedPayments = await prisma.payment.deleteMany({})
  console.log(`  ✓ Deleted Payments: ${deletedPayments.count}`)

  const deletedFees = await prisma.fee.deleteMany({})
  console.log(`  ✓ Deleted Fees: ${deletedFees.count}`)

  const deletedParents = await prisma.parentProfile.deleteMany({})
  console.log(`  ✓ Deleted ParentProfiles: ${deletedParents.count}`)

  const deletedStudents = await prisma.student.deleteMany({})
  console.log(`  ✓ Deleted Students: ${deletedStudents.count}`)

  const deletedUsers = await prisma.user.deleteMany({
    where: { role: { in: ['STUDENT', 'PARENT'] } },
  })
  console.log(`  ✓ Deleted STUDENT/PARENT User accounts: ${deletedUsers.count}`)

  const afterCount = await prisma.student.count()
  console.log(`\n✅ Student data cleanup complete! Remaining students: ${afterCount}`)
}

main()
  .catch((e) => {
    console.error('❌ Student cleanup FAILED:', e)
    process.exit(1)
  })
  .finally(async () => {
    await prisma.$disconnect()
    await pool.end()
  })
