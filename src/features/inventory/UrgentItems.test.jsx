import { beforeEach, describe, expect, it } from 'vitest'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { json, mockRoutes, problem } from '@/test/fetchRoutes'
import { PermissionsProvider } from '@/common/permissions/permissions'
import { ProcurementRequestsPage } from './ProcurementRequestsPage'

// 019 FR-008e (Q-464, BR-M11-24): bảng Hàng được phép mua gấp của từng bộ phận. Quản lý viện thêm, sửa, ngừng hiệu lực,
// bật lại; Phụ trách bộ phận, Kế toán chỉ xem. Nút theo allowedCommands của backend.

let api

const ITEMS = [
  {
    id: 11,
    departmentId: 3,
    name: 'Gas bếp',
    type: 'INGREDIENT',
    maxAmount: 500000,
    note: 'Dùng khi hết gas',
    status: 'ACTIVE',
    version: 0,
    allowedCommands: ['update', 'deactivate'],
  },
  {
    id: 12,
    departmentId: 3,
    name: 'Thông tắc cống',
    type: 'SERVICE',
    maxAmount: 800000,
    status: 'ACTIVE',
    version: 2,
    allowedCommands: ['update', 'deactivate'],
  },
  {
    id: 13,
    departmentId: 3,
    name: 'Muối cũ',
    type: 'INGREDIENT',
    maxAmount: 100000,
    status: 'INACTIVE',
    version: 3,
    allowedCommands: ['activate'],
  },
]

function permissions(list) {
  api.on(
    'GET',
    '/me/permissions',
    json(
      200,
      list.map(([fn, operation]) => ({ function: fn, operation })),
    ),
  )
}

const VIEW = [['PURCHASE_REQUEST', 'VIEW']]

beforeEach(() => {
  api = mockRoutes()
  api.on('GET', '/procurement-requests', json(200, []))
  api.on('GET', '/procurement-urgent-items', json(200, ITEMS))
  api.on(
    'GET',
    '/departments',
    json(200, [
      { id: 2, name: 'Y tế', active: true },
      { id: 3, name: 'Bếp', active: true },
    ]),
  )
})

async function openSheet(role) {
  render(
    <PermissionsProvider>
      <ProcurementRequestsPage role={role} />
    </PermissionsProvider>,
  )
  fireEvent.click(await screen.findByRole('button', { name: 'Hàng được phép mua gấp' }))
  return screen.findByRole('dialog', { name: 'Hàng được phép mua gấp' })
}

