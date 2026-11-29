import { describe, expect, it } from 'vitest'
import { admissionProgress, visibleWarnings } from './admissionProgress'

// Hồ sơ tiếp nhận phương án B "Việc tiếp theo" (chủ dự án chọn 2026-11-21): trạng thái mỗi bước một bộ nhãn, tiến độ theo
// giai đoạn, việc tiếp theo là bước đầu tiên chưa xong mà vai trò đang đăng nhập làm được (bước là điều kiện trước, bước
// không bắt buộc sau; đủ điều kiện thì Hoàn tất tiếp nhận); việc của vai trò khác ghi ai làm.

const MET = (code) => ({ code, status: 'MET' })
const NOT_MET = (code) => ({ code, status: 'NOT_MET' })

function input(overrides = {}) {
  return {
    conditions: {
      conditions: [
        NOT_MET('ADM_A_ASSESSMENT'),
        NOT_MET('ADM_B_CONTRACT'),
        NOT_MET('ADM_C_DEPOSIT'),
        NOT_MET('ADM_D_BED'),
        { code: 'ADM_E_CONTRACT_LEVEL', status: 'NOT_MET' },
        MET('ADM_F_CONTACTS'),
      ],
      warnings: [{ code: 'MISSING_CONSENT' }, { code: 'MISSING_END_OF_LIFE_WISH' }],
    },
    opinion: { decision: 'AGREE' },
    residentCommands: ['RECORD_CONSENT', 'RECORD_FAMILY_DECLARED', 'WRITE_INITIAL_HEALTH_RECORD'],
    can: (fn, op) =>
      ['ADMISSION_CONTRACT_DEPOSIT:CREATE', 'ADMISSION_CONTRACT_DEPOSIT:UPDATE', 'BED_ALLOCATION:CREATE'].includes(
        `${fn}:${op}`,
      ),
    canComplete: true,
    closed: false,
    ...overrides,
  }
}

