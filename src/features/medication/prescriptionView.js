import { todayVN } from './doseRound'
import { hhmm, number } from './doseRoundView'
import { medicationLabel } from './prnView'

// Chuyển dữ liệu hợp đồng (api-006 Prescription, Medication, Issue) sang dữ liệu cho màn Đơn thuốc và dựng thân lệnh
// kê đơn, đổi liều (NewPrescription). Chỉ đọc trường có trong hợp đồng (DESIGN.md mục 13 điều 6): đơn vị liều lấy từ
// danh mục thuốc (usageUnit), người kê nội bộ không có tên trong hợp đồng nên không hiện tên.

const STATUS = {
  PENDING_EFFECTIVE: 'Chờ hiệu lực',
  ACTIVE: 'Hiệu lực',
  SUSPENDED: 'Tạm dừng',
  DISCONTINUED: 'Đã ngừng',
  EXPIRED: 'Hết hạn',
}
export const STATUS_FILTERS = ['Tất cả', ...Object.values(STATUS)]

// Mã ngày theo ISO-8601: 1 = thứ hai … 7 = chủ nhật (chủ dự án chốt 2026-11-08)
export const DAY_LABELS = { 1: 'Thứ 2', 2: 'Thứ 3', 3: 'Thứ 4', 4: 'Thứ 5', 5: 'Thứ 6', 6: 'Thứ 7', 7: 'Chủ nhật' }

const SLOT = /^([01]\d|2[0-3]):[0-5]\d$/

// "08:00, 20:00" → ['08:00', '20:00']; sai định dạng hoặc rỗng → null
export function parseSlots(text) {
  const slots = String(text ?? '')
    .split(/[,\s]+/)
    .filter(Boolean)
  return slots.length > 0 && slots.every((s) => SLOT.test(s)) ? slots : null
}

function frequencyText(p) {
  if (p.prescriptionType === 'PRN')
    return `Khi cần: cách ít nhất ${p.minIntervalMinutes / 60} giờ, tối đa ${p.maxDosesPer24h} lần trong 24 giờ`
  const f = p.frequency
  if (!f) return 'Chưa có tần suất'
  if (f.type === 'TIMED_SLOTS') return `Các mốc giờ: ${(f.timedSlots ?? []).join(', ')}`
  if (f.type === 'EVERY_N_HOURS') return `Mỗi ${f.everyNHours} giờ${f.firstSlot ? `, từ ${hhmm(f.firstSlot)}` : ''}`
  return `${(f.daysOfWeek ?? []).map((d) => DAY_LABELS[d]).join(', ')}: ${(f.timedSlots ?? []).join(', ')}`
}

function prescriberText(prescriber) {
  if (prescriber?.type === 'FAMILY') return prescriber.prescriberName ? `Gia đình hướng dẫn: ${prescriber.prescriberName}` : 'Gia đình hướng dẫn'
  if (prescriber?.type !== 'EXTERNAL') return 'Bác sĩ của viện (đơn cũ)'
  return [prescriber.prescriberName, prescriber.facilityName].filter(Boolean).join(', ') || 'Bên ngoài'
}

export function ingredientText(allergenIds, allergenMap) {
  if (!Array.isArray(allergenIds) || allergenIds.length === 0 || !(allergenMap instanceof Map)) return ''
  return allergenIds.map((id) => allergenMap.get(id)).filter(Boolean).join(', ')
}

// Tóm tắt một đơn cho cột "Dùng cho đơn" của tab Tiếp nhận thuốc: loại, liều mỗi lần, giờ (hoặc giới hạn khi cần);
// đơn không còn Hiệu lực thì kèm trạng thái. unit: đơn vị của lô (viên, gói…).
export function boundOrderSummary(p, unit) {
  const dose = [number(p.dosage), unit].filter(Boolean).join(' ')
  const f = p.frequency
  const when =
    p.prescriptionType === 'PRN'
      ? `tối đa ${p.maxDosesPer24h} lần/24 giờ`
      : f?.type === 'EVERY_N_HOURS'
        ? `mỗi ${f.everyNHours} giờ`
        : f?.type === 'DAYS_OF_WEEK'
          ? `${(f.daysOfWeek ?? []).map((d) => DAY_LABELS[d]).join(', ')}: ${[...(f.timedSlots ?? [])].sort().join(', ')}`
          : [...(f?.timedSlots ?? [])].sort().join(', ')
  const type = p.prescriptionType === 'PRN' ? 'Khi cần' : 'Định kỳ'
  const status = p.status !== 'ACTIVE' && STATUS[p.status]
  return [type, dose, when, status].filter(Boolean).join(' · ')
}

