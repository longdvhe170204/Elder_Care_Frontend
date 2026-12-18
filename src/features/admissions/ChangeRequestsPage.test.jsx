import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { json, mockRoutes, problem } from '@/test/fetchRoutes'
import { PermissionsProvider } from '@/common/permissions/permissions'
import { ChangeRequestsPage } from './ChangeRequestsPage'

// 004 T047 (US5; FR-037 → FR-047): lập yêu cầu thay đổi lưu trú ở Nháp (loại thay đổi, giá trị mới, ngày hiệu lực mong muốn,
// lý do), xem giá trị trước và ảnh hưởng chi phí, sửa Nháp kèm If-Match. Hành chính xác nhận với người đại diện kèm bằng chứng
// rồi mới gửi duyệt (2026-11-20; api-000 submit); duyệt, từ chối dùng màn Yêu cầu phê duyệt. Bảng yêu cầu lọc theo trạng thái
// (GET /residency-change-requests), chọn dòng để mở; mã yêu cầu là approvalRequestId.

let api

const REQUEST = {
  contractId: 31,
  residentId: 5,
  changeTypes: ['CARE_LEVEL'],
  newValue: { careLevel: 'SPECIAL' },
  previousValue: { careLevel: 'REGULAR' },
  requestedEffectiveDate: '2026-11-20',
  reason: 'Sau đợt đánh giá mới',
  costImpact: [{ item: 'Chăm sóc', previousUnitPrice: 5000000, newUnitPrice: 8000000 }],
  approvalRequestId: 12,
  status: 'DRAFT',
  requestedBy: 'Hoàng Thu Hà',
  representativeConfirmationRequired: true,
}

const CONFIRMATION = {
  method: 'PHONE',
  confirmedOn: '2026-11-19',
  evidenceFileId: 70,
  note: 'Người đại diện đồng ý qua điện thoại',
  recordedBy: 'Lê Hành Chính',
  recordedAt: '2026-11-19T03:00:00Z',
}

function renderPage() {
  return render(
    <PermissionsProvider>
      <ChangeRequestsPage />
    </PermissionsProvider>,
  )
}

// Dòng yêu cầu là nút ghi họ tên người cao tuổi (DESIGN.md 5.1, 9.2 điểm 10)
async function openRequest() {
  fireEvent.click(await screen.findByRole('button', { name: 'Nguyễn Thị Lan' }))
  await screen.findByText('Sau đợt đánh giá mới')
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
  api.on(
    'GET',
    '/me/permissions',
    json(200, [
      ...['VIEW', 'CREATE', 'UPDATE'].map((operation) => ({ function: 'RESIDENCY_CHANGE_REQUEST', operation })),
      { function: 'ADMISSION_CONTRACT_DEPOSIT', operation: 'VIEW' },
    ]),
  )
  api.on('GET', '/residency-change-requests', json(200, [REQUEST]))
  api.on('GET', '/residency-change-requests/12', json(200, REQUEST, { ETag: '"2"' }))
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
      },
    ]),
  )
  api.on('GET', '/residents/5', json(200, { id: 5, personalInfo: { fullName: 'Nguyễn Thị Lan' } }))
  api.on('GET', '/services', json(200, []))
  // BF-08 sửa đổi: mức mới theo đánh giá lại (FR-043j), người đại diện (FR-043a, R16), ý kiến người cao tuổi (FR-043h)
  api.on(
    'GET',
    '/residents/5/assessments',
    json(200, [{ id: 90, status: 'CONFIRMED', careLevel: 'SPECIAL', confirmedAt: '2026-11-18T03:00:00Z', confirmedBy: 'BS Minh' }]),
  )
  api.on(
    'GET',
    '/residents/5/relationships',
    json(200, [{ id: 3, representative: true, status: 'ACTIVE', familyMember: { id: 44, fullName: 'Trần Văn Nam' } }]),
  )
  api.on('GET', '/residency-change-requests/12/resident-opinions', json(200, []))
  api.on('GET', '/staff', json(200, []))
})

