import { beforeEach, expect, it } from 'vitest'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { json, mockRoutes, problem } from '@/test/fetchRoutes'
import { PermissionsProvider } from '@/common/permissions/permissions'
import { ChargesPage } from './ChargesPage'

let api
let statement
let etag
const event = {
  id: 1,
  costType: 'SERVICE',
  origin: 'EVENT_BASED',
  description: 'Dịch vụ đã thực hiện',
  incurredOn: '2026-10-10',
  quantity: 1,
  unit: 'Lần',
  unitPrice: 300,
  amount: 300,
  flags: [],
  status: 'DRAFT',
}
const missing = {
  ...event,
  id: 2,
  description: 'Dịch vụ chờ đơn giá',
  unitPrice: undefined,
  amount: undefined,
  flags: ['MISSING_UNIT_PRICE'],
}
const manual = { ...event, id: 3, origin: 'MANUAL', description: 'Khoản nhập tay', status: 'CHECKED', amount: 500 }

function permissions(manager = false, viewOnly = false) {
  const keys = [
    { function: 'COST_ADJUSTMENT', operation: 'VIEW' },
    { function: 'PERIOD_CLOSING', operation: 'VIEW' },
  ]
  if (!viewOnly)
    keys.push(
      ...(manager
        ? [
            { function: 'COST_ADJUSTMENT', operation: 'APPROVE' },
            { function: 'PERIOD_CLOSING', operation: 'APPROVE' },
            { function: 'PERIOD_CLOSING', operation: 'FINALIZE' },
          ]
        : [
            { function: 'COST_ADJUSTMENT', operation: 'UPDATE' },
            { function: 'PERIOD_CLOSING', operation: 'UPDATE' },
          ]),
    )
  api.on('GET', '/me/permissions', json(200, keys))
}

beforeEach(() => {
  api = mockRoutes()
  etag = '"3"'
  statement = {
    id: 31,
    period: '2026-10',
    residentId: 5,
    statementType: 'REGULAR',
    finalPeriod: false,
    status: 'OPEN',
    total: 800,
    totalsByType: [{ type: 'SERVICE', total: 800 }],
    items: [event, missing, manual],
  }
  permissions()
  api.on(
    'GET',
    '/costs/periods',
    json(200, [
      { id: 10, month: '2026-10', fromDate: '2026-10-01', throughDate: '2026-10-31', status: 'AWAITING_FINALIZATION' },
    ]),
  )
  api.on('GET', '/costs/statements', () => json(200, [{ ...statement, items: undefined }]))
  api.on(
    'GET',
    '/residents',
    json(200, { items: [{ id: 5, profileCode: 'NCT-0005', personalInfo: { fullName: 'Nguyễn Thị Lan' } }] }),
  )
  api.on('GET', '/costs/statements/31', () => json(200, statement, { ETag: etag }))
  api.on('GET', '/costs/residents/5/ending-costs', () =>
    json(200, { residentId: 5, total: statement.total, statements: [statement] }),
  )
  api.on('GET', '/costs/items/3', () =>
    json(200, {
      ...manual,
      commandHistory: [{ operation: 'CHECK', actorId: 70, at: '2026-11-02T01:00:00Z' }],
      recalculationHistory: [],
      adjustments: [],
    }),
  )
})

// Demo 2026-11-26: mở từ thông báo bảng đã chốt (Xử lý) thì hiện ngay bảng đó
it('moTuThongBao_hienNgayBangChiPhi', async () => {
  render(
    <PermissionsProvider>
      <ChargesPage statementId={31} />
    </PermissionsProvider>,
  )
  expect(await screen.findByRole('heading', { name: 'Nguyễn Thị Lan (NCT-0005)' })).toBeInTheDocument()
})

// Kiểm thử 2026-12-15: mở từ Việc của tôi thì chọn sẵn kỳ còn bảng chờ chốt
it('moTuViecCuaToi_chonSanKy', async () => {
  api.on(
    'GET',
    '/costs/periods',
    json(200, [
      { id: 10, month: '2026-10', fromDate: '2026-10-01', throughDate: '2026-10-31', status: 'AWAITING_FINALIZATION' },
      { id: 11, month: '2026-11', fromDate: '2026-11-01', throughDate: '2026-11-30', status: 'OPEN' },
    ]),
  )
  render(
    <PermissionsProvider>
      <ChargesPage periodId={11} />
    </PermissionsProvider>,
  )
  await screen.findByRole('option', { name: /11\/2026/ })
  expect(screen.getByLabelText('Kỳ chi phí')).toHaveValue('11')
})

async function openStatement() {
  render(
    <PermissionsProvider>
      <ChargesPage />
    </PermissionsProvider>,
  )
  await screen.findByRole('option', { name: /10\/2026/ })
  fireEvent.change(screen.getByLabelText('Kỳ chi phí'), { target: { value: '10' } })
  fireEvent.click(await screen.findByRole('button', { name: 'Xem bảng của Nguyễn Thị Lan' }))
  await screen.findByRole('heading', { name: 'Nguyễn Thị Lan (NCT-0005)' })
}

// Q-555 (góp ý team 2026-12-18): không tích từng khoản, không Kiểm tra, Duyệt, bộ lọc; chỉ lệnh của cả bảng
it('Q555_hanhChinh_khongTichKhoan_khongKiemTra_khongBoLoc', async () => {
  await openStatement()
  expect(screen.queryByRole('checkbox')).not.toBeInTheDocument()
  expect(screen.queryByRole('button', { name: /Kiểm tra|Lọc khoản|theo bộ lọc/ })).not.toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Gửi chốt' })).toBeInTheDocument()
  fireEvent.click(screen.getByRole('button', { name: 'Xem khoản #3' }))
  await screen.findByText('Tài khoản #70')
  expect(screen.queryByRole('button', { name: 'Bỏ kiểm tra' })).not.toBeInTheDocument()
})

