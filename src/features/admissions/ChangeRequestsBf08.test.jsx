import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { json, mockRoutes, problem } from '@/test/fetchRoutes'
import { PermissionsProvider } from '@/common/permissions/permissions'
import { ChangeRequestsPage } from './ChangeRequestsPage'
import { withCompanions } from './changeRequestRules'

// BF-08 sửa đổi (004 FR-043d → FR-043j; Q-415 → Q-424; plan-bf08 W1 → W13): phụ lục Chờ ký và ghi nhận đã ký, bộ lọc
// Chờ ký, trả về nháp, hủy, ý kiến người cao tuổi và cảnh báo khi gửi duyệt, nhãn thuộc gói theo hợp đồng, loại kèm tự chọn.

let api

const BASE = {
  contractId: 31,
  residentId: 5,
  changeTypes: ['SERVICE'],
  newValue: { services: [{ serviceId: 8, action: 'ADD' }] },
  previousValue: {},
  requestedEffectiveDate: '2026-11-25',
  reason: 'Gia đình đề nghị giặt là riêng',
  approvalRequestId: 12,
  representativeConfirmationRequired: true,
  representativeConfirmation: {
    method: 'PHONE',
    confirmedOn: '2026-11-19',
    evidenceFileId: 70,
    representativeFamilyMemberId: 44,
  },
}

const PENDING_SIGNATURE = {
  ...BASE,
  status: 'APPROVED',
  addendum: {
    id: 300,
    addendumNo: 2,
    status: 'PENDING_SIGNATURE',
    effectiveDate: '2026-11-25',
    signatureRequired: true,
    createdAt: '2026-11-01T03:00:00Z',
  },
}

function permissions(ops) {
  api.on('GET', '/me/permissions', json(200, ops))
}

function renderPage(props = {}) {
  return render(
    <PermissionsProvider>
      <ChangeRequestsPage {...props} />
    </PermissionsProvider>,
  )
}

afterEach(() => {
  vi.unstubAllGlobals()
})

beforeEach(() => {
  // Chi tiết yêu cầu mở trong Dialog giữa màn ở mọi độ rộng (DESIGN.md 6.45.0, bố cục riêng của màn)
  vi.stubGlobal('matchMedia', () => ({ matches: true, addEventListener() {}, removeEventListener() {} }))
  api = mockRoutes()
  permissions([
    ...['VIEW', 'CREATE', 'UPDATE'].map((operation) => ({ function: 'RESIDENCY_CHANGE_REQUEST', operation })),
    { function: 'ADMISSION_CONTRACT_DEPOSIT', operation: 'VIEW' },
  ])
  api.on('GET', '/contracts', json(200, []))
  api.on('GET', '/services', json(200, []))
  api.on('GET', '/residents/5/assessments', json(200, []))
  api.on(
    'GET',
    '/residents/5/relationships',
    json(200, [{ id: 3, representative: true, status: 'ACTIVE', familyMember: { id: 44, fullName: 'Trần Văn Nam' } }]),
  )
  api.on('GET', '/residency-change-requests/12/resident-opinions', json(200, []))
  api.on('GET', '/staff', json(200, [{ id: 7, fullName: 'Lê Hành Chính' }]))
  api.on('GET', '/me', json(200, { accountId: 3, type: 'STAFF', fullName: 'Bùi Thị Hạnh', staffId: 9010 }))
})

