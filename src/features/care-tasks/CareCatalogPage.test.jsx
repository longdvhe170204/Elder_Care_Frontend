import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { PermissionsProvider } from '@/common/permissions/permissions'
import { json, mockRoutes, problem } from '@/test/fetchRoutes'
import { CareCatalogPage } from './CareCatalogPage'

let api
beforeEach(() => {
  api = mockRoutes()
  api.on(
    'GET',
    '/me/permissions',
    json(200, [
      { function: 'CARE_TASK_CATALOG', operation: 'CREATE' },
      { function: 'CARE_TASK_CATALOG', operation: 'UPDATE' },
      { function: 'DAILY_ROUTINE', operation: 'CREATE' },
      { function: 'DAILY_ROUTINE', operation: 'UPDATE' },
    ]),
  )
  api.on('GET', '/task-types', json(200, []))
  api.on(
    'GET',
    '/non-performance-reason-types',
    json(200, [{ id: 8, version: 3, name: 'Lý do kiểm thử', fixed: false, status: 'ACTIVE' }]),
  )
})
afterEach(() => vi.unstubAllGlobals())

it('Q_499_bangDanhMuc_hienThuocTinhCongViecVaPhanBietMocLichChung', async () => {
  api.on('GET', '/task-types', json(200, [{ id: 1, name: 'Hỗ trợ ăn', status: 'ACTIVE', group: 'EATING_ASSISTANCE', defaultRole: 'CAREGIVER', defaultImportance: 'IMPORTANT', billable: true, estimatedMinutes: 15 }]))
  api.on('GET', '/daily-routines', json(200, [{ id: 2, name: 'Thức dậy', time: '06:00', active: true }]))
  render(<PermissionsProvider><CareCatalogPage /></PermissionsProvider>)
  expect(await screen.findByText('Nhân viên chăm sóc')).toBeInTheDocument()
  expect(screen.getByText('Quan trọng')).toBeInTheDocument()
  expect(screen.getByText('15 phút')).toBeInTheDocument()
  fireEvent.click(screen.getByRole('button', { name: 'Mốc sinh hoạt cố định' }))
  fireEvent.click(screen.getByRole('button', { name: 'Tất cả mốc' }))
  expect(await screen.findByText('Chỉ hiện trên lịch chung')).toBeInTheDocument()
})

it('T017_suaDanhMucDungVersionDaDuyetDeGuiIfMatch', async () => {
  api.on('PUT', '/non-performance-reason-types/8', json(200, null, { ETag: '"4"' }))
  render(
    <PermissionsProvider>
      <CareCatalogPage />
    </PermissionsProvider>,
  )
  fireEvent.click(screen.getByRole('button', { name: 'Lý do không thực hiện' }))
  fireEvent.click(await screen.findByRole('button', { name: 'Sửa Lý do kiểm thử' }))
  const dialog = await screen.findByRole('dialog')
  fireEvent.change(within(dialog).getByLabelText('Tên'), { target: { value: 'Tên mới' } })
  fireEvent.click(within(dialog).getByRole('button', { name: 'Lưu danh mục' }))
  await waitFor(() => expect(api.calls('PUT', '/non-performance-reason-types/8')).toHaveLength(1))
  const [, request] = api.calls('PUT', '/non-performance-reason-types/8')[0]
  expect(request.headers['If-Match']).toBe('"3"')
  expect(JSON.parse(request.body)).toEqual({ name: 'Tên mới' })
})

it('FR_028a_danhMucCoDinhKhongChoSuaHayNgung', async () => {
  api.on(
    'GET',
    '/non-performance-reason-types',
    json(200, [{ id: 1, version: 0, name: 'Người cao tuổi từ chối', fixed: true, status: 'ACTIVE' }]),
  )
  render(
    <PermissionsProvider>
      <CareCatalogPage />
    </PermissionsProvider>,
  )
  fireEvent.click(screen.getByRole('button', { name: 'Lý do không thực hiện' }))
  expect(await screen.findByText('Người cao tuổi từ chối')).toBeInTheDocument()
  expect(screen.queryByRole('button', { name: 'Sửa Người cao tuổi từ chối' })).not.toBeInTheDocument()
  expect(screen.queryByRole('button', { name: 'Ngừng Người cao tuổi từ chối' })).not.toBeInTheDocument()
})