export function prescriptionView({ prescription: p, medication }) {
  return {
    id: p.id,
    residentId: p.residentId,
    prescriptionGroupId: p.prescriptionGroupId ?? null,
    drug: medicationLabel(medication, p.medicationId),
    dose: [number(p.dosage), medication?.usageUnit].filter(Boolean).join(' '),
    route: p.route,
    type: p.prescriptionType,
    typeLabel: p.prescriptionType === 'PERIODIC' ? 'Định kỳ' : 'Khi cần (PRN)',
    status: STATUS[p.status],
    statusCode: p.status,
    frequencyText: frequencyText(p),
    prescriberText: prescriberText(p.prescriber),
    prescribedAt: p.prescriber?.prescribedAt,
    startedAt: p.startedAt,
    instructionNote: p.instructionNote,
    replacesId: p.replacesId,
    replacedById: p.replacedById,
    // Tạm dừng do tiếp nhận hoặc trở về từ bệnh viện, chờ phiếu đối chiếu (FR-034; api-006 suspensionReason)
    awaitingReconciliation: p.status === 'SUSPENDED' && p.suspensionReason === 'RECONCILIATION_PENDING',
    confirmedIssues: (p.confirmedIssues ?? []).map((i) => ({ issueCode: i.issueCode, text: issueText(i) })),
    allowedCommands: p.allowedCommands ?? [],
    // BF-07: mức quan trọng, chỉ số cần đo, chỉ định PRN, Tiếp tục tạm theo giấy ra viện
    critical: p.timeCriticality === 'CRITICAL',
    measurements: p.requiredMeasurements ?? [],
    measurementConditions: p.measurementConditions ?? [],
    indication: p.indication ?? null,
    tempResumed: Boolean(p.tempResumedAt),
    raw: p,
  }
}

// Diễn giải một vấn đề kiểm tra (FR-007, FR-008) từ dữ liệu backend trả; backend không trả câu chữ nên màn dựng
export function issueText(issue) {
  if (issue.issueType === 'DUPLICATE_ACTIVE_INGREDIENT')
    return `Trùng hoạt chất ${issue.activeIngredient} với đơn #${issue.duplicatePrescriptionId}`
  if (issue.issueType === 'ALLERGY_CONFLICT')
    return `Xung đột dị ứng ${issue.activeIngredient}${issue.severity ? `, mức ${issue.severity}` : ''}`
  if (issue.issueType === 'OTHER_ALLERGY_REVIEW')
    return 'Dị ứng khác trong hồ sơ cần xem xét thủ công, hệ thống không tự kiểm'
  return issue.issueCode ?? 'Vấn đề chưa phân loại'
}

const at = (day, time) => `${day}T${time}:00+07:00`

function frequencyBody(form, day) {
  if (form.frequencyType === 'EVERY_N_HOURS')
    return { type: 'EVERY_N_HOURS', everyNHours: Number(form.everyNHours), firstSlot: at(day, form.firstSlot) }
  if (form.frequencyType === 'DAYS_OF_WEEK')
    return { type: 'DAYS_OF_WEEK', daysOfWeek: [...form.daysOfWeek].sort((a, b) => a - b), timedSlots: parseSlots(form.timedSlots) }
  return { type: 'TIMED_SLOTS', timedSlots: parseSlots(form.timedSlots) }
}

function confirmationsOf(confirmations = {}) {
  return Object.entries(confirmations)
    .filter(([, reason]) => reason?.trim())
    .map(([issueCode, reason]) => ({ issueCode, reason: reason.trim() }))
}