describe('admissionProgress', () => {
  it('nhanTrangThai_xong_chuaXong_chuaLam', () => {
    const { steps } = admissionProgress(input())
    expect(steps.profile.state).toBe('done')
    expect(steps.contacts.state).toBe('done')
    expect(steps.contract.state).toBe('todo')
    expect(steps.consent.state).toBe('optional')
    expect(steps.health.state).toBe('done')
    expect(steps.wishes.state).toBe('optional')
  })

  // Bước Hợp đồng chưa xong hiện đúng lý do backend trả (ví dụ chưa tới ngày bắt đầu hợp đồng), không phải câu cố định
  it('buocHopDong_ghiLyDoChuaDatCuaBackend', () => {
    const lines = input().conditions.conditions.map((c) =>
      c.code === 'ADM_B_CONTRACT'
        ? { ...c, name: 'Thời điểm tiếp nhận sớm hơn ngày bắt đầu hợp đồng 30/11/2026' }
        : c.code === 'ADM_E_CONTRACT_LEVEL'
          ? { ...c, status: 'MET' }
          : c,
    )
    const { steps } = admissionProgress(input({ conditions: { conditions: lines, warnings: [] } }))
    expect(steps.contract.note).toBe('Thời điểm tiếp nhận sớm hơn ngày bắt đầu hợp đồng 30/11/2026')

    // Không có tên điều kiện thì giữ câu hướng dẫn chung
    expect(admissionProgress(input()).steps.contract.note).toBe('Cần hợp đồng Hiệu lực, ghi đúng mức đã đánh giá')
  })

  it('viecTiepTheo_buocDieuKienDauTienCuaVaiTro_truocBuocKhongBatBuoc', () => {
    // Hành chính: Đánh giá (Bác sĩ lập; Hành chính chỉ ghi Gia đình khai, không tính là làm bước này) rồi tới Giường
    expect(admissionProgress(input()).next.key).toBe('bed')
  })

  it('viecCuaNguoiKhac_ghiAiLam', () => {
    const { waiting } = admissionProgress(input())
    expect(waiting.map((s) => [s.key, s.who])).toEqual([
      ['assessment', 'Bác sĩ'],
      ['deposit', 'Kế toán'],
      ['wishes', 'Bác sĩ, Điều dưỡng'],
    ])
  })

  it('heBuocDieuKienCuaMinhThiSangBuocKhongBatBuoc_roiHoanTat', () => {
    const allMet = input({
      conditions: {
        conditions: [
          'ADM_A_ASSESSMENT',
          'ADM_B_CONTRACT',
          'ADM_C_DEPOSIT',
          'ADM_D_BED',
          'ADM_E_CONTRACT_LEVEL',
          'ADM_F_CONTACTS',
        ].map(MET),
        warnings: [{ code: 'MISSING_CONSENT' }],
      },
    })
    expect(admissionProgress(allMet).next.key).toBe('consent')
    const noWarnings = { ...allMet, conditions: { ...allMet.conditions, warnings: [] } }
    expect(admissionProgress(noWarnings).next.key).toBe('complete')
    expect(admissionProgress({ ...noWarnings, canComplete: false }).next).toBeNull()
  })

  it('tienDoTheoGiaiDoan', () => {
    const { phases } = admissionProgress(input())
    expect(phases.map((p) => [p.done, p.total])).toEqual([
      [3, 4],
      [1, 3],
      [0, 3],
      [0, 2],
    ])
  })

  it('luotDaDong_khongCoViecTiepTheo', () => {
    expect(admissionProgress(input({ closed: true, conditions: null })).next).toBeNull()
  })

  it('BF_01_luotDaDong_buocKhongConKiem_khongTinhVaoTong', () => {
    const { phases } = admissionProgress(input({ closed: true, conditions: null }))
    expect(phases.map((p) => [p.done, p.total])).toEqual([
      [2, 2],
      [0, 0],
      [0, 0],
      [0, 2],
    ])
  })

  // Hoàn tất tiếp nhận chỉ làm được khi mọi điều kiện đạt, nên lượt Đã tiếp nhận ghi các bước bắt buộc là Xong
  it('BF_01_luotDaTiepNhan_buocBatBuocGhiXong', () => {
    const { phases, requiredSteps } = admissionProgress(input({ closed: true, admitted: true, conditions: null }))
    expect(requiredSteps.map((s) => s.state)).toEqual(Array(5).fill('done'))
    expect(phases.map((p) => [p.done, p.total])).toEqual([
      [3, 3],
      [1, 1],
      [3, 3],
      [0, 2],
    ])
  })

  // Lượt đã đóng không tải cảnh báo, nên bản đồng ý, sức khỏe ban đầu, nguyện vọng không biết đã ghi hay chưa: ghi
  // "Không còn kiểm", không ghi Xong. Ý kiến vào ở tải riêng nên giữ theo dữ liệu.
  it('BF_01_luotDaDong_buocTheoCanhBao_khongConKiem', () => {
    for (const admitted of [false, true]) {
      const { steps } = admissionProgress(input({ closed: true, admitted, conditions: null }))
      expect([steps.consent.state, steps.health.state, steps.wishes.state]).toEqual(Array(3).fill('closed'))
      expect(steps.opinion.state).toBe('done')
    }
    const noOpinion = admissionProgress(input({ closed: true, conditions: null, opinion: null }))
    expect(noOpinion.steps.opinion.state).toBe('closed')
  })

  // Lượt Đã tiếp nhận: ba bước này đọc từ hồ sơ (cờ bản đồng ý, nguyện vọng; hồ sơ sức khỏe đã xác nhận), không còn
  // "Không còn kiểm"; không đọc được (cờ bị ẩn, lỗi tải) mới ghi "Không còn kiểm". Lượt Đã hủy giữ "Không còn kiểm".
  it('BF_01_luotDaTiepNhan_buocTheoCanhBao_docTuHoSo', () => {
    const records = { consent: true, healthConfirmed: false, endOfLifeWish: true, treatmentWish: true }
    const admitted = admissionProgress(input({ closed: true, admitted: true, conditions: null, records })).steps
    expect([admitted.consent.state, admitted.health.state, admitted.wishes.state]).toEqual(['done', 'optional', 'done'])

    const oneWish = { ...records, treatmentWish: false }
    expect(admissionProgress(input({ closed: true, admitted: true, conditions: null, records: oneWish })).steps.wishes.state).toBe(
      'optional',
    )

    const unknown = { consent: true, healthConfirmed: undefined, endOfLifeWish: true, treatmentWish: undefined }
    const hidden = admissionProgress(input({ closed: true, admitted: true, conditions: null, records: unknown })).steps
    expect([hidden.consent.state, hidden.health.state, hidden.wishes.state]).toEqual(['done', 'closed', 'closed'])

    // Lượt đã đóng không còn ai chờ: bước chưa ghi mà vai trò không làm được ghi "Chưa làm", không đếm vào Chờ người khác
    const other = admissionProgress(
      input({ closed: true, admitted: true, conditions: null, records, residentCommands: [] }),
    )
    expect(other.steps.health.view).toBe('missing')
    expect(other.counts.wait).toBe(0)

    const cancelled = admissionProgress(input({ closed: true, conditions: null, records })).steps
    expect([cancelled.consent.state, cancelled.health.state, cancelled.wishes.state]).toEqual(Array(3).fill('closed'))
  })

  // Thanh tiến độ đầu màn đếm như tổng giai đoạn: bỏ bước "Không còn kiểm"; bộ lọc Tất cả vẫn đếm mọi bước
  it('BF_01_thanhTienDo_boBuocKhongConKiem', () => {
    const admitted = admissionProgress(input({ closed: true, admitted: true, conditions: null }))
    expect([admitted.done, admitted.total, admitted.counts.all]).toEqual([7, 9, 12])
    expect(admissionProgress(input()).total).toBe(12)
  })
})

describe('visibleWarnings', () => {
  it('BF_01_coBanNhapNguyenVongChoKiemChung_anCanhBaoChuaCoNguyenVong', () => {
    const warnings = [
      { code: 'MISSING_END_OF_LIFE_WISH' },
      { code: 'MISSING_TREATMENT_WISH' },
      { code: 'UNVERIFIED_END_OF_LIFE_WISH_DRAFT' },
    ]
    expect(visibleWarnings(warnings).map((w) => w.code)).toEqual([
      'MISSING_TREATMENT_WISH',
      'UNVERIFIED_END_OF_LIFE_WISH_DRAFT',
    ])
    expect(visibleWarnings([{ code: 'MISSING_END_OF_LIFE_WISH' }])).toHaveLength(1)
  })
})
