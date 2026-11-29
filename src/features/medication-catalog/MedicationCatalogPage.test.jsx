import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import { json, mockRoutes, problem } from '@/test/fetchRoutes'
import { MedicationCatalogPage } from './MedicationCatalogPage'

// 006 màn Danh mục thuốc theo api-006 đã dịch: tra danh mục (FR-001, FR-003), sửa kèm If-Match, Ngừng hiệu lực kèm lý do
// (FR-002).

let api

const AMLODIPIN = {
  id: 2,
  name: 'Amlodipin',
  concentration: '5mg',
  dosageForm: 'Viên nang',
  defaultRoute: 'Uống',
  usageUnit: 'viên',
  allergenIds: [201],
  beforeWindowMinutes: 60,
  afterWindowMinutes: 60,
  specialControl: false,
  active: true,
}

beforeEach(() => {
  api = mockRoutes()
  api.on('GET', '/medications', json(200, [AMLODIPIN]))
})

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('MedicationCatalogPage', () => {
  it('FR_003_traDanhMuc_hienDauThuocKhongKeDon_khongCoCanhBaoMucVatPham', async () => {
    render(<MedicationCatalogPage role="DOCTOR" />)

    expect(await screen.findByText('Amlodipin')).toBeInTheDocument()
    expect(screen.getByText('5mg')).toBeInTheDocument()
    expect(screen.getByText('Thuốc không kê đơn')).toBeInTheDocument()
    expect(screen.queryByText('Chưa có mục vật phẩm viện')).not.toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Hiệu lực' }))
    await screen.findByText('Amlodipin')
    const [url] = api.calls('GET', '/medications').at(-1)
    expect(new URL(url, 'http://localhost').searchParams.get('active')).toBe('true')
  })

  it('FR_001_403_hienLoiVaKhongHienThuocMau', async () => {
    api.on('GET', '/medications', problem(403, 'FORBIDDEN'))
    render(<MedicationCatalogPage role="DOCTOR" />)
    expect(await screen.findByText('Không có quyền thực hiện')).toBeInTheDocument()
    expect(screen.queryByText('Paracetamol')).toBeNull()
    expect(screen.queryByText('Morphin sulfat')).toBeNull()
  })

  it('FR_001_danhMucRong_khongHienThuocMau', async () => {
    api.on('GET', '/medications', json(200, []))
    render(<MedicationCatalogPage role="DOCTOR" />)
    await vi.waitFor(() => expect(api.calls('GET', '/medications')).toHaveLength(1))
    await new Promise((r) => setTimeout(r, 50))
    expect(screen.queryByText('Paracetamol')).toBeNull()
  })

  it('FR_002_sua_layETagCuaThuocTruocKhiGui', async () => {
    api.on('GET', '/medications/2', json(200, AMLODIPIN, { ETag: '"3"' }))
    api.on('PUT', '/medications/2', json(200, AMLODIPIN))
    render(<MedicationCatalogPage role="NURSING_HOME_MANAGER" />)

    fireEvent.click(await screen.findByTitle('Sửa thông tin thuốc'))
    fireEvent.change(screen.getByLabelText('Hàm lượng *'), { target: { value: '10mg' } })
    fireEvent.click(screen.getByRole('button', { name: 'Lưu thay đổi' }))

    await vi.waitFor(() => expect(api.calls('PUT', '/medications/2')).toHaveLength(1))
    const [, init] = api.calls('PUT', '/medications/2')[0]
    expect(init.headers['If-Match']).toBe('"3"')
    expect(JSON.parse(init.body)).toMatchObject({ name: 'Amlodipin', concentration: '10mg', allergenIds: [201] })
  })

  it('FR_002_ngungHieuLuc_guiLyDo', async () => {
    api.on('POST', '/medications/2/deactivate', json(200, { ...AMLODIPIN, active: false }))
    render(<MedicationCatalogPage role="NURSING_HOME_MANAGER" />)

    fireEvent.click(await screen.findByTitle('Ngừng hiệu lực thuốc'))
    fireEvent.change(screen.getByLabelText('Lý do ngừng hiệu lực *'), { target: { value: 'Ngừng phân phối' } })
    fireEvent.click(screen.getByRole('button', { name: 'Xác nhận ngừng' }))

    await vi.waitFor(() => expect(api.calls('POST', '/medications/2/deactivate')).toHaveLength(1))
    const [, init] = api.calls('POST', '/medications/2/deactivate')[0]
    expect(JSON.parse(init.body)).toEqual({ reason: 'Ngừng phân phối' })
  })

  it('FR_001_danhMucThuoc_hienTenHoatChatThayViMa_vaThemMoiBangTen', async () => {
    api.on(
      'GET',
      '/catalogs/allergens',
      json(200, [
        { id: 201, name: 'Hoạt chất Amlodipin', group: 'ACTIVE_INGREDIENT', status: 'ACTIVE' },
        { id: 202, name: 'Paracetamol', group: 'ACTIVE_INGREDIENT', status: 'ACTIVE' },
      ]),
    )
    api.on(
      'POST',
      '/catalogs/allergens',
      json(201, { id: 9106, name: 'Losartan', group: 'ACTIVE_INGREDIENT', status: 'ACTIVE' }),
    )
    api.on('POST', '/medications', json(201, { ...AMLODIPIN, id: 9, name: 'Cozaar', allergenIds: [9106] }))

    render(<MedicationCatalogPage role="NURSING_HOME_MANAGER" />)
    expect(await screen.findByText('Hoạt chất Amlodipin')).toBeInTheDocument()
    expect(screen.queryByText('201')).toBeNull()

    fireEvent.click(screen.getByRole('button', { name: /Thêm thuốc/ }))
    fireEvent.change(screen.getByLabelText('Tên thuốc *'), { target: { value: 'Cozaar' } })
    fireEvent.change(screen.getByLabelText('Hàm lượng *'), { target: { value: '50mg' } })
    fireEvent.change(screen.getByLabelText('Dạng bào chế *'), { target: { value: 'Viên nén' } })

    fireEvent.change(screen.getByLabelText('Tên hoạt chất mới'), { target: { value: 'Losartan' } })
    fireEvent.click(screen.getByRole('button', { name: 'Thêm hoạt chất' }))
    await screen.findByRole('button', { name: 'Bỏ Losartan' })
    expect(api.calls('POST', '/catalogs/allergens')).toHaveLength(1)
    expect(JSON.parse(api.calls('POST', '/catalogs/allergens')[0][1].body)).toEqual({
      name: 'Losartan',
      group: 'ACTIVE_INGREDIENT',
    })

    fireEvent.click(screen.getAllByRole('button', { name: 'Thêm thuốc' }).at(-1))
    await vi.waitFor(() => expect(api.calls('POST', '/medications')).toHaveLength(1))
    expect(JSON.parse(api.calls('POST', '/medications')[0][1].body).allergenIds).toEqual([9106])
  })

  it('FR_002_bacSiCoQuyenThemSuaNgungThuoc_dieuDuongChiXem', async () => {
    const { rerender } = render(<MedicationCatalogPage role="DOCTOR" />)
    expect(await screen.findByText('Amlodipin')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Thêm thuốc/ })).toBeInTheDocument()
    expect(screen.getByTitle('Sửa thông tin thuốc')).toBeInTheDocument()
    expect(screen.getByTitle('Ngừng hiệu lực thuốc')).toBeInTheDocument()

    rerender(<MedicationCatalogPage role="NURSING_STAFF" />)
    expect(screen.queryByRole('button', { name: /Thêm thuốc/ })).toBeNull()
    expect(screen.queryByTitle('Sửa thông tin thuốc')).toBeNull()
    expect(screen.getByText(/\(Chỉ xem\)/)).toBeInTheDocument()
  })
})
