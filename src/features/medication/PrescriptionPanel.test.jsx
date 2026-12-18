import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { json, mockRoutes, problem } from '@/test/fetchRoutes'
import { PrescriptionPanel } from './PrescriptionPanel'

// 006 Đơn thuốc theo api-006 (prescriptions, check, suspend, resume, discontinue, change-dosage, medications) và
// api-001 (danh sách, hồ sơ): chọn người cao tuổi, thẻ đơn theo allowedCommands, kê đơn kèm kiểm tra dị ứng thật, đổi liều,
// ngừng đơn; mọi lệnh ghi gửi Idempotency-Key; lỗi 403, 409.

let api

const RESIDENT = { id: 9, profileCode: 'HS-0009', personalInfo: { fullName: 'Trần Thị Mai' } }
const PROFILE = {
  id: 9,
  personalInfo: { fullName: 'Trần Thị Mai' },
  activeHealthItems: [{ type: 'ALLERGY', status: 'ACTIVE', allergen: { id: 1, name: 'Penicillin' } }],
}
const MEDICATIONS = [
  { id: 1, name: 'Amlodipin', concentration: '5mg', dosageForm: 'Viên nén', defaultRoute: 'Uống', usageUnit: 'viên', allergenIds: [1001] },
  { id: 2, name: 'Amoxicillin', concentration: '500mg', dosageForm: 'Viên nang', defaultRoute: 'Uống', usageUnit: 'viên', allergenIds: [2001] },
]
const ACTIVE = {
  id: 7,
  residentId: 9,
  medicationId: 1,
  dosage: 1,
  route: 'Uống',
  prescriptionType: 'PERIODIC',
  frequency: { type: 'TIMED_SLOTS', timedSlots: ['08:00'] },
  startedAt: '2026-11-01T01:00:00Z',
  medicationSource: 'FACILITY',
  prescriber: { type: 'INTERNAL' },
  status: 'ACTIVE',
  allowedCommands: ['SUSPEND', 'DISCONTINUE', 'CHANGE_DOSE', 'EXTEND'],
}
const STOPPED = { ...ACTIVE, id: 6, status: 'DISCONTINUED', allowedCommands: [] }
const PRN_ACTIVE = {
  id: 21,
  residentId: 9,
  medicationId: 2,
  dosage: 1,
  route: 'Uống',
  prescriptionType: 'PRN',
  minIntervalMinutes: 240,
  maxDosesPer24h: 3,
  indication: 'Sốt trên 38.5 độ',
  startedAt: '2026-11-01T01:00:00Z',
  medicationSource: 'FACILITY',
  prescriber: { type: 'INTERNAL' },
  status: 'ACTIVE',
  allowedCommands: ['SUSPEND', 'DISCONTINUE'],
}

beforeEach(() => {
  api = mockRoutes()
  api.on('GET', '/residents', json(200, { items: [RESIDENT] }))
  api.on('GET', '/residents/9', json(200, PROFILE))
  api.on('GET', '/residents/9/prescriptions', json(200, [ACTIVE, STOPPED]))
  api.on('GET', '/residents/9/family-medications', json(200, []))
  api.on('GET', '/medications', json(200, MEDICATIONS))
})

afterEach(() => vi.unstubAllGlobals())

async function open(role = 'DOCTOR') {
  render(<PrescriptionPanel role={role} onSaved={() => {}} />)
  fireEvent.click(await screen.findByRole('button', { name: /Trần Thị Mai\s*HS-0009/ }))
  await screen.findAllByText('Amlodipin 5mg')
}

// Bảng đơn thuốc: bấm tên thuốc trên dòng để mở khung chi tiết có lệnh của đơn
async function openRow(drug = 'Amlodipin 5mg') {
  fireEvent.click((await screen.findAllByRole('button', { name: drug }))[0])
  return (await screen.findAllByRole('dialog')).at(-1)
}

const cleanupPanel = () => cleanup()
const lastDialog = async () => (await screen.findAllByRole('dialog')).at(-1)
// Mặc định xem thuốc định kỳ; thuốc khi cần phải lọc sang Khi cần
const showPrn = async () => fireEvent.change(await screen.findByLabelText('Lọc theo loại đơn'), { target: { value: 'PRN' } })

