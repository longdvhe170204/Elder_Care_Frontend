import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { json, mockRoutes, problem } from '@/test/fetchRoutes'
import { ShiftsPage } from './ShiftsPage'

const TEMPLATE = {
  id: 3,
  name: '[Mẫu ca kiểm thử]',
  startTime: '07:00',
  endTime: '15:00',
  scopeType: 'FACILITY',
  handoverRequired: false,
  active: true,
  version: 1,
}
const SHIFT = {
  id: 20,
  shiftTemplateId: 3,
  startsAt: '2026-11-01T00:00:00Z',
  endsAt: '2026-11-01T08:00:00Z',
  status: 'DRAFT',
  staff: [{ staffId: 10 }],
  allowedCommands: ['edit', 'delete'],
  version: 0,
}
let api
beforeEach(() => {
  api = mockRoutes()
  api.on(
    'GET',
    '/me/permissions',
    json(
      200,
      ['VIEW', 'CREATE', 'UPDATE', 'APPROVE'].map((operation) => ({ function: 'SHIFT_SCHEDULE', operation })),
    ),
  )
  api.on('GET', '/shift-templates', json(200, [TEMPLATE]))
  api.on(
    'GET',
    '/staff',
    json(200, [{ id: 10, fullName: '[Nhân viên kiểm thử]', position: 'Điều dưỡng', status: 'WORKING' }]),
  )
  api.on(
    'GET',
    '/shift-schedules',
    json(200, [
      {
        id: 7,
        month: '2026-11',
        scopeType: 'FACILITY',
        status: 'DRAFT',
        version: 2,
        allowedCommands: ['edit', 'publish'],
        shifts: [],
      },
    ]),
  )
})
afterEach(() => vi.unstubAllGlobals())

it('FR_036_lichNhapHienCanhBaoTyLeNgayTrenDongCa', async () => {
  api.on(
    'GET',
    '/shift-schedules',
    json(200, [
      {
        id: 7,
        month: '2026-11',
        scopeType: 'FLOOR',
        scopeId: 5,
        status: 'DRAFT',
        version: 2,
        shifts: [
          {
            ...SHIFT,
            staffingRatio: { totalWeight: 35, staffCount: 4, ratio: 8.75, threshold: 8, meetsThreshold: false },
          },
        ],
      },
    ]),
  )
  render(<ShiftsPage initialMonth="2026-11" />)
  expect(await screen.findByText('Dưới ngưỡng phục vụ')).toBeVisible()
})

it('chiTietCa_anDieuChinhCaVaTyLePhucVu', async () => {
  api.on(
    'GET',
    '/shift-schedules',
    json(200, [
      {
        id: 7,
        month: '2026-11',
        scopeType: 'FLOOR',
        scopeId: 5,
        status: 'DRAFT',
        version: 2,
        allowedCommands: ['edit', 'publish'],
        shifts: [SHIFT],
      },
    ]),
  )
  api.on('GET', '/shifts/20', json(200, SHIFT))
  api.on(
    'GET',
    '/shifts/20/staffing-ratios',
    json(200, [
      {
        at: '2026-10-25T00:00:00Z',
        event: 'DRAFT_SAVED',
        totalWeight: 35,
        staffCount: 4,
        ratio: 8.75,
        threshold: 8,
        meetsThreshold: false,
      },
    ]),
  )
  render(<ShiftsPage initialMonth="2026-11" />)
  fireEvent.click(await screen.findByRole('button', { name: 'Chi tiết' }))
  expect(await screen.findByText('Nhân viên cùng ca')).toBeVisible()
  expect(screen.queryByRole('region', { name: 'Tỷ lệ phục vụ' })).not.toBeInTheDocument()
  expect(screen.queryByRole('region', { name: 'Điều chỉnh ca' })).not.toBeInTheDocument()
})

it('FR_025_moDungCaDemTrenManPhanCongKhongMoHopThoai', async () => {
  const onNavigate = vi.fn()
  api.on(
    'GET',
    '/me/permissions',
    json(200, [
      { function: 'SHIFT_SCHEDULE', operation: 'VIEW' },
      { function: 'SHIFT_SCHEDULE', operation: 'CREATE' },
      { function: 'SHIFT_TASK_PLANNING', operation: 'VIEW' },
    ]),
  )
  const day = { ...SHIFT, status: 'PUBLISHED', allowedCommands: [] }
  const night = { ...day, id: 21, startsAt: '2026-11-01T11:00:00Z', endsAt: '2026-11-02T00:00:00Z' }
  api.on(
    'GET',
    '/shift-schedules',
    json(200, [{ id: 7, month: '2026-11', scopeType: 'FLOOR', scopeId: 5, status: 'PUBLISHED', shifts: [day, night] }]),
  )
  render(<ShiftsPage initialMonth="2026-11" role="FLOOR_MANAGER" onNavigate={onNavigate} />)
  const buttons = await screen.findAllByRole('button', { name: 'Phân công' })
  fireEvent.click(buttons[1])
  expect(onNavigate).toHaveBeenCalledWith('care-task-planning', { shiftId: 21 })
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
})