describe('ChangeRequestsPage', () => {
  it('FR_038_moTheoMa_hienGiaTriTruocGiaTriMoiVaChiPhi', async () => {
    renderPage()
    await openRequest()

    // một ở cột "Thay đổi" của bảng, một ở chi tiết
    expect(screen.getAllByText('Mức chăm sóc')).toHaveLength(2)
    expect(screen.getByText(/Thường xuyên/)).toBeInTheDocument()
    expect(screen.getByText(/Đặc biệt/)).toBeInTheDocument()
    expect(screen.getByText(/5\.000\.000/)).toBeInTheDocument()
    expect(screen.getByText(/8\.000\.000/)).toBeInTheDocument()
    // ở cột Trạng thái của bảng; trong chi tiết hiện nhãn trạng thái ở đầu khối
    expect(screen.getAllByText('Chưa xác nhận với người đại diện')).toHaveLength(1)
    expect(screen.getByText('Chưa xác nhận')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Gửi duyệt' })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Ghi xác nhận trực tiếp' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Gửi người đại diện xác nhận' })).toBeInTheDocument()
  })

  // BF-08: cột Ngày hiệu lực hiện ngày thực tế (của phụ lục); chưa có thì ghi rõ là ngày mong muốn
  it('BF08_cotNgayHieuLuc_chuaCoPhuLuc_hienMongMuon_coPhuLuc_hienNgayThucTe', async () => {
    api.on(
      'GET',
      '/residency-change-requests',
      json(200, [
        REQUEST,
        {
          ...REQUEST,
          approvalRequestId: 13,
          addendum: { id: 1, addendumNo: 2, status: 'PENDING_EFFECTIVE', effectiveDate: '2026-11-25' },
        },
      ]),
    )
    renderPage()
    const table = await screen.findByRole('table', { name: 'Yêu cầu điều chỉnh hợp đồng' })
    expect(await within(table).findByText('Mong muốn: 20/11/2026')).toBeInTheDocument()
    expect(within(table).getByText('25/11/2026')).toBeInTheDocument()
  })

  it('FR_039_suaNhap_guiIfMatchTheoETag', async () => {
    api.on('PUT', '/residency-change-requests/12', json(200, {}))
    renderPage()
    await openRequest()
    fireEvent.click(screen.getByRole('button', { name: 'Sửa yêu cầu nháp' }))

    const dialog = await screen.findByRole('dialog')
    await within(dialog).findByRole('option', { name: /HD-031/ })
    fireEvent.change(within(dialog).getByLabelText('Lý do'), { target: { value: 'Bổ sung căn cứ' } })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Lưu yêu cầu' }))

    await waitFor(() => expect(api.calls('PUT', '/residency-change-requests/12')).toHaveLength(1))
    const call = api.calls('PUT', '/residency-change-requests/12')[0][1]
    expect(call.headers['If-Match']).toBe('"2"')
    expect(JSON.parse(call.body)).toMatchObject({
      contractId: 31,
      changeTypes: ['CARE_LEVEL'],
      newValue: { careLevel: 'SPECIAL' },
      requestedEffectiveDate: '2026-11-20',
      reason: 'Bổ sung căn cứ',
    })
  })

  it('FR_040_lapYeuCau_thieuTruong_baoTaiO', async () => {
    renderPage()
    fireEvent.click(await screen.findByRole('button', { name: 'Lập yêu cầu điều chỉnh' }))
    const dialog = screen.getByRole('dialog')
    fireEvent.click(within(dialog).getByRole('button', { name: 'Lưu yêu cầu' }))
    expect(await within(dialog).findByText('Chọn hợp đồng')).toBeInTheDocument()
    expect(within(dialog).getByText('Chọn ít nhất một loại thay đổi')).toBeInTheDocument()
    expect(within(dialog).getByText('Nhập ngày hiệu lực mong muốn')).toBeInTheDocument()
    expect(api.calls('POST', '/residency-change-requests')).toHaveLength(0)
  })

  it('FR_039_bacSi_chonNguoiCaoTuoi_chiMucChamSoc_khongCoXacNhan', async () => {
    // Bác sĩ: lập được yêu cầu, không có quyền xem hợp đồng (Phụ lục 27)
    api.on(
      'GET',
      '/me/permissions',
      json(
        200,
        ['VIEW', 'CREATE', 'UPDATE'].map((operation) => ({ function: 'RESIDENCY_CHANGE_REQUEST', operation })),
      ),
    )
    api.on(
      'GET',
      '/residents',
      json(200, { items: [{ id: 9004, status: 'IN_RESIDENCE', personalInfo: { fullName: 'Phạm Văn Hùng' } }] }),
    )
    api.on('POST', '/residency-change-requests', json(201, REQUEST))
    api.on(
      'GET',
      '/residents/9004/assessments',
      json(200, [{ id: 91, status: 'CONFIRMED', careLevel: 'SPECIAL', confirmedAt: '2026-11-18T03:00:00Z' }]),
    )
    renderPage()
    fireEvent.click(await screen.findByRole('button', { name: 'Lập yêu cầu điều chỉnh' }))
    const dialog = screen.getByRole('dialog')
    await within(dialog).findByRole('option', { name: 'Phạm Văn Hùng' })

    expect(within(dialog).queryByLabelText('Hợp đồng')).not.toBeInTheDocument()
    expect(within(dialog).queryByRole('checkbox', { name: 'Dịch vụ' })).not.toBeInTheDocument()
    expect(within(dialog).queryByText('Xác nhận với người đại diện')).not.toBeInTheDocument()

    fireEvent.change(within(dialog).getByLabelText('Người cao tuổi'), { target: { value: '9004' } })
    // FR-043j: mức mới lấy từ lần đánh giá gần nhất đã xác nhận, không chọn tay
    expect(await within(dialog).findByText(/Theo đánh giá ngày 18\/11\/2026/)).toBeInTheDocument()
    expect(within(dialog).queryByRole('button', { name: 'Đặc biệt' })).not.toBeInTheDocument()
    fireEvent.change(within(dialog).getByLabelText('Ngày hiệu lực mong muốn'), { target: { value: '2026-11-20' } })
    fireEvent.change(within(dialog).getByLabelText('Lý do'), { target: { value: 'Đánh giá lại' } })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Lưu yêu cầu' }))

    await waitFor(() => expect(api.calls('POST', '/residency-change-requests')).toHaveLength(1))
    expect(JSON.parse(api.calls('POST', '/residency-change-requests')[0][1].body)).toEqual({
      residentId: 9004,
      changeTypes: ['CARE_LEVEL'],
      newValue: { careLevel: 'SPECIAL' },
      requestedEffectiveDate: '2026-11-20',
      reason: 'Đánh giá lại',
    })
  })

  it('lapYeuCau_khongCoPhanXacNhan_khongBatTaiBangChung', async () => {
    renderPage()
    fireEvent.click(await screen.findByRole('button', { name: 'Lập yêu cầu điều chỉnh' }))
    const dialog = screen.getByRole('dialog')
    await within(dialog).findByRole('option', { name: /HD-031/ })
    expect(within(dialog).queryByLabelText('Bằng chứng xác nhận')).not.toBeInTheDocument()
    expect(within(dialog).queryByText('Xác nhận với người đại diện')).not.toBeInTheDocument()
  })

  it('ghiXacNhanTrucTiep_gapTrucTiep_khongBangChung_guiNoiDungCuKemXacNhanVaIfMatch', async () => {
    // D yêu cầu 2026-12-18 (Q-549): chỉ ghi xác nhận khi gặp trực tiếp, không còn gọi điện, tin nhắn, bằng chứng
    api.on('PUT', '/residency-change-requests/12', json(200, {}))
    renderPage()
    await openRequest()
    fireEvent.click(screen.getByRole('button', { name: 'Ghi xác nhận trực tiếp' }))
    const dialog = await screen.findByRole('dialog')
    await within(dialog).findByRole('option', { name: 'Trần Văn Nam' })
    expect(within(dialog).queryByRole('button', { name: 'Gọi điện' })).not.toBeInTheDocument()
    expect(within(dialog).queryByRole('button', { name: 'Tin nhắn' })).not.toBeInTheDocument()
    expect(within(dialog).queryByLabelText('Bằng chứng xác nhận')).not.toBeInTheDocument()
    expect(within(dialog).queryByRole('button', { name: 'Dùng ghi chú gợi ý' })).not.toBeInTheDocument()
    expect(within(dialog).getByLabelText('Ghi chú xác nhận')).toHaveAttribute('placeholder', 'Ghi chú thêm, nếu có')
    fireEvent.change(within(dialog).getByLabelText('Người đại diện đã xác nhận'), { target: { value: '44' } })
    fireEvent.change(within(dialog).getByLabelText('Ngày xác nhận'), { target: { value: '2026-11-19' } })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Lưu xác nhận' }))

    await waitFor(() => expect(api.calls('PUT', '/residency-change-requests/12')).toHaveLength(1))
    expect(api.calls('POST', '/files')).toHaveLength(0)
    const call = api.calls('PUT', '/residency-change-requests/12')[0][1]
    expect(call.headers['If-Match']).toBe('"2"')
    const body = JSON.parse(call.body)
    expect(body).toMatchObject({
      contractId: 31,
      changeTypes: ['CARE_LEVEL'],
      newValue: { careLevel: 'SPECIAL' },
      requestedEffectiveDate: '2026-11-20',
      reason: 'Sau đợt đánh giá mới',
      representativeConfirmation: { method: 'IN_PERSON', confirmedOn: '2026-11-19', representativeFamilyMemberId: 44 },
    })
    expect(body.representativeConfirmation).not.toHaveProperty('evidenceFileId')
    expect(body.representativeConfirmation).not.toHaveProperty('note')
  })

  it('tienTrinh_buocDaXongVaBuocTiepTheo_inDam', async () => {
    // D yêu cầu 2026-12-18: tô đậm bước đã xong và bước tiếp theo
    renderPage()
    await openRequest()
    const done = screen.getByText('Lập yêu cầu', { selector: 'strong' })
    expect(done.closest('p')).toHaveTextContent('Đã xong: Lập yêu cầu. Tiếp theo: Xác nhận người đại diện. Còn lại: Gửi duyệt, Ký phụ lục, Áp dụng.')
    expect(screen.getByText('Xác nhận người đại diện', { selector: 'strong' })).toBeInTheDocument()
    expect(screen.queryByText('Ký phụ lục', { selector: 'strong' })).not.toBeInTheDocument()
  })

  it('xacNhan_ngayTuongLai_baoTaiO', async () => {
    renderPage()
    await openRequest()
    fireEvent.click(screen.getByRole('button', { name: 'Ghi xác nhận trực tiếp' }))
    const dialog = await screen.findByRole('dialog')
    fireEvent.change(within(dialog).getByLabelText('Ngày xác nhận'), { target: { value: '2999-01-01' } })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Lưu xác nhận' }))
    expect(await within(dialog).findByText('Ngày xác nhận không được sau hôm nay')).toBeInTheDocument()
    expect(api.calls('PUT', '/residency-change-requests/12')).toHaveLength(0)
  })

  it('FR_043c_bangYeuCau_hienTrangThaiXacNhanCuaNguoiDaiDien', async () => {
    api.on(
      'GET',
      '/residency-change-requests',
      json(200, [{ ...REQUEST, confirmationRequest: { id: 3, status: 'AWAITING', sentAt: '2026-11-20T02:00:00Z' } }]),
    )
    renderPage()
    expect(await screen.findByText('Chờ người đại diện trả lời')).toBeInTheDocument()
  })

  it('suaNhapDaCoXacNhan_canhBaoSeBoXacNhan', async () => {
    api.on(
      'GET',
      '/residency-change-requests/12',
      json(200, { ...REQUEST, representativeConfirmation: CONFIRMATION }, { ETag: '"4"' }),
    )
    renderPage()
    await openRequest()
    fireEvent.click(screen.getByRole('button', { name: 'Sửa yêu cầu nháp' }))
    const dialog = await screen.findByRole('dialog')
    expect(within(dialog).getByText(/sẽ bỏ xác nhận của người đại diện/)).toBeInTheDocument()
  })

  it('daXacNhan_hienXacNhan_guiDuyetKemIfMatch', async () => {
    api.on(
      'GET',
      '/residency-change-requests/12',
      json(200, { ...REQUEST, representativeConfirmation: CONFIRMATION }, { ETag: '"4"' }),
    )
    api.on('POST', '/approval-requests/12/submit', json(200, {}))
    renderPage()
    await openRequest()

    // Xác nhận với người đại diện: mỗi thông tin một dòng (góp ý test BF-08 2026-11-30)
    expect(screen.getByText('Cách xác nhận')).toBeInTheDocument()
    expect(screen.getByText('Lê Hành Chính, lúc 19/11/2026 10:00')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Xem bằng chứng' })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Gửi duyệt' }))
    // Khung gửi duyệt (FR-043h): không có cảnh báo thì gửi ngay ở khung
    const sheet = await screen.findByRole('dialog')
    fireEvent.click(within(sheet).getByRole('button', { name: 'Gửi duyệt' }))

    await waitFor(() => expect(api.calls('POST', '/approval-requests/12/submit')).toHaveLength(1))
    expect(api.calls('POST', '/approval-requests/12/submit')[0][1].headers['If-Match']).toBe('"4"')
  })

  it('FR_043c_guiNguoiDaiDienXacNhan_kemIfMatch_taiLai', async () => {
    api.on(
      'POST',
      '/residency-change-requests/12/send-for-confirmation',
      json(200, { ...REQUEST, confirmationRequest: { id: 3, status: 'AWAITING', sentAt: '2026-11-20T02:00:00Z' } }),
    )
    renderPage()
    await openRequest()
    expect(screen.queryByText(/Gửi người đại diện xác nhận trên ứng dụng/)).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Gửi người đại diện xác nhận' }))

    await waitFor(() => expect(api.calls('POST', '/residency-change-requests/12/send-for-confirmation')).toHaveLength(1))
    expect(api.calls('POST', '/residency-change-requests/12/send-for-confirmation')[0][1].headers['If-Match']).toBe('"2"')
    // Gửi xong hiện hộp báo giữa màn, tự ẩn sau 5 giây
    expect(await screen.findByRole('status', { name: 'Đã gửi' })).toHaveTextContent('Đã gửi người đại diện xác nhận trên ứng dụng.')
    await waitFor(() => expect(screen.queryByRole('status', { name: 'Đã gửi' })).not.toBeInTheDocument(), { timeout: 6000 })
  }, 10000)

  it('FR_043c_nguoiDaiDienKhongDongY_hienLyDo_choGuiLai', async () => {
    api.on(
      'GET',
      '/residency-change-requests/12',
      json(
        200,
        {
          ...REQUEST,
          confirmationRequest: {
            id: 3,
            status: 'DECLINED',
            sentAt: '2026-11-19T02:00:00Z',
            respondedAt: '2026-11-20T02:00:00Z',
            declineReason: 'Gia đình muốn giữ mức cũ',
          },
        },
        { ETag: '"2"' },
      ),
    )
    renderPage()
    await openRequest()
    expect(screen.getByText(/Người đại diện không đồng ý .* Lý do: Gia đình muốn giữ mức cũ/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Gửi lại cho người đại diện' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Gửi duyệt' })).not.toBeInTheDocument()
  })

  it('FR_043c_nguoiDaiDienDongY_choGuiDuyet', async () => {
    api.on(
      'GET',
      '/residency-change-requests/12',
      json(
        200,
        { ...REQUEST, confirmationRequest: { id: 3, status: 'ACCEPTED', respondedAt: '2026-11-20T02:00:00Z' } },
        { ETag: '"2"' },
      ),
    )
    renderPage()
    await openRequest()
    expect(screen.getByText(/Người đại diện đã đồng ý trên ứng dụng/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Gửi duyệt' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Gửi người đại diện xác nhận' })).not.toBeInTheDocument()
  })

  it('bacSi_xemNhapChuaXacNhan_baoDaChuyenHanhChinh_khongGuiDuyet', async () => {
    api.on(
      'GET',
      '/me/permissions',
      json(
        200,
        ['VIEW', 'CREATE', 'UPDATE'].map((operation) => ({ function: 'RESIDENCY_CHANGE_REQUEST', operation })),
      ),
    )
    renderPage()
    await openRequest()
    expect(screen.getByText(/Yêu cầu đã chuyển Hành chính/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Gửi duyệt' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Ghi xác nhận trực tiếp' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Gửi người đại diện xác nhận' })).not.toBeInTheDocument()
  })

  it('FR_043j_danhGiaTrungMucHopDong_khongChonDuocDoiMuc', async () => {
    api.on(
      'GET',
      '/residents/5/assessments',
      json(200, [{ id: 90, status: 'CONFIRMED', careLevel: 'REGULAR', confirmedAt: '2026-11-18T03:00:00Z' }]),
    )
    renderPage()
    fireEvent.click(await screen.findByRole('button', { name: 'Lập yêu cầu điều chỉnh' }))
    const dialog = screen.getByRole('dialog')
    await within(dialog).findByRole('option', { name: /HD-031/ })
    fireEvent.change(within(dialog).getByLabelText('Hợp đồng'), { target: { value: '31' } })
    // D yêu cầu 2026-12-18: Mức chăm sóc vẫn hiện, khóa tới khi Bác sĩ đánh giá lại ra mức khác
    expect(await within(dialog).findByText('Chờ Bác sĩ đánh giá lại ra mức khác mức của hợp đồng')).toBeInTheDocument()
    expect(within(dialog).getByRole('checkbox', { name: 'Mức chăm sóc' })).toBeDisabled()
  })

  it('FR_037_lapYeuCauDoiMuc_guiGiaTriMoi', async () => {
    api.on('POST', '/residency-change-requests', json(201, REQUEST))
    renderPage()
    fireEvent.click(await screen.findByRole('button', { name: 'Lập yêu cầu điều chỉnh' }))
    const dialog = screen.getByRole('dialog')
    await within(dialog).findByRole('option', { name: /HD-031/ })
    fireEvent.change(within(dialog).getByLabelText('Hợp đồng'), { target: { value: '31' } })
    await waitFor(() => expect(within(dialog).getByRole('checkbox', { name: 'Mức chăm sóc' })).toBeEnabled())
    fireEvent.click(within(dialog).getByRole('checkbox', { name: 'Mức chăm sóc' }))
    expect(await within(dialog).findByText(/Theo đánh giá của BS Minh/)).toBeInTheDocument()
    fireEvent.change(within(dialog).getByLabelText('Ngày hiệu lực mong muốn'), { target: { value: '2026-11-20' } })
    fireEvent.change(within(dialog).getByLabelText('Lý do'), { target: { value: 'Sau đợt đánh giá mới' } })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Lưu yêu cầu' }))

    await waitFor(() => expect(api.calls('POST', '/residency-change-requests')).toHaveLength(1))
    expect(JSON.parse(api.calls('POST', '/residency-change-requests')[0][1].body)).toEqual({
      contractId: 31,
      changeTypes: ['CARE_LEVEL'],
      newValue: { careLevel: 'SPECIAL' },
      requestedEffectiveDate: '2026-11-20',
      reason: 'Sau đợt đánh giá mới',
    })
  })

  // Kiểm thử 2026-12-17: mở từ việc "Lập yêu cầu đổi mức chăm sóc" ở Tổng quan thì form chọn sẵn hợp đồng của người cao
  // tuổi, loại Mức chăm sóc và mức mới
  it('moTuViecCuaToi_chonSanHopDongLoaiVaMuc', async () => {
    api.on('POST', '/residency-change-requests', json(201, REQUEST))
    render(
      <PermissionsProvider>
        <ChangeRequestsPage createFor={5} careLevel="SPECIAL" />
      </PermissionsProvider>,
    )
    const dialog = await screen.findByRole('dialog')
    await waitFor(() => expect(within(dialog).getByLabelText('Hợp đồng')).toHaveValue('31'))
    expect(within(dialog).getByRole('checkbox', { name: 'Mức chăm sóc' })).toBeChecked()
    fireEvent.change(within(dialog).getByLabelText('Ngày hiệu lực mong muốn'), { target: { value: '2026-11-20' } })
    fireEvent.change(within(dialog).getByLabelText('Lý do'), { target: { value: 'Theo đánh giá lại' } })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Lưu yêu cầu' }))

    await waitFor(() => expect(api.calls('POST', '/residency-change-requests')).toHaveLength(1))
    expect(JSON.parse(api.calls('POST', '/residency-change-requests')[0][1].body)).toMatchObject({
      contractId: 31,
      changeTypes: ['CARE_LEVEL'],
      newValue: { careLevel: 'SPECIAL' },
    })
  })

  it('doiGiuong_chonTuDanhSachGiuongTrong_guiMaGiuong', async () => {
    api.on(
      'GET',
      '/beds',
      json(200, {
        beds: [{ id: 9005, code: 'G3', location: { label: 'Khu A – Tầng 1 – Phòng 102 – G3' } }],
        residentsWithoutBed: [],
      }),
    )
    api.on('POST', '/residency-change-requests', json(201, REQUEST))
    renderPage()
    fireEvent.click(await screen.findByRole('button', { name: 'Lập yêu cầu điều chỉnh' }))
    const dialog = screen.getByRole('dialog')
    await within(dialog).findByRole('option', { name: /HD-031/ })
    fireEvent.change(within(dialog).getByLabelText('Hợp đồng'), { target: { value: '31' } })
    fireEvent.click(within(dialog).getByRole('checkbox', { name: 'Loại phòng' }))
    await within(dialog).findByRole('option', { name: 'Khu A – Tầng 1 – Phòng 102 – G3' })
    expect(new URL(api.calls('GET', '/beds')[0][0], 'http://x').searchParams.getAll('status')).toEqual(['EMPTY'])
    expect(within(dialog).queryByRole('button', { name: /Gợi ý lý do/ })).not.toBeInTheDocument()
    fireEvent.change(within(dialog).getByLabelText('Giường mới'), { target: { value: '9005' } })
    fireEvent.change(within(dialog).getByLabelText('Ngày hiệu lực mong muốn'), { target: { value: '2026-11-20' } })
    fireEvent.change(within(dialog).getByLabelText('Lý do'), { target: { value: 'Gia đình muốn chuyển phòng' } })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Lưu yêu cầu' }))

    await waitFor(() => expect(api.calls('POST', '/residency-change-requests')).toHaveLength(1))
    expect(JSON.parse(api.calls('POST', '/residency-change-requests')[0][1].body)).toMatchObject({
      changeTypes: ['BED'],
      newValue: { newBedId: 9005 },
    })
  })

  it('hienTai_duoiTungLoaiThayDoi_boDongTomTatHopDong_giaTriDangCoBiMo', async () => {
    // D yêu cầu 2026-12-18: giá trị hiện tại hiện ngay dưới ô giá trị mới; không cho chọn lại giá trị đang có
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
          roomTypeId: 1,
          startDate: '2026-01-01',
          endDate: '2027-12-31',
        },
      ]),
    )
    api.on('GET', '/beds', json(200, { beds: [], residentsWithoutBed: [] }))
    api.on('GET', '/rooms', json(200, [{ id: 101, roomTypeId: 1 }]))
    api.on('GET', '/room-types', json(200, [{ id: 1, name: 'Phòng bốn giường' }]))
    api.on('GET', '/bed-allocations', json(200, []))
    renderPage()
    fireEvent.click(await screen.findByRole('button', { name: 'Lập yêu cầu điều chỉnh' }))
    const dialog = screen.getByRole('dialog')
    await within(dialog).findByRole('option', { name: /HD-031/ })
    fireEvent.change(within(dialog).getByLabelText('Hợp đồng'), { target: { value: '31' } })
    expect(within(dialog).queryByText(/^Hiện tại: Nội trú dài hạn, mức/)).not.toBeInTheDocument()

    fireEvent.click(within(dialog).getByRole('checkbox', { name: 'Loại lưu trú' }))
    expect(within(dialog).getByText('Hiện tại: Nội trú dài hạn')).toBeInTheDocument()
    expect(within(dialog).getByRole('button', { name: 'Nội trú dài hạn (hiện tại)' })).toBeDisabled()
    expect(within(dialog).getByRole('button', { name: 'Bán trú' })).toBeEnabled()

    fireEvent.click(within(dialog).getByRole('checkbox', { name: 'Ngày kết thúc' }))
    expect(within(dialog).getByText('Hiện tại: 31/12/2027')).toBeInTheDocument()

    fireEvent.click(await within(dialog).findByRole('checkbox', { name: 'Mức chăm sóc' }))
    expect(within(dialog).getByText('Hiện tại: Thường xuyên')).toBeInTheDocument()

    fireEvent.click(within(dialog).getByRole('checkbox', { name: 'Loại phòng' }))
    expect(await within(dialog).findByText('Hiện tại: Phòng bốn giường')).toBeInTheDocument()
  })

  it('loaiThayDoi_anLoaiKhongApDung_hienKhiDoiLoaiLuuTru', async () => {
    // D yêu cầu 2026-12-18: hợp đồng nội trú không hiện Lịch đến; chọn đổi sang Bán trú thì Lịch đến hiện, Loại phòng ẩn
    renderPage()
    fireEvent.click(await screen.findByRole('button', { name: 'Lập yêu cầu điều chỉnh' }))
    const dialog = screen.getByRole('dialog')
    await within(dialog).findByRole('option', { name: /HD-031/ })
    fireEvent.change(within(dialog).getByLabelText('Hợp đồng'), { target: { value: '31' } })
    expect(within(dialog).queryByRole('checkbox', { name: 'Lịch đến' })).not.toBeInTheDocument()
    expect(within(dialog).getByRole('checkbox', { name: 'Loại phòng' })).toBeInTheDocument()
    expect(within(dialog).queryByText(/Chỉ hợp đồng bán trú có lịch đến/)).not.toBeInTheDocument()

    fireEvent.click(within(dialog).getByRole('checkbox', { name: 'Loại lưu trú' }))
    fireEvent.click(within(dialog).getByRole('button', { name: 'Bán trú' }))
    expect(within(dialog).getByRole('checkbox', { name: 'Lịch đến' })).toBeChecked()
    expect(within(dialog).queryByRole('checkbox', { name: 'Loại phòng' })).not.toBeInTheDocument()

    // Bỏ Loại lưu trú thì bỏ luôn loại kèm, Lịch đến ẩn lại
    fireEvent.click(within(dialog).getByRole('checkbox', { name: 'Loại lưu trú' }))
    expect(within(dialog).queryByRole('checkbox', { name: 'Lịch đến' })).not.toBeInTheDocument()
    expect(within(dialog).getByRole('checkbox', { name: 'Loại phòng' })).not.toBeChecked()
  })

  it('lichDen_tichThu_motGioChung_guiMoiNgayMotDong', async () => {
    // D yêu cầu 2026-12-18: lịch đến chọn bằng nút thứ, một giờ đến, giờ về chung; không thêm dòng
    api.on(
      'GET',
      '/contracts',
      json(200, [
        {
          id: 31,
          residentId: 5,
          contractNumber: 'HD-031',
          status: 'ACTIVE',
          residenceType: 'DAY_CARE',
          careLevel: 'REGULAR',
          arrivalSchedule: [{ dayOfWeek: 1, arrivalTime: '07:30', departureTime: '16:30' }],
        },
      ]),
    )
    api.on('POST', '/residency-change-requests', json(201, REQUEST))
    renderPage()
    fireEvent.click(await screen.findByRole('button', { name: 'Lập yêu cầu điều chỉnh' }))
    const dialog = screen.getByRole('dialog')
    await within(dialog).findByRole('option', { name: /HD-031/ })
    fireEvent.change(within(dialog).getByLabelText('Hợp đồng'), { target: { value: '31' } })
    fireEvent.click(within(dialog).getByRole('checkbox', { name: 'Lịch đến' }))
    expect(within(dialog).queryByRole('button', { name: 'Thêm ngày đến' })).not.toBeInTheDocument()
    const days = within(dialog).getByRole('group', { name: 'Ngày đến trong tuần' })
    fireEvent.click(within(days).getByRole('button', { name: 'Thứ Hai' }))
    fireEvent.click(within(days).getByRole('button', { name: 'Thứ Tư' }))
    fireEvent.click(within(days).getByRole('button', { name: 'Thứ Sáu' }))
    fireEvent.click(within(days).getByRole('button', { name: 'Thứ Sáu' }))
    expect(within(days).getByRole('button', { name: 'Thứ Hai' })).toHaveAttribute('aria-pressed', 'true')
    expect(within(days).getByRole('button', { name: 'Thứ Sáu' })).toHaveAttribute('aria-pressed', 'false')
    // Giờ lấy sẵn theo lịch hiện tại
    expect(within(dialog).getByLabelText('Giờ đến')).toHaveValue('07:30')
    expect(within(dialog).getByLabelText('Giờ về')).toHaveValue('16:30')
    fireEvent.change(within(dialog).getByLabelText('Ngày hiệu lực mong muốn'), { target: { value: '2026-11-20' } })
    fireEvent.change(within(dialog).getByLabelText('Lý do'), { target: { value: 'Đổi ngày đến' } })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Lưu yêu cầu' }))
    await waitFor(() => expect(api.calls('POST', '/residency-change-requests')).toHaveLength(1))
    expect(JSON.parse(api.calls('POST', '/residency-change-requests')[0][1].body).newValue.arrivalSchedule).toEqual([
      { dayOfWeek: 1, arrivalTime: '07:30', departureTime: '16:30' },
      { dayOfWeek: 3, arrivalTime: '07:30', departureTime: '16:30' },
    ])
  })

  it('doiMuc_phongHienTaiKhongHopMucMoi_batBuocKemLoaiPhong_choGiuongCungLoaiOTangDungMuc', async () => {
    // Q-546: mức của phòng theo tầng (Q-480); đổi mức mà phòng hiện tại không cho phép mức mới thì phải đổi phòng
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
          roomTypeId: 1,
        },
      ]),
    )
    api.on('GET', '/bed-allocations', json(200, [{ id: 7, residentId: 5, status: 'ACTIVE', location: { roomId: 101 } }]))
    api.on(
      'GET',
      '/beds',
      json(200, {
        beds: [
          { id: 9102, code: 'G2', location: { roomId: 101, label: 'Phòng 101 – G2' } },
          { id: 9301, code: 'G1', location: { roomId: 301, label: 'Phòng 301 – G1' } },
        ],
        residentsWithoutBed: [],
      }),
    )
    api.on(
      'GET',
      '/rooms',
      json(200, [
        { id: 101, roomTypeId: 1, allowedCareLevels: ['REGULAR'] },
        { id: 301, roomTypeId: 1, allowedCareLevels: ['SPECIAL'] },
      ]),
    )
    api.on('GET', '/room-types', json(200, [{ id: 1, name: 'Phòng bốn giường' }]))
    api.on('POST', '/residency-change-requests', json(201, REQUEST))
    renderPage()
    fireEvent.click(await screen.findByRole('button', { name: 'Lập yêu cầu điều chỉnh' }))
    const dialog = screen.getByRole('dialog')
    await within(dialog).findByRole('option', { name: /HD-031/ })
    fireEvent.change(within(dialog).getByLabelText('Hợp đồng'), { target: { value: '31' } })
    fireEvent.click(await within(dialog).findByRole('checkbox', { name: 'Mức chăm sóc' }))
    fireEvent.change(within(dialog).getByLabelText('Ngày hiệu lực mong muốn'), { target: { value: '2026-11-20' } })
    fireEvent.change(within(dialog).getByLabelText('Lý do'), { target: { value: 'Đánh giá lại lên mức đặc biệt' } })
    await waitFor(() => expect(api.calls('GET', '/bed-allocations').length).toBeGreaterThan(0))
    // D yêu cầu 2026-12-18: Loại phòng tự chọn, khóa, ghi lý do bắt buộc
    const bedType = await within(dialog).findByRole('checkbox', { name: 'Loại phòng' })
    await waitFor(() => expect(bedType).toBeChecked())
    expect(bedType).toBeDisabled()
    expect(within(dialog).getByText('Bắt buộc vì phòng hiện tại không cho phép mức mới')).toBeInTheDocument()
    const roomType = await within(dialog).findByLabelText('Loại phòng mới')
    fireEvent.change(roomType, { target: { value: '1' } })
    const bed = within(dialog).getByLabelText('Giường trong loại phòng mới')
    expect(within(bed).getByRole('option', { name: 'Phòng 301 – G1' })).toBeInTheDocument()
    expect(within(bed).queryByRole('option', { name: 'Phòng 101 – G2' })).not.toBeInTheDocument()
    fireEvent.change(bed, { target: { value: '9301' } })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Lưu yêu cầu' }))
    await waitFor(() => expect(api.calls('POST', '/residency-change-requests')).toHaveLength(1))
    const body = JSON.parse(api.calls('POST', '/residency-change-requests')[0][1].body)
    expect(body.changeTypes).toEqual(expect.arrayContaining(['CARE_LEVEL', 'BED']))
    expect(body.newValue).toMatchObject({ careLevel: 'SPECIAL', newBedId: 9301 })
  })

  it('R22_loaiPhong_chiHienLoaiPhongKhac_vaGiuongCuaLoaiDo', async () => {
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
          roomTypeId: 1,
        },
      ]),
    )
    api.on(
      'GET',
      '/beds',
      json(200, {
        beds: [
          { id: 9101, code: 'G1', location: { roomId: 101, label: 'Phòng 101 – G1' } },
          { id: 9201, code: 'G1', location: { roomId: 201, label: 'Phòng 201 – G1' } },
        ],
        residentsWithoutBed: [],
      }),
    )
    api.on(
      'GET',
      '/rooms',
      json(200, [
        { id: 101, roomTypeId: 1 },
        { id: 201, roomTypeId: 2 },
      ]),
    )
    api.on(
      'GET',
      '/room-types',
      json(200, [
        { id: 1, name: 'Phòng bốn giường' },
        { id: 2, name: 'Phòng đôi' },
      ]),
    )
    api.on('POST', '/residency-change-requests', json(201, REQUEST))
    renderPage()
    fireEvent.click(await screen.findByRole('button', { name: 'Lập yêu cầu điều chỉnh' }))
    const dialog = screen.getByRole('dialog')
    await within(dialog).findByRole('option', { name: /HD-031/ })
    fireEvent.change(within(dialog).getByLabelText('Hợp đồng'), { target: { value: '31' } })
    fireEvent.click(within(dialog).getByRole('checkbox', { name: 'Loại phòng' }))

    const roomType = await within(dialog).findByLabelText('Loại phòng mới')
    await within(roomType).findByRole('option', { name: 'Phòng đôi' })
    expect(within(roomType).queryByRole('option', { name: 'Phòng bốn giường' })).not.toBeInTheDocument()
    // Kiểm thử 2026-12-18: bỏ chữ giải thích dưới ô Loại phòng mới, ô Giường
    expect(within(dialog).queryByText(/Chuyển giường trực tiếp/)).not.toBeInTheDocument()
    expect(within(dialog).queryByText(/Giữ trước giường này/)).not.toBeInTheDocument()

    fireEvent.change(roomType, { target: { value: '2' } })
    const bed = within(dialog).getByLabelText('Giường trong loại phòng mới')
    expect(within(bed).getByRole('option', { name: 'Phòng 201 – G1' })).toBeInTheDocument()
    expect(within(bed).queryByRole('option', { name: 'Phòng 101 – G1' })).not.toBeInTheDocument()
    fireEvent.change(bed, { target: { value: '9201' } })
    fireEvent.change(within(dialog).getByLabelText('Ngày hiệu lực mong muốn'), { target: { value: '2026-11-20' } })
    fireEvent.change(within(dialog).getByLabelText('Lý do'), { target: { value: 'Gia đình muốn lên phòng đôi' } })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Lưu yêu cầu' }))

    await waitFor(() => expect(api.calls('POST', '/residency-change-requests')).toHaveLength(1))
    expect(JSON.parse(api.calls('POST', '/residency-change-requests')[0][1].body)).toMatchObject({
      changeTypes: ['BED'],
      newValue: { newBedId: 9201 },
    })
  })

  it('Q548_giaDinhDeNghiLoaiPhong_hanhChinhSuaNhap_chonSanLoaiPhong_chonGiuong', async () => {
    const wish = { ...REQUEST, changeTypes: ['BED'], newValue: { preferredRoomTypeId: 2 }, previousValue: {}, costImpact: [] }
    api.on('GET', '/residency-change-requests', json(200, [wish]))
    api.on('GET', '/residency-change-requests/12', json(200, wish, { ETag: '"2"' }))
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
          roomTypeId: 1,
        },
      ]),
    )
    api.on(
      'GET',
      '/beds',
      json(200, {
        beds: [
          { id: 9101, code: 'G1', location: { roomId: 101, label: 'Phòng 101 – G1' } },
          { id: 9201, code: 'G1', location: { roomId: 201, label: 'Phòng 201 – G1' } },
        ],
        residentsWithoutBed: [],
      }),
    )
    api.on(
      'GET',
      '/rooms',
      json(200, [
        { id: 101, roomTypeId: 1 },
        { id: 201, roomTypeId: 2 },
      ]),
    )
    api.on(
      'GET',
      '/room-types',
      json(200, [
        { id: 1, name: 'Phòng bốn giường' },
        { id: 2, name: 'Phòng đôi' },
      ]),
    )
    api.on('PUT', '/residency-change-requests/12', json(200, {}))
    renderPage()
    fireEvent.click(await screen.findByRole('button', { name: 'Nguyễn Thị Lan' }))
    fireEvent.click(await screen.findByRole('button', { name: 'Sửa yêu cầu nháp' }))

    const dialog = await screen.findByRole('dialog')
    const roomType = await within(dialog).findByLabelText('Loại phòng mới')
    await waitFor(() => expect(roomType).toHaveValue('2'))
    expect(within(dialog).getByText('Gia đình mong muốn: Phòng đôi')).toBeInTheDocument()
    fireEvent.change(within(dialog).getByLabelText('Giường trong loại phòng mới'), { target: { value: '9201' } })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Lưu yêu cầu' }))

    await waitFor(() => expect(api.calls('PUT', '/residency-change-requests/12')).toHaveLength(1))
    expect(JSON.parse(api.calls('PUT', '/residency-change-requests/12')[0][1].body)).toMatchObject({
      changeTypes: ['BED'],
      newValue: { newBedId: 9201, preferredRoomTypeId: 2 },
    })
  })

  it('loaiPhong_chiHienLoaiPhongVienCauHinhPhucVuLoaiLuuTruMoi', async () => {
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
          roomTypeId: 1,
        },
      ]),
    )
    api.on(
      'GET',
      '/beds',
      json(200, {
        beds: [
          { id: 9201, code: 'G1', location: { roomId: 201, label: 'Phòng 201 – G1' } },
          { id: 9301, code: 'G1', location: { roomId: 301, label: 'Phòng 301 – G1' } },
          { id: 9302, code: 'G1', location: { roomId: 302, label: 'Phòng 302 – G1' } },
        ],
        residentsWithoutBed: [],
      }),
    )
    api.on(
      'GET',
      '/rooms',
      json(200, [
        { id: 201, roomTypeId: 2, allowedCareLevels: ['REGULAR'] },
        { id: 301, roomTypeId: 3, allowedCareLevels: ['REGULAR', 'SPECIAL'] },
        { id: 302, roomTypeId: 3, allowedCareLevels: ['SPECIAL'] },
      ]),
    )
    api.on(
      'GET',
      '/room-types',
      json(200, [
        { id: 1, name: 'Phòng bốn giường', servesLongTerm: true, servesShortTerm: true },
        { id: 2, name: 'Phòng đôi', servesLongTerm: true, servesShortTerm: false },
        { id: 3, name: 'Phòng ngắn ngày', servesLongTerm: false, servesShortTerm: true },
      ]),
    )
    renderPage()
    fireEvent.click(await screen.findByRole('button', { name: 'Lập yêu cầu điều chỉnh' }))
    const dialog = screen.getByRole('dialog')
    await within(dialog).findByRole('option', { name: /HD-031/ })
    fireEvent.change(within(dialog).getByLabelText('Hợp đồng'), { target: { value: '31' } })
    fireEvent.click(within(dialog).getByRole('checkbox', { name: 'Loại phòng' }))
    const roomType = await within(dialog).findByLabelText('Loại phòng mới')
    // Giữ dài hạn: loại không phục vụ dài hạn không hiện
    await within(roomType).findByRole('option', { name: 'Phòng đôi' })
    expect(within(roomType).queryByRole('option', { name: 'Phòng ngắn ngày' })).not.toBeInTheDocument()

    fireEvent.click(within(dialog).getByRole('checkbox', { name: 'Loại lưu trú' }))
    fireEvent.click(within(dialog).getByRole('button', { name: 'Nội trú ngắn ngày' }))
    // Sang ngắn ngày: chỉ loại viện bật phục vụ ngắn ngày
    await within(roomType).findByRole('option', { name: 'Phòng ngắn ngày' })
    expect(within(roomType).queryByRole('option', { name: 'Phòng đôi' })).not.toBeInTheDocument()
    // Giường: phòng phải cho phép mức chăm sóc của hợp đồng (Thường xuyên)
    fireEvent.change(roomType, { target: { value: '3' } })
    const bed = within(dialog).getByLabelText('Giường trong loại phòng mới')
    expect(within(bed).getByRole('option', { name: 'Phòng 301 – G1' })).toBeInTheDocument()
    expect(within(bed).queryByRole('option', { name: 'Phòng 302 – G1' })).not.toBeInTheDocument()
  })

  // Kiểm thử BF-08 2026-12-14: bán trú không có giường; chọn Bán trú thì bỏ tick Loại phòng (như tự tick Lịch đến)
  it('chonBanTru_tuBoLoaiPhong_tuChonLichDen', async () => {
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
          roomTypeId: 1,
        },
      ]),
    )
    renderPage()
    fireEvent.click(await screen.findByRole('button', { name: 'Lập yêu cầu điều chỉnh' }))
    const dialog = screen.getByRole('dialog')
    await within(dialog).findByRole('option', { name: /HD-031/ })
    fireEvent.change(within(dialog).getByLabelText('Hợp đồng'), { target: { value: '31' } })
    fireEvent.click(within(dialog).getByRole('checkbox', { name: 'Loại phòng' }))
    fireEvent.click(within(dialog).getByRole('checkbox', { name: 'Loại lưu trú' }))
    fireEvent.click(within(dialog).getByRole('button', { name: 'Bán trú' }))

    expect(within(dialog).queryByRole('checkbox', { name: 'Loại phòng' })).not.toBeInTheDocument()
    expect(within(dialog).getByRole('checkbox', { name: 'Lịch đến' })).toBeChecked()
    expect(within(dialog).getByRole('checkbox', { name: 'Lịch đến' })).toBeDisabled()
    expect(within(dialog).getByText('Bắt buộc khi đổi sang Bán trú')).toBeInTheDocument()
    // Loại DURATION hiện tên "Ngày kết thúc" (trước là "Thời hạn"; kiểm thử BF-08 2026-12-14)
    expect(within(dialog).getByRole('checkbox', { name: 'Ngày kết thúc' })).not.toBeChecked()
  })

  it('FR_040_422_ngayHieuLucSomHonNgayBatDau_hienLoi', async () => {
    api.on(
      'POST',
      '/residency-change-requests',
      problem(422, 'INVALID_VALUE', { detail: 'Ngày hiệu lực sớm hơn ngày bắt đầu hợp đồng' }),
    )
    renderPage()
    fireEvent.click(await screen.findByRole('button', { name: 'Lập yêu cầu điều chỉnh' }))
    const dialog = screen.getByRole('dialog')
    await within(dialog).findByRole('option', { name: /HD-031/ })
    fireEvent.change(within(dialog).getByLabelText('Hợp đồng'), { target: { value: '31' } })
    await waitFor(() => expect(within(dialog).getByRole('checkbox', { name: 'Mức chăm sóc' })).toBeEnabled())
    fireEvent.click(within(dialog).getByRole('checkbox', { name: 'Mức chăm sóc' }))
    // Hợp lệ ở web (từ hôm nay); backend vẫn báo 422 thì màn hiện lỗi của backend
    fireEvent.change(within(dialog).getByLabelText('Ngày hiệu lực mong muốn'), { target: { value: '2026-11-21' } })
    fireEvent.change(within(dialog).getByLabelText('Lý do'), { target: { value: 'Thử' } })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Lưu yêu cầu' }))
    expect(await within(dialog).findByText('Ngày hiệu lực sớm hơn ngày bắt đầu hợp đồng')).toBeInTheDocument()
  })

  it('FR_038_yeuCauDaGuiDuyet_khongCoNutSua', async () => {
    api.on(
      'GET',
      '/residency-change-requests/12',
      json(200, { ...REQUEST, status: 'PENDING_APPROVAL' }, { ETag: '"3"' }),
    )
    renderPage()
    await openRequest()
    expect(screen.queryByRole('button', { name: 'Sửa yêu cầu nháp' })).not.toBeInTheDocument()
  })
})

