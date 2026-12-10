// Phiếu đối chiếu thuốc (spec 006 FR-034 → FR-039; api-006 Reconciliation, ReconciliationItem): nhãn, chọn phiếu đang
// làm, kiểm dòng trước khi lưu và thân PUT …/items. Không tạo sẵn dòng, không gợi ý (Q-306, Q-307); backend kiểm lại mọi
// lệnh (đủ dòng khi gửi, quy tắc hai người khi xác nhận).

// Q-518: lập mới chỉ còn "Mới tiếp nhận" (Bác sĩ lập) và "Đối chiếu toa mới"; hai loại cũ chỉ còn ở phiếu đã lập
export const REASONS = {
  ADMISSION: 'Mới tiếp nhận',
  NEW_PRESCRIPTION: 'Đối chiếu toa mới',
  HOSPITAL_RETURN: 'Trở về từ bệnh viện (phiếu cũ)',
  PROFESSIONAL_REQUEST: 'Rà soát chuyên môn (phiếu cũ)',
}

// Phiếu "Mới tiếp nhận" chưa có đơn để so: Bác sĩ chỉ quyết dùng (lập đơn theo toa) hay không dùng (Q-518)
export const ADMISSION_DECISIONS = {
  ADD_NEW: 'Dùng (lập đơn)',
  DISCONTINUE: 'Không dùng',
}

export const STATUS = {
  OPEN: 'Mở',
  DRAFT: 'Bản nháp',
  PENDING_CONFIRMATION: 'Chờ xác nhận',
  CONFIRMED: 'Đã xác nhận',
  CANCELLED: 'Đã hủy',
}

export const SOURCES = {
  CURRENT_PRESCRIPTION: 'Đơn hiện có',
  // Mọi toa của cơ sở bên ngoài (ra viện, khám ngoại trú, gia đình gửi kèm toa) đi qua dòng này (BR-M07-05)
  DISCHARGE_PRESCRIPTION: 'Toa bên ngoài',
  ADMISSION_CURRENT_MEDICATION: 'Thuốc đang dùng khi tiếp nhận',
}

export const DECISIONS = {
  CONTINUE: 'Tiếp tục',
  DISCONTINUE: 'Ngừng',
  CHANGE_DOSE: 'Thay đổi liều',
  ADD_NEW: 'Thêm mới',
}

export const NURSE_FINDINGS = {
  NO_CHANGE: 'Không thay đổi',
  CONTINUE: 'Có chỉ định tiếp tục',
  DISCONTINUE: 'Có chỉ định ngừng',
  DOSE_CHANGED: 'Khác liều lượng',
  NEW_MEDICATION: 'Thuốc mới',
  NOT_FOUND_IN_NEW: 'Không tìm thấy trong đơn mới',
  UNCLEAR_INDICATION: 'Chưa rõ chỉ định',
}

export function describeCurrentPrescription(p, m) {
  if (!p) {
    return {
      currentName: 'Không có',
      currentConcentration: '—',
      currentDosage: '—',
      currentRoute: '—',
      currentFrequency: '—',
      currentSchedule: '—',
    }
  }
  const currentName = m?.name ?? p.drug ?? `Đơn #${p.id}`
  const currentConcentration = m?.concentration || '—'
  const currentDosage =
    p.dose ||
    (p.dosage != null ? [p.dosage, m?.usageUnit].filter(Boolean).join(' ') : '') ||
    (p.raw?.dosage != null ? [p.raw.dosage, m?.usageUnit].filter(Boolean).join(' ') : '') ||
    '—'
  const currentRoute = p.route || p.raw?.route || '—'

  const rawFreq = p.raw?.frequency ?? (typeof p.frequency === 'object' ? p.frequency : null)
  const pType = p.raw?.prescriptionType ?? p.prescriptionType
  let currentFrequency = '—'
  let currentSchedule = '—'

  if (pType === 'PRN' || String(p.frequencyText ?? '').startsWith('Khi cần')) {
    currentFrequency = 'Khi cần (PRN)'
    const detail = String(p.frequencyText ?? '').replace(/^Khi cần:\s*/i, '').trim()
    currentSchedule = detail || '—'
  } else if (rawFreq?.type === 'TIMED_SLOTS' && Array.isArray(rawFreq.timedSlots)) {
    currentFrequency = `${rawFreq.timedSlots.length} lần/ngày`
    currentSchedule = rawFreq.timedSlots.join(', ') || '—'
  } else if (rawFreq?.type === 'EVERY_N_HOURS') {
    currentFrequency = `Mỗi ${rawFreq.everyNHours} giờ`
    currentSchedule = rawFreq.firstSlot ? `Từ ${String(rawFreq.firstSlot).slice(11, 16) || rawFreq.firstSlot}` : '—'
  } else if (rawFreq?.type === 'DAYS_OF_WEEK') {
    const slots = rawFreq.timedSlots ?? []
    currentFrequency = slots.length ? `${slots.length} lần/ngày (theo thứ)` : 'Theo thứ'
    currentSchedule = slots.join(', ') || '—'
  } else if (typeof p.frequency === 'string' && p.frequency.trim()) {
    currentFrequency = p.frequency.trim()
  } else if (p.frequencyText) {
    const text = String(p.frequencyText).trim()
    const slotsMatch = /^Các mốc giờ:\s*(.+)$/i.exec(text)
    if (slotsMatch) {
      const slots = slotsMatch[1].split(',').map((s) => s.trim()).filter(Boolean)
      currentFrequency = slots.length ? `${slots.length} lần/ngày` : text
      currentSchedule = slots.join(', ') || '—'
    } else {
      currentFrequency = text
    }
  }

  return { currentName, currentConcentration, currentDosage, currentRoute, currentFrequency, currentSchedule }
}

