import { afterEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import { json, mockRoutes, problem } from '@/test/fetchRoutes'
import { HeldBelongings } from './HeldBelongings'

const catalogs = {
  typeName: (id) => (id === 2 ? 'Điện thoại' : `Loại #${id}`),
  locationName: (id) => (id === 21 ? 'Kho tầng 2' : 'Không ghi vị trí'),
}

describe('HeldBelongings (013 T015, FR-014a)', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('FR_014a_doCoGiaTriNhanVienDangGiu', async () => {
    const api = mockRoutes()
    api.on(
      'GET',
      '/staff/15/held-belongings',
      json(200, [
        {
          id: 90,
          residentId: 7,
          typeId: 2,
          description: 'Điện thoại Nokia',
          quantity: 1,
          status: 'HELD',
          holder: 'STAFF',
          storageLocationId: 21,
          version: 1,
        },
      ]),
    )
    render(<HeldBelongings catalogs={catalogs} />)
    fireEvent.change(screen.getByLabelText('Mã nhân viên'), { target: { value: '15' } })
    fireEvent.click(screen.getByRole('button', { name: 'Xem đồ đang giữ' }))

    expect(await screen.findByText('Điện thoại Nokia')).toBeInTheDocument()
    expect(screen.getByText('Kho tầng 2')).toBeInTheDocument()
    expect(screen.getByText('Đang giữ')).toBeInTheDocument()
  })

  // Hoàn thiện BF-14 (2026-11-23): mở từ nhắc hết ca thì tải ngay đồ của nhân viên đó
  it('FR_014a_moTuThongBao_taiNgayTheoMaNhanVien', async () => {
    const api = mockRoutes()
    api.on(
      'GET',
      '/staff/41/held-belongings',
      json(200, [{ id: 90, typeId: 1, description: 'Điện thoại Nokia', quantity: 1, status: 'HELD', version: 1 }]),
    )
    render(<HeldBelongings catalogs={catalogs} initialStaffId={41} />)
    expect(await screen.findByText('Điện thoại Nokia')).toBeInTheDocument()
    expect(screen.getByLabelText('Mã nhân viên')).toHaveValue('41')
  })

  it('FR_029_403_baoKhongCoQuyen', async () => {
    const api = mockRoutes()
    api.on(
      'GET',
      '/staff/16/held-belongings',
      problem(403, 'FORBIDDEN', { detail: 'Không có quyền xem đồ người khác đang giữ.' }),
    )
    render(<HeldBelongings catalogs={catalogs} />)
    fireEvent.change(screen.getByLabelText('Mã nhân viên'), { target: { value: '16' } })
    fireEvent.click(screen.getByRole('button', { name: 'Xem đồ đang giữ' }))
    expect(await screen.findByText('Không có quyền xem đồ người khác đang giữ.')).toBeInTheDocument()
  })

  // Q-503 (test luồng BF-14 2026-12-04): chọn theo tên trong danh sách người giữ được, chọn là tải ngay, có cột người cao tuổi
  it('Q_503_chonNguoiGiuTheoTen_taiNgay_coTenNguoiCaoTuoi', async () => {
    const api = mockRoutes()
    api.on(
      'GET',
      '/belongings/custodians',
      json(200, [{ staffId: 15, fullName: 'Lê Văn Giữ', position: 'Điều dưỡng' }]),
    )
    api.on(
      'GET',
      '/staff/15/held-belongings',
      json(200, [
        {
          id: 90,
          residentName: 'Nguyễn Thị Lan',
          typeId: 2,
          description: 'Điện thoại Nokia',
          quantity: 1,
          status: 'HELD',
          version: 1,
        },
      ]),
    )
    render(<HeldBelongings catalogs={catalogs} />)
    fireEvent.change(await screen.findByLabelText('Nhân viên'), { target: { value: '15' } })
    expect(screen.queryByLabelText('Mã nhân viên')).not.toBeInTheDocument()
    expect(await screen.findByText('Điện thoại Nokia')).toBeInTheDocument()
    expect(screen.getByText('Nguyễn Thị Lan')).toBeInTheDocument()
  })

  // Q-503: không mở từ thông báo thì xem sẵn đồ của chính mình ("Tôi")
  it('Q_503_moSanDoCuaChinhMinh', async () => {
    const api = mockRoutes()
    api.on('GET', '/me', json(200, { staffId: 15, fullName: 'Lê Văn Giữ' }))
    api.on(
      'GET',
      '/belongings/custodians',
      json(200, [{ staffId: 15, fullName: 'Lê Văn Giữ', position: 'Điều dưỡng' }]),
    )
    api.on('GET', '/staff/15/held-belongings', json(200, []))
    render(<HeldBelongings catalogs={catalogs} />)
    expect(await screen.findByText('Bạn không giữ đồ có giá trị nào.')).toBeInTheDocument()
    expect(screen.getByLabelText('Nhân viên')).toHaveValue('15')
    expect(screen.getByRole('option', { name: 'Tôi (Lê Văn Giữ)' })).toBeInTheDocument()
  })
})