it('Q555_quanLy_chiDuyetVaChotHoacTraLaiBang_khongDuyetTungKhoan', async () => {
  permissions(true)
  statement = { ...statement, status: 'AWAITING_FINALIZATION', items: [{ ...event, status: 'CHECKED' }, manual] }
  api.on('POST', '/costs/statements/31/return', json(200, {}))
  await openStatement()
  expect(screen.queryByRole('checkbox')).not.toBeInTheDocument()
  expect(screen.queryByRole('button', { name: /Duyệt các khoản|theo bộ lọc|Lọc khoản/ })).not.toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Duyệt và chốt bảng' })).toBeEnabled()
  fireEvent.click(screen.getByRole('button', { name: 'Xem khoản #3' }))
  await screen.findByText('Tài khoản #70')
  expect(screen.queryByRole('button', { name: /Duyệt khoản|Trả lại khoản/ })).not.toBeInTheDocument()
  fireEvent.keyDown(document.activeElement, { key: 'Escape' })
  fireEvent.click(screen.getByRole('button', { name: 'Trả lại Hành chính' }))
  const dialog = screen.getByRole('dialog', { name: 'Trả lại bảng cho Hành chính' })
  fireEvent.change(within(dialog).getByLabelText('Lý do (bắt buộc)'), { target: { value: 'Sai số lượng' } })
  fireEvent.click(within(dialog).getByRole('button', { name: 'Xác nhận trả lại bảng' }))
  await waitFor(() => expect(api.calls('POST', '/costs/statements/31/return')).toHaveLength(1))
  expect(JSON.parse(api.calls('POST', '/costs/statements/31/return')[0][1].body)).toEqual({
    reason: 'Sai số lượng',
    itemIds: [],
  })
})

it('FR_033_412_giu_noi_dung_tai_lai_etag_roi_moi_cho_chot_lai', async () => {
  permissions(true)
  statement = { ...statement, status: 'AWAITING_FINALIZATION', items: [{ ...event, status: 'APPROVED' }] }
  let attempts = 0
  api.on('POST', '/costs/statements/31/finalize', () => {
    attempts += 1
    if (attempts === 1) {
      etag = '"9"'
      return problem(412, 'VERSION_MISMATCH', { currentValue: { id: 31, status: 'AWAITING_FINALIZATION', version: 9 } })
    }
    return json(200, {})
  })
  await openStatement()
  fireEvent.click(screen.getByRole('button', { name: 'Duyệt và chốt bảng' }))
  const dialog = screen.getByRole('dialog', { name: 'Duyệt và chốt bảng' })
  fireEvent.click(within(dialog).getByRole('button', { name: 'Xác nhận duyệt và chốt' }))
  await within(dialog).findByRole('button', { name: 'Tải lại bảng' })
  expect(within(dialog).getByRole('button', { name: 'Xác nhận duyệt và chốt' })).toBeDisabled()
  fireEvent.click(within(dialog).getByRole('button', { name: 'Tải lại bảng' }))
  await waitFor(() => expect(within(dialog).getByRole('button', { name: 'Xác nhận duyệt và chốt' })).toBeEnabled())
  fireEvent.click(within(dialog).getByRole('button', { name: 'Xác nhận duyệt và chốt' }))
  await waitFor(() => expect(api.calls('POST', '/costs/statements/31/finalize')).toHaveLength(2))
  expect(api.calls('POST', '/costs/statements/31/finalize')[0][1].headers['If-Match']).toBe('"3"')
  expect(api.calls('POST', '/costs/statements/31/finalize')[1][1].headers['If-Match']).toBe('"9"')
})

// Góp ý demo BF-10 (2026-12-01): phí lưu trú tháng cuối chia theo ngày thì không để "1 tháng × giá tháng" trơ trọi
it('phiLuuTruChiaTheoNgay_ghiRoTinhTheoSoNgay', async () => {
  const fee = {
    ...event,
    id: 4,
    costType: 'RESIDENCY_FEE',
    description: 'Phí lưu trú tháng 12/2026',
    unit: 'tháng',
    unitPrice: 2500000,
    amount: 80645,
  }
  statement = { ...statement, items: [event, fee] }
  await openStatement()
  expect(screen.getAllByText(/tính theo số ngày ở/)).toHaveLength(1)
  expect(screen.getByText(/tính theo số ngày ở/)).toHaveTextContent(/^1 tháng × .*2\.500\.000/)
})

// Góp ý demo BF-10 (2026-12-01): chốt bị chặn vì còn khoản chưa duyệt thì nêu tên khoản, không để dòng trống
it('chotBiChan_neuTenKhoanChuaDuyet', async () => {
  permissions(true)
  statement = { ...statement, status: 'AWAITING_FINALIZATION', items: [{ ...event, status: 'APPROVED' }, { ...manual, status: 'APPROVED' }] }
  api.on(
    'POST',
    '/costs/statements/31/finalize',
    problem(409, 'UNAPPROVED_ITEMS_REMAIN', {
      detail: 'Bảng còn khoản chưa duyệt',
      unmetConditions: [{ code: 'UNAPPROVED_ITEMS_REMAIN', itemId: 3 }],
    }),
  )
  await openStatement()
  fireEvent.click(screen.getByRole('button', { name: 'Duyệt và chốt bảng' }))
  const dialog = screen.getByRole('dialog', { name: 'Duyệt và chốt bảng' })
  fireEvent.click(within(dialog).getByRole('button', { name: 'Xác nhận duyệt và chốt' }))
  const item = await within(dialog).findByRole('listitem')
  expect(item).toHaveTextContent('Khoản nhập tay')
})

