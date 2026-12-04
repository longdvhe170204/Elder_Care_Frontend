import { describe, expect, it } from 'vitest'
import { blockers, needsOwnApproval, nextStep, progressOf, stepsOf } from './statementProgress'

const row = (status, progress = {}) => ({
  status,
  progress: {
    draftItems: 0,
    checkedItems: 0,
    checkedItemsNeedingOwnApproval: 0,
    approvedItems: 0,
    unpricedItems: 0,
    exported: false,
    ...progress,
  },
})

describe('BF-09 việc tiếp theo của bảng chi phí', () => {
  it('bangMo_conNhap_hanhChinhKiemTra_neuThieuDonGia', () => {
    expect(nextStep(row('OPEN', { draftItems: 3, unpricedItems: 1 }))).toEqual({
      actor: 'OFFICE_STAFF',
      text: 'Kiểm tra 3 khoản nháp, 1 khoản thiếu đơn giá',
    })
  })

  it('bangMo_daKiemTraHet_hanhChinhGuiQuanLyChot', () => {
    expect(nextStep(row('OPEN', { checkedItems: 2 })).text).toBe('Gửi Quản lý viện chốt')
  })

  it('choChot_conKhoanDuyetRieng_quanLyDuyetRiengRoiChot', () => {
    const step = nextStep(row('AWAITING_FINALIZATION', { checkedItems: 2, checkedItemsNeedingOwnApproval: 1 }))
    expect(step.actor).toBe('NURSING_HOME_MANAGER')
    expect(step.text).toBe('Duyệt riêng 1 khoản nhập tay, mua hộ, điều chỉnh rồi chốt')
  })

  it('choChot_chiKhoanTheoSuKien_quanLyDuyetVaChotMotLenh', () => {
    expect(nextStep(row('AWAITING_FINALIZATION', { checkedItems: 2 })).text).toBe('Duyệt và chốt bảng')
  })

  it('daChot_keToanXuatFileVaPhatHanhPhieu_xongThiKhongConViec', () => {
    expect(nextStep(row('FINALIZED'), { noticePending: true })).toEqual({
      actor: 'ACCOUNTANT',
      text: 'Xuất file kế toán, phát hành phiếu báo phí',
    })
    expect(nextStep(row('FINALIZED', { exported: true }), { noticePending: true }).text).toBe('Phát hành phiếu báo phí')
    expect(nextStep(row('FINALIZED', { exported: true }), { noticePending: false }).done).toBe(true)
  })

  it('khoanDuyetRieng_nhapTayMuaHoDieuChinh_truBoSungMuonTheoNguon', () => {
    expect(needsOwnApproval({ origin: 'EVENT_BASED' })).toBe(false)
    expect(needsOwnApproval({ origin: 'MANUAL' })).toBe(true)
    expect(needsOwnApproval({ origin: 'PURCHASE_ASSISTANCE' })).toBe(true)
    expect(needsOwnApproval({ origin: 'ADJUSTMENT', originalItemId: 9 })).toBe(true)
    expect(needsOwnApproval({ origin: 'ADJUSTMENT', billingSource: { sourceId: 'x' }, originalItemId: null })).toBe(
      false,
    )
  })

  it('chiTiet_demKhoanBoKhoanHuy_vaNeuLyDoChuaGuiDuoc', () => {
    const progress = progressOf([
      { status: 'DRAFT', origin: 'EVENT_BASED' },
      { status: 'CHECKED', origin: 'MANUAL' },
      { status: 'CANCELLED', origin: 'EVENT_BASED' },
    ])
    expect(progress).toMatchObject({ draftItems: 1, checkedItems: 1, checkedItemsNeedingOwnApproval: 1, totalItems: 2 })
    expect(blockers({ status: 'OPEN' }, progress).submit).toMatch(/Còn 1 khoản nháp/)
    expect(blockers({ status: 'AWAITING_FINALIZATION' }, { ...progress, draftItems: 0 }).finalize).toMatch(
      /1 khoản nhập tay, mua hộ, điều chỉnh chưa duyệt riêng/,
    )
  })

  it('thanhTienDo_bonBuoc_buocDangLamTheoTrangThai', () => {
    const progress = progressOf([{ status: 'CHECKED', origin: 'EVENT_BASED' }])
    const steps = stepsOf({ status: 'AWAITING_FINALIZATION' }, progress)
    expect(steps.map((step) => step.state)).toEqual(['done', 'done', 'current', 'todo'])
    const after = stepsOf({ status: 'FINALIZED' }, progress, { exported: true, noticePending: false })
    expect(after.every((step) => step.state === 'done')).toBe(true)
  })
})
