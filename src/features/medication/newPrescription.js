// Q-520: dữ liệu và chuyển đổi của lệnh Nhập đơn thuốc mới
export const OPEN = ['ACTIVE', 'SUSPENDED', 'PENDING_EFFECTIVE']
export const SLOT = /^([01]\d|2[0-3]):[0-5]\d$/


// Số dương, tối đa 6 chữ số và 2 số lẻ (cột DECIMAL(10,2)); nhận cả dấu phẩy
export function toPositive(text) {
  const raw = String(text ?? '').trim()
  if (!/^\d{1,6}([.,]\d{1,2})?$/.test(raw)) return null
  const n = Number(raw.replace(',', '.'))
  return n > 0 ? n : null
}

export function splitTimes(text) {
  return (text ?? '')
    .split(/[,;\s]+/)
    .map((t) => t.trim())
    .filter(Boolean)
}

// Thuốc sẽ ngừng khi lưu: mọi thuốc theo đơn còn mở, và thuốc dùng khi cần được chọn Ngừng
export function ordersToStop(orders, prnMarks) {
  return orders.filter((o) => OPEN.includes(o.statusCode) && (o.type !== 'PRN' || prnMarks[o.id] === 'stop'))
}

export function lineToItem(line, header, medications) {
  // Cùng tên và cùng hàm lượng mới lấy thuốc của danh mục; khác hàm lượng thì gửi đúng hàm lượng đã nhập (thuốc mới)
  const norm = (v) => (v ?? '').trim().toLowerCase().replace(/\s+/g, '')
  const med = medications.find(
    (m) =>
      m.active !== false &&
      norm(m.name) === norm(line.name) &&
      (!line.strength.trim() || norm(m.concentration) === norm(line.strength)),
  )
  const prescription = {
    ...(med
      ? { medicationId: med.id }
      : {
          customMedicationName: line.name.trim(),
          customConcentration: line.strength.trim(),
          customUsageUnit: line.unit.trim() || 'viên',
        }),
    dosage: toPositive(line.dose),
    route: 'Uống',
    prescriptionType: 'PERIODIC',
    frequency: { type: 'TIMED_SLOTS', timedSlots: splitTimes(line.times) },
    startedAt: new Date().toISOString(),
    medicationSource: 'FAMILY_SENT',
    prescriber: {
      type: 'EXTERNAL',
      facilityName: header.facility.trim(),
      prescriberName: header.prescriber.trim(),
      prescribedAt: header.date,
      ...(header.fileId && { prescriptionFileId: header.fileId }),
    },
    // Ghi chú cách dùng (sau ăn…) để Điều dưỡng thấy ở từng liều
    ...(line.note?.trim() && { instructionNote: line.note.trim() }),
    // Dùng đến ngày chọn thẳng trên đơn; để trống là thuốc dùng lâu dài, không có ngày kết thúc
    ...(line.endDate && { endedAt: line.endDate }),
  }
  return {
    prescription,
    ...(toPositive(line.qty) && { quantity: toPositive(line.qty), unit: line.unit.trim() || 'viên' }),
    ...(line.expiry && { expiryDate: line.expiry }),
  }
}