it('FR_017_ke_toan_chi_xem_khong_co_lenh_tai_chinh', async () => {
  permissions(false, true)
  await openStatement()
  expect(screen.queryByRole('checkbox')).not.toBeInTheDocument()
  expect(
    screen.queryByRole('button', { name: /Kiểm tra các khoản|Duyệt các khoản|Chốt bảng|Gửi chốt/ }),
  ).not.toBeInTheDocument()
})

it('FR_018_xem_lich_su_kiem_tra_cua_tung_khoan', async () => {
  await openStatement()
  fireEvent.click(screen.getByRole('button', { name: 'Xem khoản #3' }))
  expect(await screen.findByText('Tài khoản #70')).toBeInTheDocument()
  expect(screen.getByText('02/11/2026 08:00')).toBeInTheDocument()
  // Góp ý team 2026-12-18: bỏ mục Lịch sử tính lại (hiện mã lý do thô, số trước sau như nhau)
  expect(screen.queryByText('Lịch sử tính lại')).not.toBeInTheDocument()
})

// Q-555: bảng có khoản mua hộ vượt số đã đồng ý thì Duyệt và chốt bắt nhập một lý do cho cả bảng
it('Q555_chotBangCoKhoanVuot_batBuocLyDo', async () => {
  permissions(true)
  statement = {
    ...statement,
    status: 'AWAITING_FINALIZATION',
    items: [{ ...event, status: 'CHECKED' }, { ...manual, origin: 'PURCHASE_ASSISTANCE', flags: ['URGENT_EXCESS'] }],
  }
  api.on('POST', '/costs/statements/31/finalize', json(200, {}))
  await openStatement()
  fireEvent.click(screen.getByRole('button', { name: 'Duyệt và chốt bảng' }))
  const dialog = screen.getByRole('dialog', { name: 'Duyệt và chốt bảng' })
  fireEvent.click(within(dialog).getByRole('button', { name: 'Xác nhận duyệt và chốt' }))
  expect(api.calls('POST', '/costs/statements/31/finalize')).toHaveLength(0)
  fireEvent.change(within(dialog).getByLabelText('Lý do chấp nhận phần vượt (bắt buộc)'), {
    target: { value: 'Có chứng từ hợp lệ' },
  })
  fireEvent.click(within(dialog).getByRole('button', { name: 'Xác nhận duyệt và chốt' }))
  await waitFor(() => expect(api.calls('POST', '/costs/statements/31/finalize')).toHaveLength(1))
  const call = api.calls('POST', '/costs/statements/31/finalize')[0][1]
  expect(JSON.parse(call.body)).toEqual({ excessApprovalReason: 'Có chứng từ hợp lệ' })
  expect(call.headers['If-Match']).toBe('"3"')
})

it('Q555_chotBangKhongCoKhoanVuot_khongHoiLyDo', async () => {
  permissions(true)
  statement = { ...statement, status: 'AWAITING_FINALIZATION', items: [{ ...event, status: 'CHECKED' }, manual] }
  api.on('POST', '/costs/statements/31/finalize', json(200, {}))
  await openStatement()
  fireEvent.click(screen.getByRole('button', { name: 'Duyệt và chốt bảng' }))
  const dialog = screen.getByRole('dialog', { name: 'Duyệt và chốt bảng' })
  expect(within(dialog).queryByLabelText(/Lý do/)).not.toBeInTheDocument()
  fireEvent.click(within(dialog).getByRole('button', { name: 'Xác nhận duyệt và chốt' }))
  await waitFor(() => expect(api.calls('POST', '/costs/statements/31/finalize')).toHaveLength(1))
})

it('FR_043_403_khong_giu_du_lieu_tren_man', async () => {
  api.on('GET', '/costs/periods', problem(403, 'PERMISSION_DENIED'))
  render(
    <PermissionsProvider>
      <ChargesPage />
    </PermissionsProvider>,
  )
  expect(await screen.findByText(/không có quyền/i)).toBeInTheDocument()
  expect(screen.queryByLabelText('Kỳ chi phí')).not.toBeInTheDocument()
})

it('FR_032_gui_chot_hien_canh_bao_ky_truoc_bang_khong_va_ba_loai', async () => {
  api.on(
    'POST',
    '/costs/statements/31/submit-for-finalization',
    json(200, { changeWarning: { topThreeIncreases: ['SERVICE', 'FAMILY_MEAL'] } }),
  )
  statement = { ...statement, items: [{ ...event, status: 'CHECKED' }, manual] }
  await openStatement()
  fireEvent.click(screen.getByRole('button', { name: 'Gửi chốt' }))
  fireEvent.click(
    within(screen.getByRole('dialog', { name: 'Gửi chốt bảng' })).getByRole('button', {
      name: 'Xác nhận gửi chốt',
    }),
  )
  expect(await screen.findByText('Chi phí tăng so với kỳ trước từ tổng bằng 0 đồng.')).toBeInTheDocument()
  expect(screen.queryByText(/NaN|Infinity|undefined/)).not.toBeInTheDocument()
  expect(api.calls('POST', '/costs/statements/31/finalize')).toHaveLength(0)
})

it('DBR_17_bang_da_chot_chi_doc_du_co_quyen_cap_nhat', async () => {
  statement = { ...statement, status: 'FINALIZED' }
  await openStatement()
  expect(screen.queryByRole('checkbox')).not.toBeInTheDocument()
  expect(screen.queryByRole('button', { name: /Kiểm tra các khoản|Gửi chốt/ })).not.toBeInTheDocument()
})