it('FR_004_412DanhMucGiuFormVaHienGiaTriMoi', async () => {
  api.on(
    'PUT',
    '/non-performance-reason-types/8',
    problem(412, 'VERSION_MISMATCH', { currentValue: { name: 'Đã đổi ở phiên khác', version: 4 } }),
  )
  render(
    <PermissionsProvider>
      <CareCatalogPage />
    </PermissionsProvider>,
  )
  fireEvent.click(screen.getByRole('button', { name: 'Lý do không thực hiện' }))
  fireEvent.click(await screen.findByRole('button', { name: 'Sửa Lý do kiểm thử' }))
  fireEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Lưu danh mục' }))
  expect(await screen.findByText('Đã đổi ở phiên khác')).toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Tải lại danh mục' })).toBeInTheDocument()
})

it('FR_056_mocSinhHoat_themVaNgungGuiIfMatch_khongCanLyDo', async () => {
  api.on(
    'GET',
    '/daily-routines',
    json(200, [{ id: 5, version: 2, name: 'Thức dậy', time: '06:00', active: true, effectiveFrom: '2026-01-01' }]),
  )
  api.on('POST', '/daily-routines', json(201, null, { ETag: '"0"' }))
  api.on('POST', '/daily-routines/5/deactivate', json(200, null))
  api.on(
    'GET',
    '/task-types',
    json(200, [
      { id: 3, name: 'Hỗ trợ ăn', status: 'ACTIVE', group: 'EATING_ASSISTANCE' },
      { id: 4, name: 'Uống thuốc', status: 'ACTIVE', group: 'MEDICATION' },
    ]),
  )
  render(
    <PermissionsProvider>
      <CareCatalogPage />
    </PermissionsProvider>,
  )
  fireEvent.click(screen.getByRole('button', { name: 'Mốc sinh hoạt cố định' }))
  fireEvent.click(screen.getByRole('button', { name: 'Tất cả mốc' }))
  expect(await screen.findByText('06:00')).toBeInTheDocument()
  fireEvent.click(screen.getByRole('button', { name: 'Thêm danh mục' }))
  let dialog = await screen.findByRole('dialog')
  fireEvent.change(within(dialog).getByLabelText('Tên'), { target: { value: 'Ngủ trưa' } })
  fireEvent.change(within(dialog).getByLabelText('Giờ (HH:mm)'), { target: { value: '12:30' } })
  // Q-475: mốc mới mặc định chỉ là mốc lịch chung; chọn "việc cần làm" mới hiện loại công việc (không có nhóm uống thuốc)
  expect(within(dialog).getByRole('radio', { name: /Chỉ là mốc trên lịch chung/ })).toBeChecked()
  expect(within(dialog).queryByLabelText('Loại công việc')).not.toBeInTheDocument()
  fireEvent.click(within(dialog).getByRole('radio', { name: /Là việc chăm sóc cần làm/ }))
  const type = within(dialog).getByLabelText('Loại công việc')
  await within(type).findByRole('option', { name: 'Hỗ trợ ăn' })
  expect(within(type).queryByRole('option', { name: 'Uống thuốc' })).not.toBeInTheDocument()
  // Chưa chọn loại công việc thì không lưu được
  fireEvent.click(within(dialog).getByRole('button', { name: 'Lưu danh mục' }))
  expect(await within(dialog).findByText('Chọn loại công việc.')).toBeInTheDocument()
  expect(api.calls('POST', '/daily-routines')).toHaveLength(0)
  fireEvent.click(within(dialog).getByRole('radio', { name: /Chỉ là mốc trên lịch chung/ }))
  fireEvent.click(within(dialog).getByRole('button', { name: 'Lưu danh mục' }))
  await waitFor(() => expect(api.calls('POST', '/daily-routines')).toHaveLength(1))
  expect(JSON.parse(api.calls('POST', '/daily-routines')[0][1].body)).toEqual({
    name: 'Ngủ trưa',
    time: '12:30',
    taskTypeId: null,
  })
  fireEvent.click(await screen.findByRole('button', { name: 'Ngừng Thức dậy' }))
  dialog = await screen.findByRole('dialog')
  fireEvent.click(within(dialog).getByRole('button', { name: 'Xác nhận ngừng' }))
  await waitFor(() => expect(api.calls('POST', '/daily-routines/5/deactivate')).toHaveLength(1))
  expect(api.calls('POST', '/daily-routines/5/deactivate')[0][1].headers['If-Match']).toBe('"2"')
})