// Phương án A (2026-11-22; DESIGN.md 6.19.0): danh sách ghi họ tên, chi tiết trong khung bên phải (DetailLayout) có thanh
// tiến trình theo bước của BF-08, cảnh báo không gấp là Alert tông chú ý chứ không phải chữ đỏ.
describe('ChangeRequestsPage: giao diện danh sách và khung chi tiết', () => {
  it('A_tenMan_theoTenMucMenu_vaNutLap', async () => {
    renderPage()
    expect(await screen.findByRole('heading', { name: 'Điều chỉnh hợp đồng' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Lập yêu cầu điều chỉnh' })).toBeInTheDocument()
  })

  it('A_danhSach_hienHoTenNguoiCaoTuoiVaSoHopDong', async () => {
    renderPage()
    expect(await screen.findByRole('button', { name: 'Nguyễn Thị Lan' })).toBeInTheDocument()
    expect(await screen.findByText('HD-031, yêu cầu mã 12')).toBeInTheDocument()
  })

  it('A_danhSach_khongTraDuocTen_hienMaYeuCau', async () => {
    api.on('GET', '/residents/5', json(403, { title: 'Forbidden', status: 403 }))
    api.on('GET', '/contracts', json(403, { title: 'Forbidden', status: 403 }))
    renderPage()
    expect(await screen.findByRole('button', { name: 'Yêu cầu mã 12' })).toBeInTheDocument()
  })

  it('A_chiTiet_moTrongHopThoaiGiuaMan_coNutDong_dongThiMatHop', async () => {
    renderPage()
    await openRequest()
    const panel = screen.getByRole('dialog')
    expect(within(panel).getByRole('heading', { name: 'Nguyễn Thị Lan' })).toBeInTheDocument()

    fireEvent.click(within(panel).getByRole('button', { name: 'Close' }))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('A_chiTiet_hienTienTrinhVaBuocHienTai', async () => {
    renderPage()
    await openRequest()
    const panel = screen.getByRole('dialog')
    expect(within(panel).getByText('Bước 2 trên 5: Xác nhận người đại diện')).toBeInTheDocument()
    const bar = within(panel).getByRole('progressbar', { name: 'Tiến trình yêu cầu' })
    expect(bar).toHaveAttribute('aria-valuenow', '2')
    expect(bar).toHaveAttribute('aria-valuemax', '5')
  })

  it('A_chiTiet_chuaXacNhanNguoiDaiDien_laAlertChuY_khongPhaiChuDo', async () => {
    renderPage()
    await openRequest()
    const panel = screen.getByRole('dialog')
    const badge = within(panel).getByText('Chưa xác nhận')
    expect(badge.className).toMatch(/bg-warning/)
    expect(panel.innerHTML).not.toMatch(/text-destructive/)
  })

  it('A_chiTiet_nutChinhDuyNhatOChanKhung', async () => {
    renderPage()
    await openRequest()
    const panel = screen.getByRole('dialog')
    const footer = within(panel).getByRole('group', { name: 'Lệnh của yêu cầu' })
    expect(within(footer).getByRole('button', { name: 'Gửi người đại diện xác nhận' })).toBeInTheDocument()
    // một nút chính (nền xanh đêm), các nút còn lại là nút phụ
    expect(footer.querySelectorAll('button.bg-primary')).toHaveLength(1)
  })

})
