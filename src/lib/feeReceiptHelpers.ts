/**
 * Shared helpers for Fee Receipts (Single & Bulk Print / PDF)
 * Format: A4 Portrait — Upper Half: OFFICE COPY, Lower Half: PARENT COPY
 * One receipt per page (page-break-after: always) so bulk receipts print cleanly one by one.
 */

export function convertAmountToWords(num: number): string {
  const a = [
    '', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine',
    'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen',
    'Seventeen', 'Eighteen', 'Nineteen',
  ]
  const b = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety']
  const n = Math.floor(num)
  if (n === 0) return 'Zero Rupees Only'
  const inWords = (v: number): string => {
    if (v < 20) return a[v]
    if (v < 100) return b[Math.floor(v / 10)] + (v % 10 ? ' ' + a[v % 10] : '')
    if (v < 1000) return a[Math.floor(v / 100)] + ' Hundred' + (v % 100 ? ' ' + inWords(v % 100) : '')
    if (v < 100000) return inWords(Math.floor(v / 1000)) + ' Thousand' + (v % 1000 ? ' ' + inWords(v % 1000) : '')
    if (v < 10000000) return inWords(Math.floor(v / 100000)) + ' Lakh' + (v % 100000 ? ' ' + inWords(v % 100000) : '')
    return inWords(Math.floor(v / 10000000)) + ' Crore' + (v % 10000000 ? ' ' + inWords(v % 10000000) : '')
  }
  return `Rupees ${inWords(n)} Only`
}

export interface FeeReceiptItem {
  receipt: {
    receiptNo?: string | null
    amount: number | string
    mode?: string | null
    createdAt?: string | Date | null
    notes?: string | null
  }
  student: {
    scholarNo?: string | null
    studentId?: string | null
    fullName: string
    fatherName?: string | null
    courseName?: string | null
    phone?: string | null
    parentPhone?: string | null
  }
  installmentLabel?: string
}

function renderSingleCopyHalf(
  item: FeeReceiptItem,
  tenant: any,
  copyLabel: 'OFFICE COPY' | 'PARENT COPY'
): string {
  const { receipt, student, installmentLabel } = item
  const schoolName = tenant?.name || 'School'
  const schoolAddress = tenant?.address || ''
  const schoolPhone = tenant?.phone || ''
  const schoolEmail = tenant?.email || ''
  const logoUrl = tenant?.logo || ''
  const directorSign = tenant?.directorSign || ''
  const schoolCode = tenant?.schoolCode || ''

  const depositDate = receipt.createdAt
    ? new Date(receipt.createdAt).toLocaleDateString('en-IN', { day: '2-digit', month: 'long', year: 'numeric' })
    : new Date().toLocaleDateString('en-IN', { day: '2-digit', month: 'long', year: 'numeric' })

  const paidAmount = parseFloat(String(receipt.amount || 0))
  const modeLabels: Record<string, string> = {
    CASH: 'Cash',
    UPI: 'UPI',
    BANK_TRANSFER: 'Bank Transfer',
    CHEQUE: 'Cheque',
    CARD: 'Card',
    ONLINE: 'Online',
  }
  const modeLabel = modeLabels[receipt.mode || ''] || receipt.mode || 'Cash'
  const amtWords = convertAmountToWords(paidAmount)
  const desc = installmentLabel || receipt.notes || 'Fee Deposit'

  return `
  <div class="receipt-half">
    <div class="header">
      <div class="logo-box">
        ${logoUrl ? `<img src="${logoUrl}" alt="Logo" onerror="this.parentElement.textContent='🏫'"/>` : '🏫'}
      </div>
      <div class="school-info">
        <div class="school-name">${schoolName.toUpperCase()}</div>
        <div class="school-sub">
          ${schoolAddress ? `📍 ${schoolAddress}<br/>` : ''}
          ${schoolPhone ? `📞 ${schoolPhone}` : ''}${schoolPhone && schoolEmail ? ' &nbsp;|&nbsp; ' : ''}${schoolEmail ? `✉ ${schoolEmail}` : ''}
          ${schoolCode ? ` &nbsp;|&nbsp; Code: ${schoolCode}` : ''}
        </div>
      </div>
      <div class="rec-badge">
        <div class="rec-badge-lbl">Receipt No.</div>
        <div class="rec-badge-no">${receipt.receiptNo || 'N/A'}</div>
        <div class="rec-badge-dt">${depositDate}</div>
      </div>
    </div>
    <div class="title-band">
      <span>✦ &nbsp; Fee Payment Receipt &nbsp; ✦</span>
      <span class="copy-pill">${copyLabel}</span>
    </div>
    <div class="body">
      <div class="stu-grid">
        <div class="stu-cell"><div class="lbl">Scholar No.</div><div class="val" style="color:#1a3c5e;font-weight:700;">${student.scholarNo || student.studentId || '—'}</div></div>
        <div class="stu-cell"><div class="lbl">Student Name</div><div class="val">${student.fullName}</div></div>
        <div class="stu-cell"><div class="lbl">Father's Name</div><div class="val">${student.fatherName || '—'}</div></div>
        <div class="stu-cell"><div class="lbl">Class / Course</div><div class="val">${student.courseName || '—'}</div></div>
        <div class="stu-cell"><div class="lbl">Contact</div><div class="val">${student.parentPhone || student.phone || '—'}</div></div>
        <div class="stu-cell"><div class="lbl">Payment Mode</div><div class="val">${modeLabel}</div></div>
      </div>
      <table class="fee">
        <thead><tr><th>#</th><th>Description</th><th>Type</th><th>Date</th><th>Amount (₹)</th></tr></thead>
        <tbody>
          <tr><td>1</td><td>${desc}</td><td>Fee Deposit</td><td>${depositDate}</td><td>₹${paidAmount.toLocaleString('en-IN', { minimumFractionDigits: 2 })}</td></tr>
        </tbody>
        <tfoot><tr><td colspan="4">Total Amount Received</td><td>₹${paidAmount.toLocaleString('en-IN', { minimumFractionDigits: 2 })}</td></tr></tfoot>
      </table>
      <div class="words"><strong>Amount in Words:</strong> ${amtWords}</div>
      <div class="footer">
        <span class="stamp">PAID</span>
        <div class="note">
          <strong>Note:</strong>
          • This is a computer-generated receipt.
          • Please retain this receipt for your records.
        </div>
        <div class="sig">
          <div class="sig-line">
            ${directorSign ? `<img src="${directorSign}" alt="Signature"/>` : ''}
          </div>
          <div class="sig-lbl">Auth. Signatory</div>
          <div class="sig-sub">${schoolName}</div>
        </div>
      </div>
    </div>
  </div>`
}

