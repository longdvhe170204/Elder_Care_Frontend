import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { json, mockRoutes, problem } from '@/test/fetchRoutes'
import { MedicationPage } from './MedicationPage'
import { PermissionsProvider } from '@/common/permissions/permissions'

// 006 Phát thuốc theo api-006 (rounds, administer), api-001 (hồ sơ), api-003 (vị trí), api-008 (ca): dải "Cần làm
// ngay" cho liều Trễ (DESIGN.md 6.7), thẻ không viền đỏ, xác nhận liều gửi Idempotency-Key và đúng thân lệnh.

let api

const DOSE = {
  doseKey: '7-202611080900',
  residentId: 9,
  prescriptionId: 7,
  medicationName: 'Metformin 500mg',
  dosage: 1,
  dosageUnit: 'viên',
  route: 'Uống',
  scheduledTime: '2026-11-08T02:00:00Z',
  windowFrom: '2026-11-08T01:30:00Z',
  windowTo: '2026-11-08T02:30:00Z',
  status: 'LATE',
  currentStatus: 'LATE',
  materialized: true,
  floorShared: false,
  requiresOnline: false,
  medicationSource: 'FACILITY',
  usableBatches: [],
  // Q-463: liều đã được chính tài khoản đang đăng nhập Nhận thuốc
  receivedBy: 42,
  receivedByName: 'Trần Thu Hà',
  receivedAt: '2026-11-08T01:52:00Z',
}

beforeEach(() => {
  api = mockRoutes()
  api.on('GET', '/medication-doses/rounds', json(200, [DOSE]))
  api.on('GET', '/residents/9', json(200, { id: 9, personalInfo: { fullName: 'Trần Thị Mai' }, activeHealthItems: [] }))
  api.on('GET', '/residents/9/location', json(200, { location: { room: 'P201', label: 'Khu A – Tầng 2 – P201 – G1' } }))
  api.on('GET', '/me/shifts', json(200, []))
  api.on('GET', '/me', json(200, { accountId: 42, staffId: 9005 }))
  // Bác sĩ, Điều dưỡng xem được phiếu đối chiếu (Phụ lục 27 dòng "Đối chiếu thuốc")
  api.on('GET', '/me/permissions', json(200, [{ function: 'MEDICATION_RECONCILIATION', operation: 'VIEW' }]))
})

const renderPage = (ui) => render(<PermissionsProvider>{ui}</PermissionsProvider>)

afterEach(() => vi.unstubAllGlobals())

