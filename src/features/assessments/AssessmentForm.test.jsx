import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, within } from '@testing-library/react'
import { json, mockRoutes, problem } from '@/test/fetchRoutes'
import { AssessmentSheet } from './AssessmentForm'

// Mục 12 việc để sau BF-01 (Q-476 (4), Q-477): phiếu đánh giá đầu vào bỏ "Gia đình khai" và "Loại hình lưu trú đề xuất";
// dưới ô Mức chăm sóc hiện mức gia đình chọn (mức dự kiến của lượt đăng ký) và danh sách việc của từng mức; không chọn sẵn
// mức (Q-307). Cột Dị ứng, bệnh nền, tiền sử có nút Sửa mở khung sức khỏe ban đầu.

let api

const DRAFT = {
  id: 9,
  type: 'INITIAL',
  basis: null,
  createdBy: 'Điều dưỡng Hoa',
  comment: null,
  careNote: null,
  careLevel: null,
  careNeeds: [],
  status: 'DRAFT',
  corrected: false,
  reference: {
    initialHealthRecord: { id: 1, mobility: 'Đi lại cần gậy' },
    activeHealthItems: [],
    latestVitalSigns: [],
    familyChosenCareLevel: 'REGULAR',
  },
}

const CARE_SERVICES = [
  {
    id: 1,
    type: 'CARE',
    name: 'Chăm sóc cơ bản',
    careLevelCode: 'BASIC',
    includedTasks: 'Hỗ trợ ăn uống\nNhắc uống thuốc',
  },
  { id: 2, type: 'CARE', name: 'Chăm sóc thường xuyên', careLevelCode: 'REGULAR', includedTasks: 'Hỗ trợ tắm rửa' },
]

beforeEach(() => {
  api = mockRoutes()
  api.on('GET', '/assessments/9', json(200, DRAFT, { ETag: '"1"' }))
  api.on('GET', '/catalogs/care-needs', json(200, []))
  api.on('GET', '/services', json(200, CARE_SERVICES))
})

function renderSheet(resident = { id: 5, allowedCommands: ['WRITE_INITIAL_HEALTH_RECORD'] }) {
  render(
    <AssessmentSheet
      assessmentId={9}
      residentId={5}
      residentName="Lê Thị Cúc"
      resident={resident}
      canConfirm
      onClose={vi.fn()}
    />,
  )
}

