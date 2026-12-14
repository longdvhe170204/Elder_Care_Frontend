import { getCatalogsByType, getResidentsById } from '@/api/api001'
import { getResidentsByResidentIdBelongingsFamilyContacts } from '@/api/api013'
import {
  getMedications,
  getResidentsByResidentIdFamilyMedications,
  getResidentsByResidentIdPrescriptions,
  postFamilyMedicationsByIdConfirmUse,
  postFamilyMedicationsByIdDispose,
  postFamilyMedicationsByIdHoldOnly,
  postFamilyMedicationsByIdMarkDepleted,
  postFamilyMedicationsByIdNotifyRunningLow,
  postFamilyMedicationsByIdReturn,
  getFamilyMedicationsLeftovers,
  postFamilyMedicationsByIdStopUse,
  postResidentsByResidentIdFamilyMedications,
} from '@/api/api006'
import { todayVN } from './doseRound'
import { residentView } from './doseRoundView'

// Thuốc gia đình gửi (spec 006 US5; FR-040 → FR-046, BR-M07-10, 11, 19, 30): tiếp nhận kèm kiểm tra, xác nhận sử dụng
// gắn đơn nguồn gia đình gửi, giữ hộ, hoàn trả, hủy kèm người chứng kiến. Không theo dõi số lượng còn (Q-393).

export const STATUS = {
  PENDING_RECONCILIATION: 'Chờ gắn thuốc',
  IN_USE: 'Được sử dụng',
  HOLD_ONLY: 'Chỉ giữ hộ',
  DEPLETED: 'Đã dùng hết',
  RETURNED: 'Đã hoàn trả',
  DISPOSED: 'Đã hủy',
}
export const DISPOSE_KIND = { FAMILY_REQUEST: 'theo yêu cầu gia đình', EXPIRED: 'do hết hạn dùng' }
export const CHECKS = [
  ['labelOk', 'Nhãn thuốc'],
  ['expiryOk', 'Hạn dùng'],
  ['packagingOk', 'Bao bì'],
  ['nameOk', 'Đúng tên người cao tuổi'],
]
export const EXTRA_CHECKS = [
  ['ingredientOk', 'Đúng hoạt chất'],
  ['concentrationOk', 'Đúng hàm lượng'],
  ['dosageFormOk', 'Đúng dạng thuốc'],
  ['storageOk', 'Điều kiện bảo quản đạt'],
]

// left: người đã rời viện không còn đơn đang dùng và đơn thuốc ngoài phạm vi của Điều dưỡng (Q-536), chỉ tải lô
export async function loadFamilyMedications(residentId, left = false) {
  const [batches, prescriptions] = await Promise.all([
    getResidentsByResidentIdFamilyMedications({ path: { residentId } }),
    left
      ? { data: [] }
      : getResidentsByResidentIdPrescriptions({ path: { residentId }, query: { status: ['ACTIVE', 'SUSPENDED', 'PENDING_EFFECTIVE'] } }),
  ])
  return {
    batches: batches.data ?? [],
    prescriptions: (prescriptions.data ?? []).filter((p) => p.medicationSource === 'FAMILY_SENT'),
  }
}

// Tải bổ sung danh mục thuốc và hồ sơ (không chặn danh sách lô thuốc nếu chưa tải xong)
// Danh mục thuốc: tiếp nhận thuốc mới thêm vào danh mục, tải lại để lần sau nhận ra đơn đang dùng (Q-513)
export function loadMedicationCatalog() {
  return getMedications({}).then(
    ({ data }) => data ?? [],
    () => [],
  )
}

export function loadFamilyMedicationExtras(residentId) {
  return {
    medications: loadMedicationCatalog(),
    allergens: getCatalogsByType({ path: { type: 'allergens' } }).then(
      ({ data }) => data ?? [],
      () => [],
    ),
    resident: getResidentsById({ path: { id: residentId } }).then(
      ({ data }) => residentView(residentId, data, undefined),
      () => residentView(residentId, undefined, undefined),
    ),
  }
}

const headers = (key) => ({ 'Idempotency-Key': key })

export const receiveBatch = (residentId, body, key) =>
  postResidentsByResidentIdFamilyMedications({ path: { residentId }, headers: headers(key), body })

// Lô ghi tự do phải chọn thuốc khi xác nhận (api-006 confirm-use): lấy thuốc của đơn đầu tiên được chọn
export const confirmUse = (batch, prescriptions, selected, packagingRecognizable, key) =>
  postFamilyMedicationsByIdConfirmUse({
    path: { id: batch.id },
    headers: headers(key),
    body: {
      prescriptionIds: selected,
      packagingRecognizable,
      ...(!batch.medicationId && { medicationId: prescriptions.find((p) => p.id === selected[0])?.medicationId }),
    },
  })

