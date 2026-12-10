import { describe, expect, it } from 'vitest'
import { prnOverviewRow, sortPrnOverview } from './prnOverviewView'

// Q-512: danh sách thuốc dùng khi cần cả viện, tình trạng ưu tiên việc cần làm.
const base = {
  prescriptionId: 7,
  residentId: 9,
  medicationId: 4,
  usesIn24h: 1,
  maxDosesPer24h: 3,
  canAdministerNow: true,
  medicationAvailable: true,
  awaitingEffectiveness: 0,
  indication: 'Sốt từ 38.5',
}

describe('prnOverviewRow', () => {
  it('Q512_tinhTrangUuTienHetThuoc_choGhiHieuQua_chuaDuGio', () => {
    const med = { name: 'Paracetamol', concentration: '500mg' }
    const res = { personalInfo: { fullName: 'Trần Thị Mai' } }
    expect(prnOverviewRow(base, { medication: med, resident: res })).toMatchObject({
      drug: 'Paracetamol 500mg',
      residentName: 'Trần Thị Mai',
      uses: '1/3',
      status: 'Dùng được',
    })
    expect(prnOverviewRow({ ...base, medicationAvailable: false, awaitingEffectiveness: 1 }).status).toBe('Hết thuốc dùng được')
    expect(prnOverviewRow({ ...base, awaitingEffectiveness: 2, canAdministerNow: false }).status).toBe('Chờ ghi hiệu quả (2)')
    expect(prnOverviewRow({ ...base, canAdministerNow: false }).status).toBe('Chưa đủ giờ')
  })

  it('Q512_sapXepViecCanLamLenDau', () => {
    const rows = [
      prnOverviewRow({ ...base, prescriptionId: 1 }),
      prnOverviewRow({ ...base, prescriptionId: 2, canAdministerNow: false }),
      prnOverviewRow({ ...base, prescriptionId: 3, awaitingEffectiveness: 1 }),
      prnOverviewRow({ ...base, prescriptionId: 4, medicationAvailable: false }),
      prnOverviewRow({ ...base, prescriptionId: 5 }),
    ]
    expect(sortPrnOverview(rows).map((r) => r.id)).toEqual([4, 3, 2, 1, 5])
  })
})