it('FR_025_giaoTruongTangTuLichKhongMoPhanCongCaNhap', async () => {
  api.on(
    'GET',
    '/shift-schedules',
    json(200, [
      {
        id: 7,
        month: '2026-11',
        scopeType: 'FLOOR',
        scopeId: 5,
        status: 'DRAFT',
        version: 2,
        allowedCommands: ['edit', 'publish'],
        shifts: [SHIFT],
      },
    ]),
  )
  api.on('GET', '/floor-manager-assignments', json(200, []))
  render(<ShiftsPage initialMonth="2026-11" role="NURSING_HOME_MANAGER" />)
  await screen.findByRole('button', { name: 'Chi tiết' })
  expect(screen.queryByRole('button', { name: 'Phân công' })).not.toBeInTheDocument()
  fireEvent.click(screen.getByRole('button', { name: 'Giao Trưởng tầng' }))
  expect(await screen.findByLabelText('Ngày bắt đầu giao')).toBeVisible()
})

it('FR_016_khongBatBuocLyDoNeuBackendKhongYeuCau_vaChoBoSungKhiTuDuyet', async () => {
  api.on(
    'GET',
    '/shift-schedules/7/publication-preview',
    json(200, { unmetConditions: [], warnings: [], invalidAssignments: [] }),
  )
  api.on('POST', '/shift-schedules/7/publish', problem(422, 'REASON_REQUIRED', { detail: 'Tự duyệt cần lý do' }))
  render(<ShiftsPage initialMonth="2026-11" />)
  fireEvent.click(await screen.findByRole('button', { name: 'Xem trước công bố' }))
  const publish = await screen.findByRole('button', { name: 'Công bố lịch' })
  expect(publish).toBeEnabled()
  fireEvent.click(publish)
  expect(await screen.findByText('Tự duyệt cần lý do')).toBeVisible()
  expect(publish).toBeDisabled()
  fireEvent.change(screen.getByLabelText('Lý do công bố / tự duyệt'), { target: { value: 'Đã kiểm tra lịch tự lập' } })
  expect(publish).toBeEnabled()
})

it('FR_014_themCa_guiPhienBan_vaChiXacNhanCanhBaoKhiCoLyDo', async () => {
  let attempts = 0
  api.on('POST', '/shift-schedules/7/shifts', () =>
    ++attempts === 1
      ? problem(409, 'WARNING_CONFIRMATION_REQUIRED', {
          warnings: [
            { code: 'CONTINUOUS_WORK_HOURS', description: 'Chuỗi ca liên tục vượt ngưỡng cấu hình', details: {} },
          ],
        })
      : json(201, { id: 20, warnings: [] }),
  )
  render(<ShiftsPage initialMonth="2026-11" />)
  fireEvent.click(await screen.findByRole('button', { name: 'Thêm ca' }))
  expect(await screen.findByRole('dialog')).toHaveAttribute('data-side', 'center')
  fireEvent.change(screen.getByLabelText('Ngày'), { target: { value: '2026-11-01' } })
  fireEvent.change(screen.getByLabelText('Mẫu ca'), { target: { value: '3' } })
  fireEvent.click(screen.getByLabelText('[Nhân viên kiểm thử]'))
  fireEvent.click(screen.getByRole('button', { name: 'Lưu ca' }))
  expect(await screen.findByText('Chuỗi ca liên tục vượt ngưỡng cấu hình')).toBeVisible()
  // Góp ý demo 2026-12-06: lỗi lệnh hiện bằng hộp thoại; đóng hộp rồi mới thao tác tiếp
  fireEvent.click(await screen.findByRole('button', { name: 'Đóng' }))
  expect(api.calls('POST', '/shift-schedules/7/shifts')).toHaveLength(1)
  fireEvent.click(screen.getByLabelText('Tôi đã xem các cảnh báo'))
  fireEvent.change(screen.getByLabelText('Lý do'), { target: { value: 'Đã rà soát việc xếp ca' } })
  fireEvent.click(screen.getByRole('button', { name: 'Xác nhận và lưu' }))
  await waitFor(() => expect(api.calls('POST', '/shift-schedules/7/shifts')).toHaveLength(2))
  const [, first] = api.calls('POST', '/shift-schedules/7/shifts')[0]
  const [, second] = api.calls('POST', '/shift-schedules/7/shifts')[1]
  expect(first.headers['If-Match']).toBe('"2"')
  expect(JSON.parse(second.body)).toMatchObject({ confirmWarnings: true, reason: 'Đã rà soát việc xếp ca' })
  expect(second.headers['Idempotency-Key']).not.toBe(first.headers['Idempotency-Key'])
})