export function buildFeeReceiptsPrintHTML(items: FeeReceiptItem[], tenant: any, titleSuffix = ''): string {
  const pagesHtml = items.map((item) => `
    <div class="a4-page">
      ${renderSingleCopyHalf(item, tenant, 'OFFICE COPY')}
      <div class="cut-divider">
        <span>✂ &nbsp; CUT HERE &nbsp; ✂</span>
      </div>
      ${renderSingleCopyHalf(item, tenant, 'PARENT COPY')}
    </div>
  `).join('')

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8"/>
<title>Fee Receipts${titleSuffix ? ' – ' + titleSuffix : ''}</title>
<style>
@import url('https://fonts.googleapis.com/css2?family=Inter:wght@400;600;700;800&display=swap');
*{box-sizing:border-box;margin:0;padding:0}
body{font-family:'Inter',sans-serif;background:#f0f4f8;padding:16px;-webkit-print-color-adjust:exact;print-color-adjust:exact;}
.a4-page{width:210mm;min-height:282mm;margin:0 auto 24px auto;background:#fff;box-shadow:0 4px 24px rgba(0,0,0,0.12);border-radius:8px;padding:10px 14px;display:flex;flex-direction:column;justify-content:space-between;page-break-after:always;}
.receipt-half{border:1.5px solid #1a3c5e;border-radius:8px;overflow:hidden;display:flex;flex-direction:column;}
.cut-divider{display:flex;align-items:center;margin:8px 0;text-align:center;}
.cut-divider::before,.cut-divider::after{content:'';flex:1;border-bottom:1.5px dashed #94a3b8;}
.cut-divider span{padding:0 12px;font-size:9px;font-weight:700;color:#64748b;letter-spacing:1.5px;text-transform:uppercase;}
.header{background:linear-gradient(135deg,#1a3c5e 0%,#0f2540 100%);color:#fff;padding:10px 18px;display:flex;align-items:center;gap:14px}
.logo-box{width:46px;height:46px;border-radius:8px;background:rgba(255,255,255,0.12);display:flex;align-items:center;justify-content:center;font-size:24px;flex-shrink:0;overflow:hidden}
.logo-box img{width:100%;height:100%;object-fit:cover}
.school-info{flex:1}
.school-name{font-size:15px;font-weight:800;letter-spacing:.4px;line-height:1.15}
.school-sub{font-size:9.5px;color:rgba(255,255,255,.78);margin-top:3px;line-height:1.35}
.rec-badge{background:rgba(255,255,255,.12);border:1px solid rgba(255,255,255,.28);border-radius:8px;padding:6px 12px;text-align:center;flex-shrink:0}
.rec-badge-lbl{font-size:8px;text-transform:uppercase;letter-spacing:1.2px;color:rgba(255,255,255,.65)}
.rec-badge-no{font-size:13px;font-weight:800;color:#fbbf24;margin-top:1px}
.rec-badge-dt{font-size:8.5px;color:rgba(255,255,255,.75);margin-top:1px}
.title-band{background:#fbbf24;padding:4px 16px;font-size:10px;font-weight:800;letter-spacing:2px;text-transform:uppercase;color:#1a3c5e;display:flex;justify-content:space-between;align-items:center}
.copy-pill{background:#1a3c5e;color:#fbbf24;padding:2px 8px;border-radius:4px;font-size:9px;letter-spacing:1px}
.body{padding:10px 16px}
.stu-grid{display:grid;grid-template-columns:1fr 1fr 1fr;border:1px solid #e2e8f0;border-radius:6px;overflow:hidden;margin-bottom:8px}
.stu-cell{padding:5px 10px;border-bottom:1px solid #e2e8f0;border-right:1px solid #e2e8f0}
.stu-cell:nth-child(3n){border-right:none}
.stu-cell:nth-last-child(-n+3){border-bottom:none}
.stu-cell:nth-child(odd){background:#f8fafc}
.lbl{font-size:8px;text-transform:uppercase;letter-spacing:.7px;color:#64748b;font-weight:700;margin-bottom:1px}
.val{font-size:11px;font-weight:600;color:#0f172a}
table.fee{width:100%;border-collapse:collapse;margin-bottom:7px}
table.fee thead tr{background:#1a3c5e;color:#fff}
table.fee th{padding:5px 10px;font-size:9.5px;text-align:left;font-weight:700;letter-spacing:.4px}
table.fee th:last-child{text-align:right}
table.fee td{padding:5px 10px;font-size:11px;border-bottom:1px solid #e2e8f0}
table.fee td:last-child{text-align:right;font-weight:700}
table.fee tfoot tr{background:#ecfdf5}
table.fee tfoot td{padding:6px 10px;font-weight:800;font-size:11.5px;border-top:1.5px solid #10b981}
table.fee tfoot td:last-child{color:#059669;text-align:right}
.words{background:#fffbeb;border:1px dashed #f59e0b;border-radius:6px;padding:5px 10px;margin-bottom:8px;font-size:10px;color:#78350f}
.words strong{font-weight:700}
.footer{display:flex;justify-content:space-between;align-items:flex-end;margin-top:6px;padding-top:6px;border-top:1px solid #e2e8f0;position:relative}
.note{font-size:8.5px;color:#64748b;max-width:300px;line-height:1.4}
.sig{text-align:center;min-width:140px}
.sig-line{width:140px;height:30px;border-bottom:1.5px solid #0f172a;margin-bottom:3px;display:flex;align-items:flex-end;justify-content:center}
.sig-line img{max-height:28px;max-width:130px;object-fit:contain}
.sig-lbl{font-size:8.5px;font-weight:800;color:#0f172a;text-transform:uppercase;letter-spacing:.4px}
.sig-sub{font-size:8px;color:#64748b}
.stamp{position:absolute;top:0px;right:155px;border:2px solid #10b981;border-radius:6px;padding:2px 10px;font-size:13px;font-weight:900;color:#10b981;transform:rotate(-8deg);letter-spacing:2px;opacity:.85}
@media print{
  body{background:#fff;padding:0}
  .a4-page{width:100%;min-height:278mm;margin:0;box-shadow:none;padding:4mm 6mm;page-break-after:always}
  @page{margin:4mm;size:A4 portrait}
}
</style>
</head>
<body>
${pagesHtml}
<script>window.onload=function(){window.print()}</script>
</body>
</html>`
}

export function openFeeReceiptsPrintWindow(
  items: FeeReceiptItem[],
  tenant: any,
  opts?: { win?: Window | null; titleSuffix?: string }
) {
  const html = buildFeeReceiptsPrintHTML(items, tenant, opts?.titleSuffix)
  const targetWin = opts?.win || window.open('', '_blank', 'width=960,height=780')
  if (!targetWin) {
    alert('Please allow popups for this site to download / print receipts.')
    return
  }
  targetWin.document.open()
  targetWin.document.write(html)
  targetWin.document.close()
}
