import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, within } from '@testing-library/react'
import { json, mockRoutes, problem } from '@/test/fetchRoutes'
import { PermissionsProvider } from '@/common/permissions/permissions'
import { BalanceStatuses } from './BalanceStatuses'

// 017 T022 (US5; FR-016 → FR-020): danh sách Sắp hết tiền, Còn nợ; Quản lý viện dừng nhắc có lý do cho hồ sơ trạng
// thái cuối còn nợ, backend chặn hồ sơ chưa ở trạng thái cuối.

const ROWS = [
  {
    residentId: 41,
    paymentCode: 'NCT7K2M9XA',
    balance: 1_200_000,
    status: 'RUNNING_LOW',
    daysCovered: 4,
    unfinalizedTotal: 1_000_000,
    depositRequired: 5_000_000,
    depositBalance: 5_000_000,
    representative: { familyMemberId: 51, fullName: 'Nguyễn Văn Hòa' },
    remindersStopped: false,
  },
  {
    residentId: 42,
    paymentCode: 'NCT123456Z',
    balance: -900_000,
    debt: 900_000,
    status: 'IN_DEBT',
    unfinalizedTotal: 2_000_000,
    representative: null,
    remindersStopped: false,
  },
]

let api

function permissions(keys) {
  api.on(
    'GET',
    '/me/permissions',
    json(
      200,
      keys.map(([fn, op]) => ({ function: fn, operation: op })),
    ),
  )
}