it('Q_499_mocCoLoaiCongViec_chonMucChamSocApDung', async () => {
  api.on(
    'GET',
    '/daily-routines',
    json(200, [
      {
        id: 6,
        version: 1,
        name: 'Xoa bóp',
        time: '08:30',
        active: true,
        effectiveFrom: '2026-01-01',
        taskTypeId: 3,
        careLevels: ['REGULAR', 'SPECIAL'],
      },
      { id: 7, version: 0, name: 'Tắm', time: '09:00', active: true, effectiveFrom: '2026-01-01', taskTypeId: 3, careLevels: [] },
    ]),
  )
  api.on('PUT', '/daily-routines/6', json(200, null, { ETag: '"2"' }))
  api.on('GET', '/task-types', json(200, [{ id: 3, name: 'Xoa bóp, tập nhẹ', status: 'ACTIVE', group: 'REHABILITATION' }]))
  render(
    <PermissionsProvider>
      <CareCatalogPage />
    </PermissionsProvider>,
  )
  fireEvent.click(screen.getByRole('button', { name: 'Mốc sinh hoạt cố định' }))
  fireEvent.click(screen.getByRole('button', { name: 'Tất cả mốc' }))
  expect(await screen.findByText('Việc mặc định: riêng Thường xuyên, Đặc biệt')).toBeInTheDocument()
  expect(screen.getByText('Việc mặc định: mọi mức chăm sóc')).toBeInTheDocument()
  fireEvent.click(screen.getByRole('button', { name: 'Sửa Xoa bóp' }))
  const dialog = await screen.findByRole('dialog')
  expect(within(dialog).getByRole('radio', { name: /Là việc chăm sóc cần làm/ })).toBeChecked()
  await within(within(dialog).getByLabelText('Loại công việc')).findByRole('option', {
    name: 'Xoa bóp, tập nhẹ',
  })
  expect(within(dialog).getByLabelText('Cơ bản')).not.toBeChecked()
  fireEvent.click(within(dialog).getByLabelText('Thường xuyên'))
  fireEvent.click(within(dialog).getByLabelText('Đặc biệt'))
  // Bỏ hết mức thì không lưu được
  fireEvent.click(within(dialog).getByRole('button', { name: 'Lưu danh mục' }))
  expect(await within(dialog).findByText('Chọn ít nhất một mức chăm sóc.')).toBeInTheDocument()
  expect(api.calls('PUT', '/daily-routines/6')).toHaveLength(0)
  fireEvent.click(within(dialog).getByLabelText('Đặc biệt'))
  fireEvent.click(within(dialog).getByRole('button', { name: 'Lưu danh mục' }))
  await waitFor(() => expect(api.calls('PUT', '/daily-routines/6')).toHaveLength(1))
  expect(JSON.parse(api.calls('PUT', '/daily-routines/6')[0][1].body)).toEqual({
    name: 'Xoa bóp',
    time: '08:30',
    taskTypeId: 3,
    careLevels: ['SPECIAL'],
  })
})