// Demo 2026-11-25: bảng chi phí hiện tên người cao tuổi, tìm theo tên hoặc mã hồ sơ thay cho mã số
it('bangChiPhi_hienTen_timTheoTen', async () => {
  render(
    <PermissionsProvider>
      <ChargesPage />
    </PermissionsProvider>,
  )
  await screen.findByRole('option', { name: /10\/2026/ })
  fireEvent.change(screen.getByLabelText('Kỳ chi phí'), { target: { value: '10' } })
  expect(await screen.findByText('Nguyễn Thị Lan')).toBeInTheDocument()
  expect(screen.getByText('NCT-0005')).toBeInTheDocument()
  expect(screen.queryByText('Người cao tuổi mã 5')).toBeNull()
  fireEvent.change(screen.getByLabelText('Tìm theo tên, mã hồ sơ'), { target: { value: 'thị lan' } })
  expect(screen.getByRole('button', { name: 'Xem bảng của Nguyễn Thị Lan' })).toBeInTheDocument()
  fireEvent.change(screen.getByLabelText('Tìm theo tên, mã hồ sơ'), { target: { value: 'Trần' } })
  expect(screen.queryByRole('button', { name: 'Xem bảng của Nguyễn Thị Lan' })).toBeNull()
})

// Demo 2026-11-25: nút vào màn gom đổi tên theo việc nó làm (gom toàn bộ, không chỉ lập từng khoản)
it('nutGomChiPhiPhatSinh_moManGom', async () => {
  api.on(
    'GET',
    '/me/permissions',
    json(200, [
      { function: 'COST_ADJUSTMENT', operation: 'VIEW' },
      { function: 'COST_ADJUSTMENT', operation: 'CREATE' },
      { function: 'PERIOD_CLOSING', operation: 'VIEW' },
    ]),
  )
  render(
    <PermissionsProvider>
      <ChargesPage />
    </PermissionsProvider>,
  )
  fireEvent.click(await screen.findByRole('button', { name: 'Gom chi phí phát sinh' }))
  expect(await screen.findByRole('heading', { name: 'Gom chi phí phát sinh' })).toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Gom toàn bộ chi phí chưa lập' })).toBeInTheDocument()
})

// Demo 2026-11-26 (E): mở từ điều kiện (a) của Kết thúc lưu trú: vào thẳng Gom chi phí của người đó, khoảng ngày tự tính
it('moTuKetThucLuuTru_vaoThangGomChiPhi_khoangNgayTuTinh', async () => {
  api.on(
    'GET',
    '/me/permissions',
    json(200, [
      { function: 'COST_ADJUSTMENT', operation: 'VIEW' },
      { function: 'COST_ADJUSTMENT', operation: 'CREATE' },
    ]),
  )
  api.on('GET', '/contracts', json(200, [{ id: 4, status: 'ACTIVE', startDate: '2026-11-01' }]))
  render(
    <PermissionsProvider>
      <ChargesPage residentId={5} workspace="sources" until="2026-11-28" />
    </PermissionsProvider>,
  )
  expect(await screen.findByRole('heading', { name: 'Gom chi phí phát sinh' })).toBeInTheDocument()
  expect(
    await screen.findByText('Khoảng ngày: 01/11/2026 (bắt đầu hợp đồng) đến 28/11/2026 (kết thúc dự kiến).'),
  ).toBeInTheDocument()
})

// Demo 2026-11-25 (E, chờ chủ dự án duyệt): bảng kỳ cuối do Hành chính chốt luôn khi gửi; Quản lý viện chỉ được báo
// Q-467: Hành chính không chốt bảng kỳ cuối, chỉ gửi Quản lý viện chốt
// Gom phí tháng trước tạo kỳ mới: về bảng chi phí phải chọn được kỳ đó ngay, không phải tải lại trang
it('gomChiPhiTaoKyMoi_oKyChiPhiCoNgayKyDo', async () => {
  api.on(
    'GET',
    '/me/permissions',
    json(200, [
      { function: 'COST_ADJUSTMENT', operation: 'VIEW' },
      { function: 'COST_ADJUSTMENT', operation: 'CREATE' },
    ]),
  )
  const october = { id: 10, month: '2026-10', fromDate: '2026-10-01', throughDate: '2026-10-31', status: 'OPEN' }
  const september = { id: 9, month: '2026-09', fromDate: '2026-09-01', throughDate: '2026-09-30', status: 'OPEN' }
  let created = false
  api.on('GET', '/costs/periods', () => json(200, created ? [october, september] : [october]))
  api.on('GET', '/contracts', json(200, [{ id: 4, status: 'ACTIVE', startDate: '2026-09-20' }]))
  api.on('GET', '/costs/billing-sources', json(200, [{ sourceId: '5:2026-09-20', billingUnit: 'DAY' }]))
  api.on('POST', '/costs/items/from-events', () => {
    created = true
    return json(200, { succeededIds: [101], skipped: [] })
  })
  render(
    <PermissionsProvider>
      <ChargesPage residentId={5} workspace="sources" until="2026-10-10" />
    </PermissionsProvider>,
  )
  await screen.findByText(/Khoảng ngày: 20.09.2026/)
  fireEvent.click(screen.getByRole('button', { name: 'Gom toàn bộ chi phí chưa lập' }))
  fireEvent.click(await screen.findByRole('button', { name: 'Đóng' }))
  fireEvent.click(await screen.findByRole('button', { name: 'Về bảng chi phí' }))
  expect(await screen.findByRole('option', { name: /09.2026/, hidden: true })).toBeInTheDocument()
  expect(screen.getByRole('option', { name: /10.2026/, hidden: true }).selected).toBe(true)
})

it('bangKyCuoi_hanhChinhGuiQuanLyChot_khongChotLuon', async () => {
  statement = { ...statement, finalPeriod: true, items: [{ ...event, status: 'CHECKED' }, manual] }
  api.on('POST', '/costs/statements/31/submit-for-finalization', json(200, {}))
  await openStatement()
  fireEvent.click(screen.getByRole('button', { name: 'Gửi chốt' }))
  const dialog = screen.getByRole('dialog', { name: 'Gửi chốt bảng' })
  expect(within(dialog).queryByText(/chốt luôn/)).toBeNull()
  fireEvent.click(within(dialog).getByRole('button', { name: 'Xác nhận gửi chốt' }))
  await waitFor(() => expect(api.calls('POST', '/costs/statements/31/submit-for-finalization')).toHaveLength(1))
  expect(api.calls('POST', '/costs/statements/31/finalize')).toHaveLength(0)
})