it('FR_016_lietKeDieuKienChan_vaKhongGuiLenhCongBo', async () => {
  api.on(
    'GET',
    '/shift-schedules/7/publication-preview',
    json(200, {
      unmetConditions: [{ code: 'SHIFT_LEAD_REQUIRED', description: 'Ca chưa có người phụ trách' }],
      warnings: [],
      invalidAssignments: [],
    }),
  )
  render(<ShiftsPage initialMonth="2026-11" />)
  fireEvent.click(await screen.findByRole('button', { name: 'Xem trước công bố' }))
  expect(await screen.findByText('Ca chưa có người phụ trách')).toBeVisible()
  expect(screen.getByRole('button', { name: 'Công bố lịch' })).toBeDisabled()
  expect(api.calls('POST', '/shift-schedules/7/publish')).toHaveLength(0)
})

it('FR_017_phienBanCuBao412_vaChoTaiLaiThayViTuGhiDe', async () => {
  api.on(
    'GET',
    '/shift-schedules',
    json(200, [
      {
        id: 7,
        month: '2026-11',
        scopeType: 'FACILITY',
        status: 'DRAFT',
        version: 2,
        allowedCommands: ['edit', 'publish'],
        shifts: [SHIFT],
      },
    ]),
  )
  api.on('GET', '/shifts/20', json(200, SHIFT, { ETag: '"0"' }))
  api.on('PUT', '/shifts/20', problem(412, 'VERSION_MISMATCH', { currentValue: { ...SHIFT, version: 1 } }))
  render(<ShiftsPage initialMonth="2026-11" />)
  fireEvent.click(await screen.findByRole('button', { name: 'Sửa ca' }))
  fireEvent.click(await screen.findByRole('button', { name: 'Lưu ca' }))
  expect(await screen.findByText('Dữ liệu đã thay đổi')).toBeVisible()
  // Góp ý demo 2026-12-06: lỗi lệnh hiện bằng hộp thoại, nút Tải lại ca nằm trong hộp; form phía sau bị che
  const errorDialog = screen.getByRole('dialog', { name: 'Dữ liệu đã thay đổi' })
  expect(within(errorDialog).getByRole('button', { name: 'Tải lại ca' })).toBeVisible()
  expect(screen.getByRole('button', { name: 'Lưu ca', hidden: true })).toBeDisabled()
  expect(api.calls('PUT', '/shifts/20')).toHaveLength(1)
})

it('FR_054_nguoiChiCoQuyenXem_chiTaiCaCuaMinh_vaKhongCoNutGhi', async () => {
  api.on('GET', '/me/permissions', json(200, [{ function: 'SHIFT_SCHEDULE', operation: 'VIEW' }]))
  api.on('GET', '/me/shifts', json(200, [{ ...SHIFT, status: 'PUBLISHED', allowedCommands: [] }]))
  render(<ShiftsPage initialMonth="2026-11" />)
  expect(await screen.findByText(/01\/11\/2026 07:00/)).toBeVisible()
  expect(screen.queryByRole('button', { name: 'Thêm ca' })).not.toBeInTheDocument()
  expect(screen.queryByRole('button', { name: 'Xem trước công bố' })).not.toBeInTheDocument()
  expect(api.calls('GET', '/shift-schedules')).toHaveLength(0)
})