// BR-M15-06 (lỗi kiểm thử 2026-12-07): mục đã ngừng có nút Bật lại hiệu lực màu xanh, nút Ngừng hiệu lực màu đỏ
it('BR_M15_06_mucDaNgung_batLaiHieuLuc_haiNutKhacMau', async () => {
  api.on(
    'GET',
    '/daily-routines',
    json(200, [
      { id: 5, version: 2, name: 'Thức dậy', time: '06:00', active: false, effectiveFrom: '2026-01-01' },
      { id: 6, version: 1, name: 'Ngủ trưa', time: '12:00', active: true, effectiveFrom: '2026-01-01' },
    ]),
  )
  api.on('POST', '/daily-routines/5/reactivate', json(200, null))
  api.on(
    'GET',
    '/non-performance-reason-types',
    json(200, [{ id: 8, version: 3, name: 'Lý do kiểm thử', fixed: false, status: 'INACTIVE' }]),
  )
  api.on('POST', '/non-performance-reason-types/8/reactivate', json(200, null))
  render(
    <PermissionsProvider>
      <CareCatalogPage />
    </PermissionsProvider>,
  )
  fireEvent.click(screen.getByRole('button', { name: 'Mốc sinh hoạt cố định' }))
  fireEvent.click(screen.getByRole('button', { name: 'Tất cả mốc' }))
  fireEvent.click(await screen.findByRole('checkbox', { name: /Hiện cả mục đã ngừng/ }))
  const reactivate = await screen.findByRole('button', { name: 'Bật lại Thức dậy' })
  expect(screen.queryByRole('button', { name: 'Ngừng Thức dậy' })).not.toBeInTheDocument()
  expect(reactivate.className).toContain('bg-success')
  expect(screen.getByRole('button', { name: 'Ngừng Ngủ trưa' }).className).toContain('text-destructive')
  expect(screen.queryByRole('button', { name: 'Bật lại Ngủ trưa' })).not.toBeInTheDocument()

  fireEvent.click(reactivate)
  let dialog = await screen.findByRole('dialog')
  fireEvent.click(within(dialog).getByRole('button', { name: 'Xác nhận bật lại' }))
  await waitFor(() => expect(api.calls('POST', '/daily-routines/5/reactivate')).toHaveLength(1))
  expect(api.calls('POST', '/daily-routines/5/reactivate')[0][1].headers['If-Match']).toBe('"2"')

  // Danh mục khác cần lý do như khi ngừng
  fireEvent.click(screen.getByRole('button', { name: 'Lý do không thực hiện' }))
  // Ô "Hiện cả mục đã ngừng" giữ nguyên khi đổi tab
  fireEvent.click(await screen.findByRole('button', { name: 'Bật lại Lý do kiểm thử' }))
  dialog = await screen.findByRole('dialog')
  fireEvent.click(within(dialog).getByRole('button', { name: 'Xác nhận bật lại' }))
  expect(await within(dialog).findByText('Nhập lý do trước khi thực hiện.')).toBeInTheDocument()
  fireEvent.change(within(dialog).getByLabelText('Lý do'), { target: { value: 'Dùng lại' } })
  fireEvent.click(within(dialog).getByRole('button', { name: 'Xác nhận bật lại' }))
  await waitFor(() => expect(api.calls('POST', '/non-performance-reason-types/8/reactivate')).toHaveLength(1))
  expect(JSON.parse(api.calls('POST', '/non-performance-reason-types/8/reactivate')[0][1].body)).toEqual({
    reason: 'Dùng lại',
  })
})

it('BR_M15_06_mucDaNgung_anMacDinh_batOHienMoiThay', async () => {
  api.on(
    'GET',
    '/daily-routines',
    json(200, [
      { id: 5, version: 2, name: 'Đi ngủ', time: '21:00', active: false, effectiveFrom: '2026-01-01' },
      { id: 7, version: 1, name: 'Đi ngủ', time: '21:00', active: true, effectiveFrom: '2026-01-01' },
    ]),
  )
  api.on('GET', '/non-performance-reason-types', json(200, [{ id: 8, version: 3, name: 'Lý do cũ', fixed: false, status: 'INACTIVE' }]))
  render(
    <PermissionsProvider>
      <CareCatalogPage />
    </PermissionsProvider>,
  )
  fireEvent.click(screen.getByRole('button', { name: 'Mốc sinh hoạt cố định' }))
  fireEvent.click(screen.getByRole('button', { name: 'Tất cả mốc' }))
  expect(await screen.findByRole('button', { name: 'Ngừng Đi ngủ' })).toBeInTheDocument()
  expect(screen.queryByRole('button', { name: 'Bật lại Đi ngủ' })).not.toBeInTheDocument()
  const show = screen.getByRole('checkbox', { name: 'Hiện cả mục đã ngừng (1)' })
  expect(show).not.toBeChecked()

  fireEvent.click(show)
  expect(await screen.findByRole('button', { name: 'Bật lại Đi ngủ' })).toBeInTheDocument()
  fireEvent.click(show)
  expect(screen.queryByRole('button', { name: 'Bật lại Đi ngủ' })).not.toBeInTheDocument()

  // Chỉ còn mục đã ngừng: nói rõ có mục đang ẩn thay vì "Chưa có mục"
  fireEvent.click(screen.getByRole('button', { name: 'Lý do không thực hiện' }))
  expect(await screen.findByText('Không có mục đang hiệu lực. Đánh dấu "Hiện cả mục đã ngừng" để xem 1 mục đã ngừng.')).toBeInTheDocument()
})

