// Q-520: in "Danh sách thuốc đang dùng" để người nhà mang đi khám; bác sĩ khám ghi ý kiến từng thuốc trên bản in
const OPEN = ['ACTIVE', 'SUSPENDED', 'PENDING_EFFECTIVE']

const escape = (v) =>
  String(v ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')

export function medicationListHtml({ residentName, profileCode, allergies = [], prescriptions = [], printedAt = new Date() }) {
  const rows = prescriptions
    .filter((p) => OPEN.includes(p.statusCode))
    .map(
      (p) => `<tr><td><b>${escape(p.drug)}</b></td><td>${escape(p.dose)}</td><td>${escape(
        p.type === 'PRN'
          ? `Khi cần: ${p.indication ?? ''}`
          : (p.frequencyText ?? '').replace('Các mốc giờ:', '').trim(),
      )}</td><td>${escape(p.prescriberText ?? '')}</td><td>☐ Tiếp tục &nbsp; ☐ Ngừng &nbsp; ☐ Đổi liều: ..........</td></tr>`,
    )
    .join('')
  const when = printedAt.toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' })
  return `<!doctype html><html lang="vi"><head><meta charset="utf-8"><title>Danh sách thuốc đang dùng · ${escape(residentName)}</title>
<style>body{font-family:'Be Vietnam Pro',Arial,sans-serif;margin:24px;color:#0F2235}h1{font-size:20px;margin:0 0 4px}
p{margin:2px 0;font-size:13px}table{width:100%;border-collapse:collapse;margin-top:12px;font-size:13px}
th,td{border:1px solid #7E8591;padding:6px 8px;text-align:left;vertical-align:top}th{background:#F5F7FA}
.sign{display:flex;justify-content:space-between;margin-top:24px;font-size:13px}</style></head><body>
<h1>Danh sách thuốc đang dùng</h1>
<p>${escape(residentName)}${profileCode ? ` · ${escape(profileCode)}` : ''} · Dị ứng: ${escape(allergies.length ? allergies.join(', ') : 'không ghi nhận')}</p>
<p>In lúc ${escape(when)}. Kính gửi bác sĩ khám: viện không kê đơn. Xin ghi ý kiến cho từng thuốc cụ đang dùng; thuốc mới xin ghi vào đơn.</p>
<table><thead><tr><th>Thuốc</th><th>Liều</th><th>Giờ dùng</th><th>Nơi kê</th><th>Ý kiến bác sĩ khám</th></tr></thead><tbody>${rows}</tbody></table>
<div class="sign"><span>Thuốc khác cụ đang dùng (nếu có): ....................................</span><span>Bác sĩ khám (ký, ghi rõ họ tên, nơi khám): ....................</span></div>
</body></html>`
}

export function printMedicationList(input) {
  const w = window.open('', '_blank', 'noopener=no,width=900,height=700')
  if (!w) return false
  w.document.write(medicationListHtml(input))
  w.document.close()
  w.focus()
  w.print()
  return true
}
