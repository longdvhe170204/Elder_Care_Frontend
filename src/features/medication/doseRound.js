import { postCorrectionsByRecordTypeByOriginalRecordId } from '@/api/api000'
import { getChecklist } from '@/api/api005'
import { getMeShifts } from '@/api/api008'
import { addDays } from '@/features/activities/sessionView'
import { getResidentsById } from '@/api/api001'
import { getMe } from '@/api/api002'
import { getResidentsByResidentIdLocation } from '@/api/api003'
import {
  getMedicationDosesRounds,
  postMedicationDosesByDoseKeyAdminister,
  postMedicationDosesByDoseKeyHandoffReceipt,
  postMedicationDosesByDoseKeyHold,
  postMedicationDosesByDoseKeyPostpone,
  postMedicationDosesByDoseKeyReceive,
  postMedicationDosesByDoseKeyRefuse,
  postMedicationDosesByDoseKeyReturn,
  postMedicationDosesByDoseKeySkip,
} from '@/api/api006'
import { doseRoundView, hhmm, POSTPONE } from './doseRoundView'

// Đọc vòng phát thuốc và ghi kết quả liều qua client sinh từ hợp đồng (api-006 dose, api-001 Profile, api-003 vị trí,
// api-008 /me/shifts). Hồ sơ hoặc vị trí không đọc được thì thẻ ghi "chưa có", không chặn vòng thuốc.

const TIME_ZONE = 'Asia/Ho_Chi_Minh'
const TODAY = new Intl.DateTimeFormat('en-CA', { timeZone: TIME_ZONE })

export const todayVN = (now = new Date()) => TODAY.format(now)

async function currentShift(now) {
  try {
    const day = todayVN(now)
    const { data } = await getMeShifts({ query: { from: day, to: addDays(day, 1) } })
    const shift = (data ?? []).find((s) => new Date(s.startsAt) <= now && now < new Date(s.endsAt))
    return shift ?? null
  } catch {
    return null
  }
}

// Mã tài khoản đang đăng nhập (api-002 UserInfo.accountId) để biết liều nào chính mình đã Nhận thuốc (Q-463); không đọc
// được thì coi như chưa biết
async function myAccountId() {
  try {
    const { data } = await getMe()
    return data?.accountId ?? null
  } catch {
    return null
  }
}

// Chỉ mở rộng vòng hiện tại theo các khóa liều tồn mà checklist của ca cho phép xem.
// Vẫn lấy trạng thái và quyền thao tác từ rounds, không tự tạo thẻ từ dữ liệu checklist.
async function previousDoses(shiftId) {
  try {
    const { data } = await getChecklist({ query: { shiftId } })
    return (data.medicationDoses ?? []).filter(
      (d) => d.previousShift && ['LATE', 'MISSED'].includes(d.status) && d.doseKey && d.plannedAt,
    )
  } catch {
    // Checklist có quyền riêng. Vẫn tải được vòng phát thuốc thông thường.
    return []
  }
}

export async function loadDoseRound(arg = new Date()) {
  const opts = arg instanceof Date ? { now: arg } : (arg ?? {})
  const now = opts.now ?? new Date()
  const query = {}
  if (opts.from) query.from = opts.from
  if (opts.to) query.to = opts.to
  if (opts.floorAreaId != null) query.floorAreaId = opts.floorAreaId
  const shift = await currentShift(now)
  const previous = opts.includePrevious && shift?.id ? await previousDoses(shift.id) : []
  const keys = new Set(previous.map((d) => d.doseKey))
  for (const dose of previous) {
    if (new Date(dose.plannedAt) < new Date(query.from)) query.from = dose.plannedAt
  }
  const { data: rows } = await getMedicationDosesRounds(
    Object.keys(query).length > 0 ? { query } : {},
  )
  const doses = rows.flatMap((dose) => {
    const previousShift = keys.has(dose.doseKey) && ['LATE', 'MISSED'].includes(dose.currentStatus ?? dose.status)
    if (query.from !== opts.from && new Date(dose.scheduledTime) < new Date(opts.from) && !previousShift) return []
    return [{ ...dose, previousShift }]
  })
  const ids = [...new Set(doses.map((d) => d.residentId))]
  const profiles = {}
  const locations = {}
  await Promise.all(
    ids.map(async (id) => {
      const [profile, location] = await Promise.allSettled([
        getResidentsById({ path: { id } }),
        getResidentsByResidentIdLocation({ path: { residentId: id } }),
      ])
      if (profile.status === 'fulfilled') profiles[id] = profile.value.data
      if (location.status === 'fulfilled') locations[id] = location.value.data
    }),
  )
  const me = await myAccountId()
  return {
    ...doseRoundView({ doses, profiles, locations, now, me }),
    shift: shift ? { start: hhmm(shift.startsAt), end: hhmm(shift.endsAt) } : null,
  }
}

