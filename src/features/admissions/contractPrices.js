import { useEffect, useState } from 'react'
import { getServicesByIdPriceVersions } from '@/api'

// Đơn giá và ứng trước tháng đầu của hợp đồng, dùng chung cho chi tiết và form hợp đồng (ContractParts); tách riêng để file
// component chỉ xuất component (react-refresh).

export function priceOn(versions, date) {
  return versions?.find((v) => v.effectiveFrom <= date && (!v.effectiveTo || v.effectiveTo >= date))?.unitPrice
}

// Phiên bản đơn giá của các dịch vụ cần hiện giá (tóm tắt và dịch vụ đi kèm); null khi không xem được
export function usePriceVersions(ids) {
  const [prices, setPrices] = useState({})
  const key = [...new Set(ids)].sort().join(',')
  useEffect(() => {
    let active = true
    for (const id of key ? key.split(',').map(Number) : []) {
      getServicesByIdPriceVersions({ path: { id } })
        .then(({ data }) => active && setPrices((p) => ({ ...p, [id]: data })))
        .catch(() => active && setPrices((p) => ({ ...p, [id]: null })))
    }
    return () => {
      active = false
    }
  }, [key])
  return prices
}

// Một tháng phí của các dòng thuộc `types`, quy đổi như backend (DepositAmount.unitsPerMonth): giá tháng lấy đơn giá, giá
// ngày × 30 (hợp đồng có ngày kết thúc dưới 30 ngày thì × số ngày), giá buổi × số buổi một tuần theo lịch đến × 4. null khi
// không có dòng hoặc một dòng chưa xem được đơn giá.
export function monthlyOf(lines, types, { startDate, endDate, schedule = [] } = {}) {
  const fixed = lines.filter((l) => types.includes(l.type))
  if (fixed.length === 0 || fixed.some((l) => l.price === undefined)) return null
  const days =
    startDate && endDate ? Math.min(30, Math.round((new Date(endDate) - new Date(startDate)) / 86_400_000) + 1) : 30
  const sessions = schedule.filter((r) => r.dayOfWeek != null).length * 4
  const units = { MONTH: 1, DAY: days, SESSION: sessions }
  return fixed.reduce((sum, l) => sum + l.price * (units[l.billingPeriod] ?? 0), 0)
}

// Ứng trước tháng đầu (Q-484, DepositAmount.advance): một tháng phí chăm sóc theo mức và phí lưu trú hoặc buổi bán trú,
// không gồm phụ phí chăm sóc (tính vào bảng chi phí cuối tháng). Kiểm thử bán trú 2026-12-09: trước chỉ cộng dòng giá
// tháng nên hợp đồng bán trú theo buổi thiếu phần buổi, lệch với số Kế toán thu.
const ADVANCE_TYPES = ['CARE', 'RESIDENCY_FEE', 'DAY_CARE_SESSION']
export const advanceOf = (lines, contract) => monthlyOf(lines, ADVANCE_TYPES, contract)
