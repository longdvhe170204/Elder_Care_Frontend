import { afterEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { PermissionsProvider } from '@/common/permissions/permissions'
import { json, mockRoutes, problem } from '@/test/fetchRoutes'
import { pickResident as pickFromList } from '@/test/pickResident'
import { BalanceExports } from './BalanceExports'

// Xuất sao kê và tổng hợp số dư (017 T039; FR-025, FR-027, Q-381, Q-386; quickstart Q29 → Q31).

const CAN = [{ function: 'STATEMENT_REPORT', operation: 'CREATE' }]
const RESIDENTS = {
  items: [{ id: 7, profileCode: 'HS-0007', personalInfo: { fullName: 'Nguyễn Thị Ánh' } }],
}

function setup(perms = CAN) {
  const api = mockRoutes()
  api.on('GET', '/me/permissions', json(200, perms))
  api.on('GET', '/residents', json(200, RESIDENTS))
  vi.stubGlobal('URL', Object.assign(URL, { createObjectURL: vi.fn(() => 'blob:x'), revokeObjectURL: vi.fn() }))
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
  render(
    <PermissionsProvider>
      <BalanceExports />
    </PermissionsProvider>,
  )
  return api
}

async function ready() {
  await screen.findByRole('button', { name: 'Xuất tổng hợp số dư' })
}

// Audit 2026-12-04 (chủ dự án duyệt): hai khối riêng "Sao kê số dư" (chọn người, khoảng ngày) và "Tổng hợp số dư" (chỉ
// khoảng ngày); ô ngày DD/MM/YYYY (DateField) thay ô ngày của trình duyệt; định dạng là nút chọn thay select
const section = (name) => screen.getByRole('region', { name })
const fill = (name, label, value) =>
  fireEvent.change(within(section(name)).getByLabelText(label), { target: { value } })
const STATEMENT = 'Sao kê số dư'
const REPORT = 'Tổng hợp số dư'

async function pickResident() {
  await pickFromList('Nguyễn Thị Ánh', { label: 'Tìm người cao tuổi' })
}

describe('BalanceExports (017)', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  })

  // Demo BF-16 2026-12-04 (chủ dự án góp ý): bấm Xuất thì tải file ngay, không còn bảng lần xuất
  it('FR_025_saoKe_guiDanhSachHoSoKhoangNgayDinhDang_taiFileNgay', async () => {
    const api = setup()
    api.on(
      'POST',
      '/balance-exports/statement',
      json(201, {
        id: 9,
        type: 'BALANCE_STATEMENT',
        format: 'XLSX',
        from: '2026-10-01',
        to: '2026-10-31',
        rowCount: 2,
        at: '2026-11-01T03:00:00Z',
      }),
    )
    api.on(
      'GET',
      '/balance-exports/9/file',
      () => new Response(new Blob(['x']), { status: 200, headers: { 'Content-Type': 'application/octet-stream' } }),
    )
    await ready()
    await pickResident()
    fill(STATEMENT, 'Từ ngày', '01/10/2026')
    fill(STATEMENT, 'Đến ngày', '31/10/2026')
    fireEvent.click(screen.getByRole('button', { name: 'Xuất sao kê' }))
    await waitFor(() => expect(api.calls('GET', '/balance-exports/9/file')).toHaveLength(1))
    expect(HTMLAnchorElement.prototype.click).toHaveBeenCalled()
    expect(screen.queryByText('Lần xuất trong phiên này')).toBeNull()
    const init = api.calls('POST', '/balance-exports/statement')[0][1]
    expect(JSON.parse(init.body)).toEqual({ residentIds: [7], from: '2026-10-01', to: '2026-10-31', format: 'XLSX' })
    expect(init.headers['Idempotency-Key']).toMatch(/^[0-9a-f-]{36}$/)
  })

  it('FR_025_saoKeChuaChonNguoi_baoLoiTaiOKhongGoiApi', async () => {
    const api = setup()
    await ready()
    fill(STATEMENT, 'Từ ngày', '01/10/2026')
    fill(STATEMENT, 'Đến ngày', '31/10/2026')
    fireEvent.click(screen.getByRole('button', { name: 'Xuất sao kê' }))
    expect(await screen.findByText('Chọn ít nhất một người cao tuổi.')).toBeInTheDocument()
    expect(api.calls('POST', '/balance-exports/statement')).toHaveLength(0)
  })

  it('Q_386_baoCaoThuChi_khongCanChonNguoi_vaDinhDangPdf', async () => {
    const api = setup()
    api.on(
      'POST',
      '/balance-exports/income-expense-report',
      json(201, {
        id: 10,
        type: 'INCOME_EXPENSE',
        format: 'PDF',
        from: '2026-10-01',
        to: '2026-10-31',
        rowCount: 3,
        at: '2026-11-01T03:00:00Z',
      }),
    )
    api.on(
      'GET',
      '/balance-exports/10/file',
      () => new Response(new Blob(['x']), { status: 200, headers: { 'Content-Type': 'application/pdf' } }),
    )
    await ready()
    expect(within(section(REPORT)).queryByLabelText('Tìm người cao tuổi')).toBeNull()
    fill(REPORT, 'Từ ngày', '01/10/2026')
    fill(REPORT, 'Đến ngày', '31/10/2026')
    fireEvent.click(within(section(REPORT)).getByRole('button', { name: 'PDF' }))
    fireEvent.click(screen.getByRole('button', { name: 'Xuất tổng hợp số dư' }))
    await waitFor(() => expect(api.calls('GET', '/balance-exports/10/file')).toHaveLength(1))
    expect(JSON.parse(api.calls('POST', '/balance-exports/income-expense-report')[0][1].body)).toEqual({
      from: '2026-10-01',
      to: '2026-10-31',
      format: 'PDF',
    })
  })

  it('FR_025_vuotKhoangXuat_422_hienLoi', async () => {
    const api = setup()
    api.on(
      'POST',
      '/balance-exports/income-expense-report',
      problem(422, 'EXPORT_RANGE_EXCEEDED', { detail: 'Khoảng xuất dài hơn 12 tháng.' }),
    )
    await ready()
    fill(REPORT, 'Từ ngày', '01/09/2025')
    fill(REPORT, 'Đến ngày', '31/10/2026')
    fireEvent.click(screen.getByRole('button', { name: 'Xuất tổng hợp số dư' }))
    expect(await screen.findByText('Khoảng xuất dài hơn 12 tháng.')).toBeInTheDocument()
  })

  it('FR_028_khongCoQuyenXuat_anNutXuat', async () => {
    setup([{ function: 'STATEMENT_REPORT', operation: 'VIEW' }])
    expect(await screen.findByText(/Chỉ Kế toán xuất được/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Xuất sao kê' })).not.toBeInTheDocument()
  })
})
