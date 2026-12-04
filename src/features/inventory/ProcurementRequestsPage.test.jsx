import { beforeEach, describe, expect, it } from 'vitest'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { json, mockRoutes, problem } from '@/test/fetchRoutes'
import { PermissionsProvider } from '@/common/permissions/permissions'
import { ProcurementRequestsPage } from './ProcurementRequestsPage'

// 019 T008 màn web (US7; FR-008 → FR-008d; bố cục duyệt 2026-11-09 mục (8)): bảng yêu cầu mua sắm lọc theo trạng thái
// kèm số đếm; khung chi tiết có nút theo allowedCommands của backend (api-019 bổ sung 2026-11-10); lập, sửa Nháp bằng Sheet.

let api

const INGREDIENT = {
  id: 41,
  departmentId: 3,
  type: 'INGREDIENT',
  reason: 'Hết gạo cho tuần sau',
  neededOn: '2026-11-12',
  lines: [
    { id: 41000001, name: 'Gạo', quantity: 50, estimatedUnitPrice: 30000 },
    { id: 41000002, name: 'Thịt', quantity: 20, estimatedUnitPrice: 25000 },
  ],
  estimatedTotal: 2000000,
  status: 'PENDING_APPROVAL',
  linkedSourceTotal: 0,
  received: null,
  version: 2,
  allowedCommands: ['approve', 'reject'],
}

const APPROVED = {
  ...INGREDIENT,
  id: 42,
  status: 'APPROVED',
  approvedAmount: 1800000,
  allowedCommands: ['record-purchased', 'cancel'],
}
const TO_RECONCILE = {
  ...INGREDIENT,
  id: 43,
  status: 'PENDING_RECONCILIATION',
  approvedAmount: 1800000,
  actualAmount: 1850000,
  allowedCommands: ['confirm-match', 'return-for-reconciliation', 'record-discrepancy'],
}

const MEDICATION = {
  id: 44,
  departmentId: 2,
  type: 'MEDICATION',
  priority: 'URGENT',
  neededBy: '2026-11-12T01:00:00Z',
  reason: 'Amlodipin sắp hết',
  lines: [
    {
      id: 44000001,
      name: 'Amlodipin',
      quantity: 30,
      estimatedUnitPrice: 2000,
      residentId: 5,
      prescriptionId: 91,
      activeIngredient: 'Amlodipin',
      strength: '5 mg',
      dosageForm: 'Viên nén',
      unit: 'viên',
    },
  ],
  estimatedTotal: 60000,
  approvedAmount: 60000,
  actualAmount: 60000,
  status: 'RECONCILED',
  linkedSourceTotal: 0,
  received: true,
}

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

const LEAD = [
  ['PURCHASE_REQUEST', 'VIEW'],
  ['PURCHASE_REQUEST', 'CREATE'],
  ['PURCHASE_REQUEST', 'UPDATE'],
]

beforeEach(() => {
  api = mockRoutes()
  api.on('GET', '/procurement-requests', json(200, [INGREDIENT, APPROVED, TO_RECONCILE, MEDICATION]))
  api.on(
    'GET',
    '/departments',
    json(200, [
      { id: 2, name: 'Y tế', active: true },
      { id: 3, name: 'Bếp', active: true },
    ]),
  )
  api.on('GET', '/procurement-urgent-items', json(200, []))
  api.on(
    'GET',
    '/residents/5',
    json(200, { id: 5, profileCode: 'NCT-0005', personalInfo: { fullName: 'Nguyễn Thị Lan' }, status: 'IN_RESIDENCE' }),
  )
})

function renderPage(role) {
  render(
    <PermissionsProvider>
      <ProcurementRequestsPage role={role} />
    </PermissionsProvider>,
  )
  return screen.findByRole('table', { name: 'Yêu cầu mua sắm' })
}

function openRequest(table, name) {
  fireEvent.click(within(table).getByRole('button', { name }))
  // Dưới 1280px (jsdom không có matchMedia) khung chi tiết là Sheet
  return screen.findByRole('dialog')
}