// Tự động tạo danh sách dòng đối chiếu cho toàn bộ đơn thuốc hiện có của người cao tuổi (M07-06)
// Phiếu đang Mở đã có dòng: thêm dòng "Không thay đổi" cho đơn đang dùng chưa có trong phiếu (đơn lập sau khi lập
// phiếu, Q-514), để gửi được (BR-M07-25); người dùng vẫn xem, sửa rồi lưu hoặc gửi
export function withMissingCurrentRows(rows = [], prescriptions = [], medications = []) {
  const covered = new Set(rows.map((r) => String(r.prescriptionId ?? '')).filter(Boolean))
  return [...rows, ...buildAutoRows(prescriptions, medications).filter((r) => !covered.has(String(r.prescriptionId)))]
}

export function buildAutoRows(prescriptions = [], medications = []) {
  const medById = Object.fromEntries((medications ?? []).map((m) => [m.id, m]))
  return (prescriptions ?? [])
    .filter((p) => ['ACTIVE', 'SUSPENDED', 'PENDING_EFFECTIVE'].includes(p.statusCode ?? p.status))
    .map((p) => {
      const m = medById[p.raw?.medicationId ?? p.medicationId]
      const info = describeCurrentPrescription(p, m)
      const dosageSummary = [info.currentDosage !== '—' && info.currentDosage, info.currentRoute !== '—' && info.currentRoute]
        .filter(Boolean)
        .join(' · ')
      const desc = m
        ? `${m.name} (${m.concentration ?? ''}) · ${dosageSummary || '—'}`
        : `${info.currentName} · ${dosageSummary || '—'}`
      return {
        source: 'CURRENT_PRESCRIPTION',
        prescriptionId: p.id,
        medicationDescription: desc,
        ...info,
        compareSource: 'Đơn ra viện',
        compareName: info.currentName,
        compareConcentration: '',
        compareDosage: '',
        compareRoute: '',
        compareFrequency: '',
        compareSchedule: '',
        lineNote: '',
        nurseFinding: 'NO_CHANGE',
        comparisonSummary: '',
        decision: '',
        reason: '',
        newPrescription: null,
        batchId: '',
        receivedQuantity: '',
        receivedUnit: '',
        expiryDate: '',
      }
    })
}

export function formatComparisonSummary(row) {
  if (
    row.comparisonSummary?.trim() &&
    !row.compareConcentration &&
    !row.compareDosage &&
    !row.compareRoute &&
    !row.compareFrequency &&
    !row.compareSchedule
  ) {
    return row.comparisonSummary.trim()
  }
  const freqText = [row.compareFrequency?.trim(), row.compareSchedule?.trim() && `(${row.compareSchedule.trim()})`]
    .filter(Boolean)
    .join(' ')
  const parts = [
    row.compareConcentration?.trim(),
    row.compareDosage?.trim(),
    row.compareRoute?.trim(),
    freqText,
  ].filter(Boolean)
  const main = parts.join(' · ')
  const src = row.compareSource?.trim() ? `[${row.compareSource.trim()}] ` : ''
  const note = row.lineNote?.trim() ? ` — Ghi chú: ${row.lineNote.trim()}` : ''
  if (!main && !note) return ''
  return `${src}${main}${note}`.trim()
}

// Dòng tạo đơn khi phiếu được xác nhận nên phải có đơn: Thay đổi liều, Thêm mới, và Tiếp tục thuốc của đơn ra viện hoặc
// thuốc đang dùng khi tiếp nhận (chưa có đơn trong hệ thống; FR-034a, FR-036, User Story 4 kịch bản 10)
export const needsPrescription = (item) =>
  ['CHANGE_DOSE', 'ADD_NEW'].includes(item.decision) ||
  (item.decision === 'CONTINUE' && !!item.source && item.source !== 'CURRENT_PRESCRIPTION')

// Dòng ghi lô thuốc gia đình mang đến kèm đơn, chưa gắn lô đã tiếp nhận (Q-511): dòng tạo đơn của Bác sĩ, hoặc dòng
// thuốc mới Điều dưỡng ghi khi lập phiếu (chưa có quyết định) để Bác sĩ không phải nhập lại
export const carriesBatch = (item) =>
  !item.batchId &&
  (needsPrescription(item) || (!item.decision && !!item.source && item.source !== 'CURRENT_PRESCRIPTION'))

const WORKING = ['OPEN', 'DRAFT', 'PENDING_CONFIRMATION']
const newest = (list) => [...list].sort((a, b) => b.id - a.id)[0] ?? null

