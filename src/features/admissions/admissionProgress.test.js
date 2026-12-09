import { describe, expect, it } from 'vitest'
import {
  admissionProgress,
  pickAdmissionReconciliation,
  pickCarePlan,
  pickRegistration,
} from './admissionProgress'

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
    residentCommands: ['RECORD_CONSENT', 'WRITE_INITIAL_HEALTH_RECORD'],
    healthRecorded: true,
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

  // Q-476: hồ sơ sức khỏe ban đầu có hiệu lực ngay khi lưu; bước xong khi đã có hồ sơ, không còn chờ Bác sĩ xác nhận
  it('Q_476_sucKhoeBanDau_xongKhiCoHoSo_khongChoXacNhan', () => {
    expect(admissionProgress(input()).steps.health.state).toBe('done')
    const none = admissionProgress(input({ healthRecorded: false })).steps.health
    expect([none.state, none.view, none.who]).toEqual(['optional', 'mine', 'Hành chính, Bác sĩ'])
    const doctor = admissionProgress(input({ healthRecorded: false, residentCommands: ['CONFIRM_INITIAL_HEALTH_RECORD'] }))
    expect(doctor.steps.health.view).toBe('wait')
  })

  // Q-476: Hành chính ghi thẳng phiếu nguyện vọng; không còn bản Nháp chờ kiểm chứng
  it('Q_476_nguyenVong_ghiThangPhieu', () => {
    const admin = admissionProgress(input({ residentCommands: ['RECORD_END_OF_LIFE_WISH', 'RECORD_TREATMENT_WISH'] }))
    expect(admin.steps.wishes.view).toBe('mine')
    const noDraft = admissionProgress(input({ residentCommands: ['DRAFT_END_OF_LIFE_WISH'] }))
    expect(noDraft.steps.wishes.view).toBe('wait')
  })

  it('viecTiepTheo_buocDieuKienDauTienCuaVaiTro_truocBuocKhongBatBuoc', () => {
    // Hành chính: Đánh giá (Bác sĩ lập) rồi tới Giường
    expect(admissionProgress(input()).next.key).toBe('bed')
  })

  // Mục 1 việc để sau BF-01 (chủ dự án chốt 2026-11-30): 13 bước đánh số theo thứ tự làm
  it('muc1_thuTu13Buoc_danhSo', () => {
    const { phases } = admissionProgress(input())
    const rows = phases.flatMap((p) => p.steps)
    expect(rows.map((r) => [r.number, r.key])).toEqual([
      [1, 'profile'],
      [2, 'contacts'],
      [3, 'opinion'],
      [4, 'consent'],
      [5, 'health'],
      [6, 'wishes'],
      [7, 'assessment'],
      [8, 'bed'],
      [9, 'contract'],
      [10, 'deposit'],
      [11, 'reconciliation'],
      [12, 'registration'],
      [13, 'care-plan'],
    ])
  })

  // Mục 14: bước chưa xong đứng trước để hộp nhắc "Vẫn tiếp tục" nêu tên
  it('muc14_buocChuaXongDungTruoc', () => {
    const { pendingBefore } = admissionProgress(input())
    expect(pendingBefore('health').map((s) => s.key)).toEqual(['consent'])
    expect(pendingBefore('contract').map((s) => s.key)).toEqual(['consent', 'wishes', 'assessment', 'bed'])
    expect(pendingBefore('contacts')).toEqual([])
  })

  it('viecCuaNguoiKhac_ghiAiLam', () => {
    const { steps } = admissionProgress(input())
    expect([steps.assessment.view, steps.assessment.who]).toEqual(['wait', 'Bác sĩ'])
    expect([steps.deposit.view, steps.deposit.who]).toEqual(['wait', 'Kế toán'])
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
      [0, 0],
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
    const records = { consent: true, health: false, endOfLifeWish: true, treatmentWish: true }
    const admitted = admissionProgress(input({ closed: true, admitted: true, conditions: null, records })).steps
    expect([admitted.consent.state, admitted.health.state, admitted.wishes.state]).toEqual(['done', 'optional', 'done'])

    const oneWish = { ...records, treatmentWish: false }
    expect(admissionProgress(input({ closed: true, admitted: true, conditions: null, records: oneWish })).steps.wishes.state).toBe(
      'optional',
    )

    const unknown = { consent: true, health: undefined, endOfLifeWish: true, treatmentWish: undefined }
    const hidden = admissionProgress(input({ closed: true, admitted: true, conditions: null, records: unknown })).steps
    expect([hidden.consent.state, hidden.health.state, hidden.wishes.state]).toEqual(['done', 'closed', 'closed'])

    // Lượt đã đóng không còn ai chờ: bước chưa ghi mà vai trò không làm được ghi "Chưa làm", không đếm vào Chờ người khác
    const other = admissionProgress(
      input({ closed: true, admitted: true, conditions: null, records, residentCommands: [] }),
    )
    expect(other.steps.health.view).toBe('missing')
    expect(Object.values(other.steps).some((s) => s.view === 'wait')).toBe(false)

    const cancelled = admissionProgress(input({ closed: true, conditions: null, records })).steps
    expect([cancelled.consent.state, cancelled.health.state, cancelled.wishes.state]).toEqual(Array(3).fill('closed'))
  })

  // BF-01 bước 12 (Q-411, Q-461): người có thuốc và người không mang thuốc đều cần phiếu đối chiếu "tiếp nhận" được xác
  // nhận; phiếu không có dòng là không dùng thuốc. Không đọc được phiếu (Phụ lục 27: Hành chính "—") thì "Không có quyền xem"
  it('BF_01_doiChieuThuoc_theoPhieuTiepNhan', () => {
    const doctor = (fn, op) => fn === 'MEDICATION_RECONCILIATION' && ['CREATE', 'CONFIRM'].includes(op)
    const at = (reconciliation, extra = {}) =>
      admissionProgress(input({ reconciliation, ...extra })).steps.reconciliation

    const twoDrugs = at({ status: 'CONFIRMED', items: [{}, {}] })
    expect([twoDrugs.state, twoDrugs.detail]).toEqual(['done', '2 thuốc'])
    expect(at({ status: 'CONFIRMED', items: [] }).detail).toBe('Không dùng thuốc')

    const pending = at({ status: 'PENDING_CONFIRMATION', items: [] }, { can: doctor })
    expect([pending.state, pending.view, pending.who, pending.detail]).toEqual([
      'optional',
      'mine',
      'Bác sĩ',
      'Chờ xác nhận',
    ])
    const overdue = at({ status: 'OPEN', items: [], deadlineAt: '2026-11-30T03:00:00Z', overdue: true })
    expect([overdue.view, overdue.who, overdue.detail, overdue.urgent]).toEqual([
      'wait',
      // Q-518: phiếu tiếp nhận chỉ Bác sĩ lập và xác nhận
      'Bác sĩ',
      'Đang lập · hạn 30/11/2026 10:00',
      true,
    ])
    expect(at(null).state).toBe('optional')
    expect(at(null).required).toBe(false)

    const hidden = at(undefined)
    expect([hidden.state, hidden.closedLabel]).toEqual(['closed', 'Không có quyền xem'])
    expect(at({ status: 'OPEN', items: [] }, { closed: true, conditions: null }).state).toBe('closed')
  })

  // BF-01 bước 15a, 16 sau Hoàn tất tiếp nhận: khai báo cư trú (chỉ nội trú) và kế hoạch chăm sóc theo bản ghi thật; lượt
  // còn mở giữ "Sau tiếp nhận"
  it('BF_01_sauTiepNhan_khaiBaoVaKeHoachTheoBanGhi', () => {
    const now = new Date('2026-11-30T12:00:00Z')
    const admitted = (extra) =>
      admissionProgress(input({ closed: true, admitted: true, conditions: null, now, ...extra })).steps

    expect(admissionProgress(input()).steps.registration.state).toBe('after')
    expect(admitted({ registration: { status: 'CONFIRMED' } }).registration.state).toBe('done')
    const late = admitted({ registration: { status: 'TO_SUBMIT', dueAt: '2026-11-30T03:00:00Z' } }).registration
    expect([late.state, late.detail, late.urgent]).toEqual(['optional', 'Cần khai báo · hạn 30/11/2026 10:00', true])
    expect(admitted({ registration: null }).registration.state).toBe('optional')
    expect(admitted({ registration: undefined }).registration.closedLabel).toBe('Không có quyền xem')
    expect(admitted({ registration: null, residenceType: 'DAY_CARE' }).registration).toBeUndefined()

    expect(admitted({ carePlan: { status: 'EFFECTIVE' } })['care-plan'].state).toBe('done')
    const draft = admitted({ carePlan: { status: 'PENDING_APPROVAL' }, careNeeds: ['Hỗ trợ đi lại'] })['care-plan']
    expect([draft.state, draft.detail, draft.who]).toEqual(['optional', 'Chờ duyệt', 'Bác sĩ'])
    const noNeeds = admitted({ carePlan: null, careNeeds: [] })['care-plan']
    expect([noNeeds.state, noNeeds.closedLabel]).toEqual(['closed', 'Không cần kế hoạch riêng'])
    expect(admitted({ carePlan: null, careNeeds: ['Hỗ trợ đi lại'] })['care-plan'].state).toBe('optional')
    expect(admitted({ carePlan: undefined })['care-plan'].closedLabel).toBe('Không có quyền xem')
  })

  it('BF_01_chonBanGhi_phieuTiepNhan_khaiBaoHienHanh_keHoachMoiNhat', () => {
    expect(
      pickAdmissionReconciliation([
        { id: 1, reason: 'ADMISSION', status: 'CANCELLED' },
        { id: 3, reason: 'HOSPITAL_RETURN', status: 'OPEN' },
        { id: 2, reason: 'ADMISSION', status: 'CONFIRMED' },
      ]).id,
    ).toBe(2)
    expect(pickAdmissionReconciliation([])).toBeNull()
    expect(pickAdmissionReconciliation(undefined)).toBeUndefined()
    expect(
      pickRegistration([
        { id: 1, status: 'SUPERSEDED' },
        { id: 2, status: 'TO_SUBMIT' },
      ]).id,
    ).toBe(2)
    expect(
      pickCarePlan([
        { id: 1, status: 'EFFECTIVE' },
        { id: 2, status: 'DRAFT' },
      ]).id,
    ).toBe(1)
    expect(pickCarePlan([{ id: 4, status: 'CANCELLED' }])).toBeNull()
  })
})