beforeEach(() => {
  api = mockRoutes()
  api.on('GET', '/balance-statuses', json(200, ROWS))
  // Hồ sơ đúng dạng api-001: họ tên nằm trong personalInfo; đọc một lần cả danh sách (không đọc từng hồ sơ)
  api.on(
    'GET',
    '/residents',
    json(200, {
      items: [
        { id: 41, profileCode: 'HS-0041', status: 'IN_RESIDENCE', personalInfo: { fullName: 'Nguyễn Thị Lan' } },
        { id: 42, profileCode: 'HS-0042', status: 'DECEASED', personalInfo: { fullName: 'Trần Văn Minh' } },
      ],
    }),
  )
})

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('BalanceStatuses', () => {
  // Audit màn Số dư 2026-12-04, phương án A (chủ dự án chọn 2026-12-04): bảng data-table chỉ còn Người cao tuổi (kèm mã
  // hồ sơ), Tình trạng, Cần nộp thêm (Q-499); xếp số cần nộp nhiều nhất trước; tình trạng là nhãn màu hổ phách, không đỏ;
  // bấm tên mở khung chi tiết có mã nộp tiền, số dư, chi phí chưa chốt, người đại diện (BF-16 bước 9); đọc hồ sơ một lần
  it('phuongAnA_bangGon_xepCanNopNhieuTruoc_khungChiTiet', async () => {
    permissions([['BALANCE_LEDGER', 'VIEW']])
    render(
      <PermissionsProvider>
        <BalanceStatuses />
      </PermissionsProvider>,
    )
    const table = await screen.findByRole('table')
    expect(table.closest('[data-slot="table-container"]')).toHaveAttribute('data-variant', 'grid')
    expect(
      within(table)
        .getAllByRole('columnheader')
        .map((h) => h.textContent),
    ).toEqual(['Người cao tuổi', 'Tình trạng', 'Cần nộp thêm'])
    const [, first, second] = within(table).getAllByRole('row')
    expect(within(first).getByText('Trần Văn Minh')).toBeInTheDocument()
    expect(within(first).getByText('2.900.000 đ')).toBeInTheDocument()
    expect(within(first).getByText('Còn nợ')).toHaveAttribute('data-slot', 'badge')
    expect(within(first).getByText('Còn nợ')).toHaveClass('text-warning-foreground')
    expect(within(second).getByText('HS-0041')).toBeInTheDocument()
    expect(within(second).getByText('Còn đủ 4 ngày')).toBeInTheDocument()

    fireEvent.click(within(second).getByRole('button', { name: 'Nguyễn Thị Lan' }))
    const detail = await screen.findByRole('dialog')
    expect(within(detail).getByText('HS-0041 · Mã nộp tiền NCT7K2M9XA')).toBeInTheDocument()
    expect(within(detail).getByText('1.200.000 đ')).toBeInTheDocument()
    expect(within(detail).getByText('1.000.000 đ')).toBeInTheDocument()
    expect(within(detail).getByText('Nguyễn Văn Hòa')).toBeInTheDocument()
    expect(api.calls('GET', '/residents')).toHaveLength(1)
    expect(api.calls('GET', '/residents/41')).toHaveLength(0)
  })

  it('audit_tenNguoiCaoTuoiOTrangSau_vanHienTen', async () => {
    api.on(
      'GET',
      '/residents',
      json(200, { items: [{ id: 41, personalInfo: { fullName: 'Nguyễn Thị Lan' } }], nextCursor: 'c2' }),
    )
    api.on(
      'GET',
      (u) => u.pathname === '/api/v1/residents' && u.searchParams.get('cursor') === 'c2',
      json(200, { items: [{ id: 42, personalInfo: { fullName: 'Trần Văn Minh' } }], nextCursor: null }),
    )
    permissions([['BALANCE_LEDGER', 'VIEW']])
    render(
      <PermissionsProvider>
        <BalanceStatuses />
      </PermissionsProvider>,
    )
    expect(await screen.findByText('Trần Văn Minh')).toBeInTheDocument()
  })

  it('audit_moSoGiaoDich_tuKhungChiTiet', async () => {
    permissions([['BALANCE_LEDGER', 'VIEW']])
    const onOpen = vi.fn()
    render(
      <PermissionsProvider>
        <BalanceStatuses onOpen={onOpen} />
      </PermissionsProvider>,
    )
    fireEvent.click(await screen.findByRole('button', { name: 'Trần Văn Minh' }))
    const detail = await screen.findByRole('dialog')
    expect(within(detail).getByText('Chưa có')).toBeInTheDocument()
    fireEvent.click(within(detail).getByRole('button', { name: 'Mở sổ giao dịch' }))
    expect(onOpen).toHaveBeenCalledWith({
      residentId: 42,
      fullName: 'Trần Văn Minh',
      profileCode: 'HS-0042',
      status: 'DECEASED',
    })
  })

  // Audit 2026-12-04 mục 3 → 7 (chủ dự án duyệt bản phác): nút lọc có số đếm, "Cần theo dõi" thay "Tất cả"; đọc một lần,
  // lọc ở web; dòng chú thích lúc tính; người Sắp hết tiền ghi "Còn đủ n ngày" thay 0 đ; cột xếp có aria-sort
  it('FR_017_locCoSoDem_locOWeb_chuThichLucTinh', async () => {
    permissions([['BALANCE_LEDGER', 'VIEW']])
    render(
      <PermissionsProvider>
        <BalanceStatuses />
      </PermissionsProvider>,
    )
    const table = await screen.findByRole('table')
    expect(screen.getByRole('button', { name: 'Cần theo dõi 2' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Sắp hết tiền 1' })).toBeInTheDocument()
    expect(screen.getByText('Tính hằng ngày lúc 02:00 và ngay khi ghi nhận tiền nộp.')).toBeInTheDocument()
    expect(within(table).getByRole('columnheader', { name: 'Cần nộp thêm' })).toHaveAttribute('aria-sort', 'descending')
    const lan = within(table).getByText('Nguyễn Thị Lan').closest('tr')
    expect(within(lan).getByText('Còn đủ 4 ngày')).toBeInTheDocument()
    expect(within(lan).queryByText('0 đ')).not.toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Còn nợ 1' }))
    expect(within(table).queryByText('Nguyễn Thị Lan')).not.toBeInTheDocument()
    expect(within(table).getByText('Trần Văn Minh')).toBeInTheDocument()
    expect(api.calls('GET', '/balance-statuses')).toHaveLength(1)
  })

  // Audit mục 1, 2: Còn nợ ghi phần thiếu so với chi phí chưa chốt (FR-017); Dừng nhắc chỉ cho hồ sơ trạng thái cuối (FR-020)
  it('FR_017_FR_020_khungChiTiet_ghiPhanThieu_dungNhacChiHoSoTrangThaiCuoi', async () => {
    api.on(
      'GET',
      '/residents',
      json(200, {
        items: [
          { id: 41, profileCode: 'HS-0041', status: 'IN_RESIDENCE', personalInfo: { fullName: 'Nguyễn Thị Lan' } },
          { id: 42, profileCode: 'HS-0042', status: 'IN_RESIDENCE', personalInfo: { fullName: 'Trần Văn Minh' } },
        ],
      }),
    )
    permissions([
      ['BALANCE_LEDGER', 'VIEW'],
      ['BALANCE_LEDGER', 'APPROVE'],
    ])
    render(
      <PermissionsProvider>
        <BalanceStatuses />
      </PermissionsProvider>,
    )
    fireEvent.click(await screen.findByRole('button', { name: 'Trần Văn Minh' }))
    const detail = await screen.findByRole('dialog')
    expect(within(detail).getByText('-2.900.000 đ').parentElement).toHaveTextContent(
      'Thiếu so với chi phí chưa chốt -2.900.000 đ',
    )
    expect(within(detail).queryByRole('button', { name: /Dừng nhắc/ })).not.toBeInTheDocument()
  })

  it('FR_020_quanLyVienDungNhac_batBuocLyDo_va409TuBackend', async () => {
    permissions([
      ['BALANCE_LEDGER', 'VIEW'],
      ['BALANCE_LEDGER', 'APPROVE'],
    ])
    api.on(
      'POST',
      '/residents/42/balance/stop-reminders',
      problem(409, 'NOT_FINAL_STATUS', { detail: 'Chỉ dừng nhắc cho hồ sơ đã ở trạng thái cuối (FR-020)' }),
    )
    render(
      <PermissionsProvider>
        <BalanceStatuses />
      </PermissionsProvider>,
    )
    fireEvent.click(await screen.findByRole('button', { name: 'Trần Văn Minh' }))
    fireEvent.click(await screen.findByRole('button', { name: 'Dừng nhắc Trần Văn Minh' }))
    const dialog = await screen.findByRole('dialog', { name: /Dừng nhắc còn nợ/ })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Dừng nhắc' }))
    expect(await within(dialog).findByText('Nhập lý do dừng nhắc')).toBeInTheDocument()

    fireEvent.change(within(dialog).getByLabelText('Lý do'), { target: { value: 'Gia đình không còn liên lạc' } })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Dừng nhắc' }))
    expect(await within(dialog).findByText(/trạng thái cuối/)).toBeInTheDocument()
    const [call] = api.calls('POST', '/residents/42/balance/stop-reminders')
    expect(JSON.parse(call[1].body)).toEqual({ reason: 'Gia đình không còn liên lạc' })
  })
})
