import { getResidentsById } from '@/api/api001'
import {
  getMedications,
  getPrescriptionsByIdPrnAdministrations,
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
import { residentView } from './doseRoundView'
import { prescriptionView } from './prescriptionView'
import { prnOrderView } from './prnView'

// Đọc và ghi đơn thuốc qua client sinh từ hợp đồng (api-006 prescription, medications; api-001 Profile). Danh mục
// hoặc hồ sơ không đọc được thì màn ghi "chưa có", không chặn danh sách đơn; đơn lỗi thì ném lỗi cho màn.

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
