import { getResidentsById } from '@/api/api001'
import {
  getMedications,
  getPrescriptionsByIdPrnAdministrations,
  getResidentsByResidentIdFamilyMedications,
  getResidentsByResidentIdPrescriptions,
  postPrescriptionsByIdChangeDosage,
  postPrescriptionsByIdDiscontinue,
  postPrescriptionsByIdExtend,
  postPrescriptionsByIdResume,
  postPrescriptionsByIdResumeTemporarily,
  postPrescriptionsByIdSuspend,
  postResidentsByResidentIdPrescriptions,
  postResidentsByResidentIdPrescriptionsBatch,
  postResidentsByResidentIdPrescriptionsCheck,
} from '@/api/api006'
import { todayVN } from './doseRound'
import { residentView } from './doseRoundView'
import { prescriptionView } from './prescriptionView'
import { prnOrderView } from './prnView'

// Đọc và ghi đơn thuốc qua client sinh từ hợp đồng (api-006 prescription, medications; api-001 Profile). Danh mục
// hoặc hồ sơ không đọc được thì màn ghi "chưa có", không chặn danh sách đơn; đơn lỗi thì ném lỗi cho màn.

const LIVE_ORDER = ['ACTIVE', 'PENDING_EFFECTIVE', 'SUSPENDED']

// Lô dùng khi cần gia đình gửi đang chờ lập đơn (Q-512: gia đình hướng dẫn sau lúc tiếp nhận, hoặc đơn cũ đã ngừng):
// không theo toa, đạt kiểm tra, còn hạn, chưa gắn đơn nào còn hiệu lực. Không có danh sách đơn thì lô đang dùng không tính.
export function waitingPrnBatches(batches, prescriptions = null, today = todayVN()) {
  return (batches ?? []).filter((b) => {
    if (b.hasPrescription) return false
    if (b.intakeChecks && Object.values(b.intakeChecks).some((ok) => ok === false)) return false
    if (b.expiryDate && b.expiryDate < today) return false
    if (b.status === 'PENDING_RECONCILIATION') return true
    // Q-520: lô Chỉ giữ hộ vì thuốc của nó đã ngừng (bác sĩ khám bảo bỏ) là lô chờ hoàn trả, không phải lô chờ lập đơn
    if (b.status === 'HOLD_ONLY') return (b.boundPrescriptionIds ?? []).length === 0
    if (b.status !== 'IN_USE' || !prescriptions) return false
    return !(b.boundPrescriptionIds ?? []).some((id) => prescriptions.some((p) => p.id === id && LIVE_ORDER.includes(p.status)))
  })
}

export async function loadPrescriptionBoard(residentId, now = new Date()) {
  const [prescriptions, catalog, profile] = await Promise.allSettled([
    getResidentsByResidentIdPrescriptions({ path: { residentId } }),
    getMedications({}),
    getResidentsById({ path: { id: residentId } }),
  ])
  if (prescriptions.status === 'rejected') throw prescriptions.reason
  const medications = catalog.status === 'fulfilled' ? catalog.value.data : []
  const residentProfile = profile.status === 'fulfilled' ? profile.value.data : undefined
  const activePrn = prescriptions.value.data.filter((p) => p.prescriptionType === 'PRN' && p.status === 'ACTIVE')
  const prnHistories = await Promise.allSettled(
    activePrn.map((p) => getPrescriptionsByIdPrnAdministrations({ path: { id: p.id } })),
  )
  const prnOrders = Object.fromEntries(
    activePrn.flatMap((prescription, i) => {
      if (prnHistories[i].status !== 'fulfilled') return []
      return [
        [
          prescription.id,
          prnOrderView({
            prescription,
            history: prnHistories[i].value.data,
            medication: medications.find((m) => m.id === prescription.medicationId),
            profile: residentProfile,
            now,
          }),
        ],
      ]
    }),
  )
  return {
    medications,
    resident: residentView(residentId, residentProfile, undefined),
    prescriptions: prescriptions.value.data.map((prescription) =>
      prescriptionView({ prescription, medication: medications.find((m) => m.id === prescription.medicationId) }),
    ),
    prnOrders,
  }
}

// Lô chờ lập đơn của người cao tuổi; orders là đơn hiện có ({ id, status } theo mã trạng thái của api-006)
export async function loadWaitingPrnBatches(residentId, orders) {
  const { data } = await getResidentsByResidentIdFamilyMedications({ path: { residentId } })
  return waitingPrnBatches(data, orders)
}

export async function checkPrescription(residentId, body) {
  const { data } = await postResidentsByResidentIdPrescriptionsCheck({ path: { residentId }, body })
  return { issues: data.issues ?? [], reviewItems: data.reviewItems ?? [] }
}

export const createPrescription = (residentId, body, key) =>
  postResidentsByResidentIdPrescriptions({ path: { residentId }, headers: { 'Idempotency-Key': key }, body })

export const createPrescriptionBatch = (residentId, items, key) =>
  postResidentsByResidentIdPrescriptionsBatch({
    path: { residentId },
    headers: { 'Idempotency-Key': key },
    body: { items },
  })

export const changeDosage = (id, body, key) =>
  postPrescriptionsByIdChangeDosage({ path: { id }, headers: { 'Idempotency-Key': key }, body })

const COMMANDS = {
  SUSPEND: postPrescriptionsByIdSuspend,
  RESUME: postPrescriptionsByIdResume,
  RESUME_TEMPORARILY: postPrescriptionsByIdResumeTemporarily,
  DISCONTINUE: postPrescriptionsByIdDiscontinue,
  EXTEND: postPrescriptionsByIdExtend,
}

// command: SUSPEND | RESUME | RESUME_TEMPORARILY | DISCONTINUE | EXTEND; thân có lý do (Bác sĩ không cần căn cứ bên ngoài); extra: thân thêm,
// ví dụ { newEndedAt } của EXTEND
export const runPrescriptionCommand = (command, id, reason, key, extra = {}) =>
  COMMANDS[command]({ path: { id }, headers: { 'Idempotency-Key': key }, body: { reason: reason.trim(), ...extra } })

// Cùng nội dung gửi lại (sau lỗi mạng) dùng lại khóa; nội dung đổi thì khóa mới, tránh trùng khóa khác nội dung
export function idempotencyKeys() {
  let last = null
  return (body) => {
    const text = JSON.stringify(body)
    if (last?.text !== text) last = { text, key: crypto.randomUUID() }
    return last.key
  }
}
