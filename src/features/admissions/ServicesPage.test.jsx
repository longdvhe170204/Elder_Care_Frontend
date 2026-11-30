import { beforeEach, describe, expect, it } from 'vitest'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { json, mockRoutes, problem } from '@/test/fetchRoutes'
import { PermissionsProvider } from '@/common/permissions/permissions'
import { ServicesPage } from './ServicesPage'
import { ServiceDetail, ServiceSheet } from './ServiceParts'

// 004 T068 (US9; FR-034 → FR-036, DBR-08, Q-297): danh mục dịch vụ, phiên bản đơn giá (không sửa phiên bản đã tham chiếu),
// hợp đồng lệch giá (chỉ Quản lý viện), ngừng hiệu lực kèm lý do và If-Match theo version.

let api

const CARE = {
  id: 3,
  type: 'CARE',
  name: 'Chăm sóc thường xuyên',
  unit: 'tháng',
  billingPeriod: 'MONTH',
  careLevelCode: 'REGULAR',
  status: 'ACTIVE',
  version: 4,
}
const MEAL = {
  id: 4,
  type: 'MEAL',
  name: 'Bữa ăn',
  unit: 'bữa',
  billingPeriod: 'OCCURRENCE',
  status: 'ACTIVE',
  version: 1,
}
const VERSIONS = [
  { id: 1, unitPrice: 5000000, effectiveFrom: '2026-01-01', effectiveTo: '2026-06-30', referenced: true },
  { id: 2, unitPrice: 5500000, effectiveFrom: '2026-07-01', referenced: false },
]

function renderPage() {
  return render(
    <PermissionsProvider>
      <ServicesPage />
    </PermissionsProvider>,
  )
}

beforeEach(() => {
  api = mockRoutes()
  api.on(
    'GET',
    '/me/permissions',
    json(
      200,
      ['VIEW', 'CREATE', 'UPDATE'].map((operation) => ({ function: 'SERVICE_PRICE', operation })),
    ),
  )
  api.on('GET', '/services', json(200, [CARE, MEAL]))
  api.on('GET', '/services/3/price-versions', json(200, VERSIONS))
  api.on(
    'GET',
    '/services/3/mismatched-price-contracts',
    json(200, [{ contractId: 9, contractNumber: 'HD-009', recordedUnitPrice: 5000000, newUnitPrice: 5500000 }]),
  )
})