describe('AssessmentSheet', () => {
  it('muc12_khongConGiaDinhKhai_khongConLoaiHinhDeXuat', async () => {
    renderSheet()

    await screen.findByRole('group', { name: 'Mức chăm sóc' })
    expect(screen.queryByText(/Gia đình khai/)).toBeNull()
    expect(screen.queryByText(/loại hình/i)).toBeNull()
    // Đánh giá đầu vào không có ô căn cứ nên không còn nút gập "Thêm …"
    expect(screen.queryByRole('button', { name: /^Thêm/ })).toBeNull()
  })

  it('Q_476_hienMucGiaDinhChon_khongChonSan', async () => {
    renderSheet()

    expect(await screen.findByText('Gia đình chọn: Chăm sóc thường xuyên (đăng ký)')).toBeInTheDocument()
    const levels = screen.getByRole('group', { name: 'Mức chăm sóc' })
    for (const button of within(levels).getAllByRole('button')) expect(button).toHaveAttribute('aria-pressed', 'false')
  })

  it('Q_477_danhSachViecCuaTungMuc', async () => {
    renderSheet()

    const tasks = await screen.findByRole('region', { name: 'Việc của từng mức' })
    expect(within(tasks).getByText('Hỗ trợ ăn uống')).toBeInTheDocument()
    expect(within(tasks).getByText('Nhắc uống thuốc')).toBeInTheDocument()
    expect(within(tasks).getByText('Hỗ trợ tắm rửa')).toBeInTheDocument()
  })

  it('Q_477_khongDocDuocDanhMucDichVu_boQuaDanhSachViec', async () => {
    api.on('GET', '/services', problem(403, 'PERMISSION_DENIED'))
    renderSheet()

    await screen.findByText('Gia đình chọn: Chăm sóc thường xuyên (đăng ký)')
    expect(screen.queryByRole('region', { name: 'Việc của từng mức' })).toBeNull()
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('muc12_nutSuaDiUng_moKhungSucKhoeBanDau', async () => {
    api.on('GET', '/residents/5/initial-health-record', problem(404, 'NOT_FOUND'))
    renderSheet()

    const aside = await screen.findByRole('complementary', { name: 'Thông tin tham khảo' })
    expect(within(aside).queryByText('Đã xác nhận')).toBeNull()
    fireEvent.click(within(aside).getByRole('button', { name: 'Sửa dị ứng, bệnh nền, tiền sử' }))
    expect(await screen.findByRole('heading', { name: 'Sức khỏe ban đầu của Lê Thị Cúc' })).toBeInTheDocument()
  })

  it('muc12_khongCoLenhGhiSucKhoe_khongCoNutSua', async () => {
    renderSheet({ id: 5, allowedCommands: [] })

    const aside = await screen.findByRole('complementary', { name: 'Thông tin tham khảo' })
    expect(within(aside).queryByRole('button', { name: /^Sửa/ })).toBeNull()
  })

  // Q-565: Bác sĩ mở form đánh giá lại khi có yêu cầu điều chỉnh hợp đồng đổi mức đang chờ thì thấy ngay mức người đại diện
  // mong muốn; không có yêu cầu đó thì không có dòng này
  function renderReassessment(changeRequests, draft = {}, onConfirmed = vi.fn()) {
    api.on('GET', '/assessments/9', json(200, { ...DRAFT, type: 'REASSESSMENT', ...draft }, { ETag: '"1"' }))
    api.on('GET', '/residency-change-requests', json(200, changeRequests))
    render(
      <AssessmentSheet
        assessmentId={9}
        residentId={5}
        residentName="Lê Thị Cúc"
        resident={{ id: 5, allowedCommands: [] }}
        canConfirm
        onClose={vi.fn()}
        onConfirmed={onConfirmed}
      />,
    )
  }

  it('Q_565_ghiQuyetDinhLoi_giuKhungBaoLoi_bamLaiChiGhiQuyetDinh', async () => {
    const draft = { comment: 'Tình trạng chung: Mệt mỏi', careLevel: 'SPECIAL' }
    api.on('PUT', '/assessments/9', json(200, { ...DRAFT, type: 'REASSESSMENT', ...draft }, { ETag: '"2"' }))
    api.on('POST', '/assessments/9/confirm', json(200, { assessment: { id: 9, status: 'CONFIRMED' }, effects: {} }))
    api.on('POST', '/residency-change-requests/54/continue-after-assessment', problem(403, 'PERMISSION_DENIED'))
    const onConfirmed = vi.fn()
    renderReassessment(
      [
        {
          id: 54,
          approvalRequestId: 54,
          residentId: 5,
          careLevelReview: 'AWAITING_ASSESSMENT',
          changeTypes: ['CARE_LEVEL'],
          newValue: { careLevel: 'REGULAR' },
        },
      ],
      draft,
      onConfirmed,
    )

    // Q-571: không còn ô chọn quyết định, chỉ một dòng nhắc; xác nhận thì yêu cầu theo mức Bác sĩ chọn
    expect(await screen.findByText(/đã được Bác sĩ trao đổi và thống nhất/)).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Xác nhận đánh giá' }))

    expect(
      await screen.findByText('Đã xác nhận đánh giá, chưa ghi được quyết định của người đại diện'),
    ).toBeInTheDocument()
    expect(onConfirmed).not.toHaveBeenCalled()

    api.on('POST', '/residency-change-requests/54/continue-after-assessment', json(200, {}))
    fireEvent.click(screen.getByRole('button', { name: 'Ghi quyết định' }))
    await vi.waitFor(() => expect(onConfirmed).toHaveBeenCalled())
    expect(api.calls('POST', '/assessments/9/confirm')).toHaveLength(1)
  })

  it('Q_565_coYeuCauDoiMucDangCho_hienMucGiaDinhMongMuon', async () => {
    renderReassessment([
      {
        id: 54,
        residentId: 5,
        careLevelReview: 'AWAITING_ASSESSMENT',
        changeTypes: ['CARE_LEVEL'],
        newValue: { careLevel: 'REGULAR' },
      },
    ])

    expect(
      (await screen.findByText('Người đại diện mong muốn:')).parentElement,
    ).toHaveTextContent('Người đại diện mong muốn: Thường xuyên (yêu cầu điều chỉnh hợp đồng)')
  })

  it('Q_571_mucChotTrungHopDong_chiCoDoiMuc_xacNhanThiHuyYeuCau', async () => {
    api.on('PUT', '/assessments/9', json(200, { ...DRAFT, type: 'REASSESSMENT' }, { ETag: '"2"' }))
    api.on('POST', '/assessments/9/confirm', json(200, { assessment: { id: 9, status: 'CONFIRMED' }, effects: {} }))
    api.on('GET', '/approval-requests/54', json(200, {}, { ETag: '"3"' }))
    api.on('POST', '/approval-requests/54/cancel', json(200, {}))
    const onConfirmed = vi.fn()
    renderReassessment(
      [
        {
          id: 54,
          approvalRequestId: 54,
          residentId: 5,
          careLevelReview: 'AWAITING_ASSESSMENT',
          changeTypes: ['CARE_LEVEL'],
          previousValue: { careLevel: 'SPECIAL' },
          newValue: { careLevel: 'REGULAR' },
        },
      ],
      { comment: 'Tình trạng chung: Mệt mỏi', careLevel: 'SPECIAL' },
      onConfirmed,
    )

    expect(await screen.findByText(/yêu cầu đổi mức được hủy/)).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Xác nhận đánh giá' }))
    await vi.waitFor(() => expect(onConfirmed).toHaveBeenCalled())
    expect(api.calls('POST', '/approval-requests/54/cancel')).toHaveLength(1)
  })

  it('Q_565_khongCoYeuCauDoiMuc_khongCoDongMucMongMuon', async () => {
    renderReassessment([])

    await screen.findByRole('group', { name: 'Mức chăm sóc' })
    expect(screen.queryByText(/Người đại diện mong muốn/)).toBeNull()
  })

  // D 2026-12-20: phiếu đã xác nhận mà chưa ghi quyết định thì mở lại chính phiếu đó, chỉ ghi quyết định
  it('Q_565_moLaiPhieuDaXacNhan_chiGhiQuyetDinh', async () => {
    api.on('POST', '/residency-change-requests/54/continue-after-assessment', json(200, {}))
    const onConfirmed = vi.fn()
    renderReassessment(
      [
        {
          id: 54,
          approvalRequestId: 54,
          residentId: 5,
          careLevelReview: 'AWAITING_FAMILY_DECISION',
          changeTypes: ['CARE_LEVEL'],
          newValue: { careLevel: 'REGULAR' },
        },
      ],
      { status: 'CONFIRMED', comment: 'Tình trạng chung: Mệt mỏi', careLevel: 'SPECIAL' },
      onConfirmed,
    )

    await screen.findByText(/đã được Bác sĩ trao đổi và thống nhất/)
    expect(screen.queryByRole('button', { name: 'Lưu nháp' })).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Ghi quyết định' }))
    await vi.waitFor(() => expect(onConfirmed).toHaveBeenCalled())
    expect(api.calls('POST', '/assessments/9/confirm')).toHaveLength(0)
  })
})