describe('Yêu cầu mua sắm', () => {
  it('FR_008_bangYeuCau_locTheoTrangThai_tenBoPhan_choAi', async () => {
    permissions([['PURCHASE_REQUEST', 'VIEW']])
    const table = await renderPage('NURSING_HOME_MANAGER')

    // BF-18 (2026-12-04): mặc định lọc "Cần tôi xử lý" (yêu cầu có nút lệnh cho người đang xem)
    expect(screen.getByRole('button', { name: 'Cần tôi xử lý 3' })).toHaveAttribute('aria-pressed', 'true')
    expect(within(table).queryByRole('row', { name: /Yêu cầu #44/ })).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Tất cả 4' }))
    expect(screen.getByRole('button', { name: 'Chờ duyệt 1' })).toBeInTheDocument()
    const row = await within(table).findByRole('row', { name: /Yêu cầu #41/ })
    expect(row).toHaveTextContent('Nguyên liệu')
    expect(row).toHaveTextContent('Gạo, Thịt')
    expect(await within(row).findByText('Bếp')).toBeInTheDocument()
    expect(row).toHaveTextContent('2.000.000 đ')
    expect(row).toHaveTextContent('Chờ duyệt')
    expect(row).toHaveTextContent('Chờ: Quản lý viện duyệt')
    const medication = within(table).getByRole('row', { name: /Yêu cầu #44/ })
    // Q-461: loại Thuốc đã bỏ; không còn nhãn "Đã nhận"; mức ưu tiên đổi tên để khỏi lẫn với Mua gấp theo bảng
    expect(medication).toHaveTextContent('Thuốc (loại đã bỏ)')
    expect(medication).not.toHaveTextContent('Đã nhận')
    expect(medication).toHaveTextContent('Cần sớm')
    expect(screen.queryByRole('button', { name: 'Lập yêu cầu' })).not.toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Chờ đối chiếu 1' }))
    const filtered = screen.getByRole('table', { name: 'Yêu cầu mua sắm' })
    expect(within(filtered).queryByRole('row', { name: /Yêu cầu #41/ })).not.toBeInTheDocument()
    expect(within(filtered).getByRole('row', { name: /Yêu cầu #43/ })).toBeInTheDocument()
  })

  it('FR_008_quanLyVienDuyetGiam_batBuocLyDo', async () => {
    permissions([
      ['PURCHASE_REQUEST', 'VIEW'],
      ['PURCHASE_REQUEST', 'APPROVE'],
    ])
    const table = await renderPage('NURSING_HOME_MANAGER')
    api.on('POST', '/procurement-requests/41/approve', json(200, {}))
    const panel = await openRequest(table, 'Yêu cầu #41')
    expect(within(panel).getByText('Gạo')).toBeInTheDocument()
    expect(within(panel).queryByRole('button', { name: 'Gửi duyệt' })).not.toBeInTheDocument()

    fireEvent.click(within(panel).getByRole('button', { name: 'Duyệt…' }))
    fireEvent.change(within(panel).getByLabelText('Số được duyệt'), { target: { value: '1800000' } })
    fireEvent.click(within(panel).getByRole('button', { name: 'Xác nhận duyệt' }))
    expect(await within(panel).findByText('Giảm số được duyệt thì nhập lý do')).toBeInTheDocument()
    expect(api.calls('POST', '/procurement-requests/41/approve')).toHaveLength(0)

    fireEvent.change(within(panel).getByLabelText('Lý do'), { target: { value: 'Giảm theo giá chợ' } })
    fireEvent.click(within(panel).getByRole('button', { name: 'Xác nhận duyệt' }))
    await waitFor(() => expect(api.calls('POST', '/procurement-requests/41/approve')).toHaveLength(1))
    const [, init] = api.calls('POST', '/procurement-requests/41/approve')[0]
    expect(JSON.parse(init.body)).toEqual({ approvedAmount: 1800000, reason: 'Giảm theo giá chợ' })
    // Khung chi tiết (Sheet) vẫn mở nên vùng báo ngoài khung tạm bị ẩn với trình đọc màn hình; kiểm theo chữ
    expect(await screen.findByText('Đã duyệt yêu cầu #41')).toBeInTheDocument()
  })

  it('FR_008a_ghiDaMua_batBuocChungTu_vuotSoDuocDuyet_batLyDo', async () => {
    permissions(LEAD)
    const table = await renderPage('KITCHEN_STAFF')
    api.on('POST', '/files', json(201, { fileId: 701 }))
    api.on(
      'POST',
      '/procurement-requests/42/record-purchased',
      problem(422, 'REASON_REQUIRED', { detail: 'Vượt số được duyệt quá mức cho phép: cần lý do' }),
    )
    const panel = await openRequest(table, 'Yêu cầu #42')
    fireEvent.click(within(panel).getByRole('button', { name: 'Ghi đã mua…' }))
    fireEvent.change(within(panel).getByLabelText('Số tiền thực tế'), { target: { value: '2500000' } })
    // Demo 2026-11-25: ô tiền dạng xxx.xxx.xxx đ
    expect(within(panel).getByLabelText('Số tiền thực tế')).toHaveValue('2.500.000')
    fireEvent.change(within(panel).getByLabelText('Ngày mua'), { target: { value: '2026-11-05' } })
    fireEvent.change(within(panel).getByLabelText('Nhà cung cấp'), { target: { value: 'Chợ Bến Thành' } })
    fireEvent.click(within(panel).getByRole('button', { name: 'Lưu đã mua' }))
    expect(await within(panel).findByText('Chọn ảnh hóa đơn hoặc phiếu bán hàng')).toBeInTheDocument()

    const file = new File(['%PDF'], 'hoa-don.pdf', { type: 'application/pdf' })
    fireEvent.change(within(panel).getByLabelText('Chứng từ'), { target: { files: [file] } })
    fireEvent.click(within(panel).getByRole('button', { name: 'Lưu đã mua' }))
    expect(await within(panel).findByText('Vượt số được duyệt quá mức cho phép: cần lý do')).toBeInTheDocument()
    const [, init] = api.calls('POST', '/procurement-requests/42/record-purchased')[0]
    expect(JSON.parse(init.body)).toEqual({
      actualAmount: 2500000,
      purchasedOn: '2026-11-05',
      supplier: 'Chợ Bến Thành',
      receiptFileIds: [701],
    })
    // Giá trị đã gõ giữ lại sau lỗi (DESIGN.md 9.2 điểm 4)
    expect(within(panel).getByLabelText('Nhà cung cấp')).toHaveValue('Chợ Bến Thành')

    // Q-463: nhập lý do vượt rồi gửi lại thì lý do đi cùng lệnh
    api.on('POST', '/procurement-requests/42/record-purchased', json(200, {}))
    fireEvent.change(within(panel).getByLabelText(/Lý do vượt số được duyệt/), { target: { value: 'Giá thịt tăng' } })
    fireEvent.click(within(panel).getByRole('button', { name: 'Lưu đã mua' }))
    await waitFor(() => expect(api.calls('POST', '/procurement-requests/42/record-purchased')).toHaveLength(2))
    const [, again] = api.calls('POST', '/procurement-requests/42/record-purchased')[1]
    expect(JSON.parse(again.body)).toMatchObject({ actualAmount: 2500000, reason: 'Giá thịt tăng' })
  })

  it('Q463_khongVuot_khongHienOLyDoVuot', async () => {
    permissions(LEAD)
    const table = await renderPage('KITCHEN_STAFF')
    const panel = await openRequest(table, 'Yêu cầu #42')
    fireEvent.click(within(panel).getByRole('button', { name: 'Ghi đã mua…' }))
    fireEvent.change(within(panel).getByLabelText('Số tiền thực tế'), { target: { value: '1700000' } })
    expect(within(panel).queryByLabelText(/Lý do vượt số được duyệt/)).not.toBeInTheDocument()
    fireEvent.change(within(panel).getByLabelText('Số tiền thực tế'), { target: { value: '1900000' } })
    expect(within(panel).getByLabelText(/Lý do vượt số được duyệt/)).toBeInTheDocument()
  })

  it('Q463_quanLyVienChapNhanPhanVuot_batBuocLyDo', async () => {
    permissions([
      ['PURCHASE_REQUEST', 'VIEW'],
      ['PURCHASE_REQUEST', 'APPROVE'],
    ])
    const excess = {
      ...TO_RECONCILE,
      id: 47,
      actualAmount: 2100000,
      excessReason: 'Giá thịt tăng',
      excessApproved: false,
      allowedCommands: ['approve-excess'],
    }
    api.on('GET', '/procurement-requests', json(200, [excess]))
    api.on('POST', '/procurement-requests/47/approve-excess', json(200, {}))
    const table = await renderPage('NURSING_HOME_MANAGER')
    const panel = await openRequest(table, 'Yêu cầu #47')
    expect(within(panel).getByText(/Chờ Quản lý viện chấp nhận. Lý do: Giá thịt tăng/)).toBeInTheDocument()
    expect(within(panel).queryByRole('button', { name: 'Xác nhận khớp' })).not.toBeInTheDocument()
    fireEvent.click(within(panel).getByRole('button', { name: 'Chấp nhận phần vượt…' }))
    fireEvent.click(within(panel).getByRole('button', { name: 'Xác nhận chấp nhận phần vượt' }))
    expect(await within(panel).findByText('Nhập lý do')).toBeInTheDocument()
    fireEvent.change(within(panel).getByLabelText('Lý do'), { target: { value: 'Giá chợ tăng thật' } })
    fireEvent.click(within(panel).getByRole('button', { name: 'Xác nhận chấp nhận phần vượt' }))
    await waitFor(() => expect(api.calls('POST', '/procurement-requests/47/approve-excess')).toHaveLength(1))
    const [, init] = api.calls('POST', '/procurement-requests/47/approve-excess')[0]
    expect(JSON.parse(init.body)).toEqual({ reason: 'Giá chợ tăng thật' })
  })

  it('Q463_yeuCauHoanTien_giuLech_keToanXacNhanDaHoan', async () => {
    permissions([
      ['PURCHASE_REQUEST', 'VIEW'],
      ['PURCHASE_REQUEST', 'UPDATE'],
    ])
    const refund = {
      ...TO_RECONCILE,
      id: 48,
      status: 'DISCREPANCY',
      discrepancyResolution: 'REQUEST_REFUND',
      allowedCommands: ['confirm-refund'],
    }
    api.on('GET', '/procurement-requests', json(200, [refund]))
    api.on('POST', '/procurement-requests/48/confirm-refund', json(200, {}))
    const table = await renderPage('ACCOUNTANT')
    const panel = await openRequest(table, 'Yêu cầu #48')
    expect(within(panel).getByText('Lệch, chờ hoàn tiền')).toBeInTheDocument()
    expect(within(panel).getByText(/Chờ bộ phận hoàn tiền/)).toBeInTheDocument()
    fireEvent.click(within(panel).getByRole('button', { name: 'Xác nhận đã hoàn tiền…' }))
    fireEvent.click(within(panel).getByRole('button', { name: 'Xác nhận đã hoàn' }))
    await waitFor(() => expect(api.calls('POST', '/procurement-requests/48/confirm-refund')).toHaveLength(1))
  })

  it('FR_008b_keToanDoiChieu_ghiLech_kemSoTien', async () => {
    permissions([
      ['PURCHASE_REQUEST', 'VIEW'],
      ['PURCHASE_REQUEST', 'UPDATE'],
    ])
    const table = await renderPage('ACCOUNTANT')
    api.on('POST', '/procurement-requests/43/record-discrepancy', json(200, {}))
    const panel = await openRequest(table, 'Yêu cầu #43')
    expect(within(panel).getByText('1.850.000 đ')).toBeInTheDocument()
    expect(within(panel).getByRole('button', { name: 'Xác nhận khớp' })).toBeInTheDocument()
    expect(within(panel).queryByRole('button', { name: 'Ghi đã mua…' })).not.toBeInTheDocument()

    fireEvent.click(within(panel).getByRole('button', { name: 'Ghi lệch…' }))
    fireEvent.click(within(panel).getByRole('button', { name: 'Lưu lệch' }))
    expect(await within(panel).findByText('Nhập số tiền lệch')).toBeInTheDocument()
    fireEvent.change(within(panel).getByLabelText('Số tiền lệch'), { target: { value: '50000' } })
    fireEvent.change(within(panel).getByLabelText('Lý do'), { target: { value: 'Hóa đơn ghi 1.800.000' } })
    fireEvent.click(within(panel).getByRole('button', { name: 'Lưu lệch' }))
    await waitFor(() => expect(api.calls('POST', '/procurement-requests/43/record-discrepancy')).toHaveLength(1))
    const [, init] = api.calls('POST', '/procurement-requests/43/record-discrepancy')[0]
    expect(JSON.parse(init.body)).toEqual({ discrepancyAmount: 50000, reason: 'Hóa đơn ghi 1.800.000' })
  })

  it('Q461_khongCoLoaiThuoc_vienKhongCapThuoc', async () => {
    permissions(LEAD)
    api.on('GET', '/procurement-requests', json(200, []))
    api.on('GET', '/residents', json(200, { items: [], nextCursor: null }))
    render(
      <PermissionsProvider>
        <ProcurementRequestsPage role="NURSING_STAFF" />
      </PermissionsProvider>,
    )
    await screen.findByText('Chưa có yêu cầu nào trong nhóm này.')
    fireEvent.click(screen.getByRole('button', { name: 'Lập yêu cầu' }))
    const sheet = await screen.findByRole('dialog', { name: 'Lập yêu cầu mua sắm' })
    expect(within(sheet).getByRole('button', { name: 'Nguyên liệu' })).toBeInTheDocument()
    expect(within(sheet).queryByRole('button', { name: 'Thuốc' })).not.toBeInTheDocument()
  })

  it('FR_008_khongCoQuyenXem_hien403', async () => {
    permissions([])
    api.on('GET', '/procurement-requests', problem(403, 'PERMISSION_DENIED'))
    render(
      <PermissionsProvider>
        <ProcurementRequestsPage role="CAREGIVER" />
      </PermissionsProvider>,
    )
    expect(await screen.findByText(/không có quyền/i)).toBeInTheDocument()
  })

  it('FR_008_suaNhap_guiIfMatchTheoPhienBan_nutTheoAllowedCommands', async () => {
    permissions(LEAD)
    const draft = {
      ...INGREDIENT,
      id: 45,
      status: 'DRAFT',
      version: 3,
      allowedCommands: ['update', 'submit', 'cancel'],
    }
    const other = { ...INGREDIENT, id: 46, status: 'DRAFT', version: 1, allowedCommands: [] }
    api.on('GET', '/procurement-requests', json(200, [draft, other]))
    api.on('PUT', '/procurement-requests/45', json(200, {}))
    const table = await renderPage('KITCHEN_STAFF')
    fireEvent.click(screen.getByRole('button', { name: 'Tất cả 2' }))

    // Nháp của người khác: không có nút lệnh nào
    let panel = await openRequest(table, 'Yêu cầu #46')
    expect(within(panel).queryByRole('button', { name: 'Sửa nháp…' })).not.toBeInTheDocument()
    expect(within(panel).queryByRole('button', { name: 'Gửi duyệt' })).not.toBeInTheDocument()
    fireEvent.keyDown(panel, { key: 'Escape' })
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())

    panel = await openRequest(table, 'Yêu cầu #45')
    fireEvent.click(within(panel).getByRole('button', { name: 'Sửa nháp…' }))
    const sheet = await screen.findByRole('dialog', { name: 'Sửa yêu cầu mua sắm #45' })
    expect(within(sheet).getByLabelText('Lý do')).toHaveValue('Hết gạo cho tuần sau')
    fireEvent.change(within(sheet).getByLabelText('Lý do'), { target: { value: 'Hết gạo, thêm thịt' } })
    fireEvent.click(within(sheet).getByRole('button', { name: 'Lưu nháp' }))
    await waitFor(() => expect(api.calls('PUT', '/procurement-requests/45')).toHaveLength(1))
    const [, init] = api.calls('PUT', '/procurement-requests/45')[0]
    expect(new Headers(init.headers).get('If-Match')).toBe('"3"')
    const body = JSON.parse(init.body)
    expect(body.reason).toBe('Hết gạo, thêm thịt')
    expect(body.lines).toHaveLength(2)
    expect(body.departmentId).toBe(3)
  })

  it('BF18_duyet0Dong_bichan_khongGuiLenh', async () => {
    permissions([
      ['PURCHASE_REQUEST', 'VIEW'],
      ['PURCHASE_REQUEST', 'APPROVE'],
    ])
    const table = await renderPage('NURSING_HOME_MANAGER')
    api.on('POST', '/procurement-requests/41/approve', json(200, {}))
    const panel = await openRequest(table, 'Yêu cầu #41')
    fireEvent.click(within(panel).getByRole('button', { name: 'Duyệt…' }))
    fireEvent.change(within(panel).getByLabelText('Số được duyệt'), { target: { value: '0' } })
    fireEvent.change(within(panel).getByLabelText('Lý do'), { target: { value: 'Không cần' } })
    fireEvent.click(within(panel).getByRole('button', { name: 'Xác nhận duyệt' }))
    expect(await within(panel).findByText(/Nhập số lớn hơn 0 và không quá 2.000.000 đ/)).toBeInTheDocument()
    expect(api.calls('POST', '/procurement-requests/41/approve')).toHaveLength(0)
  })

  it('BF18_ngayMuaSauHomNay_bichan', async () => {
    permissions(LEAD)
    const table = await renderPage('KITCHEN_STAFF')
    api.on('POST', '/files', json(201, { fileId: 701 }))
    api.on('POST', '/procurement-requests/42/record-purchased', json(200, {}))
    const panel = await openRequest(table, 'Yêu cầu #42')
    fireEvent.click(within(panel).getByRole('button', { name: 'Ghi đã mua…' }))
    fireEvent.change(within(panel).getByLabelText('Số tiền thực tế'), { target: { value: '1700000' } })
    fireEvent.change(within(panel).getByLabelText('Ngày mua'), { target: { value: '2099-01-01' } })
    fireEvent.change(within(panel).getByLabelText('Nhà cung cấp'), { target: { value: 'Chợ' } })
    const file = new File(['%PDF'], 'hoa-don.pdf', { type: 'application/pdf' })
    fireEvent.change(within(panel).getByLabelText('Chứng từ'), { target: { files: [file] } })
    fireEvent.click(within(panel).getByRole('button', { name: 'Lưu đã mua' }))
    expect(await within(panel).findByText('Ngày mua không sau hôm nay')).toBeInTheDocument()
    expect(api.calls('POST', '/procurement-requests/42/record-purchased')).toHaveLength(0)
  })

  it('BF18_vuotSoDuocDuyet_hienSoVaPhanTram', async () => {
    permissions(LEAD)
    const table = await renderPage('KITCHEN_STAFF')
    const panel = await openRequest(table, 'Yêu cầu #42')
    fireEvent.click(within(panel).getByRole('button', { name: 'Ghi đã mua…' }))
    fireEvent.change(within(panel).getByLabelText('Số tiền thực tế'), { target: { value: '1980000' } })
    expect(within(panel).getByText(/Vượt số được duyệt 180.000 đ \(10%\)/)).toBeInTheDocument()
  })

  it('BF18_keToanDoiChieu_thayNgayMuaNhaCungCapChungTuVaCacBuoc', async () => {
    permissions([
      ['PURCHASE_REQUEST', 'VIEW'],
      ['PURCHASE_REQUEST', 'UPDATE'],
    ])
    const recorded = { ...TO_RECONCILE, purchasedOn: '2026-11-05', supplier: 'Chợ Bến Thành', receiptFileIds: [701, 702] }
    api.on('GET', '/procurement-requests', json(200, [recorded]))
    const table = await renderPage('ACCOUNTANT')
    const panel = await openRequest(table, 'Yêu cầu #43')
    expect(within(panel).getByText('05/11/2026')).toBeInTheDocument()
    expect(within(panel).getByText('Chợ Bến Thành')).toBeInTheDocument()
    expect(within(panel).getByRole('button', { name: 'Mở chứng từ 1' })).toBeInTheDocument()
    expect(within(panel).getByRole('button', { name: 'Mở chứng từ 2' })).toBeInTheDocument()
    const steps = within(panel).getByRole('list', { name: 'Các bước của yêu cầu' })
    expect(within(steps).getAllByRole('listitem')).toHaveLength(4)
    expect(within(panel).getByText('Đang chờ: Kế toán đối chiếu chứng từ')).toBeInTheDocument()
  })

  it('Q461_yeuCauThuocCu_chiConHuy_kemGhiChu', async () => {
    permissions(LEAD)
    const legacy = { ...MEDICATION, id: 55, status: 'DRAFT', allowedCommands: ['update', 'submit', 'cancel'] }
    api.on('GET', '/procurement-requests', json(200, [legacy]))
    const table = await renderPage('NURSING_STAFF')
    const panel = await openRequest(table, 'Yêu cầu #55')
    expect(within(panel).getByRole('note')).toHaveTextContent(/Loại Thuốc đã bỏ/)
    expect(within(panel).getByRole('button', { name: 'Hủy yêu cầu…' })).toBeInTheDocument()
    expect(within(panel).queryByRole('button', { name: 'Sửa nháp…' })).not.toBeInTheDocument()
    expect(within(panel).queryByRole('button', { name: 'Gửi duyệt' })).not.toBeInTheDocument()
  })
})

// 016 T021 (Q12, chủ dự án duyệt 2026-11-12): mở thẳng một yêu cầu từ dòng chi tiết báo cáo
it('016_Q12_moTheoIdTuDuongDan', async () => {
  permissions([['PURCHASE_REQUEST', 'VIEW']])
  render(
    <PermissionsProvider>
      <ProcurementRequestsPage role="NURSING_HOME_MANAGER" requestId={41} />
    </PermissionsProvider>,
  )
  expect(await screen.findByRole('dialog')).toBeInTheDocument()
})

// Q-464, Q-465 (chủ dự án 2026-11-29): mua gấp theo bảng Hàng được phép mua gấp, hai đường chi tiền
describe('Mua gấp theo bảng và chi tiền', () => {
  const GAS = {
    id: 11,
    departmentId: 3,
    name: 'Gas bếp',
    type: 'INGREDIENT',
    maxAmount: 500000,
    status: 'ACTIVE',
    version: 0,
    allowedCommands: [],
  }
  const TABLE = [
    GAS,
    { ...GAS, id: 12, name: 'Thông tắc cống', type: 'SERVICE', maxAmount: 800000 },
    { ...GAS, id: 13, name: 'Muối cũ', status: 'INACTIVE' },
    { ...GAS, id: 14, name: 'Ống nước', departmentId: 2 },
  ]
  const URGENT_DRAFT = {
    ...INGREDIENT,
    id: 48,
    status: 'DRAFT',
    lines: [{ id: 48000001, name: 'Gas bếp', quantity: 1, estimatedUnitPrice: 450000, urgentItemId: 11 }],
    estimatedTotal: 450000,
    allowedCommands: ['update', 'submit', 'cancel', 'record-urgent-purchase'],
  }
  const ADVANCEABLE = {
    ...INGREDIENT,
    id: 49,
    status: 'APPROVED',
    approvedAmount: 1800000,
    allowedCommands: ['record-advance'],
  }
  const AWAITING = {
    ...INGREDIENT,
    id: 50,
    status: 'AWAITING_REIMBURSEMENT',
    approvedAmount: 1800000,
    actualAmount: 1850000,
    selfAdvanced: true,
    allowedCommands: ['confirm-reimbursement'],
  }

  async function pickLeadLine() {
    permissions(LEAD)
    api.on('GET', '/procurement-requests', json(200, []))
    api.on('GET', '/procurement-urgent-items', json(200, TABLE))
    render(
      <PermissionsProvider>
        <ProcurementRequestsPage role="KITCHEN_STAFF" />
      </PermissionsProvider>,
    )
    await screen.findByText('Chưa có yêu cầu nào trong nhóm này.')
    fireEvent.click(screen.getByRole('button', { name: 'Lập yêu cầu' }))
    const sheet = await screen.findByRole('dialog', { name: 'Lập yêu cầu mua sắm' })
    fireEvent.change(within(sheet).getByLabelText('Bộ phận'), { target: { value: '3' } })
    fireEvent.click(within(sheet).getByRole('button', { name: 'Nguyên liệu' }))
    return sheet
  }

  it('Q464_lapDong_hienDanhSachMucCuaBoPhanDungLoai_khongChonSan', async () => {
    const sheet = await pickLeadLine()
    const pick = await within(sheet).findByLabelText('Chọn từ bảng mua gấp')
    expect(pick).toHaveValue('')
    const options = within(pick)
      .getAllByRole('option')
      .map((o) => o.textContent)
    expect(options).toEqual(['Không chọn, nhập tay', 'Gas bếp, tối đa 500.000 đ'])
    // Mục khác loại, đã ngừng hiệu lực, hoặc của bộ phận khác không hiện
    expect(options.join('|')).not.toMatch(/Thông tắc|Muối cũ|Ống nước/)
  })

  it('Q464_chonMuc_dienTenVaHienHanMuc_guiUrgentItemId', async () => {
    api.on('POST', '/procurement-requests', json(201, {}, { Location: '/api/v1/procurement-requests/60' }))
    const sheet = await pickLeadLine()
    fireEvent.change(await within(sheet).findByLabelText('Chọn từ bảng mua gấp'), { target: { value: '11' } })
    expect(within(sheet).getByLabelText('Tên hàng hoặc dịch vụ')).toHaveValue('Gas bếp')
    expect(within(sheet).getByText('Hạn mức mỗi lần: 500.000 đ')).toBeInTheDocument()
    fireEvent.change(within(sheet).getByLabelText('Số lượng'), { target: { value: '1' } })
    fireEvent.change(within(sheet).getByLabelText('Đơn giá dự kiến'), { target: { value: '450000' } })
    fireEvent.change(within(sheet).getByLabelText('Lý do'), { target: { value: 'Hết gas' } })
    fireEvent.click(within(sheet).getByRole('button', { name: 'Lưu nháp' }))
    await waitFor(() => expect(api.calls('POST', '/procurement-requests')).toHaveLength(1))
    const body = JSON.parse(api.calls('POST', '/procurement-requests')[0][1].body)
    expect(body.lines).toEqual([{ name: 'Gas bếp', quantity: 1, estimatedUnitPrice: 450000, urgentItemId: 11 }])
  })

  it('Q464_suaTayTenSauKhiChon_boLienKetVoiBang', async () => {
    api.on('POST', '/procurement-requests', json(201, {}, { Location: '/api/v1/procurement-requests/61' }))
    const sheet = await pickLeadLine()
    fireEvent.change(await within(sheet).findByLabelText('Chọn từ bảng mua gấp'), { target: { value: '11' } })
    fireEvent.change(within(sheet).getByLabelText('Tên hàng hoặc dịch vụ'), { target: { value: 'Bếp từ' } })
    expect(within(sheet).queryByText(/Hạn mức mỗi lần/)).not.toBeInTheDocument()
    expect(within(sheet).getByLabelText('Chọn từ bảng mua gấp')).toHaveValue('')
    fireEvent.change(within(sheet).getByLabelText('Số lượng'), { target: { value: '1' } })
    fireEvent.change(within(sheet).getByLabelText('Đơn giá dự kiến'), { target: { value: '450000' } })
    fireEvent.change(within(sheet).getByLabelText('Lý do'), { target: { value: 'Hỏng bếp' } })
    fireEvent.click(within(sheet).getByRole('button', { name: 'Lưu nháp' }))
    await waitFor(() => expect(api.calls('POST', '/procurement-requests')).toHaveLength(1))
    const body = JSON.parse(api.calls('POST', '/procurement-requests')[0][1].body)
    expect(body.lines[0]).not.toHaveProperty('urgentItemId')
  })

  it('Q464_muaGapTheoBang_batLyDoVaChungTu_guiLenhRecordUrgentPurchase', async () => {
    permissions(LEAD)
    api.on('GET', '/procurement-requests', json(200, [URGENT_DRAFT]))
    api.on('GET', '/procurement-urgent-items', json(200, TABLE))
    api.on('POST', '/files', json(201, { fileId: 701 }))
    api.on('POST', '/procurement-requests/48/record-urgent-purchase', json(200, {}))
    const table = await renderPage('KITCHEN_STAFF')
    const panel = await openRequest(table, 'Yêu cầu #48')
    expect(await within(panel).findByText('Gas bếp (mục mua gấp)')).toBeInTheDocument()
    fireEvent.click(within(panel).getByRole('button', { name: 'Mua gấp theo bảng…' }))
    expect(within(panel).getByText(/mặc nhiên được duyệt theo bảng/)).toBeInTheDocument()
    fireEvent.change(within(panel).getByLabelText('Số tiền thực tế'), { target: { value: '460000' } })
    fireEvent.change(within(panel).getByLabelText('Ngày mua'), { target: { value: '2026-11-29' } })
    fireEvent.change(within(panel).getByLabelText('Nhà cung cấp'), { target: { value: 'Đại lý gas' } })
    const file = new File(['%PDF'], 'hoa-don.pdf', { type: 'application/pdf' })
    fireEvent.change(within(panel).getByLabelText('Chứng từ'), { target: { files: [file] } })
    fireEvent.click(within(panel).getByRole('button', { name: 'Lưu mua gấp' }))
    expect(await within(panel).findByText('Nhập lý do không chờ duyệt được')).toBeInTheDocument()
    expect(api.calls('POST', '/procurement-requests/48/record-urgent-purchase')).toHaveLength(0)

    fireEvent.change(within(panel).getByLabelText('Lý do không chờ duyệt được'), {
      target: { value: 'Hết gas giữa bữa' },
    })
    fireEvent.click(within(panel).getByRole('button', { name: 'Lưu mua gấp' }))
    await waitFor(() => expect(api.calls('POST', '/procurement-requests/48/record-urgent-purchase')).toHaveLength(1))
    const [, init] = api.calls('POST', '/procurement-requests/48/record-urgent-purchase')[0]
    expect(JSON.parse(init.body)).toEqual({
      actualAmount: 460000,
      purchasedOn: '2026-11-29',
      supplier: 'Đại lý gas',
      receiptFileIds: [701],
      reason: 'Hết gas giữa bữa',
    })
  })

  it('Q464_yeuCauThuong_khongCoNutMuaGap', async () => {
    permissions(LEAD)
    const plain = { ...INGREDIENT, id: 51, status: 'DRAFT', allowedCommands: ['update', 'submit', 'cancel'] }
    api.on('GET', '/procurement-requests', json(200, [plain]))
    const table = await renderPage('KITCHEN_STAFF')
    const panel = await openRequest(table, 'Yêu cầu #51')
    expect(within(panel).queryByRole('button', { name: 'Mua gấp theo bảng…' })).not.toBeInTheDocument()
  })

  it('Q465_keToanGhiDaDuaTien_batNgayVaHinhThuc_guiLenhRecordAdvance', async () => {
    permissions(LEAD)
    api.on('GET', '/procurement-requests', json(200, [ADVANCEABLE]))
    api.on('POST', '/procurement-requests/49/record-advance', json(200, {}))
    const table = await renderPage('ACCOUNTANT')
    const panel = await openRequest(table, 'Yêu cầu #49')
    fireEvent.click(within(panel).getByRole('button', { name: 'Ghi đã đưa tiền…' }))
    expect(within(panel).getByLabelText('Số tiền đã đưa')).toHaveValue('1.800.000')
    fireEvent.click(within(panel).getByRole('button', { name: 'Lưu đã đưa tiền' }))
    expect(await within(panel).findByText('Chọn ngày đưa tiền')).toBeInTheDocument()
    expect(within(panel).getByText('Chọn hình thức')).toBeInTheDocument()
    expect(api.calls('POST', '/procurement-requests/49/record-advance')).toHaveLength(0)
    fireEvent.change(within(panel).getByLabelText('Ngày đưa tiền'), { target: { value: '2026-11-29' } })
    fireEvent.click(within(panel).getByRole('button', { name: 'Tiền mặt' }))
    fireEvent.click(within(panel).getByRole('button', { name: 'Lưu đã đưa tiền' }))
    await waitFor(() => expect(api.calls('POST', '/procurement-requests/49/record-advance')).toHaveLength(1))
    const [, init] = api.calls('POST', '/procurement-requests/49/record-advance')[0]
    expect(JSON.parse(init.body)).toEqual({ advanceAmount: 1800000, advancedOn: '2026-11-29', method: 'CASH' })
  })

  it('Q465_hienChoKeToanDaDuaTienSauKhiGhi_khongConNutGhi', async () => {
    permissions(LEAD)
    const handed = {
      ...ADVANCEABLE,
      id: 52,
      allowedCommands: [],
      advance: { amount: 1800000, date: '2026-11-29', method: 'BANK_TRANSFER', recipientStaffId: 9 },
    }
    api.on('GET', '/procurement-requests', json(200, [handed]))
    const table = await renderPage('ACCOUNTANT')
    const panel = await openRequest(table, 'Yêu cầu #52')
    expect(within(panel).getByText('Đã đưa tiền')).toBeInTheDocument()
    expect(within(panel).getByText('1.800.000 đ, 29/11/2026, chuyển khoản')).toBeInTheDocument()
    expect(within(panel).queryByRole('button', { name: 'Ghi đã đưa tiền…' })).not.toBeInTheDocument()
  })

  it('Q465_ghiDaMua_tuUngTienTui_guiSelfAdvanced_chiKhiChuaDuaTien', async () => {
    permissions(LEAD)
    api.on('POST', '/files', json(201, { fileId: 702 }))
    api.on('POST', '/procurement-requests/42/record-purchased', json(200, {}))
    const table = await renderPage('KITCHEN_STAFF')
    const panel = await openRequest(table, 'Yêu cầu #42')
    fireEvent.click(within(panel).getByRole('button', { name: 'Ghi đã mua…' }))
    fireEvent.change(within(panel).getByLabelText('Số tiền thực tế'), { target: { value: '1700000' } })
    fireEvent.change(within(panel).getByLabelText('Ngày mua'), { target: { value: '2026-11-05' } })
    fireEvent.change(within(panel).getByLabelText('Nhà cung cấp'), { target: { value: 'Chợ Bến Thành' } })
    const file = new File(['%PDF'], 'hoa-don.pdf', { type: 'application/pdf' })
    fireEvent.change(within(panel).getByLabelText('Chứng từ'), { target: { files: [file] } })
    fireEvent.click(within(panel).getByLabelText('Tôi tự ứng tiền túi để mua; viện thanh toán lại sau khi đối chiếu'))
    fireEvent.click(within(panel).getByRole('button', { name: 'Lưu đã mua' }))
    await waitFor(() => expect(api.calls('POST', '/procurement-requests/42/record-purchased')).toHaveLength(1))
    const [, init] = api.calls('POST', '/procurement-requests/42/record-purchased')[0]
    expect(JSON.parse(init.body)).toMatchObject({ actualAmount: 1700000, selfAdvanced: true })
  })

  it('Q465_daCoGhiDaDuaTien_khongHienONhuTuUng', async () => {
    permissions(LEAD)
    const handed = {
      ...APPROVED,
      id: 53,
      advance: { amount: 1800000, date: '2026-11-29', method: 'CASH', recipientStaffId: 9 },
    }
    api.on('GET', '/procurement-requests', json(200, [handed]))
    const table = await renderPage('KITCHEN_STAFF')
    const panel = await openRequest(table, 'Yêu cầu #53')
    fireEvent.click(within(panel).getByRole('button', { name: 'Ghi đã mua…' }))
    expect(within(panel).queryByLabelText(/Tôi tự ứng tiền túi/)).not.toBeInTheDocument()
  })

  it('Q465_choThanhToan_nhanDanDauDong_keToanXacNhanDaThanhToan', async () => {
    permissions(LEAD)
    api.on('GET', '/procurement-requests', json(200, [AWAITING]))
    api.on('POST', '/procurement-requests/50/confirm-reimbursement', json(200, {}))
    const table = await renderPage('ACCOUNTANT')
    expect(screen.getByRole('button', { name: 'Chờ thanh toán 1' })).toBeInTheDocument()
    expect(within(table).getByRole('row', { name: /Yêu cầu #50/ })).toHaveTextContent('Chờ thanh toán cho người mua')
    const panel = await openRequest(table, 'Yêu cầu #50')
    expect(within(panel).getByText('Cách chi tiền')).toBeInTheDocument()
    expect(
      within(panel).getByText('Người mua tự ứng tiền túi; Kế toán thanh toán lại sau khi đối chiếu'),
    ).toBeInTheDocument()
    fireEvent.click(within(panel).getByRole('button', { name: 'Xác nhận đã thanh toán cho người mua…' }))
    expect(within(panel).getByLabelText('Số tiền thanh toán')).toHaveValue('1.850.000')
    fireEvent.change(within(panel).getByLabelText('Ngày thanh toán'), { target: { value: '2026-11-29' } })
    fireEvent.click(within(panel).getByRole('button', { name: 'Chuyển khoản' }))
    fireEvent.change(within(panel).getByLabelText('Số tiền thanh toán'), { target: { value: '1700000' } })
    fireEvent.click(within(panel).getByRole('button', { name: 'Lưu đã thanh toán' }))
    expect(await within(panel).findByText('Nhập lý do thanh toán ít hơn số đã ghi mua')).toBeInTheDocument()
    expect(api.calls('POST', '/procurement-requests/50/confirm-reimbursement')).toHaveLength(0)
    fireEvent.change(within(panel).getByLabelText('Lý do thanh toán ít hơn số đã ghi mua'), {
      target: { value: 'Hóa đơn thực tế thấp hơn' },
    })
    fireEvent.click(within(panel).getByRole('button', { name: 'Lưu đã thanh toán' }))
    await waitFor(() => expect(api.calls('POST', '/procurement-requests/50/confirm-reimbursement')).toHaveLength(1))
    const [, init] = api.calls('POST', '/procurement-requests/50/confirm-reimbursement')[0]
    expect(JSON.parse(init.body)).toEqual({
      reimbursedAmount: 1700000,
      reimbursedOn: '2026-11-29',
      method: 'BANK_TRANSFER',
      reason: 'Hóa đơn thực tế thấp hơn',
    })
  })

  it('Q464_yeuCauMuaGapTheoBang_hienCanCuDuyetVaLyDo', async () => {
    permissions(LEAD)
    const done = {
      ...URGENT_DRAFT,
      id: 54,
      status: 'PENDING_RECONCILIATION',
      approvalBasis: 'URGENT_LIST',
      urgentReason: 'Hết gas giữa bữa',
      selfAdvanced: true,
      approvedAmount: 450000,
      actualAmount: 460000,
      allowedCommands: [],
    }
    api.on('GET', '/procurement-requests', json(200, [done]))
    api.on('GET', '/procurement-urgent-items', json(200, TABLE))
    const table = await renderPage('NURSING_HOME_MANAGER')
    const panel = await openRequest(table, 'Yêu cầu #54')
    expect(within(panel).getByText('Mua gấp theo bảng')).toBeInTheDocument()
    expect(
      within(panel).getByText('Mặc nhiên được duyệt theo bảng Hàng được phép mua gấp. Lý do: Hết gas giữa bữa'),
    ).toBeInTheDocument()
    expect(
      within(panel).getByText('Người mua tự ứng tiền túi; Kế toán thanh toán lại sau khi đối chiếu'),
    ).toBeInTheDocument()
  })
  it('BF18_cachMuaGap_luuRoiMoNgayKhungMuaGap', async () => {
    const created = { ...URGENT_DRAFT, id: 60 }
    api.on('POST', '/procurement-requests', () => {
      api.on('GET', '/procurement-requests', json(200, [created]))
      return json(201, {}, { Location: '/api/v1/procurement-requests/60' })
    })
    const sheet = await pickLeadLine()
    fireEvent.click(within(sheet).getByRole('button', { name: 'Mua gấp theo bảng (không chờ duyệt)' }))
    fireEvent.click(within(sheet).getByRole('button', { name: 'Nguyên liệu' }))
    expect(within(sheet).queryByRole('button', { name: 'Tài sản' })).not.toBeInTheDocument()
    fireEvent.click(within(sheet).getByRole('button', { name: 'Lưu và ghi mua gấp' }))
    expect(await within(sheet).findByText('Chọn mục trong bảng mua gấp')).toBeInTheDocument()
    expect(api.calls('POST', '/procurement-requests')).toHaveLength(0)

    fireEvent.change(within(sheet).getByLabelText('Chọn từ bảng mua gấp'), { target: { value: '11' } })
    fireEvent.change(within(sheet).getByLabelText('Số lượng'), { target: { value: '1' } })
    fireEvent.change(within(sheet).getByLabelText('Đơn giá dự kiến'), { target: { value: '450000' } })
    fireEvent.change(within(sheet).getByLabelText('Lý do cần mua'), { target: { value: 'Hết gas' } })
    fireEvent.click(within(sheet).getByRole('button', { name: 'Lưu và ghi mua gấp' }))
    await waitFor(() => expect(api.calls('POST', '/procurement-requests')).toHaveLength(1))
    // Mở ngay yêu cầu vừa lưu ở khung Mua gấp theo bảng
    expect(await screen.findByLabelText('Lý do không chờ duyệt được')).toBeInTheDocument()
    expect(screen.getByRole('dialog', { name: /Yêu cầu #60/ })).toBeInTheDocument()
  })
})