describe('ServicesPage', () => {
  it('FR_034_bangDichVu_hienTenLoaiVaTrangThai', async () => {
    renderPage()

    expect(await screen.findByRole('button', { name: 'Chăm sóc thường xuyên' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Bữa ăn' })).toBeInTheDocument()
    expect(screen.getAllByText('Hiệu lực').length).toBeGreaterThan(0)
  })

  it('FR_035_khungChiTiet_hienPhienBanDonGia_vaHopDongLechGia', async () => {
    renderPage()
    fireEvent.click(await screen.findByRole('button', { name: 'Chăm sóc thường xuyên' }))

    expect(await screen.findByText(/Đang mở/)).toBeInTheDocument()
    expect(screen.getByText(/Đã được hợp đồng tham chiếu/)).toBeInTheDocument()
    expect(await screen.findByText(/HD-009/)).toBeInTheDocument()
  })

  it('FR_035_taoPhienBanDonGia_guiGiaVaNgayHieuLuc', async () => {
    api.on('POST', '/services/3/price-versions', json(201, { id: 3, unitPrice: 6000000, effectiveFrom: '2026-12-01' }))
    renderPage()
    fireEvent.click(await screen.findByRole('button', { name: 'Chăm sóc thường xuyên' }))
    await screen.findByText(/Đang mở/)

    fireEvent.click(screen.getByRole('button', { name: 'Thêm phiên bản đơn giá' }))
    fireEvent.click(screen.getByRole('button', { name: 'Lưu phiên bản đơn giá' }))
    expect(await screen.findByText('Nhập đơn giá')).toBeInTheDocument()

    fireEvent.change(screen.getByLabelText('Đơn giá'), { target: { value: '6000000' } })
    // Demo 2026-11-25: ô tiền dạng xxx.xxx.xxx đ
    expect(screen.getByLabelText('Đơn giá')).toHaveValue('6.000.000')
    fireEvent.change(screen.getByLabelText('Hiệu lực từ'), { target: { value: '2026-12-01' } })
    fireEvent.click(screen.getByRole('button', { name: 'Lưu phiên bản đơn giá' }))

    await waitFor(() => expect(api.calls('POST', '/services/3/price-versions')).toHaveLength(1))
    expect(JSON.parse(api.calls('POST', '/services/3/price-versions')[0][1].body)).toEqual({
      unitPrice: 6000000,
      effectiveFrom: '2026-12-01',
    })
  })

  it('FR_035_409ChongPhienBan_hienLoiTrongKhung', async () => {
    api.on(
      'POST',
      '/services/3/price-versions',
      problem(409, 'PRICE_VERSION_OVERLAP', { detail: 'Chồng lên phiên bản đã có' }),
    )
    renderPage()
    fireEvent.click(await screen.findByRole('button', { name: 'Chăm sóc thường xuyên' }))
    await screen.findByText(/Đang mở/)
    fireEvent.click(screen.getByRole('button', { name: 'Thêm phiên bản đơn giá' }))
    fireEvent.change(screen.getByLabelText('Đơn giá'), { target: { value: '6000000' } })
    fireEvent.change(screen.getByLabelText('Hiệu lực từ'), { target: { value: '2026-03-01' } })
    fireEvent.click(screen.getByRole('button', { name: 'Lưu phiên bản đơn giá' }))

    expect(await screen.findByText('Chồng lên phiên bản đã có')).toBeInTheDocument()
  })

  it('FR_034_ngungHieuLuc_canLyDo_guiIfMatchTheoVersion', async () => {
    api.on('POST', '/services/3/deactivate', json(200, {}))
    renderPage()
    fireEvent.click(await screen.findByRole('button', { name: 'Chăm sóc thường xuyên' }))
    await screen.findByText(/Đang mở/)

    fireEvent.click(screen.getByRole('button', { name: 'Ngừng hiệu lực dịch vụ' }))
    fireEvent.click(screen.getByRole('button', { name: 'Xác nhận ngừng hiệu lực' }))
    expect(await screen.findByText('Nhập lý do')).toBeInTheDocument()

    fireEvent.change(screen.getByLabelText('Lý do'), { target: { value: 'Không còn cung cấp' } })
    fireEvent.click(screen.getByRole('button', { name: 'Xác nhận ngừng hiệu lực' }))
    await waitFor(() => expect(api.calls('POST', '/services/3/deactivate')).toHaveLength(1))
    expect(api.calls('POST', '/services/3/deactivate')[0][1].headers['If-Match']).toBe('"4"')
  })

  it('FR_034_taoDichVu_dichVuChamSocBatBuocMuc', async () => {
    api.on('POST', '/services', json(201, CARE))
    renderPage()
    fireEvent.click(await screen.findByRole('button', { name: 'Tạo dịch vụ' }))
    const dialog = screen.getByRole('dialog')
    fireEvent.change(within(dialog).getByLabelText('Tên dịch vụ'), { target: { value: 'Chăm sóc cơ bản' } })
    fireEvent.change(within(dialog).getByLabelText('Đơn vị'), { target: { value: 'tháng' } })
    fireEvent.change(within(dialog).getByLabelText('Loại dịch vụ'), { target: { value: 'CARE' } })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Tháng' }))
    fireEvent.click(within(dialog).getByRole('button', { name: 'Lưu dịch vụ' }))
    expect(await within(dialog).findByText('Chọn mức chăm sóc của dịch vụ chăm sóc')).toBeInTheDocument()
    expect(api.calls('POST', '/services')).toHaveLength(0)

    fireEvent.click(within(dialog).getByRole('button', { name: 'Cơ bản' }))
    fireEvent.click(within(dialog).getByRole('button', { name: 'Lưu dịch vụ' }))
    await waitFor(() => expect(api.calls('POST', '/services')).toHaveLength(1))
    expect(JSON.parse(api.calls('POST', '/services')[0][1].body)).toEqual({
      type: 'CARE',
      name: 'Chăm sóc cơ bản',
      unit: 'tháng',
      billingPeriod: 'MONTH',
      careLevelCode: 'BASIC',
    })
  })

  it('FR_034_403_hienKhongCoQuyenXem', async () => {
    api.on('GET', '/services', problem(403, 'PERMISSION_DENIED'))
    renderPage()
    expect(await screen.findByText(/Bạn không có quyền xem/)).toBeInTheDocument()
  })

  // Mục 15 việc để sau BF-01 (Q-477): dịch vụ chăm sóc theo mức ghi danh sách việc của mức, mỗi dòng một việc; chỉ để hiển
  // thị ở phiếu đánh giá đầu vào và form hợp đồng
  it('Q_477_suaDanhSachViecCuaMuc_guiIncludedTasks', async () => {
    api.on('PUT', '/services/3', json(200, CARE))
    render(<ServiceSheet service={{ ...CARE, includedTasks: 'Hỗ trợ tắm rửa' }} onClose={() => {}} onDone={() => {}} />)
    const dialog = await screen.findByRole('dialog')
    const tasks = within(dialog).getByLabelText(/^Danh sách việc của mức/)
    expect(tasks).toHaveValue('Hỗ trợ tắm rửa')
    fireEvent.change(tasks, { target: { value: 'Hỗ trợ tắm rửa\nNhắc uống thuốc' } })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Lưu dịch vụ' }))

    await waitFor(() => expect(api.calls('PUT', '/services/3')).toHaveLength(1))
    expect(JSON.parse(api.calls('PUT', '/services/3')[0][1].body).includedTasks).toBe('Hỗ trợ tắm rửa\nNhắc uống thuốc')
  })

  it('Q_477_dichVuKhacChamSoc_khongCoODanhSachViec', async () => {
    render(<ServiceSheet service={MEAL} onClose={() => {}} onDone={() => {}} />)
    const dialog = await screen.findByRole('dialog')
    expect(within(dialog).queryByLabelText(/^Danh sách việc của mức/)).toBeNull()
  })

  it('Q_477_chiTiet_hienDanhSachViec', async () => {
    render(
      <ServiceDetail
        service={{ ...CARE, includedTasks: 'Hỗ trợ tắm rửa\nNhắc uống thuốc' }}
        canUpdate
        onChanged={() => {}}
        onEdit={() => {}}
        Title="h2"
        Description="p"
      />,
    )
    const list = await screen.findByRole('list', { name: 'Danh sách việc của mức' })
    expect(within(list).getAllByRole('listitem').map((li) => li.textContent)).toEqual(['Hỗ trợ tắm rửa', 'Nhắc uống thuốc'])
  })
})

// Phương án A (chủ dự án chọn 2026-11-29): nhóm theo loại, tìm kiếm, lọc loại, tab trạng thái, cột đơn giá hiện hành
describe('ServicesPage danh sách', () => {
  const FEE = {
    id: 6,
    type: 'RESIDENCY_FEE',
    name: 'Phí lưu trú phòng đôi',
    unit: 'tháng',
    billingPeriod: 'MONTH',
    status: 'ACTIVE',
    version: 1,
    currentUnitPrice: 2500000,
    currentPriceFrom: '2026-01-01',
  }
  const OLD = {
    id: 7,
    type: 'CONSUMABLE',
    name: 'Tã loại cũ',
    unit: 'miếng',
    billingPeriod: 'UNIT',
    status: 'INACTIVE',
    version: 2,
  }
  const CARE_PRICED = { ...CARE, currentUnitPrice: 4500000, currentPriceFrom: '2026-07-01' }

  beforeEach(() => {
    api.on('GET', '/services', json(200, [CARE_PRICED, MEAL, FEE, OLD]))
  })

  it('nhomTheoLoai_bangKieuGrid_coCotDonGiaHienHanh', async () => {
    renderPage()
    await screen.findByRole('button', { name: 'Chăm sóc thường xuyên' })
    const table = screen.getByRole('table', { name: 'Danh mục dịch vụ' })
    expect(table.closest('[data-slot="table-container"]')).toHaveAttribute('data-variant', 'grid')
    expect(within(table).getByRole('columnheader', { name: 'Đơn giá hiện hành' })).toBeInTheDocument()
    expect(within(table).queryByRole('columnheader', { name: 'Loại' })).toBeNull()
    expect(within(table).getByText('Chăm sóc')).toBeInTheDocument()
    expect(within(table).getByText('Phí lưu trú')).toBeInTheDocument()
    expect(within(table).getByText(/4\.500\.000/)).toBeInTheDocument()
    expect(within(table).getByText('Từ 01/07/2026')).toBeInTheDocument()
    expect(within(table).getByText('Chưa có đơn giá')).toBeInTheDocument()
  })

  it('tinhTheo_ghiMotLan_khongLapChu', async () => {
    renderPage()
    await screen.findByRole('button', { name: 'Chăm sóc thường xuyên' })
    const table = screen.getByRole('table', { name: 'Danh mục dịch vụ' })
    expect(within(table).queryByText('Tháng')).toBeNull()
    expect(within(table).getAllByText('tháng').length).toBeGreaterThan(0)
  })

  it('macDinhHienDichVuHieuLuc_moiDongDeuGhiTrangThai', async () => {
    renderPage()
    await screen.findByRole('button', { name: 'Chăm sóc thường xuyên' })
    const table = screen.getByRole('table', { name: 'Danh mục dịch vụ' })
    // Mỗi dòng ghi trạng thái: 3 dịch vụ hiệu lực, không có ô trống
    expect(within(table).getAllByText('Hiệu lực')).toHaveLength(3)
    expect(screen.queryByRole('button', { name: 'Tã loại cũ' })).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Ngừng hiệu lực' }))
    expect(await screen.findByRole('button', { name: 'Tã loại cũ' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Chăm sóc thường xuyên' })).toBeNull()
    expect(
      within(screen.getByRole('table', { name: 'Danh mục dịch vụ' })).getByText('Ngừng hiệu lực'),
    ).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Tất cả' }))
    expect(await screen.findByRole('button', { name: 'Chăm sóc thường xuyên' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Tã loại cũ' })).toBeInTheDocument()
  })

  it('timKiemVaLocTheoLoai', async () => {
    renderPage()
    await screen.findByRole('button', { name: 'Chăm sóc thường xuyên' })
    fireEvent.change(screen.getByLabelText('Tìm dịch vụ'), { target: { value: 'LUU TRU' } })
    expect(screen.getByRole('button', { name: 'Phí lưu trú phòng đôi' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Chăm sóc thường xuyên' })).toBeNull()
    fireEvent.change(screen.getByLabelText('Tìm dịch vụ'), { target: { value: '' } })
    fireEvent.change(screen.getByLabelText('Loại'), { target: { value: 'MEAL' } })
    expect(screen.getByRole('button', { name: 'Bữa ăn' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Phí lưu trú phòng đôi' })).toBeNull()
  })

  it('khungChiTiet_nauDonGiaHienHanhVaBangPhienBan', async () => {
    renderPage()
    fireEvent.click(await screen.findByRole('button', { name: 'Chăm sóc thường xuyên' }))
    await screen.findByText(/Đang mở/)
    expect(screen.getAllByText('Đơn giá hiện hành').length).toBeGreaterThan(1)
    const versions = screen.getByRole('table', { name: 'Phiên bản đơn giá' })
    expect(versions.closest('[data-slot="table-container"]')).toHaveAttribute('data-variant', 'grid')
    expect(within(versions).getByRole('columnheader', { name: 'Đơn giá' })).toBeInTheDocument()
  })
})
