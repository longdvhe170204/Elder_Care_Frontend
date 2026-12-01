import { useEffect, useState } from 'react'

// Danh mục 34 tỉnh, 3.321 xã/phường (Quyết định 19/2025/QĐ-TTg, áp dụng từ 01/7/2025), rút gọn từ
// github.com/ThangLeQuoc/vietnamese-provinces-database (MIT, tải 2026-11-26) vào src/common/administrativeUnits.json:
// [{ code, name, wards: [[code, name]] }]. Tải khi mở form (import động); chưa tải xong thì danh sách rỗng. Dùng chung cho
// địa chỉ hồ sơ người cao tuổi và địa chỉ bệnh viện của phiếu nguyện vọng khi điều trị (chủ dự án yêu cầu 2026-11-30).

// Lọc theo tên riêng, bỏ tiền tố cấp hành chính: gõ "ha" không khớp mọi "Thành phố", "Phường"
export const withoutUnitPrefix = (name) => name.replace(/^(Thành phố|Tỉnh|Phường|Xã|Đặc khu)\s+/i, '')

export function useAdministrativeUnits() {
  const [units, setUnits] = useState([])
  useEffect(() => {
    let live = true
    import('@/common/administrativeUnits.json').then(({ default: data }) => live && setUnits(data))
    return () => {
      live = false
    }
  }, [])
  return units
}

export const provinceOptionsOf = (units) =>
  units.map((p) => ({ value: p.code, label: p.name, search: withoutUnitPrefix(p.name) }))

export const wardOptionsOf = (province) =>
  (province?.wards ?? []).map(([code, name]) => ({ value: code, label: name, search: withoutUnitPrefix(name) }))
