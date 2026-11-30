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

// Ứng trước tháng đầu: một tháng phí cố định giá tháng (chăm sóc theo mức, phí lưu trú hoặc buổi bán trú), không gồm phụ
// phí chăm sóc (tính vào bảng chi phí cuối tháng); null khi không có dòng hoặc chưa xem được đơn giá
const ADVANCE_TYPES = ['CARE', 'RESIDENCY_FEE', 'DAY_CARE_SESSION']
export function advanceOf(lines) {
  const monthly = lines.filter((l) => ADVANCE_TYPES.includes(l.type) && l.billingPeriod === 'MONTH')
  return monthly.length > 0 && monthly.every((l) => l.price !== undefined)
    ? monthly.reduce((sum, l) => sum + l.price, 0)
    : null
}