// D13 (DESIGN.md mục 8): phạm vi lịch, người phụ trách ca ghi bằng tên, không ghi #mã
it('D13_phamViLichVaNguoiPhuTrachGhiBangTen', async () => {
  api.on(
    'GET',
    '/shift-schedules',
    json(200, [
      {
        id: 7,
        month: '2026-11',
        scopeType: 'FLOOR',
        scopeId: 5,
        status: 'PUBLISHED',
        version: 2,
        shifts: [{ ...SHIFT, status: 'PUBLISHED', leadStaffId: 10 }],
      },
    ]),
  )
  api.on('GET', '/floors', json(200, [{ id: 5, code: 'T5', name: 'Tầng 5' }]))
  api.on('GET', '/areas', json(200, []))
  render(<ShiftsPage initialMonth="2026-11" />)
  expect(await screen.findByRole('option', { name: 'Tầng 5, Đã công bố' })).toBeInTheDocument()
  expect(await screen.findByRole('cell', { name: /phụ trách \[Nhân viên kiểm thử\]/ })).toBeInTheDocument()
  expect(screen.queryByText(/#5|#10/)).toBeNull()
})

it('D13_haiTangCungTenOHaiNhaGhiTenNhaDePhanBiet', async () => {
  api.on(
    'GET',
    '/shift-schedules',
    json(200, [
      { id: 7, month: '2026-11', scopeType: 'FLOOR', scopeId: 1, status: 'PUBLISHED', version: 2, shifts: [] },
      { id: 8, month: '2026-11', scopeType: 'FLOOR', scopeId: 4, status: 'PUBLISHED', version: 2, shifts: [] },
      { id: 9, month: '2026-11', scopeType: 'FLOOR', scopeId: 6, status: 'PUBLISHED', version: 2, shifts: [] },
    ]),
  )
  api.on(
    'GET',
    '/floors',
    json(200, [
      { id: 1, areaId: 1, code: 'T1', name: 'Tầng 1', buildingName: 'Nhà A' },
      { id: 4, areaId: 2, code: 'T1', name: 'Tầng 1', buildingName: 'Nhà B' },
      { id: 6, areaId: 2, code: 'T2', name: 'Tầng 2' },
    ]),
  )
  api.on('GET', '/areas', json(200, [{ id: 2, code: 'KB', name: 'Khu B' }]))
  render(<ShiftsPage initialMonth="2026-11" />)
  expect(await screen.findByRole('option', { name: 'Tầng 1 (Nhà A), Đã công bố' })).toBeInTheDocument()
  expect(screen.getByRole('option', { name: 'Tầng 1 (Nhà B), Đã công bố' })).toBeInTheDocument()
  expect(screen.getByRole('option', { name: 'Tầng 2 (Khu B), Đã công bố' })).toBeInTheDocument()
})

// Quyết định 2026-12-08: lịch tầng do Trưởng tầng được giao lập, công bố; nút theo allowedCommands của lịch
it('lichTangKhongChoSua_khongHienThemCaImportCongBo_duCoQuyenMaTran', async () => {
  api.on(
    'GET',
    '/shift-schedules',
    json(200, [
      {
        id: 7,
        month: '2026-11',
        scopeType: 'FLOOR',
        scopeId: 5,
        status: 'DRAFT',
        version: 2,
        allowedCommands: [],
        shifts: [],
      },
    ]),
  )
  render(<ShiftsPage initialMonth="2026-11" />)
  expect(await screen.findByRole('option', { name: /Nháp/ })).toBeInTheDocument()
  expect(screen.queryByRole('button', { name: 'Thêm ca' })).not.toBeInTheDocument()
  expect(screen.queryByRole('button', { name: 'Import Excel' })).not.toBeInTheDocument()
  expect(screen.queryByRole('button', { name: 'Xem trước công bố' })).not.toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Xuất Excel' })).toBeVisible()
})

// Q-513: lịch đã công bố của tháng chưa bắt đầu có lệnh import (không có thêm ca); mọi lịch xuất Excel được
it('Q_513_lichDaCongBoThangSau_hienImportVaXuatExcel', async () => {
  api.on(
    'GET',
    '/shift-schedules',
    json(200, [
      {
        id: 7,
        month: '2026-12',
        scopeType: 'FLOOR',
        scopeId: 5,
        status: 'PUBLISHED',
        version: 2,
        allowedCommands: ['import'],
        shifts: [],
      },
    ]),
  )
  api.on('GET', '/shift-schedules/7/export', () => new Response(new Blob(['x']), { status: 200 }))
  const createObjectURL = vi.fn(() => 'blob:x')
  vi.stubGlobal('URL', Object.assign(URL, { createObjectURL, revokeObjectURL: vi.fn() }))
  render(<ShiftsPage initialMonth="2026-12" />)
  expect(await screen.findByRole('button', { name: 'Import Excel' })).toBeVisible()
  expect(screen.queryByRole('button', { name: 'Thêm ca' })).not.toBeInTheDocument()
  fireEvent.click(screen.getByRole('button', { name: 'Xuất Excel' }))
  await waitFor(() => expect(createObjectURL).toHaveBeenCalled())
  expect(api.calls('GET', '/shift-schedules/7/export')).toHaveLength(1)
})

it('Q_545_truongTang_khongCoNutLapLich_mauCa_vaGiaoTruongTang', async () => {
  api.on('GET', '/shift-schedules', json(200, []))
  render(<ShiftsPage initialMonth="2026-11" role="FLOOR_MANAGER" />)
  expect(await screen.findByText('Chưa có lịch')).toBeVisible()
  expect(screen.queryByRole('button', { name: 'Lập lịch tháng' })).toBeNull()
  expect(screen.queryByRole('button', { name: 'Mẫu ca' })).toBeNull()
  expect(screen.queryByRole('button', { name: 'Giao Trưởng tầng' })).toBeNull()
})