// Mốc sinh hoạt chọn từng mức chăm sóc: lịch chung ở mọi mức, việc mặc định chỉ ở mức được chọn, sửa ngay trong mức
it('Q_499_mocSinhHoat_chonTungMucChamSoc', async () => {
  api.on(
    'GET',
    '/daily-routines',
    json(200, [
      { id: 1, version: 0, name: 'Ngủ trưa', time: '12:00', active: true, effectiveFrom: '2026-01-01' },
      { id: 2, version: 0, name: 'Xoa bóp', time: '08:30', active: true, effectiveFrom: '2026-01-01', taskTypeId: 3, careLevels: ['REGULAR', 'SPECIAL'] },
      { id: 3, version: 0, name: 'Tắm', time: '09:00', active: true, effectiveFrom: '2026-01-01', taskTypeId: 3, careLevels: [] },
      { id: 4, version: 0, name: 'Đã ngừng', time: '07:00', active: false, effectiveFrom: '2026-01-01' },
    ]),
  )
  render(
    <PermissionsProvider>
      <CareCatalogPage />
    </PermissionsProvider>,
  )
  fireEvent.click(screen.getByRole('button', { name: 'Mốc sinh hoạt cố định' }))
  expect(await screen.findByRole('button', { name: 'Chăm sóc cơ bản' })).toHaveAttribute('aria-pressed', 'true')
  const names = () => screen.getAllByRole('row').slice(1).map((row) => within(row).getAllByRole('cell')[1].textContent)
  expect(names()).toEqual(['Tắm', 'Ngủ trưa'])
  expect(screen.getByText(/2 mốc, trong đó 1 việc mặc định/)).toBeInTheDocument()

  fireEvent.click(screen.getByRole('button', { name: 'Chăm sóc thường xuyên' }))
  expect(names()).toEqual(['Xoa bóp'])
  expect(screen.getByText(/lịch chăm sóc cơ bản \(2 mốc\) \+ 1 mốc riêng/)).toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Sửa Xoa bóp' })).toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Ngừng Xoa bóp' })).toBeInTheDocument()
  expect(screen.queryByText('Đã ngừng')).not.toBeInTheDocument()

  fireEvent.click(screen.getByRole('button', { name: 'Tất cả mốc' }))
  expect(names()).toEqual(['Ngủ trưa', 'Xoa bóp', 'Tắm'])
})

// Thêm mốc khi đang xem một mức thì tích sẵn mức đó
it('Q_499_themMocKhiDangXemMuc_tichSanMucDo', async () => {
  api.on('GET', '/daily-routines', json(200, []))
  api.on('GET', '/task-types', json(200, [{ id: 3, name: 'Hỗ trợ uống nước', status: 'ACTIVE', group: 'EATING_ASSISTANCE' }]))
  api.on('POST', '/daily-routines', json(201, null, { ETag: '"0"' }))
  render(
    <PermissionsProvider>
      <CareCatalogPage />
    </PermissionsProvider>,
  )
  fireEvent.click(screen.getByRole('button', { name: 'Mốc sinh hoạt cố định' }))
  fireEvent.click(await screen.findByRole('button', { name: 'Chăm sóc đặc biệt' }))
  fireEvent.click(screen.getByRole('button', { name: 'Thêm danh mục' }))
  const dialog = await screen.findByRole('dialog')
  fireEvent.change(within(dialog).getByLabelText('Tên'), { target: { value: 'Uống nước' } })
  fireEvent.change(within(dialog).getByLabelText('Giờ (HH:mm)'), { target: { value: '16:00' } })
  fireEvent.click(within(dialog).getByRole('radio', { name: /Là việc chăm sóc cần làm/ }))
  const type = within(dialog).getByLabelText('Loại công việc')
  await within(type).findByRole('option', { name: 'Hỗ trợ uống nước' })
  fireEvent.change(type, { target: { value: '3' } })
  expect(within(dialog).getByLabelText('Đặc biệt')).toBeChecked()
  expect(within(dialog).getByLabelText('Cơ bản')).not.toBeChecked()
  fireEvent.click(within(dialog).getByRole('button', { name: 'Lưu danh mục' }))
  await waitFor(() => expect(api.calls('POST', '/daily-routines')).toHaveLength(1))
  expect(JSON.parse(api.calls('POST', '/daily-routines')[0][1].body)).toEqual({
    name: 'Uống nước',
    time: '16:00',
    taskTypeId: 3,
    careLevels: ['SPECIAL'],
  })
})

