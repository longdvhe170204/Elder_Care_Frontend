import { hhmm } from './doseRoundView'

// Q-504: một dòng của danh sách thuốc dùng khi cần cả viện (api-006 GET /prn-orders). Tình trạng là chữ, ưu tiên việc
// cần làm: hết thuốc, chờ ghi hiệu quả, chưa đủ giờ, dùng được.
export function prnOverviewRow(order, { medication, resident } = {}) {
  const drug = medication
    ? [medication.name, medication.concentration].filter(Boolean).join(' ')
    : `Thuốc #${order.medicationId}`
  let status = 'Dùng được'
  let tone = 'ok'
  if (!order.medicationAvailable) {
    status = 'Hết thuốc dùng được'
    tone = 'urgent'
  } else if (order.awaitingEffectiveness > 0) {
    status = `Chờ ghi hiệu quả (${order.awaitingEffectiveness})`
    tone = 'attention'
  } else if (!order.canAdministerNow) {
    status = order.earliestNextAllowedTime ? `Chưa đủ giờ, sớm nhất ${hhmm(order.earliestNextAllowedTime)}` : 'Chưa đủ giờ'
    tone = 'muted'
  }
  return {
    id: order.prescriptionId,
    residentId: order.residentId,
    residentName: resident?.personalInfo?.fullName ?? `Người cao tuổi #${order.residentId}`,
    drug,
    indication: order.indication ?? '',
    uses: order.maxDosesPer24h != null ? `${order.usesIn24h}/${order.maxDosesPer24h}` : String(order.usesIn24h),
    lastUse: order.lastAdministeredAt ? hhmm(order.lastAdministeredAt) : 'chưa có',
    needsDoctor: order.requiresDoctorAgreement === true,
    status,
    tone,
  }
}

const TONE_ORDER = { urgent: 0, attention: 1, muted: 2, ok: 3 }

// Việc cần làm lên đầu: hết thuốc, chờ ghi hiệu quả, chưa đủ giờ, dùng được; cùng mức giữ thứ tự cũ.
export function sortPrnOverview(items, rowOf = (x) => x) {
  return [...items].sort((a, b) => TONE_ORDER[rowOf(a).tone] - TONE_ORDER[rowOf(b).tone])
}