// Chỉ số đo trước khi dùng của một khung: [{ code, value }] từ entry.measure { MÃ: 'giá trị' } (BR-M07-26)
const measurementsOf = (entry) =>
  Object.entries(entry.measure ?? {})
    .filter(([, value]) => String(value).trim() !== '')
    .map(([code, value]) => ({ code, value: Number(String(value).replace(',', '.')) }))

// Liều đã Bỏ lỡ vẫn là trạng thái cuối (Q-327): ghi "đã dùng muộn" bằng bản đính chính của api-000, giờ dùng là giờ thực tế
// (BR-M07-26). Cách C trả 202 kèm yêu cầu phê duyệt.
export async function recordLateDose(dose, time, reason, key, now = new Date()) {
  const { status } = await postCorrectionsByRecordTypeByOriginalRecordId({
    path: { recordType: 'M07.DOSE_RESULT', originalRecordId: dose.resultId },
    headers: { 'Idempotency-Key': key },
    body: {
      type: 'AMEND_CONTENT',
      correctedContent: { resultType: 'ADMINISTERED', administeredAt: `${todayVN(now)}T${time}:00+07:00` },
      reason: reason.trim(),
    },
  })
  return status === 202 ? 'pending' : 'saved'
}

// results: [{ dose, result, time, reaction, reason, measure, key }] từ khung xác nhận; mỗi liều một lệnh, tuần tự để dừng ở lỗi
// đầu tiên (liều đã lưu giữ nguyên, liều chưa lưu còn trong khung).
export async function recordDoses(results, now = new Date()) {
  const day = todayVN(now)
  for (const entry of results) {
    const path = { doseKey: entry.dose.id }
    const headers = { 'Idempotency-Key': entry.key }
    if (entry.result === 'Đã dùng') {
      const incident = entry.incidentType ? `[${entry.incidentType}] ` : ''
      const reaction = `${incident}${entry.reaction?.trim() ?? ''}`.trim()
      await postMedicationDosesByDoseKeyAdminister({
        path,
        headers,
        body: {
          administeredAt: `${day}T${entry.time}:00+07:00`,
          basis: entry.dose.status === 'Mang theo' ? 'LEAVE_MEDICATION' : 'REGULAR',
          ...(reaction && { adverseReaction: reaction }),
          ...(measurementsOf(entry).length > 0 && { measurements: measurementsOf(entry) }),
        },
      })
    } else if (entry.result === POSTPONE) {
      await postMedicationDosesByDoseKeyPostpone({ path, headers, body: { reason: entry.reason.trim() } })
    } else if (entry.result === 'Tạm giữ 1 liều') {
      await postMedicationDosesByDoseKeyHold({ path, headers, body: { reason: entry.reason.trim() } })
    } else if (entry.result === 'Từ chối') {
      await postMedicationDosesByDoseKeyRefuse({ path, headers, body: { reason: entry.reason.trim() } })
    } else {
      await postMedicationDosesByDoseKeySkip({ path, headers, body: { reason: entry.reason.trim() } })
    }
  }
}

// Nhận thuốc (Q-463): mỗi liều một lệnh, tuần tự để dừng ở lỗi đầu tiên (liều đã nhận giữ nguyên)
export async function receiveDoses(doses) {
  for (const dose of doses) {
    await postMedicationDosesByDoseKeyReceive({
      path: { doseKey: dose.id },
      headers: { 'Idempotency-Key': crypto.randomUUID() },
    })
  }
}

// Trả lại thuốc đã nhận (Q-463): bắt buộc lý do
export async function returnDose(dose, reason) {
  await postMedicationDosesByDoseKeyReturn({
    path: { doseKey: dose.id },
    headers: { 'Idempotency-Key': crypto.randomUUID() },
    body: { reason: reason.trim() },
  })
}

// Xử lý liều thuốc khi Điều dưỡng trong ca gặp sự cố
export async function handoffDoseReceipt(dose, { outcome, reason }) {
  await postMedicationDosesByDoseKeyHandoffReceipt({
    path: { doseKey: dose.id },
    headers: { 'Idempotency-Key': crypto.randomUUID() },
    body: { outcome, reason: reason.trim() },
  })
}