describe('BF-08 sửa đổi', () => {
  it('W10_locChoKy_hienDaDuyetChoKy_kemSoNgay', async () => {
    api.on('GET', '/residency-change-requests', json(200, [PENDING_SIGNATURE]))
    renderPage()
    fireEvent.click(await screen.findByRole('button', { name: /Chờ ký \(1\)/ }))
    expect(await screen.findByText('Đã duyệt, chờ ký')).toBeInTheDocument()
    expect(screen.getByText(/ngày từ lúc duyệt/)).toBeInTheDocument()
  })

  // Góp ý test BF-12 (2026-11-25): loại "Loại phòng" (mã BED, Q-445) có giá trị trước là loại phòng của hợp đồng, sau là
  // giường mới; trước đây hiện "—" và "Giường mã 9010"
  it('Q445_loaiPhong_hienTenLoaiPhongCu_vaNhanGiuongMoi', async () => {
    const bedChange = {
      ...BASE,
      status: 'DRAFT',
      changeTypes: ['BED'],
      previousValue: { roomTypeId: 9001 },
      newValue: { newBedId: 9010 },
    }
    api.on('GET', '/residency-change-requests', json(200, [bedChange]))
    api.on('GET', '/residency-change-requests/12', json(200, bedChange, { ETag: '"5"' }))
    api.on(
      'GET',
      '/room-types',
      json(200, [
        { id: 9001, name: 'Phòng 2 giường' },
        { id: 9002, name: 'Phòng 4 giường' },
      ]),
    )
    api.on(
      'GET',
      '/beds/9010',
      json(200, { id: 9010, code: 'G2', location: { label: 'Khu A – Tầng 2 – Phòng 202 – G2', bedId: 9010 } }),
    )
    renderPage({ id: 12 })

    const panel = await screen.findByRole('dialog')
    expect(await within(panel).findByText('Phòng 2 giường')).toBeInTheDocument()
    expect(await within(panel).findByText('Khu A – Tầng 2 – Phòng 202 – G2')).toBeInTheDocument()
    expect(within(panel).queryByText(/Giường mã/)).not.toBeInTheDocument()
  })

  it('A_phuLucChoKy_nhanHoPhachTrongDanhSach_vaKhoiAlertTrongKhung', async () => {
    api.on('GET', '/residency-change-requests', json(200, [PENDING_SIGNATURE]))
    api.on('GET', '/residency-change-requests/12', json(200, PENDING_SIGNATURE, { ETag: '"5"' }))
    renderPage()
    fireEvent.click(await screen.findByRole('button', { name: /Chờ ký \(1\)/ }))
    // nhãn trạng thái trong bảng là chữ hổ phách (tông chú ý), không phải trung tính
    expect((await screen.findByText('Đã duyệt, chờ ký')).className).toMatch(/text-warning-foreground/)
    // chi tiết mở trong hộp thoại giữa màn (che trang), nên mở sau khi đã xem bảng
    fireEvent.click(screen.getByRole('button', { name: 'Xem yêu cầu mã 12' }))

    const panel = await screen.findByRole('dialog')
    expect(within(panel).getByText('Bước 4 trên 5: Ký phụ lục')).toBeInTheDocument()
    const alert = within(panel).getByRole('alert')
    expect(alert.className).toMatch(/bg-warning/)
    expect(within(alert).getByText(/Phụ lục số 02 chờ ký/)).toBeInTheDocument()
    // nút chính ở chân khung là việc của bước hiện tại
    const footer = within(panel).getByRole('group', { name: 'Lệnh của yêu cầu' })
    expect(within(footer).getByRole('button', { name: 'Ghi nhận phụ lục đã ký' })).toBeInTheDocument()
  })

  it('A_canhBaoThieuYKien_laAlertChuY_khongDoDo', async () => {
    const draft = {
      ...BASE,
      status: 'DRAFT',
      representativeConfirmationRequired: false,
      warnings: ['RESIDENT_OPINION_MISSING'],
    }
    api.on('GET', '/residency-change-requests', json(200, [draft]))
    api.on('GET', '/residency-change-requests/12', json(200, draft, { ETag: '"2"' }))
    renderPage({ id: 12 })
    const panel = await screen.findByRole('dialog')
    const alert = within(panel).getByRole('alert')
    expect(alert.className).toMatch(/bg-warning/)
    expect(within(alert).getByText(/Chưa ghi ý kiến người cao tuổi/)).toBeInTheDocument()
    expect(panel.innerHTML).not.toMatch(/text-destructive/)
  })

  it('A_yKienNguoiCaoTuoi_coNhanNguoiNoiVaDongGhiBoi', async () => {
    api.on('GET', '/residency-change-requests', json(200, [PENDING_SIGNATURE]))
    api.on('GET', '/residency-change-requests/12', json(200, PENDING_SIGNATURE, { ETag: '"5"' }))
    api.on(
      'GET',
      '/residency-change-requests/12/resident-opinions',
      json(200, [
        { id: 1, opinion: 'AGREE', source: 'RESIDENT', recordedBy: 'Lê Hành Chính', recordedAt: '2026-11-18T03:00:00Z' },
        {
          id: 2,
          opinion: 'UNABLE_TO_EXPRESS',
          source: 'STAFF_OBSERVATION',
          recordedBy: 'Trần Điều Dưỡng',
          recordedAt: '2026-11-10T03:00:00Z',
        },
      ]),
    )
    renderPage({ id: 12 })
    const panel = await screen.findByRole('dialog')
    expect(await within(panel).findByText('Theo lời người cao tuổi')).toBeInTheDocument()
    expect(within(panel).getByText('Hiện hành')).toBeInTheDocument()
    expect(within(panel).getByText('Ghi bởi Lê Hành Chính, 18/11/2026')).toBeInTheDocument()
    // lịch sử trước đó thu gọn mặc định, bấm mở mới hiện
    expect(within(panel).queryByText('Nhân viên quan sát')).not.toBeInTheDocument()
    fireEvent.click(within(panel).getByRole('button', { name: 'Xem lịch sử trước đó (1)' }))
    expect(within(panel).getByText('Nhân viên quan sát')).toBeInTheDocument()
    // không có nút Sửa, Xóa trên ý kiến đã ghi (DESIGN.md 2.2)
    expect(within(panel).queryByRole('button', { name: /Sửa ý kiến|Xóa ý kiến/ })).not.toBeInTheDocument()
  })

  it('A_ghiNhanPhuLucDaKy_oChonTepDungFileInput', async () => {
    api.on('GET', '/residency-change-requests', json(200, [PENDING_SIGNATURE]))
    api.on('GET', '/residency-change-requests/12', json(200, PENDING_SIGNATURE, { ETag: '"5"' }))
    renderPage({ id: 12 })
    fireEvent.click(await screen.findByRole('button', { name: 'Ghi nhận phụ lục đã ký' }))
    const dialog = await screen.findByRole('dialog')
    expect(within(dialog).getByLabelText('Bản scan phụ lục đã ký')).toHaveAttribute('data-slot', 'file-input')
  })

  it('W2_ghiNhanPhuLucDaKy_guiNgayNguoiKyTepVaIfMatch_baoNgayDoi', async () => {
    api.on('GET', '/residency-change-requests', json(200, [PENDING_SIGNATURE]))
    api.on('GET', '/residency-change-requests/12', json(200, PENDING_SIGNATURE, { ETag: '"5"' }))
    api.on('POST', '/files', json(201, { fileId: 88 }))
    api.on(
      'POST',
      '/residency-change-requests/12/addendum-signature',
      json(200, {
        ...PENDING_SIGNATURE,
        addendum: { ...PENDING_SIGNATURE.addendum, status: 'PENDING_EFFECTIVE', effectiveDate: '2026-11-28' },
      }),
    )
    renderPage({ id: 12 })
    expect(await screen.findByText('Phụ lục số 02')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Ghi nhận phụ lục đã ký' }))
    const dialog = await screen.findByRole('dialog')
    await within(dialog).findByRole('option', { name: 'Trần Văn Nam' })

    fireEvent.click(within(dialog).getByRole('button', { name: 'Lưu ghi nhận' }))
    expect(await within(dialog).findByText('Chọn người đại diện đã ký')).toBeInTheDocument()
    expect(api.calls('POST', '/residency-change-requests/12/addendum-signature')).toHaveLength(0)

    fireEvent.change(within(dialog).getByLabelText('Người đại diện ký'), { target: { value: '44' } })
    fireEvent.change(within(dialog).getByLabelText('Người ký phía viện'), { target: { value: '7' } })
    fireEvent.change(within(dialog).getByLabelText('Bản scan phụ lục đã ký'), {
      target: { files: [new File(['x'], 'phu-luc.pdf', { type: 'application/pdf' })] },
    })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Lưu ghi nhận' }))

    await waitFor(() => expect(api.calls('POST', '/residency-change-requests/12/addendum-signature')).toHaveLength(1))
    const call = api.calls('POST', '/residency-change-requests/12/addendum-signature')[0][1]
    expect(call.headers['If-Match']).toBe('"5"')
    expect(JSON.parse(call.body)).toMatchObject({ signedByFamilyMemberId: 44, facilitySignatoryStaffId: 7, fileId: 88 })
    expect(await screen.findByText(/ngày hiệu lực dời sang 28\/11\/2026/)).toBeInTheDocument()
  })

  // Góp ý test BF-12 (2026-11-25): Hành chính không xem được hồ sơ nhân viên khác vẫn chọn được chính mình ("Tôi")
  it('W2a_nguoiKyPhiaVien_khongXemDuocAi_vanChonDuocToi', async () => {
    api.on('GET', '/staff', json(200, []))
    api.on('GET', '/residency-change-requests', json(200, [PENDING_SIGNATURE]))
    api.on('GET', '/residency-change-requests/12', json(200, PENDING_SIGNATURE, { ETag: '"5"' }))
    renderPage({ id: 12 })
    fireEvent.click(await screen.findByRole('button', { name: 'Ghi nhận phụ lục đã ký' }))
    const dialog = await screen.findByRole('dialog')
    const me = await within(dialog).findByRole('option', { name: 'Tôi (Bùi Thị Hạnh)' })
    expect(me).toHaveValue('9010')
    expect(within(dialog).queryByRole('option', { name: 'Không có nhân viên để chọn' })).not.toBeInTheDocument()
    expect(within(dialog).getByText(/nhờ Quản lý viện ghi nhận/)).toBeInTheDocument()
  })

  it('W5_traVeNhap_chiNguoiDuyet_batBuocLyDo', async () => {
    permissions([
      ...['VIEW', 'APPROVE'].map((operation) => ({ function: 'RESIDENCY_CHANGE_REQUEST', operation })),
      { function: 'ADMISSION_CONTRACT_DEPOSIT', operation: 'VIEW' },
    ])
    const pending = { ...BASE, status: 'PENDING_APPROVAL' }
    api.on('GET', '/residency-change-requests', json(200, [pending]))
    api.on('GET', '/residency-change-requests/12', json(200, pending, { ETag: '"6"' }))
    api.on(
      'GET',
      '/approval-requests/12',
      json(200, { id: 12, allowedCommands: ['approve', 'reject', 'return-to-draft'] }),
    )
    api.on('POST', '/approval-requests/12/return-to-draft', json(200, {}))
    renderPage({ id: 12 })
    fireEvent.click(await screen.findByRole('button', { name: 'Trả về nháp' }))
    const dialog = await screen.findByRole('dialog')
    fireEvent.click(within(dialog).getByRole('button', { name: 'Trả về nháp' }))
    expect(await within(dialog).findByText('Nhập lý do')).toBeInTheDocument()
    fireEvent.change(within(dialog).getByLabelText('Lý do'), { target: { value: 'Sửa ngày hiệu lực' } })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Trả về nháp' }))
    await waitFor(() => expect(api.calls('POST', '/approval-requests/12/return-to-draft')).toHaveLength(1))
    const call = api.calls('POST', '/approval-requests/12/return-to-draft')[0][1]
    expect(call.headers['If-Match']).toBe('"6"')
    expect(JSON.parse(call.body)).toEqual({ reason: 'Sửa ngày hiệu lực' })
  })

  it('W5_traVeNhap_anKhiBackendKhongChoLenh', async () => {
    permissions([
      ...['VIEW', 'APPROVE'].map((operation) => ({ function: 'RESIDENCY_CHANGE_REQUEST', operation })),
      { function: 'ADMISSION_CONTRACT_DEPOSIT', operation: 'VIEW' },
    ])
    const pending = { ...BASE, status: 'PENDING_APPROVAL' }
    api.on('GET', '/residency-change-requests', json(200, [pending]))
    api.on('GET', '/residency-change-requests/12', json(200, pending, { ETag: '"6"' }))
    api.on('GET', '/approval-requests/12', json(200, { id: 12, allowedCommands: [] }))
    renderPage({ id: 12 })
    expect(await screen.findByText('Xác nhận với người đại diện')).toBeInTheDocument()
    await waitFor(() => expect(api.calls('GET', '/approval-requests/12')).toHaveLength(1))
    expect(screen.queryByRole('button', { name: 'Trả về nháp' })).not.toBeInTheDocument()
    // FR-043h: Quản lý viện xem ý kiến người cao tuổi, không ghi
    expect(screen.getByText('Ý kiến người cao tuổi')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Ghi ý kiến người cao tuổi' })).not.toBeInTheDocument()
  })

  it('FR043a_chiTietXacNhan_hienTenNguoiDaiDienDaXacNhan', async () => {
    const draft = { ...BASE, status: 'DRAFT' }
    api.on('GET', '/residency-change-requests', json(200, [draft]))
    api.on('GET', '/residency-change-requests/12', json(200, draft, { ETag: '"2"' }))
    renderPage({ id: 12 })
    expect(await screen.findByText('Người đại diện xác nhận')).toBeInTheDocument()
    expect(await screen.findByText('Trần Văn Nam')).toBeInTheDocument()
  })

  it('W6_huyYeuCauNhap_guiLyDo', async () => {
    const draft = { ...BASE, status: 'DRAFT' }
    api.on('GET', '/residency-change-requests', json(200, [draft]))
    api.on('GET', '/residency-change-requests/12', json(200, draft, { ETag: '"2"' }))
    api.on('POST', '/approval-requests/12/cancel', json(200, {}))
    renderPage({ id: 12 })
    fireEvent.click(await screen.findByRole('button', { name: 'Hủy yêu cầu' }))
    const dialog = await screen.findByRole('dialog')
    fireEvent.change(within(dialog).getByLabelText('Lý do'), { target: { value: 'Gia đình đổi ý' } })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Hủy yêu cầu' }))
    await waitFor(() => expect(api.calls('POST', '/approval-requests/12/cancel')).toHaveLength(1))
  })

  it('W4_W11_guiDuyet_canhBaoThieuYKien_nguoiCaoTuoiKhongDongYThiBatLyDo', async () => {
    const draft = {
      ...BASE,
      status: 'DRAFT',
      warnings: ['RESIDENT_OPINION_OUTDATED'],
      currentResidentOpinion: {
        id: 1,
        opinion: 'DISAGREE',
        source: 'RESIDENT',
        outdated: true,
        recordedAt: '2026-11-19T03:00:00Z',
      },
    }
    api.on('GET', '/residency-change-requests', json(200, [draft]))
    api.on('GET', '/residency-change-requests/12', json(200, draft, { ETag: '"2"' }))
    api.on(
      'GET',
      '/residency-change-requests/12/resident-opinions',
      json(200, [
        { id: 1, opinion: 'DISAGREE', source: 'RESIDENT', outdated: true, recordedAt: '2026-11-19T03:00:00Z' },
      ]),
    )
    api.on('POST', '/approval-requests/12/submit', json(200, {}))
    renderPage({ id: 12 })
    expect(await screen.findByText(/Ghi trước khi nội dung thay đổi/)).toBeInTheDocument()
    expect(screen.getAllByText('Ý kiến người cao tuổi ghi trước khi nội dung thay đổi').length).toBeGreaterThan(0)

    fireEvent.click(screen.getByRole('button', { name: 'Gửi duyệt' }))
    const dialog = await screen.findByRole('dialog')
    fireEvent.click(within(dialog).getByRole('button', { name: 'Vẫn gửi duyệt' }))
    expect(await within(dialog).findByText(/nhập lý do vẫn gửi duyệt/)).toBeInTheDocument()
    fireEvent.change(within(dialog).getByLabelText('Lý do vẫn gửi duyệt'), { target: { value: 'Đã giải thích' } })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Vẫn gửi duyệt' }))
    await waitFor(() => expect(api.calls('POST', '/approval-requests/12/submit')).toHaveLength(1))
    expect(JSON.parse(api.calls('POST', '/approval-requests/12/submit')[0][1].body)).toEqual({
      reason: 'Đã giải thích',
    })
  })

  it('W4_ghiYKienNguoiCaoTuoi_guiYKienVaNguon', async () => {
    const draft = { ...BASE, status: 'DRAFT', warnings: ['RESIDENT_OPINION_MISSING'] }
    api.on('GET', '/residency-change-requests', json(200, [draft]))
    api.on('GET', '/residency-change-requests/12', json(200, draft, { ETag: '"2"' }))
    api.on(
      'POST',
      '/residency-change-requests/12/resident-opinions',
      json(200, [{ id: 2, opinion: 'AGREE', source: 'STAFF_OBSERVATION', recordedAt: '2026-11-20T03:00:00Z' }]),
    )
    renderPage({ id: 12 })
    fireEvent.click(await screen.findByRole('button', { name: 'Ghi ý kiến người cao tuổi' }))
    fireEvent.click(screen.getByRole('button', { name: 'Đồng ý' }))
    fireEvent.click(screen.getByRole('button', { name: 'Nhân viên ghi nhận' }))
    fireEvent.change(screen.getByLabelText(/^Hoàn cảnh ghi nhận, người chứng kiến/), {
      target: { value: 'Nói tại phòng, có con gái chứng kiến' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Lưu ý kiến' }))
    await waitFor(() => expect(api.calls('POST', '/residency-change-requests/12/resident-opinions')).toHaveLength(1))
    expect(JSON.parse(api.calls('POST', '/residency-change-requests/12/resident-opinions')[0][1].body)).toEqual({
      opinion: 'AGREE',
      source: 'STAFF_OBSERVATION',
      note: 'Nói tại phòng, có con gái chứng kiến',
    })
  })

  // Mục 4 việc để sau BF-01 (Q-475 áp cho ý kiến ở yêu cầu điều chỉnh): người cao tuổi tự nói Đồng ý, Không đồng ý thì bắt
  // buộc tệp bản ký hoặc điểm chỉ; tải tệp rồi gửi evidenceFileId
  it('Q_475_nguoiCaoTuoiTuNoi_batBuocTepBanKy_guiEvidenceFileId', async () => {
    const draft = { ...BASE, status: 'DRAFT', warnings: ['RESIDENT_OPINION_MISSING'] }
    api.on('GET', '/residency-change-requests', json(200, [draft]))
    api.on('GET', '/residency-change-requests/12', json(200, draft, { ETag: '"2"' }))
    api.on('POST', '/files', json(201, { fileId: 55 }))
    api.on('POST', '/residency-change-requests/12/resident-opinions', json(200, []))
    renderPage({ id: 12 })
    fireEvent.click(await screen.findByRole('button', { name: 'Ghi ý kiến người cao tuổi' }))
    fireEvent.click(screen.getByRole('button', { name: 'Không đồng ý' }))
    fireEvent.click(screen.getByRole('button', { name: 'Lưu ý kiến' }))

    expect(await screen.findByText('Chọn tệp bản ký hoặc điểm chỉ')).toBeInTheDocument()
    expect(api.calls('POST', '/residency-change-requests/12/resident-opinions')).toHaveLength(0)

    const file = new File(['x'], 'ban-ky.pdf', { type: 'application/pdf' })
    fireEvent.change(screen.getByLabelText(/^Bản ký hoặc điểm chỉ của người cao tuổi/), { target: { files: [file] } })
    fireEvent.click(screen.getByRole('button', { name: 'Lưu ý kiến' }))
    await waitFor(() => expect(api.calls('POST', '/residency-change-requests/12/resident-opinions')).toHaveLength(1))
    expect(JSON.parse(api.calls('POST', '/residency-change-requests/12/resident-opinions')[0][1].body)).toEqual({
      opinion: 'DISAGREE',
      source: 'RESIDENT',
      evidenceFileId: 55,
    })
  })

  // Q-475: nhân viên ghi nhận hoặc không bày tỏ được thì bắt buộc hoàn cảnh ghi nhận, tệp không bắt buộc; lỗi 422 của
  // backend hiện tại ô
  it('Q_475_khongBayToDuoc_batBuocHoanCanh_loi422TaiO', async () => {
    const draft = { ...BASE, status: 'DRAFT', warnings: ['RESIDENT_OPINION_MISSING'] }
    api.on('GET', '/residency-change-requests', json(200, [draft]))
    api.on('GET', '/residency-change-requests/12', json(200, draft, { ETag: '"2"' }))
    api.on(
      'POST',
      '/residency-change-requests/12/resident-opinions',
      problem(422, 'OPINION_NOTE_REQUIRED', { detail: 'Cần ghi hoàn cảnh ghi nhận' }),
    )
    renderPage({ id: 12 })
    fireEvent.click(await screen.findByRole('button', { name: 'Ghi ý kiến người cao tuổi' }))
    fireEvent.click(screen.getByRole('button', { name: 'Chưa nói được' }))
    expect(screen.getByLabelText(/^Tệp bằng chứng/)).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Lưu ý kiến' }))
    expect(await screen.findByText('Ghi hoàn cảnh ghi nhận và người chứng kiến')).toBeInTheDocument()
    expect(api.calls('POST', '/residency-change-requests/12/resident-opinions')).toHaveLength(0)

    fireEvent.change(screen.getByLabelText(/^Hoàn cảnh ghi nhận, người chứng kiến/), { target: { value: ' x ' } })
    fireEvent.click(screen.getByRole('button', { name: 'Lưu ý kiến' }))
    await waitFor(() => expect(api.calls('POST', '/residency-change-requests/12/resident-opinions')).toHaveLength(1))
    expect(await screen.findByText('Cần ghi hoàn cảnh ghi nhận')).toBeInTheDocument()
  })

  it('Q_475_yKienCoTep_hienNutXemTepBangChung', async () => {
    const draft = { ...BASE, status: 'DRAFT' }
    api.on('GET', '/residency-change-requests', json(200, [draft]))
    api.on('GET', '/residency-change-requests/12', json(200, draft, { ETag: '"2"' }))
    api.on(
      'GET',
      '/residency-change-requests/12/resident-opinions',
      json(200, [{ id: 3, opinion: 'AGREE', source: 'RESIDENT', recordedAt: '2026-11-20T03:00:00Z', evidenceFileId: 55 }]),
    )
    renderPage({ id: 12 })
    expect(await screen.findByRole('button', { name: 'Xem tệp bằng chứng' })).toBeInTheDocument()
  })

  it('W9_dichVu_nhanThuocGoiTheoHopDong_khongGuiInPackage', async () => {
    api.on('GET', '/residency-change-requests', json(200, []))
    api.on(
      'GET',
      '/contracts',
      json(200, [
        {
          id: 31,
          residentId: 5,
          contractNumber: 'HD-031',
          status: 'ACTIVE',
          residenceType: 'LONG_TERM_RESIDENTIAL',
          careLevel: 'REGULAR',
          services: [{ serviceId: 8, inPackage: true }],
        },
      ]),
    )
    api.on('GET', '/residents/5', json(200, { id: 5, personalInfo: { fullName: 'Nguyễn Thị Lan' } }))
    api.on(
      'GET',
      '/services',
      json(200, [
        { id: 8, name: 'Suất ăn', type: 'MEAL', status: 'ACTIVE' },
        { id: 9, name: 'Phục hồi chức năng', type: 'REHABILITATION', status: 'ACTIVE' },
      ]),
    )
    api.on('POST', '/residency-change-requests', json(201, { ...BASE, status: 'DRAFT' }))
    renderPage()
    fireEvent.click(await screen.findByRole('button', { name: 'Lập yêu cầu điều chỉnh' }))
    const dialog = screen.getByRole('dialog')
    await within(dialog).findByRole('option', { name: /HD-031/ })
    fireEvent.change(within(dialog).getByLabelText('Hợp đồng'), { target: { value: '31' } })
    fireEvent.click(within(dialog).getByRole('checkbox', { name: 'Dịch vụ' }))
    fireEvent.click(await within(dialog).findByRole('checkbox', { name: 'Bớt Suất ăn' }))
    fireEvent.click(within(dialog).getByRole('checkbox', { name: 'Thêm Phục hồi chức năng' }))
    expect(within(dialog).getByText('Thuộc gói')).toBeInTheDocument()
    expect(within(dialog).getByText('Ngoài gói')).toBeInTheDocument()
    expect(within(dialog).queryByRole('checkbox', { name: 'Thuộc gói' })).not.toBeInTheDocument()
    fireEvent.change(within(dialog).getByLabelText('Ngày hiệu lực mong muốn'), { target: { value: '2026-11-25' } })
    fireEvent.change(within(dialog).getByLabelText('Lý do'), { target: { value: 'Gia đình đề nghị' } })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Lưu yêu cầu' }))
    await waitFor(() => expect(api.calls('POST', '/residency-change-requests')).toHaveLength(1))
    const services = JSON.parse(api.calls('POST', '/residency-change-requests')[0][1].body).newValue.services
    expect(services).toEqual([
      { serviceId: 8, action: 'REMOVE' },
      { serviceId: 9, action: 'ADD' },
    ])
  })

  it('W15_dichVu_chiThem4Loai_dongDangCoVanBotDuoc', async () => {
    api.on('GET', '/residency-change-requests', json(200, []))
    api.on(
      'GET',
      '/contracts',
      json(200, [
        {
          id: 31,
          residentId: 5,
          contractNumber: 'HD-031',
          status: 'ACTIVE',
          careLevel: 'REGULAR',
          services: [{ serviceId: 20, inPackage: false }],
        },
      ]),
    )
    api.on('GET', '/residents/5', json(200, { id: 5, personalInfo: { fullName: 'Nguyễn Thị Lan' } }))
    api.on(
      'GET',
      '/services',
      json(200, [
        { id: 20, name: 'Tã người lớn', type: 'CONSUMABLE', status: 'ACTIVE' },
        { id: 21, name: 'Sữa bổ sung', type: 'CONSUMABLE', status: 'ACTIVE' },
        { id: 22, name: 'Suất ăn thêm', type: 'MEAL', status: 'ACTIVE' },
        { id: 23, name: 'Chăm sóc đặc biệt', type: 'CARE', status: 'ACTIVE' },
        { id: 24, name: 'Vật lý trị liệu', type: 'REHABILITATION', status: 'ACTIVE' },
        { id: 25, name: 'Đưa đi khám', type: 'MEDICAL_ESCORT', status: 'ACTIVE' },
        { id: 26, name: 'Tiêm theo y lệnh', type: 'INJECTION', status: 'INACTIVE' },
      ]),
    )
    renderPage()
    fireEvent.click(await screen.findByRole('button', { name: 'Lập yêu cầu điều chỉnh' }))
    const dialog = screen.getByRole('dialog')
    await within(dialog).findByRole('option', { name: /HD-031/ })
    fireEvent.change(within(dialog).getByLabelText('Hợp đồng'), { target: { value: '31' } })
    fireEvent.click(within(dialog).getByRole('checkbox', { name: 'Dịch vụ' }))

    expect(await within(dialog).findByRole('checkbox', { name: 'Bớt Tã người lớn' })).toBeInTheDocument()
    expect(within(dialog).getByRole('checkbox', { name: 'Thêm Vật lý trị liệu' })).toBeInTheDocument()
    expect(within(dialog).getByRole('checkbox', { name: 'Thêm Đưa đi khám' })).toBeInTheDocument()
    for (const name of ['Thêm Sữa bổ sung', 'Thêm Suất ăn thêm', 'Thêm Chăm sóc đặc biệt', 'Thêm Tiêm theo y lệnh']) {
      expect(within(dialog).queryByRole('checkbox', { name })).not.toBeInTheDocument()
    }
    expect(within(dialog).getByText('Phục hồi chức năng')).toBeInTheDocument()
    expect(within(dialog).queryByText(/Tã, bỉm, thuốc, suất ăn/)).not.toBeInTheDocument()
    fireEvent.click(within(dialog).getByRole('button', { name: 'Xem thêm' }))
    expect(within(dialog).getByText(/Tã, bỉm, thuốc, suất ăn/)).toBeInTheDocument()
  })

  it('W9_khongDocDuocDanhGia_chonMucTay_backendKiemKhiLuu', async () => {
    api.on('GET', '/residency-change-requests', json(200, []))
    api.on(
      'GET',
      '/contracts',
      json(200, [{ id: 31, residentId: 5, contractNumber: 'HD-031', status: 'ACTIVE', careLevel: 'REGULAR' }]),
    )
    api.on('GET', '/residents/5', json(200, { id: 5, personalInfo: { fullName: 'Nguyễn Thị Lan' } }))
    // Hành chính không có quyền xem Đánh giá (Phụ lục 27)
    api.on('GET', '/residents/5/assessments', problem(403, 'PERMISSION_DENIED'))
    api.on('POST', '/residency-change-requests', json(201, { ...BASE, status: 'DRAFT' }))
    renderPage()
    fireEvent.click(await screen.findByRole('button', { name: 'Lập yêu cầu điều chỉnh' }))
    const dialog = screen.getByRole('dialog')
    await within(dialog).findByRole('option', { name: /HD-031/ })
    fireEvent.change(within(dialog).getByLabelText('Hợp đồng'), { target: { value: '31' } })
    await waitFor(() => expect(within(dialog).getByRole('checkbox', { name: 'Mức chăm sóc' })).toBeEnabled())
    fireEvent.click(within(dialog).getByRole('checkbox', { name: 'Mức chăm sóc' }))
    fireEvent.click(within(dialog).getByRole('button', { name: 'Đặc biệt' }))
    fireEvent.change(within(dialog).getByLabelText('Ngày hiệu lực mong muốn'), { target: { value: '2026-11-25' } })
    fireEvent.change(within(dialog).getByLabelText('Lý do'), { target: { value: 'Theo đánh giá lại' } })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Lưu yêu cầu' }))
    await waitFor(() => expect(api.calls('POST', '/residency-change-requests')).toHaveLength(1))
    expect(JSON.parse(api.calls('POST', '/residency-change-requests')[0][1].body).newValue).toEqual({
      careLevel: 'SPECIAL',
    })
  })

  it('W9_doiLoaiLuuTru_tuChonLoaiKem_boLoaiKemCu', () => {
    expect(withCompanions(['RESIDENCE_TYPE'], 'LONG_TERM_RESIDENTIAL', undefined, 'DAY_CARE')).toEqual([
      'RESIDENCE_TYPE',
      'ARRIVAL_SCHEDULE',
    ])
    expect(
      withCompanions(
        ['RESIDENCE_TYPE', 'ARRIVAL_SCHEDULE'],
        'LONG_TERM_RESIDENTIAL',
        'DAY_CARE',
        'SHORT_TERM_RESIDENTIAL',
      ),
    ).toEqual(['RESIDENCE_TYPE', 'DURATION'])
    expect(withCompanions(['RESIDENCE_TYPE'], 'DAY_CARE', undefined, 'LONG_TERM_RESIDENTIAL')).toEqual([
      'RESIDENCE_TYPE',
      'BED',
    ])
  })
})