describe('PrescriptionPanel', () => {
  it('Q512_chuaChonNguoi_hienBangThuocKhiCanCaVien_bamDongMoDonCuaNguoiDo', async () => {
    api.on('GET', '/prn-orders', json(200, [{ prescriptionId: 7, residentId: 9, medicationId: 1, usesIn24h: 3, maxDosesPer24h: 3, canAdministerNow: false, medicationAvailable: true, awaitingEffectiveness: 1, indication: 'Sốt' }]))
    render(<PrescriptionPanel role="NURSING_STAFF" canRecord onSaved={() => {}} />)
    expect(await screen.findByText('Thuốc dùng khi cần đang hiệu lực (1)')).toBeTruthy()
    expect(screen.getByText('Chờ ghi hiệu quả (1)')).toBeTruthy()
    expect(screen.getByText('3/3')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Trần Thị Mai' }))
    // Mở từ bảng thuốc khi cần cả viện thì lọc sẵn sang Khi cần
    expect((await screen.findByLabelText('Lọc theo loại đơn')).value).toBe('PRN')
  })

  // Q-520: thuốc nhập kèm ảnh/PDF đơn gốc có nút xem lại đơn
  it('Q520_yLenhCoDonGoc_coNutXemDonGoc', async () => {
    api.on('GET', '/residents/9/prescriptions', json(200, [{ ...ACTIVE, prescriber: { type: 'EXTERNAL', facilityName: 'BV Bạch Mai', prescriptionFileId: 77 } }]))
    render(<PrescriptionPanel role="NURSING_STAFF" onSaved={() => {}} focus={{ resident: RESIDENT, prescriptionId: 7 }} />)
    const detail = await lastDialog()
    expect(within(detail).getByRole('button', { name: 'Xem đơn gốc' })).toBeTruthy()
  })

  it('Q520_bamXemDonGoc_moPopupGiuaMan_thuocCungDonVaAnhPhongTo', async () => {
    vi.stubGlobal('URL', Object.assign(URL, { createObjectURL: () => 'blob:don', revokeObjectURL: () => {} }))
    const rx = { type: 'EXTERNAL', facilityName: 'BV Bạch Mai', prescriberName: 'Nguyễn Văn A', prescribedAt: '2026-12-10', prescriptionFileId: 77 }
    api.on('GET', '/residents/9/prescriptions', json(200, [
      { ...ACTIVE, prescriber: rx, instructionNote: 'Sau ăn', endedAt: '2026-12-31' },
      { ...ACTIVE, id: 8, medicationId: 2, prescriber: rx },
      { ...ACTIVE, id: 9, prescriber: { ...rx, prescriptionFileId: 99 } },
    ]))
    api.on('GET', '/files/77', new Response(new Blob(['img'], { type: 'image/jpeg' }), { status: 200, headers: { 'Content-Type': 'image/jpeg' } }))
    render(<PrescriptionPanel role="NURSING_STAFF" onSaved={() => {}} focus={{ resident: RESIDENT, prescriptionId: 7 }} />)
    fireEvent.click(within(await lastDialog()).getByRole('button', { name: 'Xem đơn gốc' }))
    const popup = await screen.findByRole('dialog', { name: /^Đơn gốc/ })
    expect(within(popup).getByText('Đơn gốc · BV Bạch Mai')).toBeTruthy()
    expect(within(popup).getByText('Bác sĩ Nguyễn Văn A · Kê ngày 10/12/2026')).toBeTruthy()
    // Chỉ thuốc cùng tệp đơn gốc
    expect(within(popup).getByText('Thuốc đã nhập từ đơn này (2)')).toBeTruthy()
    expect(within(popup).getByText('Ghi chú: Sau ăn')).toBeTruthy()
    expect(within(popup).getByText('Dùng đến 31/12/2026')).toBeTruthy()
    const img = await within(popup).findByAltText('Ảnh đơn thuốc gốc')
    fireEvent.click(within(popup).getByRole('button', { name: 'Phóng to đơn' }))
    expect(img.style.width).toBe('125%')
  })

  it('Q520_bangThuoc_dongCoDonGoc_coNutDonGoc_moPopup', async () => {
    vi.stubGlobal('URL', Object.assign(URL, { createObjectURL: () => 'blob:don', revokeObjectURL: () => {} }))
    api.on('GET', '/residents/9/prescriptions', json(200, [
      { ...ACTIVE, prescriber: { type: 'EXTERNAL', facilityName: 'BV Bạch Mai', prescriptionFileId: 77 } },
      { ...ACTIVE, id: 8, medicationId: 2, prescriber: { type: 'INTERNAL' } },
    ]))
    api.on('GET', '/files/77', new Response(new Blob(['img'], { type: 'image/jpeg' }), { status: 200, headers: { 'Content-Type': 'image/jpeg' } }))
    render(<PrescriptionPanel role="NURSING_STAFF" onSaved={() => {}} focus={{ resident: RESIDENT }} />)
    fireEvent.click(await screen.findByRole('button', { name: 'Xem đơn gốc của Amlodipin 5mg' }))
    expect(screen.queryByRole('button', { name: /Xem đơn gốc của Amoxicillin/ })).toBeNull()
    const popup = await screen.findByRole('dialog', { name: /^Đơn gốc/ })
    expect(await within(popup).findByAltText('Ảnh đơn thuốc gốc')).toBeTruthy()
  })

  it('Q520_taiDonGocLoi_baoLoiTrongPopup', async () => {
    api.on('GET', '/residents/9/prescriptions', json(200, [{ ...ACTIVE, prescriber: { type: 'EXTERNAL', facilityName: 'BV Bạch Mai', prescriptionFileId: 77 } }]))
    api.on('GET', '/files/77', problem(403, 'FORBIDDEN', { detail: 'Không có quyền xem tệp' }))
    render(<PrescriptionPanel role="NURSING_STAFF" onSaved={() => {}} focus={{ resident: RESIDENT, prescriptionId: 7 }} />)
    fireEvent.click(within(await lastDialog()).getByRole('button', { name: 'Xem đơn gốc' }))
    const popup = await screen.findByRole('dialog', { name: /^Đơn gốc/ })
    expect(await within(popup).findByText(/Không có quyền xem tệp/)).toBeTruthy()
  })

  it('moTuTiepNhanThuoc_chonSanNguoiVaMoDungDon', async () => {
    render(<PrescriptionPanel role="NURSING_STAFF" onSaved={() => {}} focus={{ resident: RESIDENT, prescriptionId: 7 }} />)
    const detail = await lastDialog()
    expect(within(detail).getByText('Thuốc 7 · Amlodipin 5mg')).toBeTruthy()
  })

  it('Q512_nutLapDonKhiCan_chiHienKhiCoLoChoLapDon', async () => {
    api.on('GET', '/residents/9/family-medications', json(200, [
      { id: 92, medicationId: 1, customName: 'Amlodipin', concentration: '5mg', quantity: 10, unit: 'viên', expiryDate: '2030-01-01', hasPrescription: false, status: 'IN_USE', boundPrescriptionIds: [7], intakeChecks: { labelOk: true, expiryOk: true, packagingOk: true, nameOk: true } },
    ]))
    await open('DOCTOR')
    await waitFor(() => expect(api.calls('GET', '/residents/9/family-medications').length).toBeGreaterThan(0))
    await new Promise((r) => setTimeout(r, 50))
    expect(screen.queryByRole('button', { name: /Lập đơn dùng khi cần/ })).toBeNull()
    cleanupPanel()

    api.on('GET', '/residents/9/family-medications', json(200, [
      { id: 91, medicationId: 2, customName: 'Amoxicillin', concentration: '500mg', quantity: 10, unit: 'viên', expiryDate: '2030-01-01', hasPrescription: false, status: 'PENDING_RECONCILIATION', intakeChecks: { labelOk: true, expiryOk: true, packagingOk: true, nameOk: true } },
      { id: 92, medicationId: 1, customName: 'Amlodipin', concentration: '5mg', quantity: 10, unit: 'viên', expiryDate: '2030-01-01', hasPrescription: false, status: 'IN_USE', boundPrescriptionIds: [7], intakeChecks: { labelOk: true, expiryOk: true, packagingOk: true, nameOk: true } },
    ]))
    await open('DOCTOR')
    fireEvent.click(await screen.findByRole('button', { name: /Lập đơn dùng khi cần \(1 lô chờ\)/ }))
    const sheet = await screen.findByRole('dialog')
    expect(await within(sheet).findByRole('checkbox', { name: /Amoxicillin/ })).toBeTruthy()
    expect(within(sheet).queryByRole('checkbox', { name: /Amlodipin \(5mg\)/ })).toBeNull()
  })

  // Mặc định xem thuốc định kỳ, không có lựa chọn "Tất cả"; cột "Đã dùng 24 giờ" chỉ có khi xem thuốc khi cần
  it('locLoai_macDinhDinhKy_anCotDaDung24Gio', async () => {
    api.on('GET', '/residents/9/prescriptions', json(200, [ACTIVE, PRN_ACTIVE]))
    api.on('GET', '/prescriptions/21/prn-administrations', json(200, { prescriptionId: 21, administrations: [], canAdministerNow: true }))
    await open()
    const select = screen.getByLabelText('Lọc theo loại đơn')
    expect(select.value).toBe('PERIODIC')
    expect([...select.options].map((o) => o.value)).toEqual(['PERIODIC', 'PRN'])
    const headers = () => screen.getAllByRole('columnheader').map((h) => h.textContent)
    expect(headers()).not.toContain('Đã dùng 24 giờ')
    expect(screen.queryByText('Amoxicillin 500mg')).toBeNull()
    fireEvent.change(select, { target: { value: 'PRN' } })
    expect(headers()).toContain('Đã dùng 24 giờ')
    expect(screen.getAllByText('Amoxicillin 500mg').length).toBeGreaterThan(0)
    expect(screen.queryByText('Amlodipin 5mg')).toBeNull()
  })

  it('moThangThuocKhiCan_tuChuyenLocSangKhiCan', async () => {
    api.on('GET', '/residents/9/prescriptions', json(200, [ACTIVE, PRN_ACTIVE]))
    api.on('GET', '/prescriptions/21/prn-administrations', json(200, { prescriptionId: 21, administrations: [], canAdministerNow: true }))
    render(<PrescriptionPanel role="NURSING_STAFF" onSaved={() => {}} focus={{ resident: RESIDENT, prescriptionId: 21 }} />)
    await lastDialog()
    expect(screen.getByLabelText('Lọc theo loại đơn', { selector: 'select' }).value).toBe('PRN')
  })

  it('FR_016a_chonNguoi_hienDonVoiTrangThaiLieuTanSuat', async () => {
    await open()
    expect(screen.getAllByText('08:00').length).toBeGreaterThan(0)
    expect(screen.getAllByText('Hiệu lực').length).toBeGreaterThan(0)
    expect(screen.getAllByText('Amlodipin 5mg')).toHaveLength(2)
    // Thanh phân trang luôn hiện; một trang thì hai nút bị khóa
    expect(screen.getByText(/\/ 1 \(2 đơn\)/)).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Trước' }).disabled).toBe(true)
    expect(screen.getByRole('button', { name: 'Sau' }).disabled).toBe(true)
    fireEvent.click(screen.getByRole('button', { name: 'Đã ngừng' }))
    expect(screen.getAllByText('Amlodipin 5mg')).toHaveLength(1)
    expect(screen.queryByRole('button', { name: /Đổi liều/ })).toBeNull()
  })

  // Chi tiết mở trong popup che danh sách nên bảng giữ đủ cột (DESIGN.md 6.61.0)
  it('BangDonThuoc_moPopupChiTiet_bangGiuDuCot', async () => {
    await open()
    const headers = () => screen.getAllByRole('columnheader').map((h) => h.textContent)
    expect(headers()).toContain('Loại')
    fireEvent.click(screen.getAllByRole('button', { name: 'Amlodipin 5mg' })[0])
    await screen.findByRole('dialog')
    expect(screen.getByRole('table', { hidden: true }).textContent).toContain('Loại')
  })

  it('BangDonThuoc_10DonMoiTrang_bamSauSangTrang2', async () => {
    api.on('GET', '/residents/9/prescriptions', json(200, Array.from({ length: 12 }, (_, i) => ({ ...ACTIVE, id: 100 + i }))))
    await open()
    expect(screen.getAllByRole('button', { name: 'Amlodipin 5mg' })).toHaveLength(10)
    expect(screen.getByText(/(12 đơn)/)).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Sau' }))
    expect(screen.getAllByRole('button', { name: 'Amlodipin 5mg' })).toHaveLength(2)
  })

  it('BR_M07_05_dieuDuongKhongCoNutDoiLieuNgung_chiNhapDonBenNgoai', async () => {
    await open('NURSING_STAFF')
    expect(screen.queryByRole('button', { name: /Đổi liều/ })).toBeNull()
    expect(screen.queryByRole('button', { name: /Ngừng/ })).toBeNull()
    expect(screen.queryByRole('button', { name: /Nhập đơn/ })).toBeNull()
  })

  it('FR_011_ngungDon_guiLyDoVaIdempotencyKey', async () => {
    api.on('POST', '/prescriptions/7/discontinue', json(200, {}))
    await open()
    fireEvent.click(within(await openRow()).getByRole('button', { name: /Ngừng/ }))
    fireEvent.change(await screen.findByLabelText('Lý do'), { target: { value: 'Hết đợt điều trị' } })
    fireEvent.click(screen.getByRole('button', { name: 'Xác nhận ngừng đơn' }))
    await waitFor(() => expect(api.calls('POST', '/prescriptions/7/discontinue')).toHaveLength(1))
    const [, init] = api.calls('POST', '/prescriptions/7/discontinue')[0]
    expect(init.headers['Idempotency-Key']).toMatch(/^[0-9a-f-]{36}$/)
    expect(JSON.parse(init.body)).toEqual({ reason: 'Hết đợt điều trị' })
  })

  it('FR_011_ngungDon_409_hienLoiTrongKhung', async () => {
    api.on('POST', '/prescriptions/7/discontinue', problem(409, 'INVALID_TRANSITION', { detail: 'Đơn không ở trạng thái ngừng được' }))
    await open()
    fireEvent.click(within(await openRow()).getByRole('button', { name: /Ngừng/ }))
    fireEvent.change(await screen.findByLabelText('Lý do'), { target: { value: 'Hết đợt' } })
    fireEvent.click(screen.getByRole('button', { name: 'Xác nhận ngừng đơn' }))
    expect(await screen.findByText('Đơn không ở trạng thái ngừng được')).toBeTruthy()
  })

  it('FR_007_keDon_kiemTraDiUngTuBackend_vaGuiIssueConfirmations', async () => {
    api.on('GET', '/residents/9/family-medications', json(200, [
      { id: 91, medicationId: 2, customName: 'Amoxicillin', concentration: '500mg', quantity: 10, unit: 'viên', expiryDate: '2030-01-01', hasPrescription: false, status: 'PENDING_RECONCILIATION', intakeChecks: { labelOk: true, expiryOk: true, packagingOk: true, nameOk: true } },
    ]))
    api.on('POST', '/residents/9/prescriptions/check', json(200, { issues: [{ issueCode: 'ALG-1', issueType: 'ALLERGY_CONFLICT', activeIngredient: 'Penicillin', severity: 'SEVERE' }], reviewItems: [] }))
    api.on('POST', '/residents/9/prescriptions', json(201, { ...ACTIVE, id: 8 }))
    await open('DOCTOR')
    fireEvent.click(await screen.findByRole('button', { name: /Lập đơn dùng khi cần/ }))
    const sheet = await screen.findByRole('dialog')
    fireEvent.change(within(sheet).getByLabelText('Người đại diện hướng dẫn *'), { target: { value: 'Con gái' } })
    expect(within(sheet).queryByRole('radio', { name: /Toa bên ngoài/ })).not.toBeInTheDocument()
    expect(within(sheet).getByText('Hướng dẫn của gia đình')).toBeInTheDocument()
    fireEvent.click(await within(sheet).findByRole('checkbox', { name: /Amoxicillin/ }))
    fireEvent.change(within(sheet).getByLabelText('Dùng khi nào'), { target: { value: 'Sốt' } })
    const nextWeek = new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10)
    fireEvent.change(within(sheet).getByLabelText('Ngày kết thúc'), { target: { value: nextWeek } })
    fireEvent.click(within(sheet).getByRole('button', { name: 'Kiểm tra ngay' }))
    expect(await within(sheet).findByText('Xung đột dị ứng Penicillin, mức SEVERE')).toBeTruthy()
    fireEvent.change(within(sheet).getByLabelText(/Lý do xác nhận/), { target: { value: 'Đã cân nhắc lợi ích' } })
    fireEvent.click(within(sheet).getByRole('button', { name: 'Lưu đơn thuốc' }))

    await waitFor(() => expect(api.calls('POST', '/residents/9/prescriptions')).toHaveLength(1))
    const [, init] = api.calls('POST', '/residents/9/prescriptions')[0]
    expect(init.headers['Idempotency-Key']).toMatch(/^[0-9a-f-]{36}$/)
    expect(JSON.parse(init.body)).toMatchObject({
      medicationId: 2,
      prescriptionType: 'PRN',
      prescriber: { type: 'FAMILY', prescriberName: 'Con gái' },
      issueConfirmations: [{ issueCode: 'ALG-1', reason: 'Đã cân nhắc lợi ích' }],
    })
  })

  it('FR_007_luuKhiChuaXacNhan_409IssuesRequireConfirmation_hienVanDe', async () => {
    api.on('GET', '/residents/9/family-medications', json(200, [
      { id: 91, medicationId: 2, customName: 'Amoxicillin', concentration: '500mg', quantity: 10, unit: 'viên', expiryDate: '2030-01-01', hasPrescription: false, status: 'PENDING_RECONCILIATION', intakeChecks: { labelOk: true, expiryOk: true, packagingOk: true, nameOk: true } },
    ]))
    api.on('POST', '/residents/9/prescriptions', problem(409, 'ISSUES_REQUIRE_CONFIRMATION', { issues: [{ issueCode: 'DUP-3', issueType: 'DUPLICATE_ACTIVE_INGREDIENT', activeIngredient: 'Amlodipin', duplicatePrescriptionId: 3 }] }))
    await open('DOCTOR')
    fireEvent.click(await screen.findByRole('button', { name: /Lập đơn dùng khi cần/ }))
    const sheet = await screen.findByRole('dialog')
    fireEvent.change(within(sheet).getByLabelText('Người đại diện hướng dẫn *'), { target: { value: 'Con gái' } })
    fireEvent.change(within(sheet).getByLabelText('Tên thuốc mới'), { target: { value: 'Norvasc' } })
    fireEvent.change(within(sheet).getByLabelText('Hàm lượng thuốc mới'), { target: { value: '5 mg' } })
    fireEvent.change(within(sheet).getByLabelText('Hoạt chất thuốc mới'), { target: { value: 'Amlodipin' } })
    fireEvent.click(within(sheet).getByRole('button', { name: '+ Thêm vào đơn' }))
    fireEvent.change(within(sheet).getByLabelText('Dùng khi nào'), { target: { value: 'Sốt' } })
    const nextWeek = new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10)
    fireEvent.change(within(sheet).getByLabelText('Ngày kết thúc'), { target: { value: nextWeek } })
    fireEvent.click(within(sheet).getByRole('button', { name: 'Lưu đơn thuốc' }))
    expect(await within(sheet).findByText('Trùng hoạt chất Amlodipin với đơn #3')).toBeTruthy()
  })

  it('Q461_dieuDuongKhongKeDonPrn_bacSiKeDonPrnTuTuThuocGiaDinh', async () => {
    api.on('GET', '/residents/9/family-medications', json(200, [
      { id: 91, medicationId: 2, customName: 'Amoxicillin', concentration: '500mg', quantity: 10, unit: 'viên', expiryDate: '2030-01-01', hasPrescription: false, status: 'PENDING_RECONCILIATION', intakeChecks: { labelOk: true, expiryOk: true, packagingOk: true, nameOk: true } },
    ]))
    api.on('POST', '/residents/9/prescriptions', json(201, { ...ACTIVE, id: 8 }))
    const { unmount } = render(<PrescriptionPanel role="NURSING_STAFF" canRecord onSaved={() => {}} />)
    fireEvent.click(await screen.findByRole('button', { name: /Trần Thị Mai\s*HS-0009/ }))
    await screen.findAllByText('Amlodipin 5mg')
    // Q-512: Điều dưỡng cũng lập đơn dùng khi cần theo hướng dẫn gia đình
    expect(await screen.findByRole('button', { name: /Lập đơn dùng khi cần/ })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Thêm thuốc dùng khi cần/ })).toBeNull()
    unmount()

    await open('DOCTOR')
    fireEvent.click(await screen.findByRole('button', { name: /Lập đơn dùng khi cần/ }))
    const sheet = await screen.findByRole('dialog')
    fireEvent.change(within(sheet).getByLabelText('Người đại diện hướng dẫn *'), { target: { value: 'Con gái' } })
    expect(within(sheet).getByText('Hướng dẫn của gia đình')).toBeInTheDocument()
    expect(within(sheet).queryByLabelText('Cơ sở khám *')).not.toBeInTheDocument()
    expect(within(sheet).queryByRole('radio', { name: 'Định kỳ' })).not.toBeInTheDocument()
    fireEvent.click(await within(sheet).findByRole('checkbox', { name: /Amoxicillin/ }))
    const nextWeek = new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10)
    fireEvent.change(within(sheet).getByLabelText('Ngày kết thúc'), { target: { value: nextWeek } })
    fireEvent.click(within(sheet).getByRole('button', { name: 'Lưu đơn thuốc' }))
    expect(await within(sheet).findByText(/Nhập triệu chứng \/ chỉ định dùng thuốc khi cần/i)).toBeTruthy()
    fireEvent.change(within(sheet).getByLabelText('Dùng khi nào'), { target: { value: 'Sốt' } })
    fireEvent.click(within(sheet).getByRole('button', { name: 'Lưu đơn thuốc' }))
    await waitFor(() => expect(api.calls('POST', '/residents/9/prescriptions')).toHaveLength(1))
    const body = JSON.parse(api.calls('POST', '/residents/9/prescriptions')[0][1].body)
    expect(body).toMatchObject({ prescriptionType: 'PRN', medicationSource: 'FAMILY_SENT', indication: 'Sốt', prescriber: { type: 'FAMILY' } })
  })

  it('FR_016_doiLieu_guiDonThayTheVaLyDo', async () => {
    api.on('POST', '/prescriptions/7/change-dosage', json(201, { ...ACTIVE, id: 9 }))
    await open()
    fireEvent.click(within(await openRow()).getByRole('button', { name: /Đổi liều/ }))
    const sheet = await lastDialog()
    fireEvent.change(within(sheet).getByLabelText('Liều mới'), { target: { value: '2' } })
    fireEvent.change(within(sheet).getByLabelText(/Lý do đổi liều/), { target: { value: 'Huyết áp chưa đạt' } })
    fireEvent.click(within(sheet).getByRole('button', { name: 'Xác nhận đổi liều' }))
    await waitFor(() => expect(api.calls('POST', '/prescriptions/7/change-dosage')).toHaveLength(1))
    const [, init] = api.calls('POST', '/prescriptions/7/change-dosage')[0]
    expect(init.headers['Idempotency-Key']).toMatch(/^[0-9a-f-]{36}$/)
    const body = JSON.parse(init.body)
    expect(body).toMatchObject({ reason: 'Huyết áp chưa đạt', newPrescription: { medicationId: 1, dosage: 2, prescriber: { type: 'INTERNAL' } } })
    expect(body.effectiveFrom).toMatch(/\+07:00$/)
  })

  it('FR_017_giaHan_guiNgayKetThucMoiVaLyDo', async () => {
    api.on('POST', '/prescriptions/7/extend', json(200, {}))
    await open()
    fireEvent.click(within(await openRow()).getByRole('button', { name: /Gia hạn/ }))
    fireEvent.change(await screen.findByLabelText('Ngày kết thúc mới'), { target: { value: '2026-12-31' } })
    fireEvent.change(screen.getByLabelText('Lý do'), { target: { value: 'Còn cần điều trị' } })
    fireEvent.click(screen.getByRole('button', { name: 'Xác nhận gia hạn đơn' }))
    await waitFor(() => expect(api.calls('POST', '/prescriptions/7/extend')).toHaveLength(1))
    const [, init] = api.calls('POST', '/prescriptions/7/extend')[0]
    expect(init.headers['Idempotency-Key']).toMatch(/^[0-9a-f-]{36}$/)
    expect(JSON.parse(init.body)).toEqual({ reason: 'Còn cần điều trị', newEndedAt: '2026-12-31' })
  })

  it('FR_017_giaHan_boNgayKetThuc_guiNull', async () => {
    api.on('POST', '/prescriptions/7/extend', json(200, {}))
    await open()
    fireEvent.click(within(await openRow()).getByRole('button', { name: /Gia hạn/ }))
    fireEvent.click(await screen.findByLabelText('Bỏ ngày kết thúc'))
    fireEvent.change(screen.getByLabelText('Lý do'), { target: { value: 'Dùng lâu dài' } })
    fireEvent.click(screen.getByRole('button', { name: 'Xác nhận gia hạn đơn' }))
    await waitFor(() => expect(api.calls('POST', '/prescriptions/7/extend')).toHaveLength(1))
    expect(JSON.parse(api.calls('POST', '/prescriptions/7/extend')[0][1].body)).toEqual({ reason: 'Dùng lâu dài', newEndedAt: null })
  })

  it('FR_016a_403_hienLoiKhiKhongCoQuyenDocDon', async () => {
    api.on('GET', '/residents/9/prescriptions', problem(403, 'FORBIDDEN'))
    render(<PrescriptionPanel role="DOCTOR" onSaved={() => {}} />)
    fireEvent.click(await screen.findByRole('button', { name: /Trần Thị Mai\s*HS-0009/ }))
    expect(await screen.findByText('Không có quyền thực hiện')).toBeTruthy()
  })

  // Q-520: trở về từ bệnh viện thì thuốc tạm dừng chờ nhập giấy ra viện ở tab Nhận đơn thuốc mới (không còn phiếu đối chiếu)
  it('Q520_yLenhTamDungChoNhapDonMoi_hienDauVaHuongDan', async () => {
    api.on('GET', '/residents/9/prescriptions', json(200, [{ ...ACTIVE, status: 'SUSPENDED', suspensionReason: 'RECONCILIATION_PENDING' }, STOPPED]))
    render(<PrescriptionPanel role="NURSING_STAFF" onSaved={() => {}} />)
    fireEvent.click(await screen.findByRole('button', { name: /Trần Thị Mai\s*HS-0009/ }))
    expect(await screen.findByText('Chờ nhập đơn mới')).toBeTruthy()
    expect(screen.getByText(/nhập giấy ra viện ở tab Nhận đơn thuốc mới/)).toBeTruthy()
    expect(screen.getByRole('button', { name: 'In danh sách thuốc mang đi khám' })).toBeTruthy()
  })

  it('FR_034_khongCoDonChoDoiChieu_khongCoNutMoDoiChieu', async () => {
    render(<PrescriptionPanel role="NURSING_STAFF" onSaved={() => {}} onReconcile={vi.fn()} />)
    fireEvent.click(await screen.findByRole('button', { name: /Trần Thị Mai\s*HS-0009/ }))
    await screen.findAllByText('Amlodipin 5mg')
    expect(screen.queryByRole('button', { name: /Mở đối chiếu thuốc/ })).toBeNull()
  })

  it('M07_01_bacSi_hienToaNhieuThuocGopChungMotThe', async () => {
    api.on(
      'GET',
      '/residents/9/prescriptions',
      json(200, [
        { ...ACTIVE, id: 13, medicationId: 1, prescriptionGroupId: '0cef6102-1111-2222-3333-444455556666' },
        { ...ACTIVE, id: 14, medicationId: 2, prescriptionGroupId: '0cef6102-1111-2222-3333-444455556666' },
      ]),
    )
    render(<PrescriptionPanel role="DOCTOR" onSaved={() => {}} />)
    fireEvent.click(await screen.findByRole('button', { name: /Trần Thị Mai\s*HS-0009/ }))
    // Q-520: cột số của chính bảng ghi số thuốc, không "#"
    expect(await screen.findByText('Thuốc 13')).toBeTruthy()
    expect(within(await openRow('Amoxicillin 500mg')).getAllByRole('button', { name: 'Ngừng' })).toHaveLength(1)
  })

  it('BR_M07_04_theDonPrn_dieuDuongGhiLanDungVaHienChanSomNhat', async () => {
    api.on('GET', '/residents/9/prescriptions', json(200, [PRN_ACTIVE]))
    api.on(
      'GET',
      '/prescriptions/21/prn-administrations',
      json(200, { prescriptionId: 21, administrations: [], canAdministerNow: true }),
    )
    api.on('POST', '/prescriptions/21/prn-administrations', json(201, {}))
    const onSaved = vi.fn()

    render(<PrescriptionPanel role="NURSING_STAFF" canRecord now="10:00" onSaved={onSaved} />)
    fireEvent.click(await screen.findByRole('button', { name: /Trần Thị Mai\s*HS-0009/ }))
    await showPrn()

    // Nút Ghi lần dùng ngay trên dòng bảng, không phải mở chi tiết
    expect(await screen.findByText('0/3')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Ghi lần dùng' }))
    const sheet = await screen.findByRole('dialog')
    fireEvent.change(within(sheet).getByLabelText('Lý do dùng'), { target: { value: 'Sốt 38,6' } })
    fireEvent.click(within(sheet).getByRole('button', { name: 'Lưu lần dùng' }))

    await waitFor(() => expect(api.calls('POST', '/prescriptions/21/prn-administrations')).toHaveLength(1))
    const [, init] = api.calls('POST', '/prescriptions/21/prn-administrations')[0]
    expect(init.headers['Idempotency-Key']).toMatch(/^[0-9a-f-]{36}$/)
    expect(JSON.parse(init.body)).toMatchObject({ dosage: 1, reason: 'Sốt 38,6' })
    expect(onSaved).toHaveBeenCalled()
  })

  it('BR_M07_04_theDonPrn_ghiHieuQuaTrongToaNhom_vaBacSiKhongThayNutGhi', async () => {
    const recentUseAt = new Date(Date.now() - 30 * 60 * 1000).toISOString()
    const groupedPrn = {
      ...PRN_ACTIVE,
      id: 22,
      prescriptionGroupId: '11111111-2222-3333-4444-555555556666',
    }
    const groupedPeriodic = {
      ...ACTIVE,
      id: 23,
      prescriptionGroupId: '11111111-2222-3333-4444-555555556666',
    }
    api.on('GET', '/residents/9/prescriptions', json(200, [groupedPrn, groupedPeriodic]))
    api.on(
      'GET',
      '/prescriptions/22/prn-administrations',
      json(200, {
        prescriptionId: 22,
        administrations: [{ id: 55, administeredAt: recentUseAt, effectiveness: null }],
        canAdministerNow: false,
        earliestNextAllowedTime: '2026-11-08T05:00:00Z',
      }),
    )
    api.on('POST', '/prescriptions/22/prn-administrations/55/effectiveness', json(201, {}))

    const { unmount } = render(<PrescriptionPanel role="DOCTOR" canRecord={false} now="10:00" onSaved={() => {}} />)
    fireEvent.click(await screen.findByRole('button', { name: /Trần Thị Mai\s*HS-0009/ }))
    await showPrn()
    expect(await screen.findByText(/Chưa đủ giờ, sớm nhất/)).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Ghi lần dùng' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Ghi hiệu quả' })).toBeNull()
    unmount()

    render(<PrescriptionPanel role="NURSING_STAFF" canRecord now="10:00" onSaved={() => {}} />)
    fireEvent.click(await screen.findByRole('button', { name: /Trần Thị Mai\s*HS-0009/ }))
    await showPrn()
    fireEvent.click(within(await openRow('Amoxicillin 500mg')).getByRole('button', { name: 'Ghi hiệu quả' }))
    const sheet = await lastDialog()
    fireEvent.change(within(sheet).getByLabelText('Hiệu quả'), { target: { value: 'Hạ sốt sau 30 phút' } })
    fireEvent.click(within(sheet).getByRole('button', { name: 'Lưu hiệu quả' }))

    await waitFor(() =>
      expect(api.calls('POST', '/prescriptions/22/prn-administrations/55/effectiveness')).toHaveLength(1),
    )
    expect(JSON.parse(api.calls('POST', '/prescriptions/22/prn-administrations/55/effectiveness')[0][1].body)).toEqual({
      effectiveness: 'Hạ sốt sau 30 phút',
    })
  })

  it('FR_004_hienTenHoatChatTrenTheDonVaTrongKhungKeDon', async () => {
    api.on(
      'GET',
      '/catalogs/allergens',
      json(200, [
        { id: 1001, name: 'Amlodipine besilat', group: 'ACTIVE_INGREDIENT', status: 'ACTIVE' },
        { id: 2001, name: 'Amoxicillin trihydrat', group: 'ACTIVE_INGREDIENT', status: 'ACTIVE' },
      ]),
    )
    api.on('GET', '/residents/9/family-medications', json(200, [
      { id: 91, medicationId: 2, customName: 'Amoxicillin', concentration: '500mg', quantity: 10, unit: 'viên', expiryDate: '2030-01-01', hasPrescription: false, status: 'PENDING_RECONCILIATION', intakeChecks: { labelOk: true, expiryOk: true, packagingOk: true, nameOk: true } },
    ]))
    await open('DOCTOR')
    const detail = await openRow()
    expect((await within(detail).findAllByText(/Hoạt chất: Amlodipine besilat/)).length).toBeGreaterThan(0)
    fireEvent.keyDown(detail, { key: 'Escape' })
    await waitFor(() => expect(screen.queryAllByRole('dialog')).toHaveLength(0))
    fireEvent.click(await screen.findByRole('button', { name: /Lập đơn dùng khi cần/ }))
    const sheet = await screen.findByRole('dialog')
    fireEvent.change(within(sheet).getByLabelText('Người đại diện hướng dẫn *'), { target: { value: 'Con gái' } })
    fireEvent.click(within(sheet).getByRole('button', { name: /Gợi ý nhanh/ }))
    fireEvent.click(within(sheet).getByRole('checkbox', { name: /Amlodipin/ }))
    expect(within(sheet).getByText(/Thuốc #1: Amlodipin/)).toBeTruthy()
  })

  it('BF_07_boCanhBaoThieuLoThuoc_donVaThuocDiCungNhau', async () => {
    const onOpenFamily = vi.fn()
    api.on('GET', '/residents/9/prescriptions', json(200, [{ ...ACTIVE, noMedicationAvailable: true }]))
    render(<PrescriptionPanel role="NURSING_STAFF" canRecord now="10:00" onSaved={() => {}} onOpenFamily={onOpenFamily} />)
    fireEvent.click(await screen.findByRole('button', { name: /Trần Thị Mai\s*HS-0009/ }))
    await screen.findByText('Amlodipin 5mg')
    expect(screen.queryByText(/Chưa có lô thuốc gia đình gửi/)).toBeNull()
    expect(screen.queryByRole('button', { name: 'Mở Tiếp nhận thuốc' })).toBeNull()
  })
})