// Góp ý demo 2026-11-29: dòng bảng lấy tên người cao tuổi làm dòng chính, số bảng nhỏ bên dưới; tab hiện tổng tiền
it('dongBang_tenCuLaDongChinh_soBangNho_tabCoTongTien', async () => {
  render(
    <PermissionsProvider>
      <ChargesPage />
    </PermissionsProvider>,
  )
  await screen.findByRole('option', { name: /10\/2026/ })
  fireEvent.change(screen.getByLabelText('Kỳ chi phí'), { target: { value: '10' } })
  const open = await screen.findByRole('button', { name: 'Xem bảng của Nguyễn Thị Lan' })
  expect(open).toHaveTextContent('Nguyễn Thị Lan')
  expect(screen.getByText('NCT-0005')).toBeInTheDocument()
  expect(screen.queryByText(/Bảng #/)).toBeNull()
  expect(screen.queryByRole('columnheader', { name: 'Loại bảng' })).toBeNull()
  for (const label of ['Tất cả', 'Đang mở', 'Chờ chốt', 'Đã chốt'])
    expect(screen.getByRole('button', { name: label })).toBeInTheDocument()
})

it('bangChiPhi_dungKieuTieuDeXanhDam', async () => {
  render(
    <PermissionsProvider>
      <ChargesPage />
    </PermissionsProvider>,
  )
  await screen.findByRole('option', { name: /10\/2026/ })
  fireEvent.change(screen.getByLabelText('Kỳ chi phí'), { target: { value: '10' } })
  const table = await screen.findByRole('table', { name: 'Bảng chi phí' })
  expect(table.closest('[data-slot="table-container"]')).toHaveAttribute('data-variant', 'grid')
})

it('bangBoSung_vaKyCuoi_duocGhiNhanNgayDuoiTenCu', async () => {
  statement = { ...statement, statementType: 'SUPPLEMENTARY', finalPeriod: true }
  render(
    <PermissionsProvider>
      <ChargesPage />
    </PermissionsProvider>,
  )
  await screen.findByRole('option', { name: /10\/2026/ })
  fireEvent.change(screen.getByLabelText('Kỳ chi phí'), { target: { value: '10' } })
  await screen.findByRole('button', { name: 'Xem bảng của Nguyễn Thị Lan' })
  expect(screen.getByText('NCT-0005, bảng bổ sung, kỳ cuối')).toBeInTheDocument()
})

it('chiTietBang_khoanLayTenLamTieuDe_tongKhongLapLaiKhiMotLoai', async () => {
  await openStatement()
  expect(screen.getByRole('button', { name: 'Xem khoản #1' })).toHaveTextContent('Dịch vụ đã thực hiện')
  expect(screen.getByRole('button', { name: 'Xem khoản #1' })).not.toHaveTextContent('#')
  expect(screen.queryByText(/·/)).toBeNull()
  expect(screen.queryByText(/^Dịch vụ: /)).toBeNull()
  // Q-555: bỏ bộ lọc khoản
  expect(screen.queryByRole('button', { name: /Lọc khoản/ })).toBeNull()
  expect(screen.queryByLabelText('Cách lập khoản')).toBeNull()
})

// Phương án C (chủ dự án chọn 2026-11-29): đầu màn có tổng chi phí cả kỳ và thanh chia theo trạng thái
it('tongQuanKy_hienTongTienVaThanhChiaTheoTrangThai', async () => {
  render(
    <PermissionsProvider>
      <ChargesPage />
    </PermissionsProvider>,
  )
  expect(await screen.findByText('Tổng chi phí kỳ này')).toBeInTheDocument()
  expect(screen.getByLabelText('Kỳ chi phí')).toHaveValue('10')
  const overview = screen.getByRole('region', { name: 'Tổng quan kỳ chi phí' })
  expect(within(overview).getByText('800 ₫')).toBeInTheDocument()
  expect(within(overview).getByRole('img', { name: 'Chi phí kỳ chia theo trạng thái' })).toBeInTheDocument()
  const legend = within(overview).getByRole('list', { name: 'Chi phí kỳ theo trạng thái' })
  const [open, waiting, final] = within(legend).getAllByRole('listitem')
  expect(open).toHaveTextContent('Đang mở 1 bảng, 800')
  expect(waiting).toHaveTextContent('Chờ chốt 0 bảng')
  expect(final).toHaveTextContent('Đã chốt 0 bảng')
})

it('oTim_nam_o_dau_trang_khong_nam_trong_the_ky', async () => {
  render(
    <PermissionsProvider>
      <ChargesPage />
    </PermissionsProvider>,
  )
  const search = await screen.findByLabelText('Tìm theo tên, mã hồ sơ')
  expect(search.closest('section')).toBe(screen.getByRole('heading', { name: 'Chi phí', level: 1 }).closest('section'))
})

it('oTim_cungHangVoiNutLenh', async () => {
  api.on(
    'GET',
    '/me/permissions',
    json(200, [
      { function: 'COST_ADJUSTMENT', operation: 'VIEW' },
      { function: 'COST_ADJUSTMENT', operation: 'CREATE' },
    ]),
  )
  render(
    <PermissionsProvider>
      <ChargesPage />
    </PermissionsProvider>,
  )
  const search = await screen.findByLabelText('Tìm theo tên, mã hồ sơ')
  const row = screen.getByRole('button', { name: 'Gom chi phí phát sinh' }).parentElement.parentElement
  expect(row).toContainElement(search)
})

it('chiTietBang_coKhoiTongHopVaThanhLenhChanKhung', async () => {
  await openStatement()
  expect(screen.getByText('3 khoản, 1 thiếu đơn giá')).toBeInTheDocument()
  expect(screen.getByText('Các khoản (3)')).toBeInTheDocument()
  const foot = screen.getByRole('group', { name: 'Lệnh của bảng' })
  expect(within(foot).getByRole('button', { name: 'Gửi chốt' })).toBeInTheDocument()
})

async function openPeriod() {
  render(
    <PermissionsProvider>
      <ChargesPage />
    </PermissionsProvider>,
  )
  await screen.findByRole('option', { name: /10\/2026/ })
  fireEvent.change(screen.getByLabelText('Kỳ chi phí'), { target: { value: '10' } })
  await screen.findByRole('button', { name: 'Xem bảng của Nguyễn Thị Lan' })
}

// Q-486 (chủ dự án chốt 2026-11-30), BF-09 bước 3: Hành chính chọn bảng Mở rồi Gửi chốt một lệnh; bảng bị bỏ qua hiện lý do
it('Q471_hanhChinhGuiChotNhieuBang_hienBangBiBoQuaKemLyDo', async () => {
  api.on(
    'POST',
    '/costs/statements/batch-submit-for-finalization',
    json(200, {
      succeededIds: [],
      skipped: [{ statementId: 31, errorCode: 'CONDITION_NOT_MET', reason: 'Bảng còn khoản chưa kiểm tra' }],
    }),
  )
  await openPeriod()
  expect(screen.getByRole('button', { name: 'Gửi chốt bảng đã chọn' })).toBeDisabled()
  fireEvent.click(screen.getByRole('checkbox', { name: 'Chọn bảng của Nguyễn Thị Lan' }))
  fireEvent.click(screen.getByRole('button', { name: 'Gửi chốt bảng đã chọn' }))
  const dialog = screen.getByRole('dialog', { name: 'Gửi chốt các bảng' })
  expect(api.calls('POST', '/costs/statements/batch-submit-for-finalization')).toHaveLength(0)
  fireEvent.click(within(dialog).getByRole('button', { name: 'Xác nhận gửi chốt' }))
  // Báo một lần trong hộp Thông báo, câu rõ: chưa gửi được bảng nào, bảng nào vì sao; không có nút Xem Chờ chốt
  const notice = await screen.findByRole('dialog', { name: 'Thông báo' })
  expect(within(notice).getByText(/Chưa gửi bảng nào cho Quản lý viện duyệt\./)).toBeInTheDocument()
  expect(within(notice).getByText(/Nguyễn Thị Lan: Bảng còn khoản chưa kiểm tra/)).toBeInTheDocument()
  expect(within(notice).queryByRole('button', { name: 'Xem Chờ chốt' })).toBeNull()
  expect(screen.getAllByText(/Bảng còn khoản chưa kiểm tra/)).toHaveLength(1)
  expect(screen.queryByText(/bị bỏ qua|Bảng #31/)).toBeNull()
  const call = api.calls('POST', '/costs/statements/batch-submit-for-finalization')[0][1]
  expect(JSON.parse(call.body)).toEqual({ statementIds: [31] })
  expect(call.headers['Idempotency-Key']).toBeTruthy()
})

// Q-486, BF-09 bước 4: Quản lý viện chốt bảng Chờ chốt, gửi kèm tổng đã xem; tổng đã đổi (STATEMENT_CHANGED) thì tải lại
it('BF09_guiDuyetDuoc_baoDaGuiQuanLyVienDuyet', async () => {
  api.on('POST', '/costs/statements/batch-submit-for-finalization', json(200, { succeededIds: [31], skipped: [] }))
  await openPeriod()
  fireEvent.click(screen.getByRole('checkbox', { name: 'Chọn bảng của Nguyễn Thị Lan' }))
  fireEvent.click(screen.getByRole('button', { name: 'Gửi chốt bảng đã chọn' }))
  fireEvent.click(within(screen.getByRole('dialog', { name: 'Gửi chốt các bảng' })).getByRole('button', { name: 'Xác nhận gửi chốt' }))
  const notice = await screen.findByRole('dialog', { name: 'Thông báo' })
  expect(within(notice).getByText(/Đã gửi Quản lý viện duyệt 1 bảng\./)).toBeInTheDocument()
})

it('Q471_quanLyChotNhieuBang_guiKemTongDaXem_STATEMENT_CHANGED_taiLai', async () => {
  permissions(true)
  statement = { ...statement, status: 'AWAITING_FINALIZATION' }
  api.on(
    'POST',
    '/costs/statements/batch-finalize',
    json(200, {
      succeededIds: [],
      skipped: [{ statementId: 31, errorCode: 'STATEMENT_CHANGED', reason: 'Tổng bảng đã đổi từ lúc xem' }],
    }),
  )
  await openPeriod()
  expect(screen.queryByRole('button', { name: 'Gửi chốt bảng đã chọn' })).toBeNull()
  fireEvent.click(screen.getByRole('checkbox', { name: 'Chọn bảng của Nguyễn Thị Lan' }))
  fireEvent.click(screen.getByRole('button', { name: 'Duyệt và chốt bảng đã chọn' }))
  const dialog = screen.getByRole('dialog', { name: 'Duyệt và chốt các bảng' })
  const before = api.calls('GET', '/costs/statements').length
  fireEvent.click(within(dialog).getByRole('button', { name: 'Xác nhận duyệt và chốt' }))
  expect(await screen.findByText(/Tổng bảng đã đổi từ lúc xem/)).toBeInTheDocument()
  expect(screen.getByText(/Danh sách đã được tải lại/)).toBeInTheDocument()
  const call = api.calls('POST', '/costs/statements/batch-finalize')[0][1]
  expect(JSON.parse(call.body)).toEqual({ statements: [{ statementId: 31, expectedTotal: 800 }] })
  await waitFor(() => expect(api.calls('GET', '/costs/statements').length).toBeGreaterThan(before))
})

it('Q471_chiXem_khongCoOChonBang', async () => {
  permissions(false, true)
  await openPeriod()
  expect(screen.queryByRole('checkbox')).toBeNull()
  expect(screen.queryByRole('button', { name: /các bảng đã chọn/ })).toBeNull()
})

// BF-09 (2026-12-03): mỗi bảng nêu việc tiếp theo và ai làm; "Việc của tôi" mở sẵn theo vai trò
it('BF09_cotViecTiepTheo_vaLocViecCuaToi_theoVaiTro', async () => {
  api.on('GET', '/costs/statements', () =>
    json(200, [
      { ...statement, items: undefined, progress: { draftItems: 2, unpricedItems: 1 } },
      {
        ...statement,
        id: 32,
        residentId: 6,
        status: 'AWAITING_FINALIZATION',
        items: undefined,
        progress: { checkedItems: 1 },
      },
    ]),
  )
  render(
    <PermissionsProvider>
      <ChargesPage role="OFFICE_STAFF" />
    </PermissionsProvider>,
  )
  const table = await screen.findByRole('table', { name: 'Bảng chi phí' })
  expect(within(table).getByText('Bổ sung đơn giá cho 1 khoản rồi gửi chốt')).toBeInTheDocument()
  expect(within(table).getByText('Việc của bạn')).toBeInTheDocument()
  expect(within(table).queryByText('Duyệt và chốt bảng')).toBeNull()
  fireEvent.click(screen.getByRole('button', { name: 'Tất cả' }))
  expect(await within(table).findByText('Duyệt và chốt bảng')).toBeInTheDocument()
  expect(within(table).getByText('Quản lý viện')).toBeInTheDocument()
})

// Q-555 (thay BF-09 bước 2): danh sách không còn lệnh kiểm tra khoản nháp nhiều bảng
it('Q555_danhSach_khongConLenhKiemTraNhieuBang', async () => {
  await openPeriod()
  expect(screen.queryByRole('button', { name: /Kiểm tra khoản nháp/ })).toBeNull()
  expect(screen.getByRole('button', { name: 'Gửi chốt bảng đã chọn' })).toBeInTheDocument()
})

// BF-09: bảng còn khoản nháp thì nút gửi chốt khóa và nói lý do; chi tiết có thanh bốn bước và việc tiếp theo
it('BF09_chiTiet_thanhTienDo_nutGuiChotKhoaKemLyDo', async () => {
  await openStatement()
  expect(screen.getByRole('list', { name: 'Tiến độ bảng chi phí' })).toBeInTheDocument()
  expect(screen.getByText('Việc tiếp theo, Hành chính:')).toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Gửi chốt' })).toBeDisabled()
  expect(screen.getByText(/Còn 1 khoản chưa có đơn giá/)).toBeInTheDocument()
})

// BF-09 bước 6: Kế toán làm việc sau chốt ngay ở màn Chi phí
it('BF09_keToan_viecSauChot_xuatFileVaPhatHanhPhieu', async () => {
  api.on('GET', '/me/permissions', () =>
    json(200, [
      { function: 'COST_ADJUSTMENT', operation: 'VIEW' },
      { function: 'PERIOD_CLOSING', operation: 'VIEW' },
      { function: 'PERIOD_CLOSING', operation: 'CREATE' },
      { function: 'PAYMENT_NOTICE', operation: 'VIEW' },
      { function: 'PAYMENT_NOTICE', operation: 'CREATE' },
    ]),
  )
  statement = { ...statement, status: 'FINALIZED' }
  api.on('GET', '/costs/statements', () =>
    json(200, [{ ...statement, items: undefined, progress: { exported: true } }]),
  )
  api.on(
    'GET',
    '/payment-notices/pending-issue',
    json(200, [
      {
        costStatementId: 31,
        residentId: 5,
        fullName: 'Nguyễn Thị Lan',
        period: '2026-10',
        statementType: 'REGULAR',
        total: 800,
        finalizedAt: '2026-11-02T01:00:00Z',
      },
    ]),
  )
  render(
    <PermissionsProvider>
      <ChargesPage role="ACCOUNTANT" />
    </PermissionsProvider>,
  )
  const after = await screen.findByRole('region', { name: 'Việc sau chốt' })
  expect(within(after).getByRole('button', { name: 'Tải file kế toán' })).toBeInTheDocument()
  expect(await within(after).findByRole('button', { name: 'Phát hành phiếu của Nguyễn Thị Lan' })).toBeInTheDocument()
  const table = await screen.findByRole('table', { name: 'Bảng chi phí' })
  expect(await within(table).findByText('Phát hành phiếu báo phí')).toBeInTheDocument()
})

it('chonTatCaVaPhanTrang_chonBangTrenTrangVaChuyenTrang', async () => {
  const many = Array.from({ length: 11 }, (_, i) => ({
    ...statement,
    id: 100 + i,
    residentId: 5,
    items: undefined,
    progress: { draft: 1, checked: 0, approved: 0, totalItems: 1 },
  }))
  api.on('GET', '/costs/statements', () => json(200, many))
  render(
    <PermissionsProvider>
      <ChargesPage />
    </PermissionsProvider>,
  )
  await screen.findByRole('option', { name: /10\/2026/ })
  fireEvent.change(screen.getByLabelText('Kỳ chi phí'), { target: { value: '10' } })
  expect(await screen.findByText('Trang 1 / 2 (11 bảng)')).toBeInTheDocument()
  fireEvent.click(screen.getByRole('checkbox', { name: 'Chọn tất cả bảng trên trang' }))
  expect(screen.getByText('Đã chọn 8 bảng')).toBeInTheDocument()
  fireEvent.click(screen.getByRole('button', { name: 'Sau' }))
  expect(screen.getByText('Trang 2 / 2 (11 bảng)')).toBeInTheDocument()
})

// Nhóm chốt 2026-12-19: Hành chính gửi chốt mọi kỳ của lần gom kết thúc lưu trú một lần thì Quản lý viện cũng xem, duyệt và
// chốt mọi kỳ trong một popup
function endingGather(items = {}) {
  permissions(true)
  statement = { ...statement, status: 'AWAITING_FINALIZATION', items: [manual], total: 500 }
  const last = { ...statement, id: 32, period: '2026-11', finalPeriod: true, total: 700, items: [{ ...manual, id: 4, description: 'Phí kỳ sau', amount: 700, ...items }] }
  api.on('GET', '/costs/residents/5/ending-costs', () =>
    json(200, { residentId: 5, total: 1200, statements: [statement, last] }),
  )
}
async function openGather() {
  render(
    <PermissionsProvider>
      <ChargesPage statementId={31} />
    </PermissionsProvider>,
  )
  const dialog = await screen.findByRole('dialog', { name: 'Chi phí kết thúc lưu trú' })
  // Popup hiện trước khi tải xong các kỳ; chờ số liệu thì nút lệnh mới bật
  await within(dialog).findByText(/^Tổng cộng:/)
  return dialog
}

it('quanLyVien_duyetVaChotMoiKyTrongMotPopup', async () => {
  endingGather()
  api.on('POST', '/costs/statements/batch-finalize', json(200, { succeededIds: [31, 32], skipped: [] }))
  const dialog = await openGather()
  expect(dialog).toHaveTextContent('Nguyễn Thị Lan')
  expect(dialog).toHaveTextContent('Tháng 10/2026')
  expect(dialog).toHaveTextContent('Tháng 11/2026')
  expect(within(dialog).queryByRole('button', { name: 'Gửi chốt' })).toBeNull()
  fireEvent.click(within(dialog).getByRole('button', { name: 'Duyệt và chốt' }))
  fireEvent.click(within(dialog).getByRole('button', { name: 'Xác nhận duyệt và chốt' }))
  expect(await screen.findByText('Đã duyệt và chốt 2 bảng.')).toBeInTheDocument()
  const call = api.calls('POST', '/costs/statements/batch-finalize')[0][1]
  expect(JSON.parse(call.body)).toEqual({
    statements: [
      { statementId: 31, expectedTotal: 500 },
      { statementId: 32, expectedTotal: 700 },
    ],
  })
})

it('quanLyVien_chotMoiKy_coKhoanVuot_batBuocLyDo', async () => {
  endingGather({ flags: ['EXCEEDS_CONSENT'] })
  api.on('POST', '/costs/statements/batch-finalize', json(200, { succeededIds: [31, 32], skipped: [] }))
  const dialog = await openGather()
  fireEvent.click(within(dialog).getByRole('button', { name: 'Duyệt và chốt' }))
  fireEvent.click(within(dialog).getByRole('button', { name: 'Xác nhận duyệt và chốt' }))
  expect(await within(dialog).findByText('Cần nhập lý do trước khi thực hiện.')).toBeInTheDocument()
  expect(api.calls('POST', '/costs/statements/batch-finalize')).toHaveLength(0)
  fireEvent.change(within(dialog).getByLabelText('Lý do chấp nhận phần vượt (bắt buộc)'), { target: { value: 'Giá tăng' } })
  fireEvent.click(within(dialog).getByRole('button', { name: 'Xác nhận duyệt và chốt' }))
  await waitFor(() => expect(api.calls('POST', '/costs/statements/batch-finalize')).toHaveLength(1))
  expect(JSON.parse(api.calls('POST', '/costs/statements/batch-finalize')[0][1].body).excessApprovalReason).toBe('Giá tăng')
})

it('quanLyVien_traLaiMoiKyMotLan_batBuocLyDo', async () => {
  endingGather()
  api.on('POST', '/costs/statements/31/return', json(200, {}))
  api.on('POST', '/costs/statements/32/return', json(200, {}))
  const dialog = await openGather()
  fireEvent.click(within(dialog).getByRole('button', { name: 'Trả lại Hành chính' }))
  fireEvent.change(within(dialog).getByLabelText('Lý do (bắt buộc)'), { target: { value: 'Sai đơn giá' } })
  fireEvent.click(within(dialog).getByRole('button', { name: 'Xác nhận trả lại' }))
  expect(await screen.findByText('Đã trả lại Hành chính 2 bảng.')).toBeInTheDocument()
  expect(JSON.parse(api.calls('POST', '/costs/statements/32/return')[0][1].body)).toEqual({ reason: 'Sai đơn giá', itemIds: [] })
})

it('quanLyVien_bangThuong_vanMoChiTietTungBang', async () => {
  endingGather()
  api.on('GET', '/costs/residents/5/ending-costs', json(200, { residentId: 5, total: 500, statements: [statement] }))
  render(
    <PermissionsProvider>
      <ChargesPage statementId={31} />
    </PermissionsProvider>,
  )
  expect(await screen.findByRole('button', { name: 'Duyệt và chốt bảng' })).toBeInTheDocument()
  expect(screen.queryByRole('dialog', { name: 'Chi phí kết thúc lưu trú' })).toBeNull()
})

it('khoanMuaHo_coSoTienKhongDonGia_khongBaoThieuDonGia', async () => {
  permissions(true)
  statement = {
    ...statement,
    items: [{ ...manual, costType: 'PURCHASE_ASSISTANCE', unit: 'mục', unitPrice: null, amount: 450000 }, missing],
  }
  render(
    <PermissionsProvider>
      <ChargesPage statementId={31} />
    </PermissionsProvider>,
  )
  expect(await screen.findByText('1 mục')).toBeInTheDocument()
  expect(screen.getAllByText(/Chưa có đơn giá/)).toHaveLength(1)
})
