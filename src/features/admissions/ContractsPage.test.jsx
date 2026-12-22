import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { json, mockRoutes, problem } from '@/test/fetchRoutes'
import { PermissionsProvider } from '@/common/permissions/permissions'
import { ContractsPage } from './ContractsPage'

// 004 T038 (US3, US4; FR-019 → FR-025a, FR-028 → FR-031): danh sách hợp đồng lọc theo trạng thái, nút lệnh theo
// allowedCommands của hợp đồng, trường tài chính ẩn theo quyền (hiddenFields), gửi ký 409 hiện điều kiện chưa thỏa, ghi nhận
// đã ký cần ngày ký, người đại diện ký và bản scan; đặt cọc chỉ đọc (do 017 tính).

let api

const DRAFT = {
  id: 31,
  contractNumber: 'HD-031',
  residentId: 5,
  residenceType: 'LONG_TERM_RESIDENTIAL',
  startDate: '2026-11-10',
  careLevel: 'REGULAR',
  residencyFeeBillingPeriod: 'MONTH',
  status: 'DRAFT',
  allowedCommands: ['update', 'record-signed', 'cancel'],
  hiddenFields: [],
}
const PENDING = {
  ...DRAFT,
  id: 32,
  residentId: 6,
  contractNumber: 'HD-032',
  status: 'DRAFT',
  allowedCommands: ['update', 'submit-terms-for-approval', 'record-signed', 'cancel'],
}
const ACTIVE = {
  ...DRAFT,
  id: 33,
  residentId: 7,
  contractNumber: 'HD-033',
  status: 'ACTIVE',
  allowedCommands: [],
  overdueSince: '2026-10-30',
  hiddenFields: ['depositAmount'],
}

function renderPage() {
  return render(
    <PermissionsProvider>
      <ContractsPage />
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
      ['VIEW', 'CREATE', 'UPDATE'].map((operation) => ({ function: 'ADMISSION_CONTRACT_DEPOSIT', operation })),
    ),
  )
  api.on('GET', '/contracts', json(200, [DRAFT, PENDING, ACTIVE]))
  const profiles = [
    [5, 'Nguyễn Thị Lan'],
    [6, 'Lê Văn Hải'],
    [7, 'Phạm Thị Mai'],
  ].map(([id, name]) => ({ id, personalInfo: { fullName: name } }))
  api.on('GET', '/residents', json(200, { items: profiles, nextCursor: null }))
  for (const profile of profiles) api.on('GET', `/residents/${profile.id}`, json(200, profile))
  api.on(
    'GET',
    '/residents/6/relationships',
    json(200, [
      {
        id: 1,
        status: 'ACTIVE',
        relationship: 'CHILD',
        representative: true,
        familyMember: { id: 41, fullName: 'Trần Văn Minh' },
      },
    ]),
  )
  api.on(
    'GET',
    '/contracts/31/deposit',
    json(200, { notRequired: false, requiredAmount: 10000000, status: 'NOT_SATISFIED' }),
  )
  api.on('GET', '/contracts/32/deposit', json(200, { notRequired: true, status: 'NOT_REQUIRED' }))
  api.on('GET', '/contracts/33/deposit', json(200, { notRequired: false, status: 'SATISFIED' }))
  for (const id of [31, 32, 33]) api.on('GET', `/contracts/${id}/addenda`, json(200, []))
  api.on('GET', '/contracts/31/non-standard-terms', json(200, []))
  api.on('GET', '/contracts/32/non-standard-terms', json(200, []))
  api.on('GET', '/services', json(200, []))
  // jsdom không có scrollIntoView (form hợp đồng cuộn tới ô lỗi đầu tiên)
  Element.prototype.scrollIntoView = vi.fn()
})

