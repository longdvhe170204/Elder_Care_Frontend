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

// D chốt 2026-12-19: yêu cầu gửi trên app phải hẹn ngày ký trước khi ghi nhận bản đã ký
const APPOINTED = {
  ...PENDING_SIGNATURE,
  addendum: { ...PENDING_SIGNATURE.addendum, signingAppointmentDate: '2026-11-20' },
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
  vi.useRealTimers()
})

beforeEach(() => {
  // Ngày hiệu lực mong muốn không được trước hôm nay: cố định hôm nay trước các ngày mẫu (chỉ giả Date, hẹn giờ chạy thật)
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date('2026-11-19T03:00:00Z'))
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
    expect(within(panel).getByText('Bước 3 trên 4: Ký phụ lục')).toBeInTheDocument()
    const alert = within(panel).getByRole('alert')
    expect(alert.className).toMatch(/bg-warning/)
    expect(within(alert).getByText('Hẹn ngày ký với người đại diện trước')).toBeInTheDocument()
    // nút chính ở chân khung là việc của bước hiện tại
    const footer = within(panel).getByRole('group', { name: 'Lệnh của yêu cầu' })
    expect(within(footer).getByRole('button', { name: 'Ghi nhận phụ lục đã ký' })).toBeInTheDocument()
  })

  it('D20261219_guiTrenApp_chuaHenNgayKy_khoaGhiNhanDaKy', async () => {
    api.on('GET', '/residency-change-requests', json(200, [PENDING_SIGNATURE]))
    api.on('GET', '/residency-change-requests/12', json(200, PENDING_SIGNATURE, { ETag: '"5"' }))
    renderPage({ id: 12 })
    expect(await screen.findByRole('button', { name: 'Ghi nhận phụ lục đã ký' })).toBeDisabled()
    expect(screen.getByText(/Hẹn ngày ký với người đại diện trước/)).toBeInTheDocument()
  })

  it('A_ghiNhanPhuLucDaKy_oChonTepDungFileInput', async () => {
    api.on('GET', '/residency-change-requests', json(200, [PENDING_SIGNATURE]))
    api.on('GET', '/residency-change-requests/12', json(200, APPOINTED, { ETag: '"5"' }))
    renderPage({ id: 12 })
    fireEvent.click(await screen.findByRole('button', { name: 'Ghi nhận phụ lục đã ký' }))
    const dialog = await screen.findByRole('dialog')
    expect(within(dialog).getByLabelText('Bản scan phụ lục đã ký')).toHaveAttribute('data-slot', 'file-input')
  })

  it('W2_ghiNhanPhuLucDaKy_guiNgayNguoiKyTepVaIfMatch_baoNgayDoi', async () => {
    api.on('GET', '/residency-change-requests', json(200, [PENDING_SIGNATURE]))
    api.on('GET', '/residency-change-requests/12', json(200, APPOINTED, { ETag: '"5"' }))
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
    // Chỉ có một người đại diện thì chọn sẵn người đó (góp ý test BF-08 2026-12-13)
    await waitFor(() => expect(within(dialog).getByLabelText('Người đại diện ký')).toHaveValue('44'))

    fireEvent.change(within(dialog).getByLabelText('Bản scan phụ lục đã ký'), {
      target: { files: [new File(['x'], 'phu-luc.pdf', { type: 'application/pdf' })] },
    })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Lưu ghi nhận' }))

    await waitFor(() => expect(api.calls('POST', '/residency-change-requests/12/addendum-signature')).toHaveLength(1))
    const call = api.calls('POST', '/residency-change-requests/12/addendum-signature')[0][1]
    expect(call.headers['If-Match']).toBe('"5"')
    expect(JSON.parse(call.body)).toMatchObject({ signedByFamilyMemberId: 44, fileId: 88 })
    expect(JSON.parse(call.body)).not.toHaveProperty('facilitySignatoryStaffId')
    expect(await screen.findByText(/ngày hiệu lực dời sang 28\/11\/2026/)).toBeInTheDocument()
  })

  // D chốt 2026-12-14: bỏ hẳn ô người ký phía viện ở form ghi nhận phụ lục đã ký
  it('W2a_khongConONguoiKyPhiaVien', async () => {
    api.on('GET', '/residency-change-requests', json(200, [PENDING_SIGNATURE]))
    api.on('GET', '/residency-change-requests/12', json(200, APPOINTED, { ETag: '"5"' }))
    renderPage({ id: 12 })
    fireEvent.click(await screen.findByRole('button', { name: 'Ghi nhận phụ lục đã ký' }))
    const dialog = await screen.findByRole('dialog')
    await within(dialog).findByLabelText('Người đại diện ký')
    expect(within(dialog).queryByLabelText('Người ký phía viện')).not.toBeInTheDocument()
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

  // D chốt 2026-12-20: chỉ in phụ lục ở bước Chờ ký; đã ký thì xem bản đã ký, không in lại
  it('inPhuLuc_daKy_khongCoNutIn', async () => {
    const signed = { ...PENDING_SIGNATURE, addendum: { ...PENDING_SIGNATURE.addendum, status: 'PENDING_EFFECTIVE' } }
    api.on('GET', '/residency-change-requests', json(200, [signed]))
    api.on('GET', '/residency-change-requests/12', json(200, signed, { ETag: '"7"' }))
    api.on('GET', '/approval-requests/12', json(200, { id: 12, allowedCommands: [] }))
    renderPage({ id: 12 })
    const panel = await screen.findByRole('dialog')
    expect(await within(panel).findByText('Phụ lục số 02')).toBeInTheDocument()
    expect(within(panel).queryByRole('button', { name: 'In phụ lục' })).not.toBeInTheDocument()
  })

  // Kiểm thử BF-08 2026-12-18: Quản lý viện (xem, duyệt) không có nút In phụ lục; Hành chính in để người đại diện ký
  it('inPhuLuc_chiHanhChinh_quanLyVienKhongCo', async () => {
    const signed = PENDING_SIGNATURE
    api.on('GET', '/residency-change-requests', json(200, [signed]))
    api.on('GET', '/residency-change-requests/12', json(200, signed, { ETag: '"7"' }))
    api.on('GET', '/approval-requests/12', json(200, { id: 12, allowedCommands: [] }))
    const view = renderPage({ id: 12 })
    expect(await within(await screen.findByRole('dialog')).findByRole('button', { name: 'In phụ lục' })).toBeInTheDocument()
    view.unmount()

    permissions([
      ...['VIEW', 'APPROVE'].map((operation) => ({ function: 'RESIDENCY_CHANGE_REQUEST', operation })),
      { function: 'ADMISSION_CONTRACT_DEPOSIT', operation: 'VIEW' },
    ])
    renderPage({ id: 12 })
    const panel = await screen.findByRole('dialog')
    expect(await within(panel).findByText('Phụ lục số 02')).toBeInTheDocument()
    expect(within(panel).queryByRole('button', { name: 'In phụ lục' })).not.toBeInTheDocument()
  })

  // Q-554 (D chốt 2026-12-18): chỉ Hành chính ghi nhận phụ lục đã ký; Quản lý viện chỉ xem phụ lục
  // Q-559 (D chốt 2026-12-18): Hành chính hẹn ngày ký phụ lục, người đại diện được báo trên app
  it('Q559_henNgayKy_guiNgayVaLyDo_baoDaHen', async () => {
    api.on('GET', '/residency-change-requests', json(200, [PENDING_SIGNATURE]))
    api.on('GET', '/residency-change-requests/12', json(200, PENDING_SIGNATURE, { ETag: '"5"' }))
    api.on(
      'POST',
      '/residency-change-requests/12/signing-appointment',
      json(200, {
        ...PENDING_SIGNATURE,
        addendum: { ...PENDING_SIGNATURE.addendum, signingAppointmentDate: '2026-11-22' },
      }),
    )
    renderPage({ id: 12 })
    fireEvent.click(await screen.findByRole('button', { name: 'Hẹn ngày ký' }))
    const dialog = await screen.findByRole('dialog', { name: /Hẹn ngày ký/ })

    fireEvent.change(within(dialog).getByLabelText('Ngày hẹn ký'), { target: { value: '2026-11-18' } })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Gửi hẹn cho người đại diện' }))
    expect(await within(dialog).findByText('Ngày hẹn không được trước hôm nay')).toBeInTheDocument()
    expect(within(dialog).getByText('Nhập lý do')).toBeInTheDocument()
    expect(api.calls('POST', '/residency-change-requests/12/signing-appointment')).toHaveLength(0)

    fireEvent.change(within(dialog).getByLabelText('Ngày hẹn ký'), { target: { value: '2026-11-22' } })
    fireEvent.change(within(dialog).getByLabelText('Lý do'), { target: { value: 'Gia đình hẹn được ngày này' } })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Gửi hẹn cho người đại diện' }))

    await waitFor(() => expect(api.calls('POST', '/residency-change-requests/12/signing-appointment')).toHaveLength(1))
    const call = api.calls('POST', '/residency-change-requests/12/signing-appointment')[0][1]
    expect(JSON.parse(call.body)).toEqual({ date: '2026-11-22', reason: 'Gia đình hẹn được ngày này' })
    expect(await screen.findByText(/Đã hẹn ngày ký 22\/11\/2026/)).toBeInTheDocument()
  })

  it('Q559_daHen_hienNgayHen_vaNutDoiNgay', async () => {
    const appointed = {
      ...PENDING_SIGNATURE,
      addendum: { ...PENDING_SIGNATURE.addendum, signingAppointmentDate: '2026-11-22' },
    }
    api.on('GET', '/residency-change-requests', json(200, [appointed]))
    api.on('GET', '/residency-change-requests/12', json(200, appointed, { ETag: '"5"' }))
    renderPage({ id: 12 })
    const panel = await screen.findByRole('dialog')
    expect(await within(panel).findByText('Ngày hẹn ký')).toBeInTheDocument()
    expect(within(panel).getByText('22/11/2026')).toBeInTheDocument()
    expect(within(panel).getByRole('button', { name: 'Đổi ngày hẹn ký' })).toBeInTheDocument()
  })

  // Q-562 (D chốt 2026-12-19): người nhà đến viện làm trực tiếp, Hành chính lập yêu cầu: ký tại viện, không hẹn ngày ký
  it('Q562_hanhChinhLapTaiVien_anHenNgayKy_vanGhiNhanDaKy', async () => {
    const atFacility = { ...PENDING_SIGNATURE, requestedAtFacility: true }
    api.on('GET', '/residency-change-requests', json(200, [atFacility]))
    api.on('GET', '/residency-change-requests/12', json(200, atFacility, { ETag: '"5"' }))
    renderPage({ id: 12 })
    const panel = await screen.findByRole('dialog')
    expect(await within(panel).findByRole('button', { name: 'Ghi nhận phụ lục đã ký' })).toBeInTheDocument()
    expect(within(panel).queryByRole('button', { name: 'Hẹn ngày ký' })).not.toBeInTheDocument()
    expect(within(panel).queryByRole('alert')).not.toBeInTheDocument()
  })

  it('Q554_quanLyVien_khongGhiNhanPhuLucDaKy_chiXem', async () => {
    permissions([
      ...['VIEW', 'APPROVE'].map((operation) => ({ function: 'RESIDENCY_CHANGE_REQUEST', operation })),
      { function: 'ADMISSION_CONTRACT_DEPOSIT', operation: 'VIEW' },
    ])
    api.on('GET', '/residency-change-requests', json(200, [PENDING_SIGNATURE]))
    api.on('GET', '/residency-change-requests/12', json(200, PENDING_SIGNATURE, { ETag: '"5"' }))
    api.on('GET', '/approval-requests/12', json(200, { id: 12, allowedCommands: [] }))
    renderPage({ id: 12 })
    const panel = await screen.findByRole('dialog')
    // Kiểm thử 2026-12-20: bỏ khung giải thích; Quản lý viện chỉ xem phụ lục
    expect(await within(panel).findByText('Ngày hiệu lực')).toBeInTheDocument()
    expect(within(panel).queryByRole('alert')).not.toBeInTheDocument()
    expect(within(panel).queryByRole('button', { name: 'Ghi nhận phụ lục đã ký' })).not.toBeInTheDocument()
    expect(within(panel).queryByRole('button', { name: 'Hẹn ngày ký' })).not.toBeInTheDocument()
  })

  // Q-554 (D chốt 2026-12-18): chỉ Hành chính ghi nhận phụ lục đã ký; Quản lý viện chỉ xem phụ lục
  it('Q554_quanLyVien_khongGhiNhanPhuLucDaKy', async () => {
    permissions([
      ...['VIEW', 'APPROVE'].map((operation) => ({ function: 'RESIDENCY_CHANGE_REQUEST', operation })),
      { function: 'ADMISSION_CONTRACT_DEPOSIT', operation: 'VIEW' },
    ])
    api.on('GET', '/residency-change-requests', json(200, [PENDING_SIGNATURE]))
    api.on('GET', '/residency-change-requests/12', json(200, PENDING_SIGNATURE, { ETag: '"5"' }))
    api.on('GET', '/approval-requests/12', json(200, { id: 12, allowedCommands: [] }))
    renderPage({ id: 12 })
    const panel = await screen.findByRole('dialog')
    expect(await within(panel).findByText('Ngày hiệu lực')).toBeInTheDocument()
    expect(within(panel).queryByRole('button', { name: 'Ghi nhận phụ lục đã ký' })).not.toBeInTheDocument()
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
    expect(await screen.findByText('Gia đình đề nghị giặt là riêng')).toBeInTheDocument()
    await waitFor(() => expect(api.calls('GET', '/approval-requests/12')).toHaveLength(1))
    expect(screen.queryByRole('button', { name: 'Trả về nháp' })).not.toBeInTheDocument()
    expect(screen.queryByText('Ý kiến người cao tuổi')).not.toBeInTheDocument()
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

  it('D_boYKienNguoiCaoTuoi_khongHienMuc_guiDuyetKhongBatLyDo', async () => {
    // D chốt 2026-12-18: bỏ hẳn ghi ý kiến người cao tuổi khỏi BF-08 (Q-547, thay Q-417)
    const draft = {
      ...BASE,
      status: 'DRAFT',
      warnings: [],
      currentResidentOpinion: { id: 1, opinion: 'DISAGREE', source: 'RESIDENT', recordedAt: '2026-11-19T03:00:00Z' },
    }
    api.on('GET', '/residency-change-requests', json(200, [draft]))
    api.on('GET', '/residency-change-requests/12', json(200, draft, { ETag: '"2"' }))
    api.on('POST', '/approval-requests/12/submit', json(200, {}))
    renderPage({ id: 12 })
    fireEvent.click(await screen.findByRole('button', { name: 'Gửi duyệt' }))
    expect(screen.queryByText('Ý kiến người cao tuổi')).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Ghi ý kiến/ })).not.toBeInTheDocument()
    await waitFor(() => expect(api.calls('POST', '/approval-requests/12/submit')).toHaveLength(1))
    expect(JSON.parse(api.calls('POST', '/approval-requests/12/submit')[0][1].body)).toEqual({})
    expect(api.calls('GET', '/residency-change-requests/12/resident-opinions')).toHaveLength(0)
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
    // Kiểm thử 2026-12-18: dòng thêm dịch vụ không ghi nhãn "Ngoài gói"
    expect(within(dialog).queryByText('Ngoài gói')).not.toBeInTheDocument()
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
