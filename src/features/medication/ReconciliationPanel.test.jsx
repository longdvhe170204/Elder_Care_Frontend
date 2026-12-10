import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { PermissionsProvider } from '@/common/permissions/permissions'
import { json, mockRoutes, problem } from '@/test/fetchRoutes'
import { ReconciliationPanel } from './ReconciliationPanel'

// 006 phiếu đối chiếu thuốc (User Story 4; FR-034 → FR-039) theo api-006 reconciliation, prescriptions, medications và
// api-001 (hồ sơ, hồ sơ sức khỏe ban đầu): lập phiếu, sửa dòng kèm If-Match, gửi xác nhận, trả lại, xác nhận (quy tắc hai
// người do backend kiểm); không có đề nghị đính chính (Q-514); nút lệnh theo allowedCommands; không có gợi ý hay nút chép sẵn (Q-307).

let api

const MEDICATIONS = [{ id: 1, name: 'Amlodipin', concentration: '5mg', defaultRoute: 'Uống', usageUnit: 'viên' }]
const PRESCRIPTION = {
  id: 7,
  residentId: 9,
  medicationId: 1,
  dosage: 1,
  route: 'Uống',
  prescriptionType: 'PERIODIC',
  frequency: { type: 'TIMED_SLOTS', timedSlots: ['08:00'] },
  status: 'SUSPENDED',
  suspensionReason: 'RECONCILIATION_PENDING',
  prescriber: { type: 'INTERNAL' },
  allowedCommands: [],
}
const OPEN = {
  id: 4,
  residentId: 9,
  reason: 'ADMISSION',
  status: 'OPEN',
  createdBy: '21',
  items: [],
  allowedCommands: ['CAP_NHAT_DONG', 'GUI_XAC_NHAN'],
}
const PENDING = {
  ...OPEN,
  status: 'PENDING_CONFIRMATION',
  submittedBy: '21',
  items: [{ id: 11, source: 'CURRENT_PRESCRIPTION', prescriptionId: 7, decision: 'CONTINUE' }],
  allowedCommands: ['TRA_LAI', 'XAC_NHAN'],
}
const CONFIRMED = { ...PENDING, status: 'CONFIRMED', confirmedBy: '30', allowedCommands: [] }

function setup(ticket, permissions = ['CREATE', 'UPDATE', 'CONFIRM']) {
  api.on(
    'GET',
    '/me/permissions',
    json(
      200,
      permissions.map((operation) => ({ function: 'MEDICATION_RECONCILIATION', operation })),
    ),
  )
  api.on('GET', '/residents/9/medication-reconciliations', json(200, ticket ? [ticket] : []))
  if (ticket) api.on('GET', `/medication-reconciliations/${ticket.id}`, json(200, ticket, { ETag: '"3"' }))
}

function renderPanel(isDoctor = false) {
  render(
    <PermissionsProvider>
      <ReconciliationPanel residentId={9} residentName="Trần Thị Mai" defaultReason="ADMISSION" isDoctor={isDoctor} />
    </PermissionsProvider>,
  )
}

beforeEach(() => {
  api = mockRoutes()
  api.on('GET', '/residents/9', json(200, { id: 9, personalInfo: { fullName: 'Trần Thị Mai' }, activeHealthItems: [] }))
  api.on('GET', '/residents/9/prescriptions', json(200, [PRESCRIPTION]))
  api.on('POST', '/residents/9/prescriptions/check', json(200, { issues: [], reviewItems: [] }))
  api.on('GET', '/medications', json(200, MEDICATIONS))
  api.on('GET', '/residents/9/initial-health-record', json(200, { currentMedications: 'Amlodipine 5mg sáng' }))
})

afterEach(() => vi.unstubAllGlobals())

