import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { json, mockRoutes, problem } from '@/test/fetchRoutes'
import { PermissionsProvider } from '@/common/permissions/permissions'
import { PickupPage } from './PickupPage'

// 012 T021 (US2; FR-021 → FR-028, BR-M10-03): màn "Quy trình đón" cho nhân viên có quyền lệnh nguồn (Phụ lục 27 dòng
// "Quy trình đón, ngoại lệ đón"). Ghi đón chỉ trực tuyến; không đạt thì backend ghi lần chặn và trả PICKUP_BLOCKED kèm
// blockReason; ngoại lệ đón lập tại quầy, Quản lý viện duyệt kèm lý do. Mong muốn về người đón hiện kèm nhãn người nói
// (DESIGN.md 2.2).

let api

const HA = { familyMemberId: 32, fullName: 'Trần Thu Hà', phoneNumber: '0901000222', relationship: 'GRANDCHILD' }

const RECORDS = [
  {
    id: 51,
    type: 'TEMPORARY_ABSENCE',
    familyMemberId: 32,
    basis: 'PICKUP_LIST',
    at: '2026-11-05T02:00:00Z',
    status: 'USED',
    expiresAt: '2026-11-05T02:30:00Z',
  },
  {
    id: 52,
    type: 'DAY_CARE_DEPARTURE',
    familyMemberId: null,
    basis: 'MANAGER_EXCEPTION',
    at: '2026-11-05T09:00:00Z',
    status: 'UNUSED',
    expiresAt: '2026-11-05T09:30:00Z',
  },
]

const WISHES = {
  effective: [
    {
      id: 92,
      relationshipId: 12,
      fullName: 'Trần Văn Minh',
      type: 'PICKUP',
      wanted: false,
      source: { type: 'RESIDENT', familyMemberId: null },
      recordedBy: 'Lê Thị Mai',
      at: '2026-11-02T03:00:00Z',
      status: 'ACTIVE',
      supersededById: null,
    },
    {
      id: 93,
      relationshipId: 12,
      fullName: 'Trần Văn Minh',
      type: 'VISIT',
      wanted: true,
      source: { type: 'RESIDENT', familyMemberId: null },
      recordedBy: 'Lê Thị Mai',
      at: '2026-11-02T03:00:00Z',
      status: 'ACTIVE',
      supersededById: null,
    },
  ],
  history: [],
  conflictingRights: [],
}