// Chủ dự án 2026-12-08: tích Cơ bản là mốc của lịch nền, hai mức kia tích theo và khoá lại
it('Q_499_tichCoBan_moiMucDeuCo', async () => {
  api.on('GET', '/daily-routines', json(200, []))
  api.on('GET', '/task-types', json(200, [{ id: 3, name: 'Hỗ trợ uống nước', status: 'ACTIVE', group: 'EATING_ASSISTANCE' }]))
  api.on('POST', '/daily-routines', json(201, null, { ETag: '"0"' }))
  render(
    <PermissionsProvider>
      <CareCatalogPage />
    </PermissionsProvider>,
  )
  fireEvent.click(screen.getByRole('button', { name: 'Mốc sinh hoạt cố định' }))
  fireEvent.click(await screen.findByRole('button', { name: 'Chăm sóc thường xuyên' }))
  fireEvent.click(screen.getByRole('button', { name: 'Thêm danh mục' }))
  const dialog = await screen.findByRole('dialog')
  fireEvent.change(within(dialog).getByLabelText('Tên'), { target: { value: 'Uống nước' } })
  fireEvent.change(within(dialog).getByLabelText('Giờ (HH:mm)'), { target: { value: '16:00' } })
  fireEvent.click(within(dialog).getByRole('radio', { name: /Là việc chăm sóc cần làm/ }))
  const type = within(dialog).getByLabelText('Loại công việc')
  await within(type).findByRole('option', { name: 'Hỗ trợ uống nước' })
  fireEvent.change(type, { target: { value: '3' } })
  fireEvent.click(within(dialog).getByLabelText('Cơ bản'))
  expect(within(dialog).getByLabelText('Thường xuyên')).toBeChecked()
  expect(within(dialog).getByLabelText('Đặc biệt')).toBeDisabled()
  fireEvent.click(within(dialog).getByRole('button', { name: 'Lưu danh mục' }))
  await waitFor(() => expect(api.calls('POST', '/daily-routines')).toHaveLength(1))
  expect(JSON.parse(api.calls('POST', '/daily-routines')[0][1].body).careLevels).toEqual(['BASIC', 'REGULAR', 'SPECIAL'])
})

// Form loại công việc chỉ còn tên, kết quả, vai trò, mức quan trọng, thời lượng; loại mới thuộc nhóm Khác
it('loaiCongViecMoi_chiCacTruongCanThiet_nhomKhac', async () => {
  api.on('POST', '/task-types', json(201, null, { ETag: '"0"' }))
  render(
    <PermissionsProvider>
      <CareCatalogPage />
    </PermissionsProvider>,
  )
  fireEvent.click(await screen.findByRole('button', { name: 'Thêm danh mục' }))
  const dialog = await screen.findByRole('dialog')
  for (const gone of ['Nhóm công việc', 'Có tính phí', 'Công việc chuyên môn', 'Khung trước (phút)', 'Mã dịch vụ', 'Loại chỉ số']) {
    expect(within(dialog).queryByLabelText(gone)).not.toBeInTheDocument()
  }
  fireEvent.change(within(dialog).getByLabelText('Tên'), { target: { value: 'Đọc báo' } })
  fireEvent.change(within(dialog).getByLabelText('Kết quả cần ghi'), { target: { value: 'PERFORMED' } })
  fireEvent.change(within(dialog).getByLabelText('Vai trò mặc định'), { target: { value: 'CAREGIVER' } })
  fireEvent.change(within(dialog).getByLabelText('Mức quan trọng mặc định'), { target: { value: 'NORMAL' } })
  fireEvent.change(within(dialog).getByLabelText('Thời lượng dự kiến (phút)'), { target: { value: '20' } })
  fireEvent.click(within(dialog).getByRole('button', { name: 'Lưu danh mục' }))
  await waitFor(() => expect(api.calls('POST', '/task-types')).toHaveLength(1))
  expect(JSON.parse(api.calls('POST', '/task-types')[0][1].body)).toMatchObject({
    name: 'Đọc báo',
    group: 'OTHER',
    resultType: 'PERFORMED',
    defaultRole: 'CAREGIVER',
    defaultImportance: 'NORMAL',
    estimatedMinutes: 20,
    professional: false,
    billable: false,
  })
})