describe('ContractsPage', () => {
  it('FR_029_bangHopDong_locTheoTrangThai_vaDauQuaHan', async () => {
    renderPage()
    fireEvent.click(await screen.findByRole('button', { name: /^Nháp/ }))
    expect(await screen.findByRole('button', { name: 'Nguyễn Thị Lan' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Phạm Thị Mai' })).not.toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Hiệu lực 1' }))
    expect(await screen.findByRole('button', { name: 'Phạm Thị Mai' })).toBeInTheDocument()
    expect(screen.getByText(/Quá hạn từ 30\/10\/2026/)).toBeInTheDocument()
  })

  // Tên người cao tuổi đọc một lần từ GET /residents; người không có trong trang đó (đã rời viện, trang sau) mới gọi riêng
  it('tenNguoiCaoTuoi_docMotLanTuDanhSach_thieuThiGoiRiengTungId', async () => {
    api.on(
      'GET',
      '/residents',
      json(200, {
        items: [
          { id: 5, personalInfo: { fullName: 'Nguyễn Thị Lan' } },
          { id: 6, personalInfo: { fullName: 'Lê Văn Hải' } },
        ],
        nextCursor: 'trang-2',
      }),
    )
    renderPage()
    fireEvent.click(await screen.findByRole('button', { name: /^Nháp/ }))
    expect(await screen.findByRole('button', { name: 'Nguyễn Thị Lan' })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Hiệu lực 1' }))
    expect(await screen.findByRole('button', { name: 'Phạm Thị Mai' })).toBeInTheDocument()

    expect(api.calls('GET', '/residents')).toHaveLength(1)
    expect(api.calls('GET', '/residents/5')).toHaveLength(0)
    expect(api.calls('GET', '/residents/6')).toHaveLength(0)
    expect(api.calls('GET', '/residents/7')).toHaveLength(1)
  })

  // Q-482: không còn Gửi ký; hợp đồng Nháp ghi nhận đã ký trực tiếp, tải được PDF
  it('FR_020_nutLenh_chiTheoAllowedCommands', async () => {
    renderPage()
    fireEvent.click(await screen.findByRole('button', { name: /^Nháp/ }))
    fireEvent.click(await screen.findByRole('button', { name: 'Nguyễn Thị Lan' }))
    expect(await screen.findByRole('button', { name: 'Nộp bản scan' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Tải PDF hợp đồng' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Gửi ký' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Gửi duyệt điều khoản/ })).not.toBeInTheDocument()
  })

  it('FR_030_datCoc_chiDoc_hienKhoanCanCocVaTrangThai', async () => {
    renderPage()
    fireEvent.click(await screen.findByRole('button', { name: /^Nháp/ }))
    fireEvent.click(await screen.findByRole('button', { name: 'Nguyễn Thị Lan' }))
    expect(await screen.findByText(/10\.000\.000/)).toBeInTheDocument()
    // Q-482: hợp đồng Nháp chưa thu cọc được (sổ cọc mở khi Hiệu lực)
    expect(screen.getByText(/Thu sau khi hoàn tất hợp đồng/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Thu cọc|Xác nhận đặt cọc/ })).not.toBeInTheDocument()
  })

  // Audit BF-01 2026-11-27: trường tài chính backend ẩn (hiddenFields) thì không hiện, bỏ dòng ghi chú "Trường tài chính
  // được ẩn…"
  it('FR_028_truongTaiChinhBiAn_khongHien_khongCoDongGhiChu', async () => {
    renderPage()
    fireEvent.click(await screen.findByRole('button', { name: 'Hiệu lực 1' }))
    fireEvent.click(await screen.findByRole('button', { name: 'Phạm Thị Mai' }))
    expect(await screen.findByRole('heading', { name: /Hợp đồng HD-033/ })).toBeInTheDocument()
    expect(await screen.findByRole('heading', { name: 'Thu tiền ban đầu' })).toBeInTheDocument()
    expect(screen.queryByText(/Trường tài chính được ẩn/)).toBeNull()
    expect(screen.queryByText(/Cần [0-9]/)).toBeNull()
  })

  it('BR_M02_09_hopDongHieuLuc_hienNoiDungHienHanhTheoPhuLuc_vaTomTatPhuLuc', async () => {
    api.on(
      'GET',
      '/contracts/33/content',
      json(200, {
        contractId: 33,
        version: 2,
        effectiveFrom: '2026-11-18',
        addendumId: 5,
        content: { ...ACTIVE, careLevel: 'SPECIAL' },
      }),
    )
    api.on(
      'GET',
      '/contracts/33/addenda',
      json(200, [
        {
          id: 5,
          approvalRequestId: 9,
          changeTypes: ['CARE_LEVEL'],
          contentBefore: { careLevel: 'REGULAR' },
          contentAfter: { careLevel: 'SPECIAL' },
          effectiveDate: '2026-11-18',
          status: 'APPLIED',
        },
      ]),
    )
    renderPage()
    fireEvent.click(await screen.findByRole('button', { name: 'Hiệu lực 1' }))
    fireEvent.click(await screen.findByRole('button', { name: 'Phạm Thị Mai' }))

    expect(await screen.findByText(/^Đang áp dụng theo phụ lục .*từ 18\/11\/2026$/)).toBeInTheDocument()
    expect(screen.getAllByText('Đặc biệt').length).toBeGreaterThan(0)
    const row = within(await screen.findByRole('table', { name: 'Phụ lục' })).getAllByRole('row')[1]
    expect(row).toHaveTextContent('Mức chăm sóc')
    expect(row).toHaveTextContent('TrướcThường xuyên')
    expect(row).toHaveTextContent('SauĐặc biệt')
    expect(api.calls('GET', '/contracts/33/content')[0][0]).toMatch(/date=\d{4}-\d{2}-\d{2}/)
  })

  // Kiểm thử 2026-12-23: phụ lục đã đổi loại phòng thì câu báo lệch so giường với loại phòng đang áp dụng, không với bản gốc
  it.each([
    ['giuongKhopPhuLuc_khongBaoLech', 1, null],
    ['giuongKhacPhuLuc_vanBaoLech', 2, 'Giường thuộc phòng ba giường, hợp đồng ghi phòng đôi'],
  ])('BR_M02_09_phuLucDoiLoaiPhong_%s', async (_name, bedRoomTypeId, warning) => {
    const original = { ...ACTIVE, roomTypeId: 2 }
    api.on('GET', '/contracts', json(200, [original]))
    api.on(
      'GET',
      '/contracts/33/content',
      json(200, {
        contractId: 33,
        version: 2,
        effectiveFrom: '2026-11-18',
        addendumId: 5,
        content: { ...original, roomTypeId: 1 },
      }),
    )
    api.on(
      'GET',
      '/bed-allocations',
      json(200, [{ id: 7, residentId: 7, status: 'ACTIVE', location: { roomId: 1, room: 'Phòng 307', bed: 'G1' } }]),
    )
    api.on('GET', '/rooms', json(200, [{ id: 1, roomTypeId: bedRoomTypeId }]))
    api.on(
      'GET',
      '/room-types',
      json(200, [
        { id: 1, name: 'Phòng đôi' },
        { id: 2, name: 'Phòng ba giường' },
      ]),
    )
    renderPage()
    fireEvent.click(await screen.findByRole('button', { name: 'Hiệu lực 1' }))
    fireEvent.click(await screen.findByRole('button', { name: 'Phạm Thị Mai' }))

    expect(await screen.findByText('Phòng 307, G1')).toBeInTheDocument()
    expect(await screen.findByText('Phòng đôi')).toBeInTheDocument()
    if (warning) expect(await screen.findByText(warning)).toBeInTheDocument()
    else expect(screen.queryByText(/^Giường thuộc/)).toBeNull()
  })

  // Góp ý test BF-12 (2026-11-25): phụ lục "Loại phòng" (mã BED, Q-445) ghi tên loại phòng cũ và nhãn giường mới
  it('Q445_phuLucLoaiPhong_hienTenLoaiPhongVaNhanGiuong', async () => {
    api.on(
      'GET',
      '/contracts/33/addenda',
      json(200, [
        {
          id: 8,
          approvalRequestId: 9,
          changeTypes: ['BED'],
          contentBefore: { bedId: null, roomTypeId: 9001 },
          contentAfter: { bedId: 9010, roomTypeId: 9002 },
          effectiveDate: '2026-11-25',
          status: 'APPLIED',
        },
      ]),
    )
    api.on('GET', '/room-types', json(200, [{ id: 9001, name: 'Phòng 2 giường' }]))
    api.on('GET', '/beds/9010', json(200, { id: 9010, location: { label: 'Khu A – Tầng 2 – Phòng 202 – G2' } }))
    renderPage()
    fireEvent.click(await screen.findByRole('button', { name: 'Hiệu lực 1' }))
    fireEvent.click(await screen.findByRole('button', { name: 'Phạm Thị Mai' }))

    expect(await screen.findByText('Phòng 2 giường')).toBeInTheDocument()
    expect(await screen.findByText('Khu A – Tầng 2 – Phòng 202 – G2')).toBeInTheDocument()
  })

  // Kiểm thử BF-08 2026-12-18: phụ lục kẻ bảng (số, hiệu lực, nội dung, trạng thái), chỉ phụ lục đã ký, xem bản đã ký
  it('phuLuc_keBang_chiPhuLucDaKy_xemBanDaKy', async () => {
    api.on(
      'GET',
      '/contracts/33/addenda',
      json(200, [
        {
          id: 8,
          addendumNo: 4,
          approvalRequestId: 28,
          changeTypes: ['DURATION'],
          contentBefore: { endDate: '2028-02-02' },
          contentAfter: { endDate: '2026-12-31' },
          effectiveDate: '2026-12-19',
          status: 'PENDING_EFFECTIVE',
          signedFileId: 115,
        },
        {
          id: 9,
          addendumNo: 5,
          approvalRequestId: 29,
          changeTypes: ['DURATION'],
          contentBefore: { endDate: '2026-12-31' },
          contentAfter: { endDate: '2027-03-31' },
          effectiveDate: '2026-12-20',
          status: 'PENDING_SIGNATURE',
        },
      ]),
    )
    api.on('GET', '/files/115', new Response(new Blob(['x'], { type: 'image/jpeg' })))
    renderPage()
    fireEvent.click(await screen.findByRole('button', { name: 'Hiệu lực 1' }))
    fireEvent.click(await screen.findByRole('button', { name: 'Phạm Thị Mai' }))

    const table = await screen.findByRole('table', { name: 'Phụ lục' })
    expect(within(table).getAllByRole('columnheader').map((h) => h.textContent)).toEqual([
      'Số',
      'Hiệu lực',
      'Nội dung thay đổi',
      'Trạng thái',
      'Xem',
    ])
    const row = within(table).getAllByRole('row')[1]
    expect(row).toHaveTextContent('04')
    expect(row).toHaveTextContent('19/12/2026')
    expect(row).toHaveTextContent('Ngày kết thúc')
    expect(row).toHaveTextContent('Trước02/02/2028')
    expect(row).toHaveTextContent('Sau31/12/2026')
    expect(row).toHaveTextContent('Chờ hiệu lực')

    // D chốt 2026-12-20: bảng chỉ hiện phụ lục đã ký; Chờ ký (số 05) không hiện, không có nút in
    expect(within(table).getAllByRole('row')).toHaveLength(2)
    expect(within(table).queryByRole('button', { name: /Bản in/ })).not.toBeInTheDocument()
    fireEvent.click(within(row).getByRole('button', { name: 'Bản đã ký phụ lục số 04' }))
    await waitFor(() => expect(api.calls('GET', '/files/115')).toHaveLength(1))
  })

  it('FR_025_taiPdf409_hienDieuKienChuaThoa', async () => {
    api.on(
      'GET',
      '/contracts/31/document',
      problem(409, 'CONDITION_NOT_MET', {
        unmetConditions: [{ code: 'CARE_SERVICE', description: 'Cần đúng một dịch vụ chăm sóc theo mức của hợp đồng' }],
      }),
    )
    renderPage()
    fireEvent.click(await screen.findByRole('button', { name: /^Nháp/ }))
    fireEvent.click(await screen.findByRole('button', { name: 'Nguyễn Thị Lan' }))
    fireEvent.click(await screen.findByRole('button', { name: 'Tải PDF hợp đồng' }))
    expect(await screen.findByText('Cần đúng một dịch vụ chăm sóc theo mức của hợp đồng')).toBeInTheDocument()
  })

  it('FR_021_ghiNhanDaKy_canNgayKyNguoiDaiDienVaBanScan', async () => {
    api.on('POST', '/files', json(201, { fileId: 77 }))
    api.on(
      'POST',
      '/contracts/32/record-signed',
      json(200, { contract: { ...PENDING, status: 'ACTIVE' }, warnings: [] }),
    )
    // Hợp đồng nội trú: giường đã phân bổ bắt đầu không sau ngày bắt đầu hợp đồng (FR-021)
    api.on(
      'GET',
      '/bed-allocations',
      json(200, [
        {
          id: 4,
          status: 'FUTURE',
          plannedStartAt: '2026-11-10T01:00:00Z',
          location: { roomId: 1, room: 'Phòng 201', bed: 'G2', label: 'P201 – G2' },
        },
      ]),
    )
    api.on('GET', '/rooms', json(200, [{ id: 1, roomTypeId: 1 }]))
    api.on('GET', '/room-types', json(200, [{ id: 1, name: 'Phòng đôi' }]))
    renderPage()
    fireEvent.click(await screen.findByRole('button', { name: /^Nháp/ }))
    fireEvent.click(await screen.findByRole('button', { name: 'Lê Văn Hải' }))
    fireEvent.click(await screen.findByRole('button', { name: 'Nộp bản scan' }))

    await waitFor(() => expect(screen.getByRole('button', { name: 'Hoàn tất hợp đồng' })).toBeEnabled())
    fireEvent.click(screen.getByRole('button', { name: 'Hoàn tất hợp đồng' }))
    // một người đại diện Hiệu lực thì ghi sẵn tên (chủ dự án chọn 2026-12-01)
    expect(await screen.findByText('Chọn bản scan hợp đồng đã ký')).toBeInTheDocument()
    expect(screen.getByText('Trần Văn Minh')).toBeInTheDocument()

    fireEvent.change(screen.getByLabelText(/^Ngày ký/), { target: { value: '09/11/2026' } })
    fireEvent.change(screen.getByLabelText(/^Bản scan hợp đồng đã ký/), {
      target: { files: [new File(['x'], 'hd.pdf', { type: 'application/pdf' })] },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Hoàn tất hợp đồng' }))

    await waitFor(() => expect(api.calls('POST', '/contracts/32/record-signed')).toHaveLength(1))
    expect(JSON.parse(api.calls('POST', '/contracts/32/record-signed')[0][1].body)).toEqual({
      signedDate: '2026-11-09',
      signingRepresentativeId: 41,
      scanFileId: 77,
    })
  })

  it('FR_019_lapHopDongNhap_thieuTruong_baoTaiO', async () => {
    renderPage()
    fireEvent.click(await screen.findByRole('button', { name: 'Lập hợp đồng' }))
    const dialog = screen.getByRole('dialog')
    fireEvent.click(within(dialog).getByRole('button', { name: 'Lưu hợp đồng nháp' }))
    expect(await within(dialog).findByText('Chọn người cao tuổi')).toBeInTheDocument()
    expect(within(dialog).getByText('Chọn loại lưu trú')).toBeInTheDocument()
    expect(api.calls('POST', '/contracts')).toHaveLength(0)
  })

  it('FR_028_403_hienKhongCoQuyenXem', async () => {
    api.on('GET', '/contracts', problem(403, 'PERMISSION_DENIED'))
    renderPage()
    expect(await screen.findByText(/Bạn không có quyền xem/)).toBeInTheDocument()
  })

  // Ô tìm theo họ tên (không phân biệt dấu) hoặc mã hợp đồng, lọc trong nhóm trạng thái đang chọn
  it('timHopDong_theoTenKhongDau_hoacMaHopDong', async () => {
    renderPage()
    fireEvent.click(await screen.findByRole('button', { name: /^Nháp/ }))
    expect(await screen.findByRole('button', { name: 'Lê Văn Hải' })).toBeInTheDocument()

    fireEvent.change(screen.getByLabelText('Tìm hợp đồng'), { target: { value: 'nguyen thi lan' } })
    expect(screen.getByRole('button', { name: 'Nguyễn Thị Lan' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Lê Văn Hải' })).not.toBeInTheDocument()

    fireEvent.change(screen.getByLabelText('Tìm hợp đồng'), { target: { value: 'HD-032' } })
    expect(screen.getByRole('button', { name: 'Lê Văn Hải' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Nguyễn Thị Lan' })).not.toBeInTheDocument()

    fireEvent.change(screen.getByLabelText('Tìm hợp đồng'), { target: { value: 'không có ai' } })
    expect(screen.getByText('Không có hợp đồng nào khớp ô tìm.')).toBeInTheDocument()
  })

  // Mỗi trang 10 hợp đồng; đổi nhóm hoặc ô tìm thì về trang đầu
  it('phanTrang_10HopDongMotTrang', async () => {
    const many = Array.from({ length: 12 }, (_, i) => ({
      ...ACTIVE,
      id: 100 + i,
      residentId: 7,
      contractNumber: `HD-1${String(i).padStart(2, '0')}`,
    }))
    api.on('GET', '/contracts', json(200, many))
    renderPage()
    fireEvent.click(await screen.findByRole('button', { name: 'Hiệu lực 12' }))
    expect(await screen.findByText('HD-100')).toBeInTheDocument()
    expect(screen.getByText('Trang 1/2')).toBeInTheDocument()
    expect(screen.queryByText('HD-110')).not.toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Sau' }))
    expect(screen.getByText('Trang 2/2')).toBeInTheDocument()
    expect(screen.getByText('HD-110')).toBeInTheDocument()
    expect(screen.queryByText('HD-100')).not.toBeInTheDocument()

    fireEvent.change(screen.getByLabelText('Tìm hợp đồng'), { target: { value: 'HD-1' } })
    expect(screen.getByText('Trang 1/2')).toBeInTheDocument()
  })
})

// Demo 2026-11-25: mở từ thông báo nhắc hợp đồng sắp hết hạn, quá hạn: chọn sẵn bộ lọc và mở chi tiết hợp đồng đó
describe('ContractsPage mở theo contractId', () => {
  it('moTuThongBao_moThangHopDong', async () => {
    render(
      <PermissionsProvider>
        <ContractsPage contractId={33} />
      </PermissionsProvider>,
    )
    const title = await screen.findByRole('heading', { name: /Hợp đồng HD-033/ })
    expect(within(title).getByText('Hiệu lực')).toBeInTheDocument()
    expect(await screen.findByText('Phạm Thị Mai', { selector: 'p' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /^Hiệu lực/, hidden: true })).toHaveAttribute('aria-pressed', 'true')
  })
})
