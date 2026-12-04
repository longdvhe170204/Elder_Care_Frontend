import { afterEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, within } from '@testing-library/react'
import { PermissionsProvider } from '@/common/permissions/permissions'
import { json, mockRoutes, problem } from '@/test/fetchRoutes'
import { BalancePage } from './BalancePage'

// Màn Số dư (Q-500: trước là "Số dư, thu chi") (017 T027, T033, T036, T039): các phần của Kế toán, Quản lý viện duyệt ở màn của 000.

const ALL = [
  { function: 'BALANCE_LEDGER', operation: 'VIEW' },
  { function: 'PAYMENT_NOTICE', operation: 'VIEW' },
  { function: 'STATEMENT_REPORT', operation: 'VIEW' },
  { function: 'STATEMENT_REPORT', operation: 'CREATE' },
  { function: 'SETTLEMENT_RECORD', operation: 'VIEW' },
]
const PENDING_TX = [
  {
    id: 3,
    ledger: 'BALANCE',
    type: 'REFUND',
    amount: -500000,
    at: '2026-11-01T02:00:00Z',
    method: 'BANK_TRANSFER',
    createdBy: 'Kế toán A',
    reason: 'Xin rút',
    status: 'PENDING_APPROVAL',
    adjusted: false,
    approvalRequestId: 12,
    residentId: 7,
    residentName: 'Nguyễn Thị Ánh',
  },
]

function setup(perms = ALL, props = {}) {
  const api = mockRoutes()
  api.on('GET', '/me/permissions', json(200, perms))
  api.on('GET', '/payment-notices/pending-issue', json(200, []))
  api.on('GET', '/balance-transactions/pending-approval', json(200, PENDING_TX))
  api.on(
    'GET',
    '/residents',
    json(200, { items: [{ id: 7, profileCode: 'HS-0007', personalInfo: { fullName: 'Nguyễn Thị Ánh' } }] }),
  )
  api.on(
    'GET',
    '/residents/7/balance',
    json(200, {
      residentId: 7,
      balance: 0,
      depositBalance: 0,
      status: 'NORMAL',
      depositStatus: 'NOT_REQUIRED',
      hiddenFields: [],
    }),
  )
  api.on('GET', '/residents/7/balance-transactions', json(200, []))
  api.on('GET', '/residents/7/settlement', json(200, { conditions: [], hasException: false, versions: [] }))
  api.on('GET', '/residents/7/payment-notices', json(200, []))
  api.on(
    'GET',
    '/residents/7',
    json(200, { id: 7, profileCode: 'HS-0007', personalInfo: { fullName: 'Nguyễn Thị Ánh' } }),
  )
  render(
    <PermissionsProvider>
      <BalancePage {...props} />
    </PermissionsProvider>,
  )
  return api
}

