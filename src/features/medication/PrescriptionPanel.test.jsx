import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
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
  api.on('GET', '/medications', json(200, MEDICATIONS))
})

afterEach(() => vi.unstubAllGlobals())

async function open(role = 'DOCTOR') {
  render(<PrescriptionPanel role={role} onSaved={() => {}} />)
  fireEvent.click(await screen.findByRole('button', { name: 'Trần Thị Mai, HS-0009' }))
  await screen.findAllByText('Amlodipin 5mg')
}

describe('PrescriptionPanel', () => {
  it('FR_016a_chonNguoi_hienDonVoiTrangThaiLieuTanSuat', async () => {
    await open()
    expect(screen.getAllByText('08:00').length).toBeGreaterThan(0)
    expect(screen.getAllByText('Hiệu lực').length).toBeGreaterThan(0)
    expect(screen.getAllByText('Amlodipin 5mg')).toHaveLength(2)
    fireEvent.click(screen.getByRole('button', { name: 'Đã ngừng' }))
    expect(screen.getAllByText('Amlodipin 5mg')).toHaveLength(1)
    expect(screen.queryByRole('button', { name: /Đổi liều/ })).toBeNull()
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
    fireEvent.click(screen.getByRole('button', { name: /Ngừng/ }))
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
    fireEvent.click(screen.getByRole('button', { name: /Ngừng/ }))
    fireEvent.change(await screen.findByLabelText('Lý do'), { target: { value: 'Hết đợt' } })
    fireEvent.click(screen.getByRole('button', { name: 'Xác nhận ngừng đơn' }))
    expect(await screen.findByText('Đơn không ở trạng thái ngừng được')).toBeTruthy()
  })

  it('FR_007_keDon_kiemTraDiUngTuBackend_vaGuiIssueConfirmations', async () => {
    api.on('POST', '/residents/9/prescriptions/check', json(200, { issues: [{ issueCode: 'ALG-1', issueType: 'ALLERGY_CONFLICT', activeIngredient: 'Penicillin', severity: 'SEVERE' }], reviewItems: [] }))
    api.on('POST', '/residents/9/prescriptions', json(201, { ...ACTIVE, id: 8 }))
    await open('NURSING_STAFF')
    fireEvent.click(screen.getByRole('button', { name: /Thêm thuốc dùng khi cần/ }))
    const sheet = await screen.findByRole('dialog')
    fireEvent.click(within(sheet).getByRole('radio', { name: /Toa bên ngoài/ }))
    fireEvent.change(within(sheet).getByLabelText('Cơ sở khám *'), { target: { value: 'BV Bạch Mai' } })
    fireEvent.change(within(sheet).getByLabelText('Người kê đơn *'), { target: { value: 'BS. Hưng' } })
    expect(within(sheet).getByText(/Penicillin/)).toBeTruthy()
    fireEvent.click(within(sheet).getByRole('checkbox', { name: /Amlodipin/ }))
    fireEvent.click(within(sheet).getByRole('checkbox', { name: /Amoxicillin/ }))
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
      prescriptionType: 'PERIODIC',
      prescriber: { type: 'EXTERNAL', facilityName: 'BV Bạch Mai', prescriberName: 'BS. Hưng' },
      issueConfirmations: [{ issueCode: 'ALG-1', reason: 'Đã cân nhắc lợi ích' }],
    })
  })

  it('FR_007_luuKhiChuaXacNhan_409IssuesRequireConfirmation_hienVanDe', async () => {
    api.on('POST', '/residents/9/prescriptions', problem(409, 'ISSUES_REQUIRE_CONFIRMATION', { issues: [{ issueCode: 'DUP-3', issueType: 'DUPLICATE_ACTIVE_INGREDIENT', activeIngredient: 'Amlodipin', duplicatePrescriptionId: 3 }] }))
    await open('NURSING_STAFF')
    fireEvent.click(screen.getByRole('button', { name: /Thêm thuốc dùng khi cần/ }))
    const sheet = await screen.findByRole('dialog')
    fireEvent.click(within(sheet).getByRole('radio', { name: /Toa bên ngoài/ }))
    fireEvent.change(within(sheet).getByLabelText('Cơ sở khám *'), { target: { value: 'BV Bạch Mai' } })
    fireEvent.change(within(sheet).getByLabelText('Người kê đơn *'), { target: { value: 'BS. Hưng' } })
    const nextWeek = new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10)
    fireEvent.change(within(sheet).getByLabelText('Ngày kết thúc'), { target: { value: nextWeek } })
    fireEvent.click(within(sheet).getByRole('button', { name: 'Lưu đơn thuốc' }))
    expect(await within(sheet).findByText('Trùng hoạt chất Amlodipin với đơn #3')).toBeTruthy()
  })

  it('Q461_dieuDuongNhapDonDungKhiCan_theoHuongDanGiaDinh_khongCoCoSoKe', async () => {
    api.on('POST', '/residents/9/prescriptions', json(201, { ...ACTIVE, id: 8 }))
    await open('NURSING_STAFF')
    fireEvent.click(screen.getByRole('button', { name: /Thêm thuốc dùng khi cần/ }))
    const sheet = await screen.findByRole('dialog')
    expect(within(sheet).getByRole('radio', { name: /Hướng dẫn của gia đình/ })).toBeChecked()
    expect(within(sheet).queryByLabelText('Cơ sở khám *')).not.toBeInTheDocument()
    expect(within(sheet).queryByRole('radio', { name: 'Định kỳ' })).not.toBeInTheDocument()
    const nextWeek = new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10)
    fireEvent.change(within(sheet).getByLabelText('Ngày kết thúc'), { target: { value: nextWeek } })
    fireEvent.change(within(sheet).getByLabelText('Dùng khi nào'), { target: { value: 'Sốt' } })
    fireEvent.click(within(sheet).getByRole('button', { name: 'Lưu đơn thuốc' }))
    expect(await within(sheet).findByText(/Nhập tên người đại diện/i)).toBeTruthy()
    fireEvent.change(within(sheet).getByLabelText('Người đại diện hướng dẫn *'), { target: { value: 'Chị Lan' } })
    fireEvent.click(within(sheet).getByRole('button', { name: 'Lưu đơn thuốc' }))
    await waitFor(() => expect(api.calls('POST', '/residents/9/prescriptions')).toHaveLength(1))
    const body = JSON.parse(api.calls('POST', '/residents/9/prescriptions')[0][1].body)
    expect(body).toMatchObject({ prescriptionType: 'PRN', medicationSource: 'FAMILY_SENT', indication: 'Sốt', prescriber: { type: 'FAMILY', prescriberName: 'Chị Lan' } })
  })

  it('FR_016_doiLieu_guiDonThayTheVaLyDo', async () => {
    api.on('POST', '/prescriptions/7/change-dosage', json(201, { ...ACTIVE, id: 9 }))
    await open()
    fireEvent.click(screen.getByRole('button', { name: /Đổi liều/ }))
    const sheet = await screen.findByRole('dialog')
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
    fireEvent.click(screen.getByRole('button', { name: /Gia hạn/ }))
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
    fireEvent.click(screen.getByRole('button', { name: /Gia hạn/ }))
    fireEvent.click(await screen.findByLabelText('Bỏ ngày kết thúc'))
    fireEvent.change(screen.getByLabelText('Lý do'), { target: { value: 'Dùng lâu dài' } })
    fireEvent.click(screen.getByRole('button', { name: 'Xác nhận gia hạn đơn' }))
    await waitFor(() => expect(api.calls('POST', '/prescriptions/7/extend')).toHaveLength(1))
    expect(JSON.parse(api.calls('POST', '/prescriptions/7/extend')[0][1].body)).toEqual({ reason: 'Dùng lâu dài', newEndedAt: null })
  })

  it('FR_005_keDonTheoNgayTrongTuan_maNgayIso', async () => {
    api.on('POST', '/residents/9/prescriptions', json(201, { ...ACTIVE, id: 8 }))
    await open('NURSING_STAFF')
    fireEvent.click(screen.getByRole('button', { name: /Thêm thuốc dùng khi cần/ }))
    const sheet = await screen.findByRole('dialog')
    fireEvent.click(within(sheet).getByRole('radio', { name: /Toa bên ngoài/ }))
    fireEvent.change(within(sheet).getByLabelText('Cơ sở khám *'), { target: { value: 'BV Bạch Mai' } })
    fireEvent.change(within(sheet).getByLabelText('Người kê đơn *'), { target: { value: 'BS. Hưng' } })
    const nextWeek = new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10)
    fireEvent.change(within(sheet).getByLabelText('Ngày kết thúc'), { target: { value: nextWeek } })
    fireEvent.click(within(sheet).getByRole('radio', { name: 'Định kỳ' }))
    fireEvent.change(within(sheet).getByLabelText('Kiểu tần suất'), { target: { value: 'DAYS_OF_WEEK' } })
    fireEvent.click(within(sheet).getByLabelText('Thứ 4'))
    fireEvent.click(within(sheet).getByLabelText('Thứ 2'))
    fireEvent.click(within(sheet).getByRole('button', { name: 'Lưu đơn thuốc' }))
    await waitFor(() => expect(api.calls('POST', '/residents/9/prescriptions')).toHaveLength(1))
    expect(JSON.parse(api.calls('POST', '/residents/9/prescriptions')[0][1].body).frequency).toEqual({ type: 'DAYS_OF_WEEK', daysOfWeek: [1, 3], timedSlots: ['08:00'] })
  })

  it('FR_016a_403_hienLoiKhiKhongCoQuyenDocDon', async () => {
    api.on('GET', '/residents/9/prescriptions', problem(403, 'FORBIDDEN'))
    render(<PrescriptionPanel role="DOCTOR" onSaved={() => {}} />)
    fireEvent.click(await screen.findByRole('button', { name: 'Trần Thị Mai, HS-0009' }))
    expect(await screen.findByText('Không có quyền thực hiện')).toBeTruthy()
  })

  it('FR_034_donChoDoiChieu_hienDauVaNutMoDoiChieuDungNguoi', async () => {
    api.on('GET', '/residents/9/prescriptions', json(200, [{ ...ACTIVE, status: 'SUSPENDED', suspensionReason: 'RECONCILIATION_PENDING' }, STOPPED]))
    const onReconcile = vi.fn()
    render(<PrescriptionPanel role="NURSING_STAFF" onSaved={() => {}} onReconcile={onReconcile} />)
    fireEvent.click(await screen.findByRole('button', { name: 'Trần Thị Mai, HS-0009' }))
    expect(await screen.findByText('Chờ đối chiếu thuốc')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Mở đối chiếu thuốc của Trần Thị Mai' }))
    expect(onReconcile).toHaveBeenCalledWith(expect.objectContaining({ id: 9 }))
  })

  it('FR_034_khongCoDonChoDoiChieu_khongCoNutMoDoiChieu', async () => {
    render(<PrescriptionPanel role="NURSING_STAFF" onSaved={() => {}} onReconcile={vi.fn()} />)
    fireEvent.click(await screen.findByRole('button', { name: 'Trần Thị Mai, HS-0009' }))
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
    fireEvent.click(await screen.findByRole('button', { name: 'Trần Thị Mai, HS-0009' }))
    expect(await screen.findByText(/Toa thuốc #0cef6102/)).toBeTruthy()
    expect(screen.getAllByRole('button', { name: 'Ngừng' })).toHaveLength(2)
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
    fireEvent.click(await screen.findByRole('button', { name: 'Trần Thị Mai, HS-0009' }))

    expect(await screen.findByText('Đã dùng 0/3 lần trong 24 giờ')).toBeTruthy()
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
    fireEvent.click(await screen.findByRole('button', { name: 'Trần Thị Mai, HS-0009' }))
    expect(await screen.findByText(/sớm nhất được dùng lúc/)).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Ghi lần dùng' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Ghi hiệu quả' })).toBeNull()
    unmount()

    render(<PrescriptionPanel role="NURSING_STAFF" canRecord now="10:00" onSaved={() => {}} />)
    fireEvent.click(await screen.findByRole('button', { name: 'Trần Thị Mai, HS-0009' }))
    fireEvent.click(await screen.findByRole('button', { name: 'Ghi hiệu quả' }))
    const sheet = await screen.findByRole('dialog')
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
    await open('NURSING_STAFF')
    expect((await screen.findAllByText(/Hoạt chất: Amlodipine besilat/)).length).toBeGreaterThan(0)
    fireEvent.click(screen.getByRole('button', { name: /Thêm thuốc dùng khi cần/ }))
    const sheet = await screen.findByRole('dialog')
    expect(within(sheet).getAllByText(/Hoạt chất: Amlodipine besilat/).length).toBeGreaterThan(0)
  })
})
