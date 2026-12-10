// Q-520: dữ liệu và chuyển đổi của lệnh Nhập đơn thuốc mới
export const SOURCES = ['Đơn thuốc khám ngoài', 'Giấy ra viện', 'Thuốc đang dùng khi vào viện']
export const OPEN = ['ACTIVE', 'SUSPENDED', 'PENDING_EFFECTIVE']
export const SLOT = /^([01]\d|2[0-3]):[0-5]\d$/


export function splitTimes(text) {
  return (text ?? '')
    .split(/[,;\s]+/)
    .map((t) => t.trim())
    .filter(Boolean)
}

// Y lệnh sẽ ngừng khi lưu: mọi y lệnh theo đơn còn mở, và y lệnh dùng khi cần được chọn Ngừng
export function ordersToStop(orders, prnMarks) {
  return orders.filter((o) => OPEN.includes(o.statusCode) && (o.type !== 'PRN' || prnMarks[o.id] === 'stop'))
}

export function lineToItem(line, header, medications) {
  const med = medications.find(
    (m) => m.name?.trim().toLowerCase() === line.name.trim().toLowerCase() && m.active !== false,
  )
  const prescription = {
    ...(med
      ? { medicationId: med.id }
      : {
          customMedicationName: line.name.trim(),
          customConcentration: line.strength.trim(),
          customUsageUnit: line.unit.trim() || 'viên',
        }),
    dosage: Number(String(line.dose).replace(',', '.')),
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
    instructionNote: header.source,
  }
  return {
    prescription,
    ...(Number(line.qty) > 0 && { quantity: Number(line.qty), unit: line.unit.trim() || 'viên' }),
    ...(line.expiry && { expiryDate: line.expiry }),
  }
}