// Mỗi người có tối đa một phiếu Mở hoặc Chờ xác nhận (FR-035)
export const activeTicket = (list) => newest(list.filter((t) => WORKING.includes(t.status)))

// Phiếu lý do "tiếp nhận" chưa Đã hủy (FR-034a: tối đa một phiếu)
export const admissionTicket = (list) =>
  newest(list.filter((t) => t.reason === 'ADMISSION' && t.status !== 'CANCELLED'))

const blank = (text) => !text?.trim()

// 8 tiêu chí kiểm tra tiếp nhận (BR-M07-30) ghi trên dòng tạo đơn khi Bác sĩ đối chiếu (Q-511); mặc định Đạt như form
// tiếp nhận thuốc, Bác sĩ bỏ chọn mục Không đạt
export const INTAKE_ALL_PASS = {
  labelOk: true,
  expiryOk: true,
  packagingOk: true,
  nameOk: true,
  ingredientOk: true,
  concentrationOk: true,
  dosageFormOk: true,
  storageOk: true,
}

// api-006 intakeChecks (4 nhóm) → 8 tiêu chí; nhóm bao bì Không đạt thì không biết mục con nào, đánh dấu ở Bao bì
export const intakeFromChecks = (checks) =>
  checks ? { ...INTAKE_ALL_PASS, ...checks } : undefined

// 8 tiêu chí → 4 nhóm lưu ở backend: 4 tiêu chí chuyên môn, bảo quản gộp vào nhóm bao bì (như form tiếp nhận)
export const intakeChecksBody = (i) => ({
  labelOk: i.labelOk,
  expiryOk: i.expiryOk,
  packagingOk: i.packagingOk && i.ingredientOk && i.concentrationOk && i.dosageFormOk && i.storageOk,
  nameOk: i.nameOk,
})

// Lỗi theo từng dòng, mỗi dòng một object { tên trường: lời báo }; object rỗng là dòng hợp lệ
export function itemErrors(items, { requireDecision = true } = {}) {
  return items.map((item) => {
    const errors = {}
    if (item.source === 'CURRENT_PRESCRIPTION') {
      if (!item.prescriptionId) errors.prescriptionId = 'Chọn đơn thuốc của dòng'
    } else if (blank(item.compareName) && blank(item.medicationDescription)) {
      errors.medicationDescription = 'Nhập tên thuốc, hàm lượng, liều'
    }
    if (!requireDecision) {
      if (!item.nurseFinding) errors.nurseFinding = 'Chọn kết quả đối chiếu'
    } else {
      if (!item.decision) errors.decision = 'Chọn quyết định'
      else if (item.decision === 'DISCONTINUE' && blank(item.reason)) errors.reason = 'Nhập lý do ngừng'
      else if (needsPrescription(item) && !item.newPrescription)
        errors.newPrescription = 'Lập đơn mới cho dòng này'
    }
    if (
      carriesBatch(item) &&
      item.receivedQuantity !== '' &&
      item.receivedQuantity != null &&
      !(Number(item.receivedQuantity) > 0)
    ) {
      errors.receivedQuantity = 'Số lượng nhận phải lớn hơn 0'
    }
    return errors
  })
}

// Thân PUT …/items: chỉ trường ghi được của ReconciliationItem; bỏ đơn mới khi quyết định không tạo đơn.
// withIntake (Bác sĩ): dòng tạo đơn chưa kèm lô gửi kết quả kiểm tra tiếp nhận để sinh lô khi xác nhận (Q-511);
// dòng thuốc mới Điều dưỡng ghi (chưa có quyết định) luôn gửi kết quả kiểm tra như ô đang hiện
export function itemsBody(items, { withIntake = false } = {}) {
  return items.map((item) => {
    const summary = formatComparisonSummary(item)
    const medDesc = item.compareName?.trim() || item.medicationDescription?.trim() || ''
    const qty = Number(item.receivedQuantity)
    const intake = item.intake ?? (withIntake || !item.decision ? INTAKE_ALL_PASS : null)
    return {
      ...(item.id && { id: item.id }),
      source: item.source,
      ...(item.source === 'CURRENT_PRESCRIPTION'
        ? { prescriptionId: Number(item.prescriptionId) }
        : { medicationDescription: medDesc }),
      ...(item.decision && { decision: item.decision }),
      ...(item.nurseFinding && { nurseFinding: item.nurseFinding }),
      ...(summary && { comparisonSummary: summary }),
      ...(!blank(item.reason) && { reason: item.reason.trim() }),
      ...(needsPrescription(item) &&
        item.newPrescription && { newPrescription: item.newPrescription }),
      ...(item.batchId && { batchId: Number(item.batchId) }),
      ...(carriesBatch(item) &&
        qty > 0 && {
          receivedQuantity: qty,
          ...(!blank(item.receivedUnit) && { receivedUnit: item.receivedUnit.trim() }),
          ...(!blank(item.expiryDate) && { expiryDate: item.expiryDate }),
        }),
      ...(carriesBatch(item) && intake && { intakeChecks: intakeChecksBody(intake) }),
    }
  })
}