describe('BalancePage (017)', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('UC_85_cacPhanCuaManSoDu_chuyenBangNutLoc', async () => {
    setup()
    expect(await screen.findByRole('heading', { name: 'Số dư' })).toBeInTheDocument()
    fireEvent.click(await screen.findByRole('button', { name: 'Phiếu chờ phát hành' }))
    expect(await screen.findByText('Không có bảng chờ phát hành phiếu')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Giao dịch chờ duyệt' }))
    const row = (await screen.findByText('Xin rút')).closest('tr')
    expect(within(row).getByText('Hoàn tiền')).toBeInTheDocument()
    expect(within(row).getByText('Nguyễn Thị Ánh')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Xuất sao kê, tổng hợp' }))
    expect(await screen.findByRole('button', { name: 'Xuất tổng hợp số dư' })).toBeInTheDocument()
  })

  it('FR_004_timNguoiCaoTuoi_moSoDuGiaoDichQuyetToanPhieu', async () => {
    setup()
    fireEvent.click(await screen.findByRole('button', { name: 'Theo người cao tuổi' }))
    fireEvent.focus(await screen.findByLabelText('Tìm người cao tuổi'))
    fireEvent.click(await screen.findByRole('button', { name: /Nguyễn Thị Ánh/ }))
    expect(await screen.findByRole('heading', { name: 'Số dư của Nguyễn Thị Ánh' })).toBeInTheDocument()
    // Phương án A (2026-12-04): phiếu báo phí gập, bấm mới tải
    fireEvent.click(await screen.findByRole('button', { name: 'Xem phiếu báo phí' }))
    expect(await screen.findByText('Chưa có phiếu báo phí')).toBeInTheDocument()
  })

  // Từ 2026-12-04 (chủ dự án chọn bỏ cột trái): ô tìm ở đầu phần, danh sách thả xuống khi bấm hoặc gõ, chọn thì đóng
  it('soDu_oTimDauTrang_timTheoTenHoacMa_chonMotNguoiThiXemSoDu', async () => {
    const api = setup()
    api.on(
      'GET',
      '/residents',
      json(200, {
        items: [
          { id: 7, profileCode: 'HS-0007', personalInfo: { fullName: 'Nguyễn Thị Ánh' } },
          { id: 8, profileCode: 'HS-0008', personalInfo: { fullName: 'Trần Văn Bình' } },
        ],
      }),
    )
    fireEvent.click(await screen.findByRole('button', { name: 'Theo người cao tuổi' }))
    fireEvent.focus(await screen.findByLabelText('Tìm người cao tuổi'))
    const list = await screen.findByRole('list', { name: 'Người cao tuổi' })
    expect(within(list).getAllByRole('button')).toHaveLength(2)
    expect(within(list).getByText('HS-0008')).toBeInTheDocument()
    fireEvent.change(screen.getByLabelText('Tìm người cao tuổi'), { target: { value: 'binh' } })
    expect(within(list).getAllByRole('button')).toHaveLength(1)
    fireEvent.change(screen.getByLabelText('Tìm người cao tuổi'), { target: { value: 'HS-0007' } })
    fireEvent.click(within(list).getByRole('button', { name: /Nguyễn Thị Ánh/ }))
    // Chọn xong thì danh sách thả xuống đóng, ô tìm xóa chữ đã gõ
    expect(screen.queryByRole('list', { name: 'Người cao tuổi' })).not.toBeInTheDocument()
    expect(screen.getByLabelText('Tìm người cao tuổi')).toHaveValue('')
    expect(await screen.findByRole('heading', { name: 'Số dư của Nguyễn Thị Ánh' })).toBeInTheDocument()
  })

  it('soDu_bangGiaoDichDungKieuTieuDeXanhDam', async () => {
    const api = setup()
    api.on(
      'GET',
      '/residents/7/balance-transactions',
      json(200, [
        {
          id: 1,
          ledger: 'BALANCE',
          type: 'PAYMENT',
          amount: 5000000,
          at: '2026-11-20T06:47:00Z',
          createdBy: 'Ngô Văn Kiên',
          status: 'CONFIRMED',
        },
      ]),
    )
    fireEvent.click(await screen.findByRole('button', { name: 'Theo người cao tuổi' }))
    fireEvent.focus(await screen.findByLabelText('Tìm người cao tuổi'))
    fireEvent.click(await screen.findByRole('button', { name: /Nguyễn Thị Ánh/ }))
    const table = await screen.findByRole('table')
    expect(table.closest('[data-slot="table-container"]')).toHaveAttribute('data-variant', 'grid')
  })

  // BF-16 demo 2026-12-04 (chủ dự án): một chỗ thu tiền. Bỏ phần "Ghi nhận tiền nộp" riêng (chỉ tìm theo mã nộp tiền);
  // Kế toán chọn người ở Theo người cao tuổi rồi bấm "Ghi nhận tiền nộp", mở popup dùng chung với Thu tiền ban đầu (Q-484)
  it('BF16_ghiNhanTienNop_tuTrangCuaNguoiCaoTuoi_popupDungChung', async () => {
    const api = setup([...ALL, { function: 'BALANCE_LEDGER', operation: 'CREATE' }], { role: 'ACCOUNTANT' })
    api.on('GET', '/balance-statuses', json(200, []))
    api.on(
      'POST',
      '/residents/7/cash-payments',
      json(201, { transactions: [], balance: { residentId: 7, balance: 5_000_000, depositBalance: 0 } }),
    )
    expect(await screen.findByRole('button', { name: 'Tình trạng số dư' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Ghi nhận tiền nộp' })).not.toBeInTheDocument()
    expect(screen.queryByLabelText('Mã nộp tiền')).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Theo người cao tuổi' }))
    fireEvent.focus(await screen.findByLabelText('Tìm người cao tuổi'))
    fireEvent.click(await screen.findByRole('button', { name: /Nguyễn Thị Ánh/ }))
    fireEvent.click(await screen.findByRole('button', { name: 'Ghi nhận tiền nộp' }))
    const dialog = await screen.findByRole('dialog')
    expect(within(dialog).getByText('Ghi nhận tiền nộp')).toBeInTheDocument()
    fireEvent.change(await within(dialog).findByLabelText(/^Số tiền nhận/), { target: { value: '5000000' } })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Tiền mặt' }))
    fireEvent.change(within(dialog).getByLabelText(/^Người nộp/), { target: { value: 'Lê Văn Hải' } })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Ghi nhận tiền' }))
    expect(await screen.findByText('Đã ghi nhận 5.000.000 đ')).toBeInTheDocument()
    expect(JSON.parse(api.calls('POST', '/residents/7/cash-payments')[0][1].body)).toMatchObject({
      lines: [{ ledger: 'BALANCE', amount: 5_000_000 }],
      payerName: 'Lê Văn Hải',
    })
    expect(api.calls('GET', '/residents/7/balance').length).toBeGreaterThan(1)
  })

  // Chuyển khoản: Kế toán chép mã nộp tiền trong nội dung chuyển khoản vào cùng ô tìm (BR-M11-12); không khớp tên, mã
  // hồ sơ thì tra theo mã nộp tiền (không phân biệt hoa thường, gạch nối do backend chuẩn hóa)
  it('BF16_oTim_nhanMaNopTien_hienDungNguoiCaoTuoi', async () => {
    const api = setup()
    api.on('GET', '/balances/by-payment-code', json(200, { residentId: 7, paymentCode: 'NCTPXHAPAE' }))
    fireEvent.click(await screen.findByRole('button', { name: 'Theo người cao tuổi' }))
    fireEvent.focus(await screen.findByLabelText('Tìm người cao tuổi'))
    await screen.findByRole('list', { name: 'Người cao tuổi' })
    fireEvent.change(screen.getByLabelText('Tìm người cao tuổi'), { target: { value: 'nctpx-hapae' } })
    fireEvent.focus(await screen.findByLabelText('Tìm người cao tuổi'))
    const list = await screen.findByRole('list', { name: 'Người cao tuổi' })
    const hit = await within(list).findByRole('button', { name: /Nguyễn Thị Ánh/ })
    expect(within(hit).getByText(/Mã nộp tiền NCTPXHAPAE/)).toBeInTheDocument()
    expect(api.calls('GET', '/balances/by-payment-code')[0][0]).toContain('code=nctpx-hapae')
  })

  // Audit 2026-12-04: GET /residents phân trang (20 dòng, nextCursor); danh sách phải có cả người ở trang sau
  it('audit_danhSachNguoiCaoTuoi_docHetCacTrang', async () => {
    const api = setup()
    api.on(
      'GET',
      '/residents',
      json(200, {
        items: [{ id: 7, profileCode: 'HS-0007', personalInfo: { fullName: 'Nguyễn Thị Ánh' } }],
        nextCursor: 'c2',
      }),
    )
    api.on(
      'GET',
      (u) => u.pathname === '/api/v1/residents' && u.searchParams.get('cursor') === 'c2',
      json(200, {
        items: [{ id: 8, profileCode: 'HS-0008', personalInfo: { fullName: 'Trần Văn Bình' } }],
        nextCursor: null,
      }),
    )
    fireEvent.click(await screen.findByRole('button', { name: 'Theo người cao tuổi' }))
    fireEvent.focus(await screen.findByLabelText('Tìm người cao tuổi'))
    const list = await screen.findByRole('list', { name: 'Người cao tuổi' })
    expect(await within(list).findByText('Trần Văn Bình')).toBeInTheDocument()
    expect(within(list).getByText('Nguyễn Thị Ánh')).toBeInTheDocument()
  })

  it('BF16_oTim_maNopTienSai_baoKhongTimThay', async () => {
    const api = setup()
    api.on('GET', '/balances/by-payment-code', problem(404, 'NOT_FOUND'))
    fireEvent.click(await screen.findByRole('button', { name: 'Theo người cao tuổi' }))
    fireEvent.focus(await screen.findByLabelText('Tìm người cao tuổi'))
    await screen.findByRole('list', { name: 'Người cao tuổi' })
    fireEvent.change(screen.getByLabelText('Tìm người cao tuổi'), { target: { value: 'NCT0000001' } })
    expect(await screen.findByText('Không tìm thấy người cao tuổi.')).toBeInTheDocument()
    expect(api.calls('GET', '/balances/by-payment-code')).toHaveLength(1)
  })

  // Demo 2026-11-26: Tình trạng số dư, Giao dịch chờ duyệt chỉ Kế toán, Quản lý viện xem được (backend chặn theo vai trò,
  // FR-013, FR-028); Hành chính không thấy hai nút này, vào thẳng Theo người cao tuổi
  it('FR_005_hanhChinhChiXem_khongCoGhiNhanTienNop_tinhTrang_choDuyet', async () => {
    setup([{ function: 'BALANCE_LEDGER', operation: 'VIEW' }], { role: 'OFFICE_STAFF' })
    expect(await screen.findByRole('button', { name: 'Theo người cao tuổi' })).toBeInTheDocument()
    expect(screen.getByLabelText('Tìm người cao tuổi')).toBeInTheDocument()
    fireEvent.focus(await screen.findByLabelText('Tìm người cao tuổi'))
    fireEvent.click(await screen.findByRole('button', { name: /Nguyễn Thị Ánh/ }))
    expect(await screen.findByRole('heading', { name: 'Số dư của Nguyễn Thị Ánh' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Ghi nhận tiền nộp' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Tình trạng số dư' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Giao dịch chờ duyệt' })).not.toBeInTheDocument()
  })

  it('FR_013_keToan_vanThayTinhTrang_choDuyet', async () => {
    setup(ALL, { role: 'ACCOUNTANT' })
    expect(await screen.findByRole('button', { name: 'Tình trạng số dư' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Giao dịch chờ duyệt' })).toBeInTheDocument()
  })

  // Demo 2026-11-26: nút Xử lý ở điều kiện (h) của Kết thúc lưu trú mở thẳng số dư, quyết toán của đúng người; Hành chính
  // chỉ xem nên trước đây rơi vào "Tình trạng số dư" (chỉ Kế toán, Quản lý viện) và báo không có quyền
  it('FR_063h_moTuKetThucLuuTru_vaoThangSoDuCuaNguoiDo_hanhChinhChiXem', async () => {
    setup(
      [
        { function: 'BALANCE_LEDGER', operation: 'VIEW' },
        { function: 'SETTLEMENT_RECORD', operation: 'VIEW' },
      ],
      { residentId: 7, focus: 'resident' },
    )
    expect(await screen.findByRole('heading', { name: 'Số dư của Nguyễn Thị Ánh' })).toBeInTheDocument()
    expect(screen.queryByLabelText('Tìm người cao tuổi')).not.toBeInTheDocument()
  })

  it('FR_028_khongCoQuyenXemSoDu_hienTrangThaiKhongCoQuyen', async () => {
    setup([{ function: 'PROFILE', operation: 'VIEW' }])
    expect(await screen.findByText('Bạn không có quyền xem số dư')).toBeInTheDocument()
  })
})