describe('ReconciliationPanel', () => {
  // Q-518: chỉ còn hai loại: Mới tiếp nhận (Bác sĩ lập) và Đối chiếu toa mới (bắt buộc căn cứ toa)
  it('Q518_bacSiLapPhieu_haiLoai_doiChieuToaMoiThieuCanCu_baoTaiO_tiepNhanThiGuiLenh', async () => {
    setup(null)
    api.on('GET', '/residents/9/prescriptions', json(200, []))
    api.on('POST', '/residents/9/medication-reconciliations', json(201, {}, { ETag: '"0"' }))
    renderPanel(true)
    fireEvent.click(await screen.findByRole('button', { name: 'Bác sĩ trực tiếp lập phiếu đối chiếu' }))
    const options = within(screen.getByLabelText('Loại đối chiếu')).getAllByRole('option').map((o) => o.textContent)
    expect(options).toEqual(['Mới tiếp nhận', 'Đối chiếu toa mới'])
    fireEvent.change(screen.getByLabelText('Loại đối chiếu'), { target: { value: 'NEW_PRESCRIPTION' } })
    fireEvent.click(screen.getByRole('button', { name: 'Lập phiếu' }))
    expect(await screen.findByText('Nhập cơ sở kê đơn')).toBeTruthy()
    expect(api.calls('POST', '/residents/9/medication-reconciliations')).toHaveLength(0)

    fireEvent.change(screen.getByLabelText('Loại đối chiếu'), { target: { value: 'ADMISSION' } })
    fireEvent.click(screen.getByRole('button', { name: 'Lập phiếu' }))
    await waitFor(() => expect(api.calls('POST', '/residents/9/medication-reconciliations')).toHaveLength(1))
    const [, init] = api.calls('POST', '/residents/9/medication-reconciliations')[0]
    expect(JSON.parse(init.body)).toEqual({ reason: 'ADMISSION', comparisonSource: 'Đơn thuốc ra viện' })
    expect(init.headers['Idempotency-Key']).toMatch(/^[0-9a-f-]{36}$/)
  })

  it('M07_06_dieuDuong_tuDongLayDonHienTai_khongCoTruongQuyetDinh_khongLuuNhap_guiThangBacSi', async () => {
    setup(null, ['CREATE', 'UPDATE'])
    api.on('POST', '/residents/9/medication-reconciliations', json(201, {}, { ETag: '"0"' }))
    api.on('GET', '/medication-reconciliations/4', json(200, OPEN, { ETag: '"3"' }))
    api.on('PUT', '/medication-reconciliations/4/items', json(200, {}, { ETag: '"4"' }))
    api.on('POST', '/medication-reconciliations/4/submit', json(200, {}))
    renderPanel(false)
    fireEvent.click(await screen.findByRole('button', { name: 'Lập phiếu đối chiếu' }))
    // Q-518: Điều dưỡng không lập phiếu "Mới tiếp nhận"
    expect(screen.queryByRole('option', { name: 'Mới tiếp nhận' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Lưu nháp' })).toBeNull()
    expect(screen.queryByLabelText(/Quyết định của bác sĩ/)).toBeNull()
    fireEvent.change(screen.getByLabelText('Cơ sở kê đơn *'), { target: { value: 'BV Bạch Mai' } })
    fireEvent.change(screen.getByLabelText('Bác sĩ kê đơn *'), { target: { value: 'BS Trần Minh' } })
    fireEvent.change(screen.getByLabelText('Ngày kê đơn *'), { target: { value: '2026-10-20' } })
    fireEvent.change(screen.getByLabelText('Kết quả đối chiếu dòng 1'), { target: { value: 'DOSE_CHANGED' } })
    fireEvent.change(screen.getByLabelText('Hàm lượng đối chiếu dòng 1'), { target: { value: '10 mg' } })
    expect(screen.getByText('Bảng tổng hợp kết quả đối chiếu')).toBeTruthy()
    api.on('GET', '/residents/9/medication-reconciliations', json(200, [OPEN]))
    fireEvent.click(screen.getByRole('button', { name: 'Gửi bác sĩ đối chiếu' }))
    await waitFor(() => expect(api.calls('POST', '/medication-reconciliations/4/submit')).toHaveLength(1))
    expect(JSON.parse(api.calls('PUT', '/medication-reconciliations/4/items')[0][1].body)[0]).toMatchObject({
      source: 'CURRENT_PRESCRIPTION',
      prescriptionId: 7,
      nurseFinding: 'DOSE_CHANGED',
      comparisonSummary: '[Đơn ra viện] 10 mg',
    })
  })

  it('Q511_dieuDuongThemThuocMoi_ghiLoThuocLuon_khongCoOLieuCuoiBV', async () => {
    setup(null, ['CREATE', 'UPDATE'])
    api.on('POST', '/residents/9/medication-reconciliations', json(201, {}, { ETag: '"0"' }))
    api.on('GET', '/medication-reconciliations/4', json(200, OPEN, { ETag: '"3"' }))
    api.on('PUT', '/medication-reconciliations/4/items', json(200, {}, { ETag: '"4"' }))
    api.on('POST', '/medication-reconciliations/4/submit', json(200, {}))
    renderPanel(false)
    fireEvent.click(await screen.findByRole('button', { name: 'Lập phiếu đối chiếu' }))
    fireEvent.change(screen.getByLabelText('Cơ sở kê đơn *'), { target: { value: 'BV Bạch Mai' } })
    fireEvent.change(screen.getByLabelText('Bác sĩ kê đơn *'), { target: { value: 'BS Trần Minh' } })
    fireEvent.change(screen.getByLabelText('Ngày kê đơn *'), { target: { value: '2026-10-20' } })
    expect(screen.queryByLabelText(/Số lượng nhận dòng/)).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: '+ Thêm thuốc từ đơn mới' }))
    fireEvent.change(screen.getByLabelText('Tên thuốc đối chiếu dòng 1'), { target: { value: 'Bacalona' } })
    fireEvent.change(screen.getByLabelText('Số lượng nhận dòng 1'), { target: { value: '30' } })
    fireEvent.change(screen.getByLabelText('Đơn vị nhận dòng 1'), { target: { value: 'viên' } })
    fireEvent.click(screen.getByLabelText('Hạn dùng đạt dòng 1'))
    expect(screen.queryByText(/Liều cuối/)).toBeNull()
    api.on('GET', '/residents/9/medication-reconciliations', json(200, [OPEN]))
    fireEvent.click(screen.getByRole('button', { name: 'Gửi bác sĩ đối chiếu' }))
    await waitFor(() => expect(api.calls('POST', '/medication-reconciliations/4/submit')).toHaveLength(1))
    const body = JSON.parse(api.calls('PUT', '/medication-reconciliations/4/items')[0][1].body)
    expect(body[1]).not.toHaveProperty('receivedQuantity')
    expect(body[0]).toMatchObject({
      medicationDescription: 'Bacalona',
      nurseFinding: 'NEW_MEDICATION',
      receivedQuantity: 30,
      receivedUnit: 'viên',
      intakeChecks: { labelOk: true, expiryOk: false, packagingOk: true, nameOk: true },
    })
    expect(body[0]).not.toHaveProperty('decision')
  })

  it('M07_07_bacSi_suaQuyetDinh_ngungThieuLyDoBaoTaiO_doiLieuThieuDonMoiBiChan', async () => {
    setup(OPEN)
    renderPanel(true)
    const line = await screen.findByRole('group', { name: /Thuốc 1/ })
    fireEvent.change(within(line).getByLabelText('Quyết định của bác sĩ *'), { target: { value: 'DISCONTINUE' } })
    fireEvent.click(screen.getByRole('button', { name: 'Lưu nháp' }))
    expect(await within(line).findByText('Nhập lý do ngừng')).toBeTruthy()

    fireEvent.change(within(line).getByLabelText('Quyết định của bác sĩ *'), { target: { value: 'CHANGE_DOSE' } })
    fireEvent.click(screen.getByRole('button', { name: 'Lưu nháp' }))
    expect(await within(line).findByText('Lập đơn mới cho dòng này')).toBeTruthy()
    expect(within(line).getByRole('button', { name: 'Lập đơn mới cho dòng 1' })).toBeTruthy()
  })

  it('BF_01_buoc12_dongDaLuuCoDonMoi_hienTenThuocTuDanhMuc', async () => {
    setup({
      ...OPEN,
      items: [
        {
          id: 12,
          source: 'ADMISSION_CURRENT_MEDICATION',
          medicationDescription: 'Amlodipin 5mg sáng',
          decision: 'CONTINUE',
          newPrescription: { medicationId: 1, dosage: 1, route: 'Uống' },
        },
      ],
    })
    renderPanel(true)
    expect(await screen.findByText('Đơn mới: Amlodipin, liều 1, Uống')).toBeTruthy()
  })

  it('BF_01_buoc12_nguoiLapGuiTraTenTuDanhSachNhanVien_khongTraDuocThiGiuMa', async () => {
    setup(PENDING)
    api.on('GET', '/staff', json(200, [{ id: 3, accountId: 21, fullName: 'Phạm Đức Bình', position: 'Bác sĩ' }]))
    renderPanel()
    expect(await screen.findByText('Lập bởi Phạm Đức Bình, gửi bởi Phạm Đức Bình')).toBeTruthy()
  })

  it('BF_01_buoc12_khongTraDuocTenNguoiLap_giuMaTaiKhoan', async () => {
    setup(PENDING)
    api.on('GET', '/staff', json(200, []))
    renderPanel()
    expect(await screen.findByText('Lập bởi tài khoản mã 21, gửi bởi tài khoản mã 21')).toBeTruthy()
  })

  // Bác sĩ không tra được Điều dưỡng ngoài phạm vi qua /staff: dùng tên phiếu trả về
  it('BF_07_tenNguoiLapGuiTuPhieu_khongPhuThuocDanhSachNhanVien', async () => {
    setup({ ...PENDING, createdByName: 'Ngô Thị Hà', submittedByName: 'Ngô Thị Hà' })
    api.on('GET', '/staff', json(200, []))
    renderPanel()
    expect(await screen.findByText('Lập bởi Ngô Thị Hà, gửi bởi Ngô Thị Hà')).toBeTruthy()
  })

  it('FR_035_luu412_baoDuLieuDaDoi_taiLaiPhieu', async () => {
    setup(OPEN)
    api.on('PUT', '/medication-reconciliations/4/items', problem(412, 'PRECONDITION_FAILED'))
    renderPanel(true)
    const line = await screen.findByRole('group', { name: /Thuốc 1/ })
    fireEvent.change(within(line).getByLabelText('Quyết định của bác sĩ *'), { target: { value: 'CONTINUE' } })
    fireEvent.click(screen.getByRole('button', { name: 'Lưu nháp' }))
    expect(await screen.findByText('Dữ liệu đã thay đổi')).toBeTruthy()
    await waitFor(() => expect(api.calls('GET', '/medication-reconciliations/4').length).toBeGreaterThan(1))
  })

  it('FR_034_guiXacNhanThieuDong_409HienTrongKhung', async () => {
    setup({ ...OPEN, items: [{ id: 11, source: 'CURRENT_PRESCRIPTION', prescriptionId: 7, nurseFinding: 'NO_CHANGE' }] })
    api.on(
      'POST',
      '/medication-reconciliations/4/submit',
      problem(409, 'MISSING_ITEMS', { detail: 'Thiếu dòng đối chiếu cho đơn thuốc ID=7' }),
    )
    renderPanel(false)
    fireEvent.click(await screen.findByRole('button', { name: 'Gửi bác sĩ đối chiếu' }))
    expect(await screen.findByText('Thiếu dòng đối chiếu cho đơn thuốc ID=7')).toBeTruthy()
    const [, init] = api.calls('POST', '/medication-reconciliations/4/submit')[0]
    expect(init.headers['Idempotency-Key']).toMatch(/^[0-9a-f-]{36}$/)
  })

  it('BF07_buoc8_dieuDuongKhongCoNutXacNhan_bacSiCoNut', async () => {
    setup(PENDING)
    renderPanel(false)
    await screen.findByRole('button', { name: 'Trả lại phiếu' })
    expect(screen.queryByRole('button', { name: 'Xác nhận đối chiếu' })).toBeNull()
  })

  it('BF07_buoc8_bacSiTuXacNhanPhieuMinhLap_khongCoQuyTacHaiNguoi', async () => {
    setup(PENDING)
    renderPanel(true)
    expect(await screen.findByRole('button', { name: 'Xác nhận và áp dụng' })).toBeTruthy()
    expect(screen.queryByText(/phải khác người gửi/)).toBeNull()
    expect(screen.getByText(/không cần gửi ai duyệt/)).toBeTruthy()
  })

  it('Q_447_khongCoLenhHuy_khongCoNutHuy', async () => {
    setup(OPEN)
    renderPanel()
    await screen.findByRole('button', { name: '+ Thêm thuốc từ đơn mới' })
    expect(screen.queryByRole('button', { name: 'Hủy phiếu' })).toBeNull()
  })

  it('FR_038_choXacNhan_traLaiBatBuocLyDo_bacSiXacNhan', async () => {
    setup(PENDING)
    api.on(
      'POST',
      '/medication-reconciliations/4/confirm',
      problem(409, 'INVALID_STATE', { detail: 'Phiếu không ở trạng thái Chờ xác nhận' }),
    )
    api.on('POST', '/medication-reconciliations/4/return', json(200, {}))
    renderPanel(true)
    expect(await screen.findByText(/mỗi thuốc đang dùng khi tiếp nhận đã có một dòng/)).toBeTruthy()
    fireEvent.click(await screen.findByRole('button', { name: 'Xác nhận và áp dụng' }))
    expect(await screen.findByText('Phiếu không ở trạng thái Chờ xác nhận')).toBeTruthy()

    fireEvent.click(screen.getByRole('button', { name: 'Trả lại phiếu' }))
    fireEvent.click(screen.getByRole('button', { name: 'Xác nhận trả lại' }))
    expect(await screen.findByText('Nhập lý do trả lại')).toBeTruthy()
    expect(api.calls('POST', '/medication-reconciliations/4/return')).toHaveLength(0)
    fireEvent.change(screen.getByLabelText('Lý do trả lại'), { target: { value: 'Thiếu dòng Insulin' } })
    fireEvent.click(screen.getByRole('button', { name: 'Xác nhận trả lại' }))
    await waitFor(() => expect(api.calls('POST', '/medication-reconciliations/4/return')).toHaveLength(1))
    expect(JSON.parse(api.calls('POST', '/medication-reconciliations/4/return')[0][1].body)).toEqual({
      reason: 'Thiếu dòng Insulin',
    })
  })

  it('BF07_nguonDongDungTheoLoai_donHienTaiVaToaGiaDinhGui_khongGhiDonRaVien', async () => {
    setup({
      ...PENDING,
      reason: 'NEW_PRESCRIPTION',
      items: [
        { id: 11, source: 'CURRENT_PRESCRIPTION', prescriptionId: 7, nurseFinding: 'NO_CHANGE', comparisonSummary: 'Giữ nguyên theo đơn hiện tại' },
        { id: 12, source: 'DISCHARGE_PRESCRIPTION', batchId: 41, medicationDescription: 'Metformin 500 mg', nurseFinding: 'NEW_MEDICATION', comparisonSummary: '[Theo toa kèm lô #41] 500 mg · 1 viên · Uống · 08:00, 20:00' },
      ],
    })
    renderPanel(true)
    expect((await screen.findAllByText(/Toa gia đình gửi/)).length).toBeGreaterThan(0)
    expect(screen.getAllByText(/Đơn hiện tại/).length).toBeGreaterThan(0)
    expect(screen.queryByText(/Đơn ra viện/)).toBeNull()
    expect(screen.getAllByText('5mg').length).toBeGreaterThan(0)
  })

  it('Q514_daXacNhan_chiXem_khongCoDeNghiDinhChinh', async () => {
    setup(CONFIRMED)
    renderPanel()
    expect((await screen.findAllByText('Đã xác nhận')).length).toBeGreaterThan(0)
    expect(screen.queryByRole('button', { name: 'Thêm dòng' })).toBeNull()
    expect(screen.queryByRole('button', { name: /đính chính/i })).toBeNull()
  })

  it('DESIGN_7_4_khongCoLenhDuocPhep_khongCoNutLenh', async () => {
    setup({ ...PENDING, allowedCommands: [] })
    renderPanel()
    expect(await screen.findByText('Tiếp tục')).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Xác nhận phiếu' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Trả lại phiếu' })).toBeNull()
  })

  it('T077_lenhThanhCong_taiLaiChiTietPhieu', async () => {
    setup({ ...OPEN, items: [{ id: 11, source: 'CURRENT_PRESCRIPTION', prescriptionId: 7, nurseFinding: 'NO_CHANGE' }] })
    api.on('POST', '/medication-reconciliations/4/submit', json(200, {}))
    renderPanel(false)
    fireEvent.click(await screen.findByRole('button', { name: 'Gửi bác sĩ đối chiếu' }))
    await waitFor(() => expect(api.calls('GET', '/medication-reconciliations/4').length).toBeGreaterThan(1))
  })

  it('FR_034_huyPhieuDoiChieu_batBuocLyDo_vaGuiIdempotencyKey', async () => {
    setup({ ...OPEN, allowedCommands: ['CAP_NHAT_DONG', 'GUI_XAC_NHAN', 'HUY'] })
    api.on('POST', '/medication-reconciliations/4/cancel', json(200, {}))
    renderPanel(false)
    fireEvent.click(await screen.findByRole('button', { name: 'Hủy phiếu' }))
    fireEvent.click(screen.getByRole('button', { name: 'Xác nhận hủy phiếu' }))
    expect(await screen.findByText('Nhập lý do hủy phiếu')).toBeTruthy()
    expect(api.calls('POST', '/medication-reconciliations/4/cancel')).toHaveLength(0)

    fireEvent.change(screen.getByLabelText('Lý do hủy phiếu'), { target: { value: 'Lập nhầm người cao tuổi' } })
    fireEvent.click(screen.getByRole('button', { name: 'Xác nhận hủy phiếu' }))
    await waitFor(() => expect(api.calls('POST', '/medication-reconciliations/4/cancel')).toHaveLength(1))
    const [, init] = api.calls('POST', '/medication-reconciliations/4/cancel')[0]
    expect(JSON.parse(init.body)).toEqual({ reason: 'Lập nhầm người cao tuổi' })
    expect(init.headers['Idempotency-Key']).toMatch(/^[0-9a-f-]{36}$/)
  })
  it('BF_07_buoc8_bacSiXacNhanAppDungLuon_luuNhapRoiXacNhan_khongGuiDuyetKhongQuyTacHaiNguoi', async () => {
    setup(OPEN)
    api.on('PUT', '/medication-reconciliations/4/items', json(200, {}, { ETag: '"4"' }))
    api.on('POST', '/medication-reconciliations/4/draft', json(200, {}))
    api.on('POST', '/medication-reconciliations/4/confirm', json(200, {}))
    renderPanel(true)
    const line = await screen.findByRole('group', { name: /Thuốc 1/ })
    expect(screen.queryByRole('button', { name: 'Chuyển sang bước xác nhận' })).toBeNull()
    fireEvent.change(within(line).getByLabelText('Quyết định của bác sĩ *'), { target: { value: 'CONTINUE' } })
    fireEvent.click(screen.getByRole('button', { name: 'Xác nhận và áp dụng' }))
    await waitFor(() => expect(api.calls('POST', '/medication-reconciliations/4/confirm')).toHaveLength(1))
    expect(api.calls('PUT', '/medication-reconciliations/4/items')).toHaveLength(1)
    expect(api.calls('POST', '/medication-reconciliations/4/draft')).toHaveLength(1)
    expect(api.calls('POST', '/medication-reconciliations/4/submit')).toHaveLength(0)
  })

  it('BF_07_buoc8_bacSiXacNhan_thieuQuyetDinh_khongGoiLenhVaBaoNgayTrenDong', async () => {
    setup(OPEN)
    renderPanel(true)
    const line = await screen.findByRole('group', { name: /Thuốc 1/ })
    fireEvent.click(screen.getByRole('button', { name: 'Xác nhận và áp dụng' }))
    await waitFor(() => expect(within(line).getByLabelText('Quyết định của bác sĩ *')).toHaveAttribute('aria-invalid', 'true'))
    expect(api.calls('POST', '/medication-reconciliations/4/confirm')).toHaveLength(0)
    expect(api.calls('PUT', '/medication-reconciliations/4/items')).toHaveLength(0)
  })

  it('BF_07_buoc8_bacSiXacNhanLoi_baoCanhNutChoNhinThay', async () => {
    const scrollIntoView = vi.fn()
    Element.prototype.scrollIntoView = scrollIntoView
    setup(OPEN)
    api.on('PUT', '/medication-reconciliations/4/items', json(200, {}, { ETag: '"4"' }))
    api.on('POST', '/medication-reconciliations/4/draft', json(200, {}))
    api.on(
      'POST',
      '/medication-reconciliations/4/confirm',
      problem(409, 'MISSING_ITEMS', { detail: 'Chưa có quyết định điều trị của bác sĩ cho tất cả thuốc' }),
    )
    renderPanel(true)
    const line = await screen.findByRole('group', { name: /Thuốc 1/ })
    fireEvent.change(within(line).getByLabelText('Quyết định của bác sĩ *'), { target: { value: 'CONTINUE' } })
    fireEvent.click(screen.getByRole('button', { name: 'Xác nhận và áp dụng' }))
    expect(await screen.findByText('Chưa có quyết định điều trị của bác sĩ cho tất cả thuốc')).toBeTruthy()
    await waitFor(() => expect(scrollIntoView).toHaveBeenCalled())
  })

  it('BF_07_lapPhieuRaVien_thieuThongTinDon_toDoTaiO', async () => {
    setup([])
    renderPanel(false)
    fireEvent.click(await screen.findByRole('button', { name: 'Lập phiếu đối chiếu' }))
    fireEvent.click(await screen.findByRole('button', { name: 'Gửi bác sĩ đối chiếu' }))

    expect(screen.getByLabelText(/Cơ sở kê đơn/)).toHaveAttribute('aria-invalid', 'true')
    expect(screen.getByLabelText(/Bác sĩ kê đơn/)).toHaveAttribute('aria-invalid', 'true')
    expect(screen.getByLabelText(/Ngày kê đơn/)).toHaveAttribute('aria-invalid', 'true')
    expect(screen.getByText('Nhập cơ sở kê đơn')).toBeTruthy()
    expect(screen.getByText('Nhập bác sĩ kê đơn')).toBeTruthy()
    expect(screen.getByText('Chọn ngày kê đơn')).toBeTruthy()
    expect(api.calls('POST', '/residents/9/medication-reconciliations')).toHaveLength(0)
  })

  it('BF_07_phieuDaXacNhan_hienTheoMauPhieuDoiChieuChuanYTe', async () => {
    const CONFIRMED = {
      id: 9,
      reason: 'PROFESSIONAL_REQUEST',
      reasonDetail: 'Người nhà trở về viện',
      facilityName: 'Bệnh viện Bạch Mai',
      prescriberName: 'BS. Hùng',
      comparisonSource: 'Đơn thuốc ra viện',
      status: 'CONFIRMED',
      createdBy: 22,
      submittedBy: 22,
      confirmedBy: 21,
      confirmedAt: '2026-12-05T10:00:00Z',
      items: [
        { id: 1, source: 'CURRENT_PRESCRIPTION', medicationDescription: 'Amlodipin 5 mg', decision: 'CONTINUE', reason: 'Tiếp tục theo đơn ra viện' },
      ],
      corrections: [],
      allowedCommands: [],
    }
    setup(CONFIRMED)
    renderPanel(false)
    expect(await screen.findByText('PHIẾU ĐỐI CHIẾU THUỐC')).toBeTruthy()
    const table = screen.getByRole('table', { name: 'Các dòng của phiếu' })
    expect(within(table).getByText('Thuốc & Nguồn')).toBeTruthy()
    expect(within(table).getByText('Quyết định của Bác sĩ')).toBeTruthy()
    expect(within(table).getByText('Amlodipin 5 mg')).toBeTruthy()
    expect(screen.getByText('Người lập phiếu')).toBeTruthy()
    expect(screen.getByText('Bác sĩ xác nhận')).toBeTruthy()
  })

  it('BF_07_bacSiXacNhanDoiChieu_backendTuDongApDungDonVaLoThuoc', async () => {
    const ticketConfirmedWithBatch = {
      ...CONFIRMED,
      items: [
        {
          id: 11,
          source: 'DISCHARGE_PRESCRIPTION',
          medicationDescription: 'Vitamin C 500 mg',
          decision: 'ADD_NEW',
          createdPrescriptionId: 99,
          createdBatchId: 705,
        },
      ],
    }
    setup(PENDING)
    api.on('POST', '/medication-reconciliations/4/confirm', json(200, ticketConfirmedWithBatch))

    const onChanged = vi.fn()
    render(
      <PermissionsProvider>
        <ReconciliationPanel residentId={9} residentName="Trần Thị Mai" defaultReason="ADMISSION" isDoctor onChanged={onChanged} />
      </PermissionsProvider>,
    )
    fireEvent.click(await screen.findByRole('button', { name: 'Xác nhận và áp dụng' }))
    await waitFor(() => expect(api.calls('POST', '/medication-reconciliations/4/confirm')).toHaveLength(1))
    expect(api.calls('POST', '/family-medications/701/confirm-use')).toHaveLength(0)
    expect(onChanged).toHaveBeenCalledWith('Đã xác nhận phiếu đối chiếu thuốc; đơn thuốc và lô thuốc đang dùng đã được áp dụng ngay.')
  })

  it('BF_07_huong2_bacSiThemDongKemSoLuongHanDung_guiDungThanPutItems', async () => {
    setup(OPEN, ['CREATE', 'UPDATE', 'CONFIRM'])
    api.on('PUT', '/medication-reconciliations/4/items', json(200, OPEN, { ETag: '"4"' }))
    renderPanel(true)
    await screen.findByText(/Phiếu đối chiếu #4/)
    const line1 = await screen.findByRole('group', { name: /Thuốc 1/ })
    fireEvent.change(within(line1).getByLabelText('Quyết định của bác sĩ *'), { target: { value: 'CONTINUE' } })

    fireEvent.click(screen.getByRole('button', { name: '+ Thêm thuốc từ đơn mới' }))
    const line2 = await screen.findByRole('group', { name: /Thuốc 2/ })
    expect(within(line2).getByText(/Lô thuốc gia đình mang đến kèm đơn/)).toBeTruthy()
    fireEvent.change(within(line2).getByLabelText('Số lượng nhận dòng 2'), { target: { value: '30' } })
    fireEvent.change(within(line2).getByLabelText('Đơn vị nhận dòng 2'), { target: { value: 'viên' } })
    fireEvent.change(within(line2).getByLabelText('Hạn dùng lô dòng 2'), { target: { value: '2030-06-01' } })

    fireEvent.click(within(line2).getByRole('button', { name: 'Lập đơn mới cho dòng 2' }))
    const sheet = await screen.findByRole('dialog')
    fireEvent.change(within(sheet).getByLabelText('Tên thuốc *'), { target: { value: 'Vitamin C' } })
    fireEvent.change(within(sheet).getByLabelText('Cơ sở khám *'), { target: { value: 'BV Lão khoa' } })
    fireEvent.change(within(sheet).getByLabelText('Người kê đơn *'), { target: { value: 'BS. Tuấn' } })
    fireEvent.click(within(sheet).getByRole('button', { name: 'Ghi đơn vào dòng' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())

    fireEvent.click(screen.getByRole('button', { name: 'Lưu nháp' }))
    await waitFor(() => expect(api.calls('PUT', '/medication-reconciliations/4/items')).toHaveLength(1))
    const body = JSON.parse(api.calls('PUT', '/medication-reconciliations/4/items')[0][1].body)
    expect(body[1]).toMatchObject({
      decision: 'ADD_NEW',
      receivedQuantity: 30,
      receivedUnit: 'viên',
      expiryDate: '2030-06-01',
      newPrescription: { customMedicationName: 'Vitamin C' },
    })
  })

  it('BR_M07_06_inlineIssueConfirmationUpdatesLineReasonsAndReconfirms', async () => {
    const ticketWithAddNew = {
      ...PENDING,
      status: 'OPEN',
      allowedCommands: ['CAP_NHAT_DONG', 'XAC_NHAN'],
      items: [
        {
          id: 11,
          itemOrder: 1,
          source: 'DISCHARGE_PRESCRIPTION',
          medicationDescription: 'Amlodipin 5mg',
          decision: 'ADD_NEW',
          receivedQuantity: 10,
          receivedUnit: 'viên',
          expiryDate: '2030-06-01',
          newPrescription: {
            customMedicationName: 'Amlodipin',
            medicationId: 1,
            dosage: 1,
            unit: 'viên',
            route: 'Uống',
            prescriptionType: 'PERIODIC',
            frequency: { type: 'TIMED_SLOTS', timedSlots: ['08:00'] },
            startedAt: '2026-12-06T03:00:00Z',
            medicationSource: 'FAMILY_SENT',
          },
        },
      ],
    }
    setup(ticketWithAddNew)
    api.on('POST', '/medication-reconciliations/4/draft', json(200, {}))
    let confirmCalls = 0
    api.on('POST', '/medication-reconciliations/4/confirm', () => {
      confirmCalls += 1
      if (confirmCalls === 1) {
        return problem(409, 'ISSUES_REQUIRE_CONFIRMATION', {
          detail: 'Còn vấn đề trùng hoạt chất hoặc xung đột dị ứng chưa có lý do xác nhận',
          issues: [
            {
              issueCode: 'BR-M07-06',
              issueType: 'DUPLICATE_ACTIVE_INGREDIENT',
              activeIngredient: 'Amlodipin',
              duplicatePrescriptionId: 7,
              lineNumber: 1,
            },
          ],
        })
      }
      return json(200, CONFIRMED)
    })
    api.on('PUT', '/medication-reconciliations/4/items', json(200, ticketWithAddNew, { ETag: '"4"' }))

    renderPanel(true)
    await screen.findByText(/Phiếu đối chiếu #4/)
    fireEvent.click(screen.getByRole('button', { name: 'Xác nhận và áp dụng' }))

    await screen.findByText(/Trùng hoạt chất Amlodipin với đơn #7/)
    fireEvent.click(screen.getByRole('button', { name: 'Bác sĩ đã đánh giá tổng liều an toàn' }))
    fireEvent.click(screen.getByRole('button', { name: 'Xác nhận lý do & Áp dụng lại' }))

    await waitFor(() => expect(api.calls('PUT', '/medication-reconciliations/4/items')).toHaveLength(1))
    await waitFor(() => expect(confirmCalls).toBe(2))
    const putBody = JSON.parse(api.calls('PUT', '/medication-reconciliations/4/items')[0][1].body)
    expect(putBody[0].newPrescription.issueConfirmations).toEqual([
      {
        issueCode: 'BR-M07-06',
        reason: 'Bác sĩ đã đánh giá tổng liều an toàn',
      },
    ])
  })

  it('prefillsTimeSlotsDosageAndRouteFromReconciliationLine', async () => {
    const ticketWithDetails = {
      ...OPEN,
      facilityName: 'BV Bạch Mai',
      prescriberName: 'BS. Tuấn',
      prescribedAt: '2026-12-07',
      items: [
        {
          id: 12,
          itemOrder: 1,
          source: 'DISCHARGE_PRESCRIPTION',
          compareName: 'BACALONA',
          compareConcentration: '5 mg',
          compareDosage: '2 gói',
          compareRoute: 'Pha uống',
          compareSchedule: '07:00, 22:15',
          decision: 'ADD_NEW',
        },
      ],
    }
    setup(ticketWithDetails)
    renderPanel(true)
    const line1 = await screen.findByRole('group', { name: /Thuốc 1/ })
    fireEvent.click(within(line1).getByRole('button', { name: 'Lập đơn mới cho dòng 1' }))
    const sheet = await screen.findByRole('dialog')
    expect(within(sheet).getByLabelText('Các mốc giờ (cách nhau bằng dấu phẩy)').value).toBe('07:00, 22:15')
    expect(within(sheet).getByLabelText(/Liều mỗi lần/).value).toBe('2')
    expect(within(sheet).getByLabelText('Đường dùng').value).toBe('Pha uống')
  })
})
