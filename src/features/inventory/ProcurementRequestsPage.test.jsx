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
  allowedCommands: ['confirm-match', 'return-for-reconciliation'],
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
    // Bỏ hẳn mức ưu tiên (chủ dự án 2026-12-16): không nhập, không hiện
    expect(medication).not.toHaveTextContent('Cần sớm')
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

  it('FR_008a_ghiDaMua_batBuocChungTu_Q543_vuotKhongCanLyDo', async () => {
    permissions(LEAD)
    const table = await renderPage('KITCHEN_STAFF')
    api.on('POST', '/files', json(201, { fileId: 701 }))
    api.on('POST', '/procurement-requests/42/record-purchased', json(200, {}))
    const panel = await openRequest(table, 'Yêu cầu #42')
    fireEvent.click(within(panel).getByRole('button', { name: 'Ghi đã mua…' }))
    fireEvent.change(within(panel).getByLabelText('Số tiền thực tế'), { target: { value: '2500000' } })
    // Demo 2026-11-25: ô tiền dạng xxx.xxx.xxx đ
    expect(within(panel).getByLabelText('Số tiền thực tế')).toHaveValue('2.500.000')
    // Q-543: vượt số được duyệt không cần lý do, không còn đánh dấu tự ứng
    expect(within(panel).queryByLabelText(/Lý do vượt/)).not.toBeInTheDocument()
    expect(within(panel).queryByLabelText(/tự ứng tiền túi/)).not.toBeInTheDocument()
    expect(within(panel).queryByText(/%/)).not.toBeInTheDocument()
    fireEvent.change(within(panel).getByLabelText('Ngày mua'), { target: { value: '2026-11-05' } })
    fireEvent.change(within(panel).getByLabelText('Nhà cung cấp'), { target: { value: 'Chợ Bến Thành' } })
    fireEvent.click(within(panel).getByRole('button', { name: 'Lưu đã mua' }))
    expect(await within(panel).findByText('Chọn ảnh hóa đơn hoặc phiếu bán hàng')).toBeInTheDocument()

    const file = new File(['%PDF'], 'hoa-don.pdf', { type: 'application/pdf' })
    fireEvent.change(within(panel).getByLabelText('Chứng từ'), { target: { files: [file] } })
    fireEvent.click(within(panel).getByRole('button', { name: 'Lưu đã mua' }))
    await waitFor(() => expect(api.calls('POST', '/procurement-requests/42/record-purchased')).toHaveLength(1))
    const [, init] = api.calls('POST', '/procurement-requests/42/record-purchased')[0]
    expect(JSON.parse(init.body)).toEqual({
      actualAmount: 2500000,
      purchasedOn: '2026-11-05',
      supplier: 'Chợ Bến Thành',
      receiptFileIds: [701],
    })
  })

  // Q-543 (chủ dự án 2026-12-16): bỏ Lệch, chấp nhận phần vượt; Kế toán xác nhận khớp và trả, thu phần chênh trong một lệnh
  function accountant(rows) {
    permissions([
      ['PURCHASE_REQUEST', 'VIEW'],
      ['PURCHASE_REQUEST', 'UPDATE'],
    ])
    api.on('GET', '/procurement-requests', json(200, rows))
    api.on('POST', `/procurement-requests/${rows[0].id}/confirm-match`, json(200, {}))
    return renderPage('ACCOUNTANT')
  }

  function matchBody(id) {
    const [, init] = api.calls('POST', `/procurement-requests/${id}/confirm-match`)[0]
    return JSON.parse(init.body ?? '{}')
  }

  const BOUGHT = { ...TO_RECONCILE, purchasedOn: '2026-11-05', allowedCommands: ['confirm-match', 'return-for-reconciliation'] }

  it('Q543_khongTamUng_traNguoiMuaToanBo_batNgayVaHinhThuc', async () => {
    const table = await accountant([BOUGHT])
    const panel = await openRequest(table, 'Yêu cầu #43')
    expect(within(panel).queryByRole('button', { name: /Ghi lệch/ })).not.toBeInTheDocument()
    fireEvent.click(within(panel).getByRole('button', { name: 'Xác nhận khớp…' }))
    expect(within(panel).getByText('Viện trả cho người mua 1.850.000 đ')).toBeInTheDocument()
    fireEvent.click(within(panel).getByRole('button', { name: 'Lưu đối chiếu' }))
    expect(await within(panel).findByText('Chọn ngày')).toBeInTheDocument()
    expect(within(panel).getByText('Chọn hình thức')).toBeInTheDocument()
    expect(api.calls('POST', '/procurement-requests/43/confirm-match')).toHaveLength(0)
    fireEvent.change(within(panel).getByLabelText('Ngày trả cho người mua'), { target: { value: '2026-11-04' } })
    fireEvent.click(within(panel).getByRole('button', { name: 'Chuyển khoản' }))
    fireEvent.click(within(panel).getByRole('button', { name: 'Lưu đối chiếu' }))
    expect(await within(panel).findByText('Không trước ngày mua')).toBeInTheDocument()
    fireEvent.change(within(panel).getByLabelText('Ngày trả cho người mua'), { target: { value: '2026-11-06' } })
    fireEvent.click(within(panel).getByRole('button', { name: 'Lưu đối chiếu' }))
    await waitFor(() => expect(api.calls('POST', '/procurement-requests/43/confirm-match')).toHaveLength(1))
    expect(matchBody(43)).toEqual({ settledOn: '2026-11-06', method: 'BANK_TRANSFER' })
  })

  it('Q543_tamUngNhieuHonSoChi_boPhanHoanLai', async () => {
    const advanced = { ...BOUGHT, advance: { amount: 2000000, date: '2026-11-04', method: 'CASH', recipientStaffId: 9 } }
    const table = await accountant([advanced])
    const panel = await openRequest(table, 'Yêu cầu #43')
    fireEvent.click(within(panel).getByRole('button', { name: 'Xác nhận khớp…' }))
    expect(within(panel).getByText('Bộ phận hoàn lại cho viện 150.000 đ')).toBeInTheDocument()
    // Đã tạm ứng thì không có lựa chọn viện trả thẳng nhà cung cấp
    expect(within(panel).queryByLabelText(/trả thẳng nhà cung cấp/)).not.toBeInTheDocument()
    fireEvent.change(within(panel).getByLabelText('Ngày bộ phận hoàn tiền'), { target: { value: '2026-11-06' } })
    fireEvent.click(within(panel).getByRole('button', { name: 'Tiền mặt' }))
    fireEvent.click(within(panel).getByRole('button', { name: 'Lưu đối chiếu' }))
    await waitFor(() => expect(api.calls('POST', '/procurement-requests/43/confirm-match')).toHaveLength(1))
    expect(matchBody(43)).toEqual({ settledOn: '2026-11-06', method: 'CASH' })
  })

  it('Q543_tamUngDungSoChi_khongCanNgay', async () => {
    const exact = { ...BOUGHT, advance: { amount: 1850000, date: '2026-11-04', method: 'CASH', recipientStaffId: 9 } }
    const table = await accountant([exact])
    const panel = await openRequest(table, 'Yêu cầu #43')
    fireEvent.click(within(panel).getByRole('button', { name: 'Xác nhận khớp…' }))
    expect(within(panel).getByText('Không có phần chênh')).toBeInTheDocument()
    expect(within(panel).queryByLabelText(/^Ngày/)).not.toBeInTheDocument()
    fireEvent.click(within(panel).getByRole('button', { name: 'Lưu đối chiếu' }))
    await waitFor(() => expect(api.calls('POST', '/procurement-requests/43/confirm-match')).toHaveLength(1))
    expect(matchBody(43)).toEqual({})
  })

  it('Q543_vienTraThangNhaCungCap_khongCanNgay', async () => {
    const table = await accountant([BOUGHT])
    const panel = await openRequest(table, 'Yêu cầu #43')
    fireEvent.click(within(panel).getByRole('button', { name: 'Xác nhận khớp…' }))
    fireEvent.click(within(panel).getByLabelText('Viện đã trả thẳng nhà cung cấp, người mua không bỏ tiền'))
    expect(within(panel).queryByLabelText('Ngày trả cho người mua')).not.toBeInTheDocument()
    fireEvent.click(within(panel).getByRole('button', { name: 'Lưu đối chiếu' }))
    await waitFor(() => expect(api.calls('POST', '/procurement-requests/43/confirm-match')).toHaveLength(1))
    expect(matchBody(43)).toEqual({ supplierPaidDirectly: true })
  })

  it('Q543_yeuCauCuOLechVaChoThanhToan_dongBangXacNhanKhop', async () => {
    const old = [
      { ...BOUGHT, id: 47, status: 'DISCREPANCY', allowedCommands: ['confirm-match'] },
      { ...BOUGHT, id: 50, status: 'AWAITING_REIMBURSEMENT', selfAdvanced: true, allowedCommands: ['confirm-match'] },
    ]
    const table = await accountant(old)
    // Không còn nhóm lọc Lệch, Chờ thanh toán; yêu cầu cũ vẫn ở Cần tôi xử lý
    expect(screen.queryByRole('button', { name: /^Lệch/ })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /^Chờ thanh toán/ })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Cần tôi xử lý 2' })).toBeInTheDocument()
    const panel = await openRequest(table, 'Yêu cầu #50')
    // Người mua tự ứng (mua gấp cũ): không có lựa chọn viện trả thẳng nhà cung cấp
    fireEvent.click(within(panel).getByRole('button', { name: 'Xác nhận khớp…' }))
    expect(within(panel).getByText('Viện trả cho người mua 1.850.000 đ')).toBeInTheDocument()
    expect(within(panel).queryByLabelText(/trả thẳng nhà cung cấp/)).not.toBeInTheDocument()
  })

  it('Q543_daDoiChieu_hienDaHoanVaTraThang', async () => {
    permissions([['PURCHASE_REQUEST', 'VIEW']])
    const refunded = {
      ...BOUGHT,
      id: 56,
      status: 'RECONCILED',
      allowedCommands: [],
      refund: { amount: 150000, date: '2026-11-06', method: 'CASH' },
    }
    const direct = { ...BOUGHT, id: 57, status: 'RECONCILED', allowedCommands: [], supplierPaidDirectly: true }
    api.on('GET', '/procurement-requests', json(200, [refunded, direct]))
    const table = await renderPage('NURSING_HOME_MANAGER')
    fireEvent.click(screen.getByRole('button', { name: 'Tất cả 2' }))
    let panel = await openRequest(table, 'Yêu cầu #56')
    expect(within(panel).getByText('Bộ phận đã hoàn lại')).toBeInTheDocument()
    expect(within(panel).getByText('150.000 đ, 06/11/2026, tiền mặt')).toBeInTheDocument()
    fireEvent.keyDown(panel, { key: 'Escape' })
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    panel = await openRequest(table, 'Yêu cầu #57')
    expect(within(panel).getByText('Viện đã trả thẳng nhà cung cấp')).toBeInTheDocument()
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
      within(panel).getByText('Người mua tự ứng tiền túi; Kế toán trả lại khi đối chiếu'),
    ).toBeInTheDocument()
  })
  // Test BF-18 trên web 2026-12-16: loại chưa có mục trong bảng thì chỉ cách làm tiếp; tên chỉ đọc nên không báo đỏ ở ô tên
  // Chủ dự án 2026-12-16: lập xong gửi duyệt luôn, không phải mở lại yêu cầu bấm Gửi duyệt
  it('BF18_luuVaGuiDuyet_lapRoiGuiLenhSubmit', async () => {
    const created = { ...INGREDIENT, id: 60, status: 'DRAFT', version: 0, allowedCommands: ['submit', 'cancel'] }
    api.on('POST', '/procurement-requests', () => {
      api.on('GET', '/procurement-requests', json(200, [created]))
      return json(201, {})
    })
    api.on('POST', '/procurement-requests/60/submit', json(200, {}))
    const sheet = await pickLeadLine()
    fireEvent.change(within(sheet).getByLabelText('Tên hàng hoặc dịch vụ'), { target: { value: 'Muối' } })
    fireEvent.change(within(sheet).getByLabelText('Số lượng'), { target: { value: '2' } })
    fireEvent.change(within(sheet).getByLabelText('Đơn giá dự kiến'), { target: { value: '10000' } })
    fireEvent.change(within(sheet).getByLabelText('Lý do'), { target: { value: 'Hết muối' } })
    fireEvent.click(within(sheet).getByRole('button', { name: 'Lưu và gửi duyệt' }))
    await waitFor(() => expect(api.calls('POST', '/procurement-requests/60/submit')).toHaveLength(1))
    expect(api.calls('POST', '/procurement-requests')).toHaveLength(1)
    expect(await screen.findByText('Đã gửi Quản lý viện duyệt yêu cầu #60')).toBeInTheDocument()
  })

  it('BF18_khongConMucUuTien', async () => {
    const sheet = await pickLeadLine()
    expect(within(sheet).queryByText(/Mức ưu tiên/)).not.toBeInTheDocument()
    expect(within(sheet).queryByRole('button', { name: 'Cần sớm' })).not.toBeInTheDocument()
  })

  it('BF18_muaGap_loaiChuaCoMuc_chiCachLamTiep_khongBaoDoOTen', async () => {
    const sheet = await pickLeadLine()
    fireEvent.click(within(sheet).getByRole('button', { name: 'Mua gấp theo bảng (không chờ duyệt)' }))
    fireEvent.click(within(sheet).getByRole('button', { name: 'Khác' }))
    expect(within(sheet).getByText(/hoặc chọn Chờ duyệt rồi mới mua/)).toBeInTheDocument()
    fireEvent.click(within(sheet).getByRole('button', { name: 'Lưu và ghi mua gấp' }))
    expect(await within(sheet).findByText('Chọn mục trong bảng mua gấp')).toBeInTheDocument()
    expect(within(sheet).queryByText('Nhập tên hàng hoặc dịch vụ')).not.toBeInTheDocument()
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

// Test BF-18 trên web 2026-12-16: Hành chính chọn được bộ phận Y tế, danh sách mua gấp trống vì Phụ trách bộ phận chỉ xem
// bảng bộ phận mình; chỉ cho chọn bộ phận người đăng nhập đang phụ trách (leadStaffId theo /me), một bộ phận thì chọn sẵn
describe('Bộ phận của người lập (BF-18)', () => {
  beforeEach(() => {
    permissions(LEAD)
    api.on('GET', '/me', json(200, { accountId: 8, staffId: 9008, fullName: 'Bùi Thị Hạnh' }))
    api.on(
      'GET',
      '/departments',
      json(200, [
        { id: 1, name: 'Y tế', leadStaffId: 9004, active: true },
        { id: 4, name: 'Hành chính – Kế toán', leadStaffId: 9008, active: true },
      ]),
    )
  })

  it('BF18_chiChonBoPhanMinhPhuTrach_chonSanKhiChiMotBoPhan', async () => {
    await renderPage('ADMINISTRATIVE_STAFF')
    fireEvent.click(screen.getByRole('button', { name: 'Lập yêu cầu' }))
    const sheet = await screen.findByRole('dialog', { name: 'Lập yêu cầu mua sắm' })
    const select = within(sheet).getByLabelText('Bộ phận')
    await waitFor(() => expect(select).toHaveValue('4'))
    expect(within(select).getAllByRole('option').map((o) => o.textContent)).toEqual(['Chọn một bộ phận', 'Hành chính – Kế toán'])
  })

  it('BF18_khongPhuTrachBoPhanNao_khongCoNutLapYeuCau', async () => {
    api.on('GET', '/me', json(200, { accountId: 9, staffId: 9009, fullName: 'Kế toán' }))
    await renderPage('ADMINISTRATIVE_STAFF')
    expect(await screen.findByText(/Bạn chưa phụ trách bộ phận nào/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Lập yêu cầu' })).not.toBeInTheDocument()
  })
})