describe('Hàng được phép mua gấp', () => {
  it('Q464_quanLyVienThayBangKieuGrid_coNutThemVaSua', async () => {
    permissions(VIEW)
    const sheet = await openSheet('NURSING_HOME_MANAGER')
    const table = await within(sheet).findByRole('table', { name: 'Hàng được phép mua gấp' })
    expect(table.closest('[data-slot="table-container"]')).toHaveAttribute('data-variant', 'grid')
    const gas = within(table).getByRole('row', { name: /Gas bếp/ })
    expect(gas).toHaveTextContent('Nguyên liệu')
    expect(gas).toHaveTextContent('Bếp')
    expect(gas).toHaveTextContent('500.000 đ')
    expect(gas).toHaveTextContent('Hiệu lực')
    expect(within(table).getByRole('row', { name: /Thông tắc cống/ })).toHaveTextContent('Dịch vụ sửa chữa, bảo trì')
    expect(within(table).getByRole('row', { name: /Muối cũ/ })).toHaveTextContent('Ngừng hiệu lực')
    expect(within(sheet).getByRole('button', { name: 'Thêm mục' })).toBeInTheDocument()
    expect(within(sheet).getByRole('button', { name: 'Sửa Gas bếp' })).toBeInTheDocument()
    expect(within(sheet).getByRole('button', { name: 'Ngừng hiệu lực Gas bếp' })).toBeInTheDocument()
    expect(within(sheet).getByRole('button', { name: 'Bật lại Muối cũ' })).toBeInTheDocument()
  })

  it('Q464_phuTrachBoPhanChiXem_khongCoNutQuanLy', async () => {
    permissions(VIEW)
    api.on(
      'GET',
      '/procurement-urgent-items',
      json(
        200,
        ITEMS.map((item) => ({ ...item, allowedCommands: [] })),
      ),
    )
    const sheet = await openSheet('KITCHEN_STAFF')
    await within(sheet).findByRole('table', { name: 'Hàng được phép mua gấp' })
    expect(within(sheet).queryByRole('button', { name: 'Thêm mục' })).not.toBeInTheDocument()
    expect(within(sheet).queryByRole('button', { name: /^Sửa / })).not.toBeInTheDocument()
    expect(within(sheet).queryByRole('button', { name: /^Ngừng hiệu lực / })).not.toBeInTheDocument()
  })

  it('Q464_themMuc_guiBoPhanTenLoaiHanMuc_kiemTraTruocKhiGui', async () => {
    permissions(VIEW)
    api.on('POST', '/procurement-urgent-items', json(201, { ...ITEMS[0], id: 14, name: 'Gas bếp 12 kg' }))
    const sheet = await openSheet('NURSING_HOME_MANAGER')
    await within(sheet).findByRole('table', { name: 'Hàng được phép mua gấp' })
    fireEvent.click(within(sheet).getByRole('button', { name: 'Thêm mục' }))
    fireEvent.click(within(sheet).getByRole('button', { name: 'Lưu mục' }))
    expect(await within(sheet).findByText('Chọn bộ phận')).toBeInTheDocument()
    expect(within(sheet).getByText('Nhập tên hàng hoặc dịch vụ')).toBeInTheDocument()
    expect(within(sheet).getByText('Chọn loại')).toBeInTheDocument()
    expect(within(sheet).getByText('Nhập hạn mức lớn hơn 0')).toBeInTheDocument()
    expect(api.calls('POST', '/procurement-urgent-items')).toHaveLength(0)

    fireEvent.change(within(sheet).getByLabelText('Bộ phận của mục'), { target: { value: '3' } })
    fireEvent.change(within(sheet).getByLabelText('Tên hàng hoặc dịch vụ'), { target: { value: 'Gas bếp 12 kg' } })
    fireEvent.click(within(sheet).getByRole('button', { name: 'Nguyên liệu' }))
    fireEvent.change(within(sheet).getByLabelText('Hạn mức mỗi lần (đồng)'), { target: { value: '600000' } })
    expect(within(sheet).getByLabelText('Hạn mức mỗi lần (đồng)')).toHaveValue('600.000')
    fireEvent.change(within(sheet).getByLabelText('Ghi chú (không bắt buộc)'), { target: { value: 'Hết gas' } })
    fireEvent.click(within(sheet).getByRole('button', { name: 'Lưu mục' }))
    await waitFor(() => expect(api.calls('POST', '/procurement-urgent-items')).toHaveLength(1))
    const [, init] = api.calls('POST', '/procurement-urgent-items')[0]
    expect(JSON.parse(init.body)).toEqual({
      departmentId: 3,
      name: 'Gas bếp 12 kg',
      type: 'INGREDIENT',
      maxAmount: 600000,
      note: 'Hết gas',
    })
    expect(new Headers(init.headers).get('Idempotency-Key')).toBeTruthy()
  })

  it('Q464_themMucTrung_hienLoiTrongKhung_giuGiaTriDaGo', async () => {
    permissions(VIEW)
    api.on(
      'POST',
      '/procurement-urgent-items',
      problem(409, 'URGENT_ITEM_DUPLICATE', { detail: 'Bộ phận đã có mục trùng tên' }),
    )
    const sheet = await openSheet('NURSING_HOME_MANAGER')
    await within(sheet).findByRole('table', { name: 'Hàng được phép mua gấp' })
    fireEvent.click(within(sheet).getByRole('button', { name: 'Thêm mục' }))
    fireEvent.change(within(sheet).getByLabelText('Bộ phận của mục'), { target: { value: '3' } })
    fireEvent.change(within(sheet).getByLabelText('Tên hàng hoặc dịch vụ'), { target: { value: 'Gas bếp' } })
    fireEvent.click(within(sheet).getByRole('button', { name: 'Nguyên liệu' }))
    fireEvent.change(within(sheet).getByLabelText('Hạn mức mỗi lần (đồng)'), { target: { value: '500000' } })
    fireEvent.click(within(sheet).getByRole('button', { name: 'Lưu mục' }))
    expect(await within(sheet).findByText('Bộ phận đã có mục trùng tên')).toBeInTheDocument()
    expect(within(sheet).getByLabelText('Tên hàng hoặc dịch vụ')).toHaveValue('Gas bếp')
  })

  it('Q464_suaMuc_dienSanVaGuiIfMatchTheoPhienBan_khongDoiBoPhan', async () => {
    permissions(VIEW)
    api.on('PUT', '/procurement-urgent-items/12', json(200, {}))
    const sheet = await openSheet('NURSING_HOME_MANAGER')
    await within(sheet).findByRole('table', { name: 'Hàng được phép mua gấp' })
    fireEvent.click(within(sheet).getByRole('button', { name: 'Sửa Thông tắc cống' }))
    expect(within(sheet).getByLabelText('Tên hàng hoặc dịch vụ')).toHaveValue('Thông tắc cống')
    expect(within(sheet).getByLabelText('Hạn mức mỗi lần (đồng)')).toHaveValue('800.000')
    expect(within(sheet).getByLabelText('Bộ phận của mục')).toBeDisabled()
    fireEvent.change(within(sheet).getByLabelText('Hạn mức mỗi lần (đồng)'), { target: { value: '900000' } })
    fireEvent.click(within(sheet).getByRole('button', { name: 'Lưu mục' }))
    await waitFor(() => expect(api.calls('PUT', '/procurement-urgent-items/12')).toHaveLength(1))
    const [, init] = api.calls('PUT', '/procurement-urgent-items/12')[0]
    expect(new Headers(init.headers).get('If-Match')).toBe('"2"')
    expect(JSON.parse(init.body)).toMatchObject({
      departmentId: 3,
      name: 'Thông tắc cống',
      type: 'SERVICE',
      maxAmount: 900000,
    })
  })

  it('Q464_ngungHieuLucVaBatLai_guiIfMatch', async () => {
    permissions(VIEW)
    api.on('POST', '/procurement-urgent-items/11/deactivate', json(200, {}))
    api.on('POST', '/procurement-urgent-items/13/activate', json(200, {}))
    const sheet = await openSheet('NURSING_HOME_MANAGER')
    await within(sheet).findByRole('table', { name: 'Hàng được phép mua gấp' })
    fireEvent.click(within(sheet).getByRole('button', { name: 'Ngừng hiệu lực Gas bếp' }))
    await waitFor(() => expect(api.calls('POST', '/procurement-urgent-items/11/deactivate')).toHaveLength(1))
    expect(
      new Headers(api.calls('POST', '/procurement-urgent-items/11/deactivate')[0][1].headers).get('If-Match'),
    ).toBe('"0"')
    fireEvent.click(within(sheet).getByRole('button', { name: 'Bật lại Muối cũ' }))
    await waitFor(() => expect(api.calls('POST', '/procurement-urgent-items/13/activate')).toHaveLength(1))
    expect(new Headers(api.calls('POST', '/procurement-urgent-items/13/activate')[0][1].headers).get('If-Match')).toBe(
      '"3"',
    )
  })

  it('Q464_khongCoQuyenXemBang_hienLoiCuaBackend', async () => {
    permissions(VIEW)
    api.on(
      'GET',
      '/procurement-urgent-items',
      problem(403, 'PERMISSION_DENIED', { detail: 'Chỉ Phụ trách bộ phận xem' }),
    )
    const sheet = await openSheet('NURSING_STAFF')
    expect(await within(sheet).findByText('Chỉ Phụ trách bộ phận xem')).toBeInTheDocument()
    expect(within(sheet).queryByRole('table')).not.toBeInTheDocument()
  })
})