export const holdOnly = (id, reason, key) =>
  postFamilyMedicationsByIdHoldOnly({ path: { id }, headers: headers(key), body: { reason: reason.trim() } })
export const stopUse = (id, reason, key) =>
  postFamilyMedicationsByIdStopUse({ path: { id }, headers: headers(key), body: { reason: reason.trim() } })
export const markDepleted = (id, key) => postFamilyMedicationsByIdMarkDepleted({ path: { id }, headers: headers(key) })
export const notifyRunningLow = (id, note, key) =>
  postFamilyMedicationsByIdNotifyRunningLow({ path: { id }, headers: headers(key), body: { ...(note?.trim() && { note: note.trim() }) } })

// Người thân để chọn người nhận khi hoàn trả: cùng nguồn với Đồ gửi (điều dưỡng đọc được)
// Người đã rời viện còn thuốc chưa hoàn trả, trong tầng của Điều dưỡng (Q-536); kèm người có thể nhận
export const loadLeftovers = () =>
  getFamilyMedicationsLeftovers().then(
    ({ data }) => data ?? [],
    () => [],
  )

export const loadRecipientContacts = (residentId) =>
  getResidentsByResidentIdBelongingsFamilyContacts({ path: { residentId } }).then(({ data }) => data ?? [])

// Hoàn trả cả lô: số đếm thực tế, người nhận (người thân đã chọn), người chứng kiến (BR-M07-19, BR-M07-30)
export const returnBatch = (id, form, key) =>
  postFamilyMedicationsByIdReturn({
    path: { id },
    headers: headers(key),
    body: {
      quantity: Number(form.quantity),
      recipient: { type: 'FAMILY_MEMBER', id: form.recipient.familyMemberId, fullName: form.recipient.fullName },
      returnedAt: new Date().toISOString(),
      witness: form.witness.trim(),
    },
  })

// Hủy cả lô: theo yêu cầu gia đình (cần người đại diện, hình thức) hoặc do hết hạn dùng (BR-M07-19, BR-M07-30)
export const disposeBatch = (id, form, key) =>
  postFamilyMedicationsByIdDispose({
    path: { id },
    headers: headers(key),
    body: {
      quantity: Number(form.quantity),
      kind: form.kind,
      ...(form.kind === 'FAMILY_REQUEST' && { representativeId: Number(form.representativeId), requestMethod: form.requestMethod.trim() }),
      witness: form.witness.trim(),
      reason: form.reason.trim(),
    },
  })

// Sau khi Bác sĩ xác nhận đối chiếu: tự động gắn các lô Chờ đối chiếu đạt chuẩn & khớp đơn vào sử dụng (Cách B)
export async function autoBindReadyFamilyBatches(residentId, medications = []) {
  try {
    const [batchesRes, prescriptionsRes] = await Promise.all([
      getResidentsByResidentIdFamilyMedications({ path: { residentId } }),
      getResidentsByResidentIdPrescriptions({ path: { residentId }, query: { status: ['ACTIVE', 'PENDING_EFFECTIVE'] } }),
    ])
    const batches = batchesRes.data ?? []
    const prescriptions = (prescriptionsRes.data ?? []).filter((p) => p.medicationSource === 'FAMILY_SENT')
    const today = todayVN()
    let boundCount = 0

    for (const batch of batches) {
      if (batch.status !== 'PENDING_RECONCILIATION') continue
      if (batch.intakeChecks && Object.values(batch.intakeChecks).some((ok) => ok === false)) continue
      if (batch.expiryDate && batch.expiryDate < today) continue

      const matched = prescriptions.filter((p) => {
        const med = medications.find((m) => m.id === p.medicationId)
        const sameMed = batch.medicationId
          ? batch.medicationId === p.medicationId
          : Boolean(batch.customName && med?.name && batch.customName.trim().toLowerCase() === med.name.trim().toLowerCase())
        if (!sameMed) return false
        if (med?.concentration && batch.concentration && med.concentration.trim().toLowerCase() !== batch.concentration.trim().toLowerCase()) {
          return false
        }
        return true
      })

      if (matched.length === 0) continue
      try {
        await confirmUse(batch, matched, matched.map((p) => p.id), true, crypto.randomUUID())
        boundCount += 1
      } catch {
        // Nếu một lô không đủ điều kiện gắn, giữ nguyên ở Chờ đối chiếu để người dùng kiểm tra thủ công
      }
    }
    return boundCount
  } catch {
    return 0
  }
}