describe('MedicationPage', () => {
  it('Q494_caTruoc_chiLayLieuTonTheoChecklist_vaTachHaiLieuCungGioKhacNgay', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    try {
      vi.setSystemTime(new Date('2026-11-08T00:10:00Z'))
      api.on('GET', '/me/shifts', json(200, [
        { id: 2, startsAt: '2026-11-08T00:00:00Z', endsAt: '2026-11-08T11:00:00Z' },
      ]))
      const missed = { ...DOSE, doseKey: 'night', scheduledTime: '2026-11-07T15:00:00Z', currentStatus: 'MISSED' }
      const late = { ...DOSE, doseKey: 'early', scheduledTime: '2026-11-07T22:00:00Z' }
      api.on('GET', '/checklist', json(200, { medicationDoses: [missed, late].map(d => ({
        doseKey: d.doseKey, previousShift: true, plannedAt: d.scheduledTime, status: d.currentStatus,
      })) }))
      api.on('GET', '/medication-doses/rounds', json(200, [
        missed, late,
        { ...missed, doseKey: 'other', medicationName: 'Ngoài phân công' },
        { ...DOSE, doseKey: 'tonight', scheduledTime: '2026-11-08T15:00:00Z', currentStatus: 'UPCOMING' },
      ]))
      renderPage(<MedicationPage role="NURSING_STAFF" />)
      expect(await screen.findByText(/Ca trước · 07.11 · 22:00/)).toBeTruthy()
      expect(screen.getByText(/Ca trước · 08.11 · 05:00/)).toBeTruthy()
      expect(screen.getByText('⏰ 22:00')).toBeTruthy()
      expect(screen.queryByText('Ngoài phân công')).toBeNull()
      const url = new URL(api.calls('GET', '/medication-doses/rounds')[0][0], 'http://x')
      expect(new Date(url.searchParams.get('from')).toISOString()).toBe('2026-11-07T15:00:00.000Z')
    } finally {
      vi.useRealTimers()
    }
  })

  it('FR_026_vongPhatThuoc_hienTenNguoiVaThuocTuApi', async () => {
    renderPage(<MedicationPage role="NURSING_STAFF" />)
    expect(await screen.findByText('Metformin 500mg')).toBeTruthy()
    expect(screen.getAllByText('Trần Thị Mai').length).toBeGreaterThan(0)
    expect(screen.getByText('P201')).toBeTruthy()
  })

  it('Q_463_lieuChinhMinhNhan_hienBan_vaChoGhiDaDung', async () => {
    render(<MedicationPage role="NURSING_STAFF" />)
    fireEvent.click(await screen.findByRole('button', { name: 'Phát thuốc' }))
    expect(await screen.findByText('Đã nhận: Bạn · 08:52')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Đã dùng' })).toBeTruthy()
  })

  it('API_008_caHienTaiGuiToLaNgaySauFrom', async () => {
    renderPage(<MedicationPage role="NURSING_STAFF" />)
    await waitFor(() => expect(api.calls('GET', '/me/shifts').length).toBeGreaterThan(0))
    const url = new URL(api.calls('GET', '/me/shifts')[0][0], 'http://x')
    const from = new Date(url.searchParams.get('from') + 'T00:00:00Z')
    expect(new Date(url.searchParams.get('to') + 'T00:00:00Z') - from).toBe(86400000)
  })

  it('DESIGN_6_7_lieuTre_hienOReDaiCanLamNgay_theKhongCoVienDo', async () => {
    const { container } = renderPage(<MedicationPage role="NURSING_STAFF" />)
    expect(await screen.findByRole('region', { name: 'Cần làm ngay' })).toBeTruthy()
    expect(container.querySelector('[class*="ring-[1.5px]"]')).toBeNull()
  })

  it('FR_026_403_hienLoiThayVangTai', async () => {
    api.on('GET', '/medication-doses/rounds', problem(403, 'FORBIDDEN'))
    renderPage(<MedicationPage role="NURSING_STAFF" />)
    expect(await screen.findByText('Không có quyền thực hiện')).toBeTruthy()
  })

  it('FR_026_xacNhanDaDung_guiIdempotencyKeyVaThanLenh', async () => {
    api.on('POST', '/medication-doses/7-202611080900/administer', json(200, { ...DOSE, status: 'ADMINISTERED' }))
    renderPage(<MedicationPage role="NURSING_STAFF" />)
    fireEvent.click(await screen.findByRole('button', { name: 'Phát thuốc' }))
    fireEvent.click(await screen.findByRole('button', { name: 'Đã dùng' }))
    fireEvent.click(screen.getByRole('button', { name: 'Lưu xác nhận' }))

    await waitFor(() => expect(api.calls('POST', '/medication-doses/7-202611080900/administer')).toHaveLength(1))
    const [, init] = api.calls('POST', '/medication-doses/7-202611080900/administer')[0]
    expect(init.headers['Idempotency-Key']).toMatch(/^[0-9a-f-]{36}$/)
    expect(JSON.parse(init.body)).toMatchObject({ basis: 'REGULAR' })
    expect(JSON.parse(init.body).administeredAt).toMatch(/T\d{2}:\d{2}:00\+07:00$/)
  })

  async function refuseTheDose() {
    renderPage(<MedicationPage role="NURSING_STAFF" />)
    fireEvent.click(await screen.findByRole('button', { name: 'Phát thuốc' }))
    fireEvent.click(await screen.findByRole('button', { name: 'Từ chối' }))
    fireEvent.change(screen.getByLabelText('Lý do'), { target: { value: 'Không muốn uống' } })
    fireEvent.click(screen.getByRole('button', { name: 'Lưu xác nhận' }))
  }
  const connectionLost = () => () => Promise.reject(new TypeError('Failed to fetch'))

  it('PER_09_luuLieuLoi_baoLoiNgayTrongKhung_khongMatKhiTaiLai', async () => {
    api.on('POST', '/medication-doses/7-202611080900/refuse', connectionLost())
    await refuseTheDose()
    const dialog = screen.getByRole('dialog')
    expect(await within(dialog).findByText('Không kết nối được máy chủ')).toBeTruthy()
    await waitFor(() => expect(api.calls('GET', '/medication-doses/rounds')).toHaveLength(2))
    expect(within(dialog).getByText('Không kết nối được máy chủ')).toBeTruthy()
  })

  it('REL_02_matPhanHoiSauKhiDaLuu_khongBaoChonKetQua_chiRaLieuKhongConCho', async () => {
    api.on('POST', '/medication-doses/7-202611080900/refuse', () => () => {
      api.on('GET', '/medication-doses/rounds', json(200, [{ ...DOSE, status: 'REFUSED', currentStatus: 'REFUSED' }]))
      return Promise.reject(new TypeError('Failed to fetch'))
    })
    await refuseTheDose()
    const dialog = screen.getByRole('dialog')
    expect(await within(dialog).findByText(/Không còn liều nào chờ ghi/)).toBeTruthy()
    expect(within(dialog).getByText('Không kết nối được máy chủ')).toBeTruthy()
    expect(within(dialog).queryByText('Chọn kết quả cho ít nhất một liều')).toBeNull()
    expect(within(dialog).queryByRole('button', { name: 'Lưu xác nhận' })).toBeNull()
  })

  it('USA_09_khungXacNhanLieu_hienMaHoSo', async () => {
    api.on(
      'GET',
      '/residents/9',
      json(200, { id: 9, profileCode: 'HS-0009', personalInfo: { fullName: 'Trần Thị Mai' }, activeHealthItems: [] }),
    )
    renderPage(<MedicationPage role="NURSING_STAFF" />)
    fireEvent.click(await screen.findByRole('button', { name: 'Phát thuốc' }))
    expect(within(await screen.findByRole('dialog')).getByText(/HS-0009/)).toBeTruthy()
  })

  it('FR_026_tuChoi_guiLyDo', async () => {
    api.on('POST', '/medication-doses/7-202611080900/refuse', json(200, {}))
    renderPage(<MedicationPage role="NURSING_STAFF" />)
    fireEvent.click(await screen.findByRole('button', { name: 'Phát thuốc' }))
    fireEvent.click(await screen.findByRole('button', { name: 'Từ chối' }))
    fireEvent.change(screen.getByLabelText('Lý do'), { target: { value: 'Người cao tuổi không muốn uống' } })
    fireEvent.click(screen.getByRole('button', { name: 'Lưu xác nhận' }))

    await waitFor(() => expect(api.calls('POST', '/medication-doses/7-202611080900/refuse')).toHaveLength(1))
    const [, init] = api.calls('POST', '/medication-doses/7-202611080900/refuse')[0]
    expect(JSON.parse(init.body)).toEqual({ reason: 'Người cao tuổi không muốn uống' })
  })

  // Test luồng BF-01 2026-11-29: Trưởng tầng vào được Phát thuốc nhưng không xem được phiếu đối chiếu (Phụ lục 27 "—"),
  // backend trả 403; tab Đối chiếu thuốc ẩn, mở từ liên kết có chế độ đối chiếu thì về vòng phát thuốc
  // Q-520: không còn tab Đối chiếu thuốc; có quyền nhận thuốc thì có nút Nhận đơn thuốc mới trong Thuốc của cụ, mở thẳng từ liên kết đúng người
  it('Q520_tabNhanDonMoi_moThangDungNguoi_khongConTabDoiChieu', async () => {
    api.on('GET', '/me/permissions', json(200, [
      { function: 'MEDICATION_ADMINISTRATION', operation: 'VIEW' },
      { function: 'MEDICATION_RECONCILIATION', operation: 'VIEW' },
      { function: 'MEDICATION_RECONCILIATION', operation: 'CREATE' },
    ]))
    api.on('GET', '/residents', json(200, { items: [] }))
    api.on('GET', '/residents/9/prescriptions', json(200, []))
    api.on('GET', '/medications', json(200, []))
    renderPage(<MedicationPage role="NURSING_STAFF" mode="newrx" residentId="9" />)
    // Gộp tab (D yêu cầu 2026-12-19): liên kết cũ mở Thuốc của cụ kèm form nhập đơn
    expect(await screen.findByRole('button', { name: 'Thuốc của cụ' })).toHaveAttribute('aria-pressed', 'true')
    expect(await screen.findByRole('button', { name: 'Lưu đơn mới và dùng ngay' })).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Đối chiếu thuốc' })).toBeNull()
  })

  // Gộp tab "Nhận đơn thuốc mới" vào "Thuốc của cụ" (D yêu cầu 2026-12-19): nút trên dòng của cụ mở form ở cột phải
  it('gopTab_nutNhanDonMoi_trongThuocCuaCu_moFormVaQuayLai', async () => {
    api.on('GET', '/me/permissions', json(200, [
      { function: 'MEDICATION_ADMINISTRATION', operation: 'VIEW' },
      { function: 'MEDICATION_RECONCILIATION', operation: 'VIEW' },
      { function: 'MEDICATION_RECONCILIATION', operation: 'CREATE' },
    ]))
    const QUYEN = { id: 21, profileCode: 'NCT-2026-009021', personalInfo: { fullName: 'Trần Thị Quyên' } }
    api.on('GET', '/residents', json(200, { items: [QUYEN] }))
    api.on('GET', '/residents/21', json(200, QUYEN))
    api.on('GET', '/residents/21/prescriptions', json(200, []))
    api.on('GET', '/medications', json(200, []))
    renderPage(<MedicationPage role="NURSING_STAFF" mode="prescriptions" />)
    fireEvent.click(await screen.findByRole('button', { name: /Trần Thị Quyên/ }))
    const buttons = await screen.findAllByRole('button', { name: 'Nhận đơn thuốc mới' })
    expect(buttons.every((b) => !b.hasAttribute('aria-pressed'))).toBe(true)
    fireEvent.click(buttons[0])
    expect(await screen.findByRole('button', { name: 'Lưu đơn mới và dùng ngay' })).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Quay lại danh sách thuốc' }))
    expect(await screen.findByText('Không có đơn thuốc nào')).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Lưu đơn mới và dùng ngay' })).toBeNull()
  })

  // Chọn cụ ở một tab thì sang tab khác vẫn giữ cụ đó, không phải tìm lại
  it('chonCuOMotTab_sangTabKhac_vanGiuCuDangChon', async () => {
    api.on('GET', '/me/permissions', json(200, [
      { function: 'MEDICATION_ADMINISTRATION', operation: 'VIEW' },
      { function: 'MEDICATION_RECONCILIATION', operation: 'VIEW' },
      { function: 'MEDICATION_RECONCILIATION', operation: 'CREATE' },
    ]))
    const QUYEN = { id: 21, profileCode: 'NCT-2026-009021', personalInfo: { fullName: 'Trần Thị Quyên' } }
    api.on('GET', '/residents', json(200, { items: [QUYEN] }))
    api.on('GET', '/residents/21', json(200, QUYEN))
    api.on('GET', '/residents/21/prescriptions', json(200, []))
    api.on('GET', '/medications', json(200, []))
    renderPage(<MedicationPage role="NURSING_STAFF" mode="prescriptions" />)
    fireEvent.click(await screen.findByRole('button', { name: /Trần Thị Quyên/ }))
    fireEvent.click(screen.getByRole('button', { name: 'Thuốc gia đình gửi' }))
    fireEvent.click(await screen.findByRole('button', { name: 'Thuốc của cụ' }))
    expect(await screen.findByRole('button', { name: /Trần Thị Quyên/ })).toHaveAttribute('aria-pressed', 'true')
    await waitFor(() => expect(api.calls('GET', '/residents/21/prescriptions').length).toBeGreaterThan(1))
  })

  it('BF_01_khongCoQuyenXemDoiChieu_anTabDoiChieu', async () => {
    api.on('GET', '/me/permissions', json(200, [{ function: 'MEDICATION_ADMINISTRATION', operation: 'VIEW' }]))
    renderPage(<MedicationPage role="FLOOR_MANAGER" mode="reconciliation" residentId="9" />)
    expect(await screen.findByText('Metformin 500mg')).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Đối chiếu thuốc' })).toBeNull()
    // Cùng dòng quyền: Trưởng tầng cũng không xem thuốc gia đình gửi (006 FR-049)
    expect(screen.queryByRole('button', { name: 'Thuốc gia đình gửi' })).toBeNull()
    expect(api.calls('GET', '/residents/9/medication-reconciliations')).toHaveLength(0)
  })

  // Q-514: Bác sĩ, Quản lý viện sửa cờ thuốc không kê đơn ở tab Danh mục thuốc; Điều dưỡng không có tab này
  it('Q514_coQuyenSuaDanhMuc_hienTabDanhMucThuoc_dieuDuongKhongThay', async () => {
    api.on('GET', '/me/permissions', json(200, [
      { function: 'MEDICATION_ADMINISTRATION', operation: 'VIEW' },
      { function: 'MEDICATION_CATALOG', operation: 'UPDATE' },
    ]))
    const { unmount } = renderPage(<MedicationPage role="DOCTOR" />)
    expect(await screen.findByRole('button', { name: 'Danh mục thuốc' })).toBeTruthy()
    unmount()

    api.on('GET', '/me/permissions', json(200, [{ function: 'MEDICATION_ADMINISTRATION', operation: 'CREATE' }]))
    renderPage(<MedicationPage role="NURSING_STAFF" />)
    expect(await screen.findByRole('button', { name: 'Thuốc của cụ' })).toBeTruthy()
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Danh mục thuốc' })).toBeNull())
  })

  it('BF_07_lieuTheoLichTrong_hienGoiYVaNutXemLichSu', async () => {
    api.on('GET', '/medication-doses/rounds', json(200, []))
    api.on('GET', '/residents', json(200, { items: [] }))
    api.on('GET', '/medication-doses', json(200, []))
    renderPage(<MedicationPage role="NURSING_STAFF" />)
    expect(await screen.findByText('Không có liều thuốc nào trong ca hiện tại')).toBeTruthy()
    expect(screen.getByText(/Các đơn mới xác nhận sẽ lên lịch từ ca\/ngày tiếp theo/)).toBeTruthy()
    const historyBtn = screen.getByRole('button', { name: 'Xem Lịch sử phát thuốc' })
    fireEvent.click(historyBtn)
    expect(screen.getByRole('button', { name: 'Lịch sử phát thuốc' })).toHaveAttribute('aria-pressed', 'true')
  })

  it('BF_07_vongThuocMacDinh_layTrongNgayVaHetCaDem', async () => {
    renderPage(<MedicationPage role="NURSING_STAFF" />)
    expect(await screen.findByText('Metformin 500mg')).toBeTruthy()
    expect(api.calls('GET', '/medication-doses/rounds').some(([url]) => url.includes('from=') && url.includes('to='))).toBe(true)
  })
})