// form: giá trị các ô của khung Nhập đơn (chuỗi); thời điểm bắt đầu là bây giờ theo giờ Việt Nam
export function newPrescriptionBody(form, now = new Date()) {
  const day = form.startedDate || todayVN(now)
  const startTime = form.startedDate && form.startedDate !== todayVN(now) ? '00:00' : hhmm(now)
  const periodic = form.prescriptionType === 'PERIODIC'
  const confirmations = confirmationsOf(form.confirmations)
  const customName = form.customMedicationName?.trim()
  return {
    ...(form.medicationId && { medicationId: Number(form.medicationId) }),
    ...(customName && { customMedicationName: customName }),
    ...(form.customConcentration?.trim() && { customConcentration: form.customConcentration.trim() }),
    ...(form.customDosageForm?.trim() && { customDosageForm: form.customDosageForm.trim() }),
    ...(form.customUsageUnit?.trim() && { customUsageUnit: form.customUsageUnit.trim() }),
    ...(form.customActiveIngredient?.trim() && { customActiveIngredient: form.customActiveIngredient.trim() }),
    dosage: Number(form.dosage),
    route: form.route,
    prescriptionType: form.prescriptionType,
    ...(periodic && { frequency: frequencyBody(form, day) }),
    ...(!periodic && { minIntervalMinutes: Number(form.minIntervalMinutes), maxDosesPer24h: Number(form.maxDosesPer24h) }),
    startedAt: at(day, startTime),
    ...(form.endedAt && { endedAt: form.endedAt }),
    medicationSource: form.medicationSource,
    prescriber:
      form.prescriberType === 'INTERNAL'
        ? { type: 'INTERNAL', ...(form.prescribedAt && { prescribedAt: form.prescribedAt }) }
        : form.prescriberType === 'FAMILY'
          ? { type: 'FAMILY', prescriberName: form.prescriberName.trim(), prescribedAt: form.prescribedAt }
          : { type: 'EXTERNAL', facilityName: form.facilityName.trim(), prescriberName: form.prescriberName.trim(), prescribedAt: form.prescribedAt },
    ...(form.instructionNote?.trim() && { instructionNote: form.instructionNote.trim() }),
    ...(form.timeCriticality === 'CRITICAL' && { timeCriticality: 'CRITICAL' }),
    ...(form.requiredMeasurements?.length > 0 && { requiredMeasurements: form.requiredMeasurements }),
    ...(form.measurementConditions?.length > 0 && { measurementConditions: form.measurementConditions }),
    ...(form.chronicDisease && { chronicDisease: true }),
    ...(form.prescriptionType === 'PRN' && form.requiresDoctorAgreement && { requiresDoctorAgreement: true }),
    ...(form.indication?.trim() && { indication: form.indication.trim() }),
    ...(confirmations.length > 0 && { issueConfirmations: confirmations }),
  }
}

// Đổi liều = ngừng đơn cũ và tạo đơn thay thế trong một lệnh (BR-M07-07): giữ thuốc, loại đơn, nguồn, người kê của
// đơn cũ; form: { dosage, route, timedSlots, instructionNote, reason, effectiveFrom 'YYYY-MM-DDTHH:mm', confirmations }
export function changeDosageBody(prescription, form) {
  const effectiveFrom = `${form.effectiveFrom}:00+07:00`
  const confirmations = confirmationsOf(form.confirmations)
  const periodic = prescription.prescriptionType === 'PERIODIC'
  const frequency =
    periodic && prescription.frequency?.type === 'TIMED_SLOTS'
      ? { ...prescription.frequency, timedSlots: parseSlots(form.timedSlots) }
      : prescription.frequency
  const newPrescription = {
    medicationId: prescription.medicationId,
    dosage: Number(form.dosage),
    route: form.route,
    prescriptionType: prescription.prescriptionType,
    ...(frequency && { frequency }),
    ...(prescription.minIntervalMinutes && { minIntervalMinutes: prescription.minIntervalMinutes }),
    ...(prescription.maxDosesPer24h && { maxDosesPer24h: prescription.maxDosesPer24h }),
    startedAt: effectiveFrom,
    ...(prescription.raw?.timeCriticality === 'CRITICAL' && { timeCriticality: 'CRITICAL' }),
    ...(prescription.raw?.requiredMeasurements?.length > 0 && { requiredMeasurements: prescription.raw.requiredMeasurements }),
    ...(prescription.raw?.indication && { indication: prescription.raw.indication }),
    ...(prescription.endedAt && { endedAt: prescription.endedAt }),
    medicationSource: prescription.medicationSource,
    prescriber: prescription.prescriber,
    ...(form.instructionNote?.trim() && { instructionNote: form.instructionNote.trim() }),
    ...(confirmations.length > 0 && { issueConfirmations: confirmations }),
  }
  return { newPrescription, effectiveFrom, reason: form.reason.trim() }
}