// api-012 `GET /pickup-exceptions` (thêm 2026-11-24, test BF-12 C-2): thay nhập mã ngoại lệ
const EXCEPTIONS = [
  {
    id: 81,
    residentId: 5,
    fullName: 'Ngô Hàng Xóm',
    idDocumentNumber: '0099',
    relationship: 'Hàng xóm',
    reason: 'Con gái ốm, nhờ hàng xóm đón',
    status: 'PENDING_CONFIRMATION',
    createdAt: '2026-11-05T08:00:00Z',
    method: null,
    decisionReason: null,
    effectiveAt: null,
    expiresAt: null,
    pickupRecordId: null,
  },
  {
    id: 82,
    residentId: 5,
    fullName: 'Phạm Văn Nam',
    idDocumentNumber: '0011',
    relationship: 'Cháu họ',
    reason: 'Đón đi khám',
    status: 'EFFECTIVE',
    createdAt: '2026-11-05T07:00:00Z',
    method: 'MANAGER_APPROVAL',
    decisionReason: 'Đã gọi xác minh',
    effectiveAt: '2026-11-05T07:30:00Z',
    expiresAt: '2026-11-05T11:30:00Z',
    pickupRecordId: null,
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

beforeEach(() => {
  api = mockRoutes()
  api.on(
    'GET',
    '/residents',
    json(200, {
      items: [{ id: 5, profileCode: 'NCT-0005', personalInfo: { fullName: 'Nguyễn Thị Lan' }, status: 'IN_RESIDENCE' }],
      nextCursor: null,
    }),
  )
  api.on('GET', '/residents/5/pickup-list', json(200, [HA]))
  api.on('GET', '/residents/5/pickup-records', json(200, RECORDS))
  api.on('GET', '/residents/5/visit-pickup-wishes', json(200, WISHES))
  api.on('GET', '/staff', json(200, [{ id: 9003, fullName: 'Lê Thị Mai', position: 'Hành chính' }]))
  api.on('GET', '/pickup-exceptions', json(200, EXCEPTIONS))
})

afterEach(() => {
  vi.unstubAllGlobals()
})

async function openResident() {
  render(
    <PermissionsProvider>
      <PickupPage />
    </PermissionsProvider>,
  )
  fireEvent.click(await screen.findByRole('button', { name: /Nguyễn Thị Lan/ }))
  return screen.findByRole('table', { name: 'Bản ghi đón' })
}

async function openRecordSheet() {
  fireEvent.click(await screen.findByRole('button', { name: 'Ghi đón' }))
  return screen.findByRole('dialog', { name: 'Ghi đón cho Nguyễn Thị Lan' })
}

describe('Quy trình đón', () => {
  // Test luồng BF-12 (2026-12-05): đầu màn có ngoại lệ đón đang chờ của cả viện, bấm Xem mở người cao tuổi; loại đón lọc
  // theo loại lưu trú (nội trú không có Bán trú về); loại giấy tờ chọn trong danh sách
  it('BF12_ngoaiLeChoCuaCaVien_loaiDonTheoLuuTru', async () => {
    permissions([['PICKUP', 'CREATE']])
    api.on(
      'GET',
      '/residents',
      json(200, {
        items: [
          {
            id: 5,
            profileCode: 'NCT-0005',
            personalInfo: { fullName: 'Nguyễn Thị Lan' },
            status: 'IN_RESIDENCE',
            currentResidenceType: 'LONG_TERM_RESIDENTIAL',
          },
        ],
        nextCursor: null,
      }),
    )
    api.on(
      'GET',
      (u) => u.pathname === '/api/v1/pickup-exceptions' && u.searchParams.get('status') === 'PENDING_CONFIRMATION',
      json(200, [EXCEPTIONS[0]]),
    )
    render(
      <PermissionsProvider>
        <PickupPage />
      </PermissionsProvider>,
    )
    expect(await screen.findByText('Ngoại lệ đón đang chờ xác nhận (1)')).toBeInTheDocument()
    await waitFor(() => expect(screen.getAllByText('Nguyễn Thị Lan').length).toBeGreaterThan(1))
    fireEvent.click(screen.getByRole('button', { name: 'Xem Ngô Hàng Xóm, giấy tờ 0099' }))
    await screen.findByRole('table', { name: 'Bản ghi đón' })

    const sheet = await openRecordSheet()
    expect(within(sheet).getByRole('radio', { name: 'Tạm vắng' })).toBeInTheDocument()
    expect(within(sheet).queryByRole('radio', { name: 'Bán trú về' })).not.toBeInTheDocument()
    expect(within(sheet).getByRole('option', { name: 'Hộ chiếu' })).toBeInTheDocument()
  })

  // Kiểm thử 2026-12-15: Quản lý viện mở từ Việc của tôi thì vào thẳng ngoại lệ đang chờ
  it('moTuViecCuaToi_hienNgayNgoaiLeChoDuyet', async () => {
    permissions([
      ['PICKUP', 'VIEW'],
      ['PICKUP', 'APPROVE'],
    ])
    api.on(
      'GET',
      '/residents/5',
      json(200, { id: 5, profileCode: 'NCT-0005', personalInfo: { fullName: 'Nguyễn Thị Lan' } }),
    )
    render(
      <PermissionsProvider>
        <PickupPage residentId={5} exceptionId={81} />
      </PermissionsProvider>,
    )

    expect(await screen.findByRole('dialog')).toHaveTextContent('Ngô Hàng Xóm')
    expect(screen.getByText('Quy trình đón của Nguyễn Thị Lan')).toBeInTheDocument()
  })

  it('FR_026_bangBanGhiDon_loai_canCu_trangThai', async () => {
    permissions([['PICKUP', 'VIEW']])
    const table = await openResident()

    const used = within(table).getByRole('row', { name: /Tạm vắng/ })
    expect(within(used).getByText('Trần Thu Hà')).toBeInTheDocument()
    expect(within(used).getByText('Trong danh sách')).toBeInTheDocument()
    expect(within(used).getByText('Đã dùng')).toBeInTheDocument()
    const exception = within(table).getByRole('row', { name: /Bán trú về/ })
    expect(within(exception).getByText('Người đón theo ngoại lệ')).toBeInTheDocument()
    expect(within(exception).getByText('Ngoại lệ do Quản lý viện duyệt')).toBeInTheDocument()
    expect(within(exception).getByText('Chưa dùng')).toBeInTheDocument()

    // Danh sách được phép đón và mong muốn về người đón có nhãn người nói; không có quyền tạo thì không có nút lệnh
    expect(screen.getByRole('list', { name: 'Người được phép đón' })).toHaveTextContent('Trần Thu Hà')
    expect(screen.getByText('Không muốn Trần Văn Minh đón')).toBeInTheDocument()
    expect(screen.queryByText('Muốn Trần Văn Minh đến thăm')).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Ghi đón' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Lập yêu cầu ngoại lệ' })).not.toBeInTheDocument()
  })

  it('FR_021_ghiDonTrongDanhSach_guiDungThan', async () => {
    permissions([
      ['PICKUP', 'VIEW'],
      ['PICKUP', 'CREATE'],
    ])
    await openResident()
    const sheet = await openRecordSheet()
    api.on('POST', '/residents/5/pickups', json(201, { ...RECORDS[0], id: 53, status: 'UNUSED' }))

    fireEvent.click(within(sheet).getByRole('button', { name: 'Ghi bản ghi đón' }))
    expect(await within(sheet).findByText('Chọn loại đón')).toBeInTheDocument()
    expect(within(sheet).getByText('Chọn người đón')).toBeInTheDocument()
    expect(within(sheet).getByText('Nhập số giấy tờ xuất trình')).toBeInTheDocument()
    // Chỉ một nhân viên bàn giao thì chọn sẵn (test luồng BF-12 2026-12-05)
    expect(within(sheet).queryByText('Chọn nhân viên bàn giao')).not.toBeInTheDocument()
    expect(within(sheet).getByLabelText('Nhân viên bàn giao')).toHaveValue('9003')
    expect(api.calls('POST', '/residents/5/pickups')).toHaveLength(0)

    fireEvent.click(within(sheet).getByRole('radio', { name: 'Tạm vắng' }))
    fireEvent.click(within(sheet).getByRole('radio', { name: /Trần Thu Hà/ }))
    fireEvent.change(within(sheet).getByLabelText('Loại giấy tờ xuất trình'), { target: { value: 'CCCD' } })
    fireEvent.change(within(sheet).getByLabelText('Số giấy tờ xuất trình'), { target: { value: ' 001234567890 ' } })
    fireEvent.change(await within(sheet).findByLabelText('Nhân viên bàn giao'), { target: { value: '9003' } })
    fireEvent.click(within(sheet).getByRole('button', { name: 'Ghi bản ghi đón' }))

    await waitFor(() => expect(api.calls('POST', '/residents/5/pickups')).toHaveLength(1))
    const [, init] = api.calls('POST', '/residents/5/pickups')[0]
    expect(JSON.parse(init.body)).toEqual({
      type: 'TEMPORARY_ABSENCE',
      familyMemberId: 32,
      presentedIdDocument: { type: 'CCCD', number: '001234567890' },
      handoverStaffId: 9003,
    })
    expect(init.headers['Idempotency-Key']).toMatch(/^[0-9a-f-]{36}$/)
    expect(await screen.findByText('Đã ghi đón')).toBeInTheDocument()
  })

  // Test luồng BF-12 (2026-12-05): chọn người đón thì hiện giấy tờ đã đăng ký để đối chiếu, bấm một lần để điền
  it('BF12_chonNguoiDon_hienGiayToDaDangKy_dienNhanh', async () => {
    permissions([
      ['PICKUP', 'VIEW'],
      ['PICKUP', 'CREATE'],
    ])
    api.on(
      'GET',
      '/residents/5/relationships',
      json(200, [
        {
          id: 12,
          familyMember: { id: 32, fullName: 'Trần Thu Hà', idDocumentType: 'CCCD', idDocumentNumber: '079000000002' },
          status: 'ACTIVE',
        },
      ]),
    )
    await openResident()
    const sheet = await openRecordSheet()
    expect(within(sheet).queryByText(/Giấy tờ đã đăng ký/)).not.toBeInTheDocument()
    fireEvent.click(within(sheet).getByRole('radio', { name: /Trần Thu Hà/ }))
    expect(await within(sheet).findByText('Giấy tờ đã đăng ký: CCCD 079000000002')).toBeInTheDocument()
    fireEvent.click(within(sheet).getByRole('button', { name: 'Khớp, điền giấy tờ này' }))
    expect(within(sheet).getByLabelText('Loại giấy tờ xuất trình')).toHaveValue('CCCD')
    expect(within(sheet).getByLabelText('Số giấy tờ xuất trình')).toHaveValue('079000000002')
  })

  // Test BF-12 (2026-11-24): Hành chính không có ca nên /staff rỗng; người ghi chọn chính mình làm người bàn giao
  it('FR_021_khongCoNguoiCungCa_chonToiLamNguoiBanGiao', async () => {
    permissions([['PICKUP', 'CREATE']])
    api.on('GET', '/staff', json(200, []))
    api.on('GET', '/me', json(200, { accountId: 7, type: 'STAFF', fullName: 'Bùi Thị Hạnh', staffId: 9010 }))
    await openResident()
    const sheet = await openRecordSheet()
    api.on('POST', '/residents/5/pickups', json(201, { ...RECORDS[0], id: 55, type: 'SELF_RETURN' }))

    fireEvent.click(within(sheet).getByRole('radio', { name: 'Tự về' }))
    expect(await within(sheet).findByRole('option', { name: 'Tôi (Bùi Thị Hạnh)' })).toBeInTheDocument()
    fireEvent.change(within(sheet).getByLabelText('Nhân viên tiễn'), { target: { value: '9010' } })
    fireEvent.click(within(sheet).getByRole('button', { name: 'Ghi bản ghi đón' }))

    await waitFor(() => expect(api.calls('POST', '/residents/5/pickups')).toHaveLength(1))
    expect(JSON.parse(api.calls('POST', '/residents/5/pickups')[0][1].body).handoverStaffId).toBe(9010)
  })

  it('FR_021_tuVe_khongCoNguoiDonVaGiayTo', async () => {
    permissions([['PICKUP', 'CREATE']])
    await openResident()
    const sheet = await openRecordSheet()
    api.on('POST', '/residents/5/pickups', json(201, { ...RECORDS[0], id: 54, type: 'SELF_RETURN' }))

    fireEvent.click(within(sheet).getByRole('radio', { name: 'Tự về' }))
    expect(within(sheet).queryByRole('group', { name: 'Người đón' })).not.toBeInTheDocument()
    expect(within(sheet).queryByLabelText('Số giấy tờ xuất trình')).not.toBeInTheDocument()
    fireEvent.change(await within(sheet).findByLabelText('Nhân viên tiễn'), { target: { value: '9003' } })
    fireEvent.click(within(sheet).getByRole('button', { name: 'Ghi bản ghi đón' }))

    await waitFor(() => expect(api.calls('POST', '/residents/5/pickups')).toHaveLength(1))
    expect(JSON.parse(api.calls('POST', '/residents/5/pickups')[0][1].body)).toEqual({
      type: 'SELF_RETURN',
      handoverStaffId: 9003,
    })
  })

  it('FR_023_biChan_hienLyDoVaLanChanDaGhi', async () => {
    permissions([['PICKUP', 'CREATE']])
    await openResident()
    const sheet = await openRecordSheet()
    api.on(
      'POST',
      '/residents/5/pickups',
      problem(409, 'PICKUP_BLOCKED', { detail: 'Lượt đón bị chặn', blockReason: 'ID_DOCUMENT_MISMATCH' }),
    )

    fireEvent.click(within(sheet).getByRole('radio', { name: 'Đi chơi với gia đình' }))
    fireEvent.click(within(sheet).getByRole('radio', { name: /Trần Thu Hà/ }))
    fireEvent.change(within(sheet).getByLabelText('Số giấy tờ xuất trình'), { target: { value: '999' } })
    fireEvent.change(await within(sheet).findByLabelText('Nhân viên bàn giao'), { target: { value: '9003' } })
    fireEvent.click(within(sheet).getByRole('button', { name: 'Ghi bản ghi đón' }))

    expect(await within(sheet).findByText('Giấy tờ xuất trình không khớp số đã đăng ký.')).toBeInTheDocument()
    expect(within(sheet).getByText(/Đã ghi lần chặn đón/)).toBeInTheDocument()
    // Giữ giá trị đã nhập để sửa và ghi lại (DESIGN.md 9.2 điểm 4)
    expect(within(sheet).getByLabelText('Số giấy tờ xuất trình')).toHaveValue('999')
  })

  // Test BF-12 C-2 (2026-11-24): chọn ngoại lệ Hiệu lực trong danh sách thay nhập mã; ngoại lệ Chờ xác nhận không hiện
  it('FR_021_nguoiDonTheoNgoaiLe_chonNgoaiLeHieuLuc', async () => {
    permissions([['PICKUP', 'CREATE']])
    await openResident()
    const sheet = await openRecordSheet()
    api.on('POST', '/residents/5/pickups', json(201, { ...RECORDS[1], id: 55 }))

    fireEvent.click(within(sheet).getByRole('radio', { name: 'Bán trú về' }))
    expect(within(sheet).queryByRole('radio', { name: /Ngô Hàng Xóm/ })).not.toBeInTheDocument()
    fireEvent.click(await within(sheet).findByRole('radio', { name: /Phạm Văn Nam/ }))
    expect(within(sheet).queryByLabelText('Mã yêu cầu ngoại lệ')).not.toBeInTheDocument()
    fireEvent.change(within(sheet).getByLabelText('Số giấy tờ xuất trình'), { target: { value: '0011' } })
    fireEvent.change(await within(sheet).findByLabelText('Nhân viên bàn giao'), { target: { value: '9003' } })
    fireEvent.click(within(sheet).getByRole('button', { name: 'Ghi bản ghi đón' }))

    await waitFor(() => expect(api.calls('POST', '/residents/5/pickups')).toHaveLength(1))
    expect(JSON.parse(api.calls('POST', '/residents/5/pickups')[0][1].body)).toEqual({
      type: 'DAY_CARE_DEPARTURE',
      exceptionId: 82,
      presentedIdDocument: { number: '0011' },
      handoverStaffId: 9003,
    })
  })

  it('FR_024_lapYeuCauNgoaiLe_batBuocDuTruong_vaHienMa', async () => {
    permissions([['PICKUP', 'CREATE']])
    await openResident()
    api.on('POST', '/residents/5/pickup-exceptions', json(201, { id: 81 }))

    fireEvent.click(screen.getByRole('button', { name: 'Lập yêu cầu ngoại lệ' }))
    const sheet = await screen.findByRole('dialog', { name: 'Lập yêu cầu ngoại lệ đón' })
    fireEvent.click(within(sheet).getByRole('button', { name: 'Gửi yêu cầu ngoại lệ' }))
    expect(await within(sheet).findByText('Nhập họ tên người đón')).toBeInTheDocument()
    expect(within(sheet).getByText('Nhập lý do')).toBeInTheDocument()
    expect(api.calls('POST', '/residents/5/pickup-exceptions')).toHaveLength(0)

    fireEvent.change(within(sheet).getByLabelText('Họ tên người đón'), { target: { value: 'Phạm Văn Nam' } })
    fireEvent.change(within(sheet).getByLabelText('Số giấy tờ'), { target: { value: '0011' } })
    fireEvent.change(within(sheet).getByLabelText('Quan hệ với người cao tuổi'), { target: { value: 'Hàng xóm' } })
    fireEvent.change(within(sheet).getByLabelText('Lý do'), { target: { value: 'Con gái ốm, nhờ hàng xóm đón' } })
    fireEvent.click(within(sheet).getByRole('button', { name: 'Gửi yêu cầu ngoại lệ' }))

    await waitFor(() => expect(api.calls('POST', '/residents/5/pickup-exceptions')).toHaveLength(1))
    expect(JSON.parse(api.calls('POST', '/residents/5/pickup-exceptions')[0][1].body)).toEqual({
      fullName: 'Phạm Văn Nam',
      idDocumentNumber: '0011',
      relationship: 'Hàng xóm',
      reason: 'Con gái ốm, nhờ hàng xóm đón',
    })
    expect(await screen.findByText(/Đã lập yêu cầu ngoại lệ đón cho Phạm Văn Nam/)).toBeInTheDocument()
  })

  // Test BF-12 C-2 (2026-11-24, chủ dự án chọn phương án A): bảng ngoại lệ, bấm hàng mở khung chi tiết có lệnh
  it('FR_024_bangNgoaiLe_quanLyDuyetTrongKhungChiTiet_batBuocLyDo', async () => {
    permissions([
      ['PICKUP', 'VIEW'],
      ['PICKUP', 'APPROVE'],
    ])
    await openResident()
    api.on('POST', '/pickup-exceptions/81/approve', json(200, { id: 81 }))

    const table = await screen.findByRole('table', { name: 'Yêu cầu ngoại lệ đón' })
    expect(screen.queryByLabelText('Mã yêu cầu ngoại lệ')).not.toBeInTheDocument()
    const row = within(table).getByRole('row', { name: /Ngô Hàng Xóm/ })
    expect(within(row).getByText('0099')).toBeInTheDocument()
    expect(within(row).getByText('Chờ xác nhận')).toBeInTheDocument()
    fireEvent.click(within(row).getByRole('button', { name: /Ngô Hàng Xóm/ }))

    await screen.findByRole('heading', { name: 'Ngoại lệ đón: Ngô Hàng Xóm' })
    expect(screen.getByText('Con gái ốm, nhờ hàng xóm đón')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Duyệt' }))
    fireEvent.click(screen.getByRole('button', { name: 'Xác nhận duyệt' }))
    expect(await screen.findByText('Nhập lý do')).toBeInTheDocument()
    expect(api.calls('POST', '/pickup-exceptions/81/approve')).toHaveLength(0)

    fireEvent.change(screen.getByLabelText('Lý do'), { target: { value: 'Đã gọi xác minh với con gái' } })
    fireEvent.click(screen.getByRole('button', { name: 'Xác nhận duyệt' }))

    await waitFor(() => expect(api.calls('POST', '/pickup-exceptions/81/approve')).toHaveLength(1))
    expect(JSON.parse(api.calls('POST', '/pickup-exceptions/81/approve')[0][1].body)).toEqual({
      reason: 'Đã gọi xác minh với con gái',
    })
    expect(await screen.findByText('Đã duyệt yêu cầu ngoại lệ đón của Ngô Hàng Xóm')).toBeInTheDocument()
  })

  it('FR_024_ngoaiLeHieuLuc_chiCoHuy', async () => {
    permissions([
      ['PICKUP', 'VIEW'],
      ['PICKUP', 'APPROVE'],
    ])
    await openResident()
    const table = await screen.findByRole('table', { name: 'Yêu cầu ngoại lệ đón' })
    fireEvent.click(within(table).getByRole('button', { name: /Phạm Văn Nam/ }))

    await screen.findByRole('heading', { name: 'Ngoại lệ đón: Phạm Văn Nam' })
    expect(screen.getByRole('button', { name: 'Hủy ngoại lệ' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Duyệt' })).not.toBeInTheDocument()
  })

  it('khongCoQuyenXem_hienKhongCoQuyen', async () => {
    permissions([])
    api.on('GET', '/residents/5/pickup-records', problem(403, 'PERMISSION_DENIED'))
    render(
      <PermissionsProvider>
        <PickupPage />
      </PermissionsProvider>,
    )
    fireEvent.click(await screen.findByRole('button', { name: /Nguyễn Thị Lan/ }))
    expect(await screen.findByText('Bạn không có quyền xem quy trình đón')).toBeInTheDocument()
  })
})
