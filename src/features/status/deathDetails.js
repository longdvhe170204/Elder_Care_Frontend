// Giá trị, kiểm tra và details của lệnh Ghi nhận qua đời (004 FR-069; details của api-001 record-death; test luồng qua đời
// 2026-12-03: trước đây chỉ gửi tệp bằng chứng nên backend luôn trả 422). Form ở DeathFields.jsx.

export const EMPTY_DEATH = { deathAt: '', place: '', discoveredBy: '', confirmedById: '', cause: '' }

export function deathErrors(d) {
  const errors = {}
  if (!d.deathAt) errors.deathAt = 'Nhập thời điểm qua đời'
  if (!d.place.trim()) errors.place = 'Nhập nơi mất'
  if (!d.discoveredBy.trim()) errors.discoveredBy = 'Nhập người phát hiện'
  if (!d.confirmedById) errors.confirmedBy = 'Chọn người xác nhận'
  return errors
}

export function deathDetails(d, toIso) {
  return {
    deathAt: toIso(d.deathAt),
    place: d.place.trim(),
    discoveredBy: d.discoveredBy.trim(),
    confirmedById: Number(d.confirmedById),
    ...(d.cause.trim() && { cause: d.cause.trim() }),
  }
}
