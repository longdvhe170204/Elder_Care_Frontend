import { hhmm, number, residentView } from './doseRoundView'

// Chuyển dữ liệu hợp đồng (api-006 Prescription, PrnHistory, Medication; api-001 Profile) sang thẻ thuốc khi cần.
// Chặn theo khoảng cách, số lần trong 24 giờ do backend tính (canAdministerNow, earliestNextAllowedTime); màn không
// tự tính lại (FR-025). Thiếu trường thì hiện "chưa có", không bịa.

const DAY_MS = 24 * 60 * 60 * 1000

export function medicationLabel(medication, medicationId) {
  if (!medication) return `Thuốc #${medicationId}`
  return medication.concentration ? `${medication.name} ${medication.concentration}` : medication.name
}

// Q-512: lần dùng cần Bác sĩ đồng ý khi đơn yêu cầu hoặc chỉ số nằm ngoài điều kiện của đơn (cảnh báo, không khóa).
// Cùng quy tắc với backend (PrnMedicationService.doctorAgreementReason); measure: { mã: giá trị nhập }.
export function doctorAgreementNeed(order, measure = {}) {
  const outside = (order.measurementConditions ?? []).some((c) => {
    const raw = measure[c.metric]
    if (raw == null || raw === '') return false
    const v = Number(String(raw).replace(',', '.'))
    if (!Number.isFinite(v)) return false
    return (c.minValue != null && v < c.minValue) || (c.maxValue != null && v > c.maxValue)
  })
  if (order.requiresDoctorAgreement && outside) return 'BOTH'
  if (order.requiresDoctorAgreement) return 'ORDER_REQUIRES'
  return outside ? 'CONDITION_NOT_MET' : null
}

export function prnOrderView({ prescription, history, medication, profile, now = new Date() }) {
  const uses = (history?.administrations ?? []).map((a) => a.administeredAt).sort()
  return {
    id: prescription.id,
    residentId: prescription.residentId,
    resident: residentView(prescription.residentId, profile, undefined),
    drug: medicationLabel(medication, prescription.medicationId),
    dose: [number(prescription.dosage), medication?.usageUnit].filter(Boolean).join(' '),
    dosage: prescription.dosage,
    route: prescription.route,
    minHours: prescription.minIntervalMinutes / 60,
    maxPer24h: prescription.maxDosesPer24h,
    source: prescription.medicationSource === 'FAMILY_SENT' ? 'Gia đình gửi' : 'Viện',
    lastUse: uses.length ? hhmm(uses.at(-1)) : null,
    usesIn24h: uses.filter((at) => now - new Date(at) < DAY_MS && new Date(at) <= now).length,
    canAdministerNow: history?.canAdministerNow !== false,
    earliest: history?.earliestNextAllowedTime ? hhmm(history.earliestNextAllowedTime) : null,
    // BF-07 (BR-M07-04): chỉ định dùng; các lần dùng trong 24 giờ chưa ghi hiệu quả
    indication: history?.indication ?? prescription.indication ?? null,
    // Q-512: lý do chọn nhanh là các ý của chỉ định gia đình ghi (cách nhau bằng dấu chấm phẩy)
    reasonOptions: (history?.indication ?? prescription.indication ?? '')
      .split(';')
      .map((s) => s.trim())
      .filter(Boolean),
    measurements: prescription.requiredMeasurements ?? [],
    measurementConditions: prescription.measurementConditions ?? [],
    requiresDoctorAgreement: prescription.requiresDoctorAgreement === true,
    // Hết lô thuốc dùng được (FR-044): không mở khung ghi
    available: history?.medicationAvailable !== false,
    awaitingEffect: (history?.administrations ?? [])
      .filter((a) => !a.effectiveness && now - new Date(a.administeredAt) < DAY_MS && new Date(a.administeredAt) <= now)
      .map((a) => ({ id: a.id, time: hhmm(a.administeredAt) })),
    recordedEffects: (history?.administrations ?? [])
      .filter((a) => a.effectiveness && now - new Date(a.administeredAt) < DAY_MS && new Date(a.administeredAt) <= now)
      .map((a) => ({ id: a.id, time: hhmm(a.administeredAt), effectiveness: a.effectiveness })),
  }
}
