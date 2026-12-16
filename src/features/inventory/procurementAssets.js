import { BED_CODE } from './assetLabels'
import { lineAmount } from './procurementLabels'

// Q-544 (chủ dự án 2026-12-16): yêu cầu loại tài sản chưa gắn tài sản thì ghi tăng ngay trong form Ghi đã mua. Mỗi dòng yêu
// cầu điền sẵn tên, số cái, nguyên giá theo dòng; loại tài sản do người dùng chọn (Q-307). Mỗi cái là một tài sản, mã đặt
// theo số yêu cầu (YC<id>-01, -02, …); số tiền thực tế là tổng nguyên giá nên khớp khi Kế toán đối chiếu (FR-008b).

const MAX_UNITS = 50
const whole = (text) => (/^\d+$/.test(String(text).trim()) ? Number(String(text).trim()) : null)

export function assetRowsOf(request) {
  return (request.lines ?? []).map((line) => {
    const quantity = Number(line.quantity)
    const each = Number.isInteger(quantity) && quantity >= 1 && quantity <= MAX_UNITS
    return {
      name: line.name ?? '',
      count: String(each ? quantity : 1),
      unitCost: String(each ? (line.estimatedUnitPrice ?? '') : lineAmount(line)),
      typeId: '',
    }
  })
}

export function assetRowErrors(rows) {
  return rows.map((row) => {
    const count = whole(row.count)
    return {
      type: !row.typeId && 'Chọn loại tài sản',
      name: !row.name.trim() && 'Nhập tên tài sản',
      count: !(count >= 1 && count <= MAX_UNITS) && `Nhập số từ 1 đến ${MAX_UNITS}`,
      cost: !(whole(row.unitCost) > 0) && 'Nhập nguyên giá',
    }
  })
}

// Danh sách tài sản sẽ ghi tăng, mã đánh số liên tiếp qua mọi dòng
export function assetUnits(request, rows) {
  const units = []
  rows.forEach((row) => {
    const count = whole(row.count) ?? 0
    for (let i = 0; i < count; i += 1) {
      units.push({
        code: `YC${request.id}-${String(units.length + 1).padStart(2, '0')}`,
        typeId: Number(row.typeId),
        name: row.name.trim(),
        acquisitionCost: whole(row.unitCost) ?? 0,
        row,
      })
    }
  })
  return units
}

export const assetTotal = (rows) =>
  rows.reduce((sum, row) => sum + (whole(row.count) ?? 0) * (whole(row.unitCost) ?? 0), 0)

export const usableAssetTypes = (types) => (types ?? []).filter((t) => t.status === 'ACTIVE' && t.code !== BED_CODE)
