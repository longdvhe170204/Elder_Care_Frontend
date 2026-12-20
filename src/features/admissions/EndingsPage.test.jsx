import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { pickResident } from '@/test/pickResident'
import { json, mockRoutes, problem } from '@/test/fetchRoutes'
import { PermissionsProvider } from '@/common/permissions/permissions'
import { EndingsPage } from './EndingsPage'

// 004 T061, T107 (US7; FR-062 → FR-067, BR-M02-12; Q-379): lập hồ sơ kết thúc, danh sách điều kiện (a) → (h) với (h) gồm hai
// ý (quyết toán số dư, tiền cọc và Kế toán đã xác nhận), (e) không có ngoại lệ, ghi nhận bàn giao kèm bản ghi đón, đổi ngày,
// hủy hồ sơ. Bảng hồ sơ lọc theo trạng thái (GET /residency-endings), chọn dòng để mở.

let api

const ENDING = {
  id: 14,
  residentId: 5,
  endCase: 'DISCHARGE',
  expectedEndDate: '2026-11-20',
  status: 'PREPARING',
}

const REQUEST = {
  id: 7,
  residentId: 5,
  residentName: 'Nguyễn Thị Lan',
  familyMemberId: 41,
  familyMemberName: 'Trần Văn Minh',
  endCase: 'CONTRACT_EXPIRED',
  expectedEndDate: '2026-11-30',
  reason: 'Gia đình đón về',
  status: 'PENDING',
}

const CONDITIONS = {
  conditions: [
    { code: 'END_A_COSTS', name: 'Chi phí kỳ cuối đã chốt', status: 'NOT_MET', basis: 'FR-063' },
    { code: 'END_E_HANDOVER', name: 'Đã bàn giao người cao tuổi', status: 'NOT_MET', basis: 'FR-063' },
    { code: 'END_F_CONTRACT', name: 'Hợp đồng được xử lý', status: 'AUTOMATIC', basis: 'FR-063' },
    { code: 'END_H_SETTLEMENT', name: 'Số dư và tiền cọc đã quyết toán', status: 'NOT_MET', basis: 'FR-063' },
    {
      code: 'END_H_SETTLEMENT_CONFIRMATION',
      name: 'Kế toán đã xác nhận quyết toán',
      status: 'NOT_MET',
      basis: 'FR-063',
    },
  ],
  warnings: [],
}

// Mọi điều kiện khác đã đạt, chỉ còn (e) bàn giao: nút Xác nhận kết thúc mở
const READY = {
  conditions: CONDITIONS.conditions.map((c) =>
    c.code === 'END_E_HANDOVER' || c.status !== 'NOT_MET' ? c : { ...c, status: 'MET' },
  ),
  warnings: [],
}

function renderPage(role = 'OFFICE_STAFF', onNavigate = vi.fn()) {
  return render(
    <PermissionsProvider>
      <EndingsPage role={role} onNavigate={onNavigate} />
    </PermissionsProvider>,
  )
}

async function openEnding() {
  fireEvent.click(await screen.findByRole('button', { name: 'Nguyễn Thị Lan' }))
  await screen.findByText('Chi phí kỳ cuối đã chốt')
}

// Mở hồ sơ, điền đủ form Xác nhận kết thúc với thời điểm đã cho rồi bấm; trả về nút của form
async function fillConfirmForm(at) {
  renderPage()
  await openEnding()
  fireEvent.click(screen.getByRole('button', { name: 'Xác nhận kết thúc' }))
  await screen.findByRole('option', { name: 'Trần Văn Minh' })
  await screen.findByRole('option', { name: 'Hoàng Thu Hà' })
  fireEvent.change(screen.getByLabelText('Người thân nhận'), { target: { value: '41' } })
  fireEvent.change(screen.getByLabelText('Thời điểm bàn giao, kết thúc'), { target: { value: at } })
  fireEvent.change(screen.getByLabelText('Nhân viên bàn giao'), { target: { value: '9' } })
  fireEvent.change(screen.getByLabelText('Lý do'), { target: { value: 'Hết hạn hợp đồng' } })
  const confirm = within(screen.getByRole('heading', { name: 'Xác nhận kết thúc lưu trú' }).parentElement).getByRole(
    'button',
    { name: 'Xác nhận kết thúc' },
  )
  fireEvent.click(confirm)
  return confirm
}

beforeEach(() => {
  api = mockRoutes()
  api.on(
    'GET',
    '/me/permissions',
    json(
      200,
      ['VIEW', 'CREATE', 'UPDATE'].map((operation) => ({ function: 'RESIDENCY_END_DEATH', operation })),
    ),
  )
  api.on('GET', '/residency-endings', json(200, [ENDING, { ...ENDING, id: 15, status: 'CANCELLED' }]))
  api.on('GET', '/residency-ending-requests', json(200, []))
  api.on(
    'GET',
    '/contracts',
    json(200, [{ id: 3, status: 'ACTIVE', startDate: '2026-01-01', currentEndDate: '2026-11-30' }]),
  )
  api.on('GET', '/residency-endings/14', json(200, ENDING))
  api.on('GET', '/residency-endings/14/conditions', json(200, CONDITIONS))
  api.on(
    'GET',
    '/residents/5',
    json(200, { id: 5, profileCode: 'NCT-2026-000005', personalInfo: { fullName: 'Nguyễn Thị Lan' } }),
  )
  api.on(
    'GET',
    '/residents/5/relationships',
    json(200, [
      { id: 1, status: 'ACTIVE', relationship: 'CHILD', familyMember: { id: 41, fullName: 'Trần Văn Minh' } },
    ]),
  )
  api.on('GET', '/staff', json(200, [{ id: 9, fullName: 'Hoàng Thu Hà' }]))
  api.on(
    'GET',
    '/residents',
    json(200, { items: [{ id: 5, profileCode: 'NCT-0005', personalInfo: { fullName: 'Nguyễn Thị Lan' } }] }),
  )
})

describe('EndingsPage', () => {
  // Tự demo 2026-12-07: điều kiện tải chậm thì báo đang tải, không để trống như hồ sơ không có điều kiện
  it('dieuKienDangTai_hienDangTai_xongThiHienDanhSach', async () => {
    let respond
    api.on('GET', '/residency-endings/14/conditions', () => new Promise((resolve) => (respond = resolve)))
    renderPage()
    fireEvent.click(await screen.findByRole('button', { name: 'Nguyễn Thị Lan' }))
    expect(await screen.findByText('Đang tải điều kiện kết thúc')).toBeInTheDocument()

    // CI chậm: chữ đang tải có thể hiện trước khi màn gọi /conditions, chờ request đi rồi mới trả lời
    await waitFor(() => expect(respond).toBeTypeOf('function'))
    respond(json(200, CONDITIONS))
    expect(await screen.findByText('Chi phí kỳ cuối đã chốt')).toBeInTheDocument()
    expect(screen.queryByText('Đang tải điều kiện kết thúc')).not.toBeInTheDocument()
  })

  // Tự demo 2026-12-07: API trả 20 người một trang, người ở trang sau vẫn phải chọn được khi lập hồ sơ tại quầy
  it('lapTaiQuay_chonDuocNguoiOTrangSau', async () => {
    const person = (id, fullName) => ({ id, profileCode: `NCT-${id}`, personalInfo: { fullName } })
    api.on('GET', '/residents', (url) =>
      url.searchParams.get('cursor') === 'p2'
        ? json(200, { items: [person(6, 'Võ Văn Phúc')] })
        : json(200, { items: [person(5, 'Nguyễn Thị Lan')], nextCursor: 'p2' }),
    )
    renderPage()
    fireEvent.click(await screen.findByRole('button', { name: 'Lập hồ sơ kết thúc' }))
    const sheet = await screen.findByRole('dialog')
    await pickResident('Võ Văn Phúc', { container: sheet })

    expect(within(sheet).getByLabelText('Người cao tuổi')).toHaveValue('Võ Văn Phúc (NCT-6)')
    const second = api.calls('GET', '/residents').find(([url]) => url.includes('cursor=p2'))
    expect(second[0]).toContain('status=IN_RESIDENCE')
  })

  it('dieuKienTaiLoi_khongConDangTai', async () => {
    let respond
    api.on('GET', '/residency-endings/14/conditions', () => new Promise((resolve) => (respond = resolve)))
    renderPage()
    fireEvent.click(await screen.findByRole('button', { name: 'Nguyễn Thị Lan' }))
    expect(await screen.findByText('Đang tải điều kiện kết thúc')).toBeInTheDocument()

    respond(problem(409, 'CONFLICT'))
    await waitFor(() => expect(screen.queryByText('Đang tải điều kiện kết thúc')).not.toBeInTheDocument())
  })

  // Demo 2026-11-26: mở từ thông báo kết thúc lưu trú (Xử lý) thì hiện ngay hồ sơ đó
  it('moTuThongBao_hienNgayHoSoKetThuc', async () => {
    render(
      <PermissionsProvider>
        <EndingsPage role="OFFICE_STAFF" onNavigate={vi.fn()} endingId={14} />
      </PermissionsProvider>,
    )
    expect(await screen.findByRole('heading', { name: 'Nguyễn Thị Lan' })).toBeInTheDocument()
    expect(await screen.findByText('Chi phí kỳ cuối đã chốt')).toBeInTheDocument()
  })

  // Góp ý demo BF-10 (B14): backend chạy đồng hồ giả lập thì giờ bàn giao điền sẵn theo giờ backend, không theo máy
  it('gioBanGiaoDienSan_theoDongHoGiaLap', async () => {
    api.on('GET', '/residency-endings/14/conditions', json(200, READY))
    api.on('GET', '/testing/clock', json(200, { now: '2026-11-26T02:05:00Z', simulated: true }))
    renderPage()
    await openEnding()
    fireEvent.click(screen.getByRole('button', { name: 'Xác nhận kết thúc' }))

    await waitFor(() => expect(screen.getByLabelText('Thời điểm bàn giao, kết thúc')).toHaveValue('26/11/2026'))
    expect(screen.getByLabelText('Giờ')).toHaveValue('09:05')
  })

  // Demo 2026-11-26: yêu cầu người đại diện gửi trên app; lập hồ sơ điền sẵn
  it('yeuCauNguoiThan_lapHoSoDienSan_guiMaYeuCau', async () => {
    api.on('GET', '/residency-ending-requests', json(200, [REQUEST]))
    api.on('POST', '/residency-endings', json(201, ENDING))
    render(
      <PermissionsProvider>
        <EndingsPage role="OFFICE_STAFF" onNavigate={vi.fn()} requestId={7} />
      </PermissionsProvider>,
    )
    fireEvent.click(await screen.findByRole('button', { name: 'Lập hồ sơ từ yêu cầu' }))
    const sheet = await screen.findByRole('dialog')
    expect(within(sheet).getByLabelText('Ngày kết thúc dự kiến')).toHaveValue('30/11/2026')
    fireEvent.click(within(sheet).getByRole('button', { name: 'Lập hồ sơ' }))

    await waitFor(() => expect(api.calls('POST', '/residency-endings')).toHaveLength(1))
    expect(JSON.parse(api.calls('POST', '/residency-endings')[0][1].body)).toMatchObject({
      residentId: 5,
      endCase: 'CONTRACT_EXPIRED',
      expectedEndDate: '2026-11-30',
      requestedBy: 'Trần Văn Minh (người thân)',
      reason: 'Gia đình đón về',
      endingRequestId: 7,
    })
  })

  // Góp ý demo BF-10 (2026-12-05): danh sách người cao tuổi có phân trang, người gửi yêu cầu không ở trang đầu thì ô chọn
  // trống và dễ chọn nhầm người trùng tên. Lập từ yêu cầu thì người cao tuổi cố định theo yêu cầu, không chọn lại
  it('lapTuYeuCau_nguoiKhongOTrangDau_vanHienTen_khongChonLai', async () => {
    api.on('GET', '/residency-ending-requests', json(200, [REQUEST]))
    api.on('GET', '/residents', json(200, { items: [{ id: 6, profileCode: 'NCT-0006', personalInfo: { fullName: 'Hoàng Văn Em' } }] }))
    api.on('POST', '/residency-endings', json(201, ENDING))
    render(
      <PermissionsProvider>
        <EndingsPage role="OFFICE_STAFF" onNavigate={vi.fn()} requestId={7} />
      </PermissionsProvider>,
    )
    fireEvent.click(await screen.findByRole('button', { name: 'Lập hồ sơ từ yêu cầu' }))
    const sheet = await screen.findByRole('dialog')
    expect(within(sheet).getByText('Nguyễn Thị Lan')).toBeInTheDocument()
    expect(within(sheet).queryByRole('combobox', { name: 'Người cao tuổi' })).not.toBeInTheDocument()
    fireEvent.click(within(sheet).getByRole('button', { name: 'Lập hồ sơ' }))

    await waitFor(() => expect(api.calls('POST', '/residency-endings')).toHaveLength(1))
    expect(JSON.parse(api.calls('POST', '/residency-endings')[0][1].body)).toMatchObject({ residentId: 5, endingRequestId: 7 })
  })

  // Góp ý demo BF-10 (2026-12-05): ô ngày của trình duyệt hiện mm/dd/yyyy trên máy tiếng Anh; ngày nhập dạng dd/mm/yyyy
  it('doiNgayKetThuc_nhapDdMmYyyy_guiNgayChuan', async () => {
    api.on('POST', '/residency-endings/14/change-date', json(200, ENDING))
    renderPage()
    await openEnding()
    fireEvent.click(screen.getByRole('button', { name: 'Đổi ngày kết thúc…' }))
    const field = screen.getByLabelText('Ngày kết thúc dự kiến mới')
    expect(field).toHaveAttribute('placeholder', 'DD/MM/YYYY')
    fireEvent.change(field, { target: { value: '25/11/2026' } })
    fireEvent.change(screen.getByLabelText('Lý do'), { target: { value: 'Gia đình đổi lịch' } })
    fireEvent.click(screen.getByRole('button', { name: 'Lưu ngày mới' }))

    await waitFor(() => expect(api.calls('POST', '/residency-endings/14/change-date')).toHaveLength(1))
    expect(JSON.parse(api.calls('POST', '/residency-endings/14/change-date')[0][1].body)).toEqual({
      expectedEndDate: '2026-11-25',
      reason: 'Gia đình đổi lịch',
    })
  })

  // Demo BF-10 (2026-11-27): không chọn hết hạn hay chấm dứt; theo ngày so với ngày hết hạn hợp đồng
  it('truongHopTheoNgay_truocHanLaChamDut', async () => {
    api.on('GET', '/residency-ending-requests', json(200, [REQUEST]))
    api.on('POST', '/residency-endings', json(201, ENDING))
    render(
      <PermissionsProvider>
        <EndingsPage role="OFFICE_STAFF" onNavigate={vi.fn()} requestId={7} />
      </PermissionsProvider>,
    )
    fireEvent.click(await screen.findByRole('button', { name: 'Lập hồ sơ từ yêu cầu' }))
    const sheet = await screen.findByRole('dialog')
    expect(within(sheet).queryByRole('group', { name: 'Trường hợp kết thúc' })).not.toBeInTheDocument()
    expect(await within(sheet).findByText(/Hợp đồng hết hạn ngày 30\/11\/2026/)).toBeInTheDocument()
    // Góp ý demo BF-10 (2026-12-08): popup giữa màn; dưới ô ngày chỉ ghi ngày hết hạn, không giải thích cách tính phí
    expect(sheet).toHaveAttribute('data-side', 'center')

    fireEvent.change(within(sheet).getByLabelText('Ngày kết thúc dự kiến'), { target: { value: '20/11/2026' } })
    expect(within(sheet).getByText('Hợp đồng hết hạn ngày 30/11/2026.')).toBeInTheDocument()
    expect(within(sheet).queryByText(/Chấm dứt trước hạn|tháng cuối/)).not.toBeInTheDocument()
    fireEvent.click(within(sheet).getByRole('button', { name: 'Lập hồ sơ' }))

    await waitFor(() => expect(api.calls('POST', '/residency-endings')).toHaveLength(1))
    expect(JSON.parse(api.calls('POST', '/residency-endings')[0][1].body).endCase).toBe('CONTRACT_TERMINATION')
  })

  it('yeuCauNguoiThan_tuChoiBatBuocLyDo', async () => {
    api.on('GET', '/residency-ending-requests', json(200, [REQUEST]))
    api.on('POST', '/residency-ending-requests/7/reject', json(200, { ...REQUEST, status: 'REJECTED' }))
    renderPage()
    fireEvent.click(await screen.findByRole('button', { name: 'Từ chối' }))
    fireEvent.click(screen.getByRole('button', { name: 'Xác nhận từ chối' }))
    expect(screen.getByText('Nhập lý do')).toBeInTheDocument()
    expect(api.calls('POST', '/residency-ending-requests/7/reject')).toHaveLength(0)

    fireEvent.change(screen.getByLabelText('Lý do từ chối yêu cầu của Nguyễn Thị Lan'), {
      target: { value: 'Cần trao đổi thêm' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Xác nhận từ chối' }))

    expect(await screen.findByText('Đã từ chối yêu cầu kết thúc lưu trú')).toBeInTheDocument()
    expect(JSON.parse(api.calls('POST', '/residency-ending-requests/7/reject')[0][1].body)).toEqual({
      reason: 'Cần trao đổi thêm',
    })
  })

  // Demo BF-10 (2026-11-29): hồ sơ mã 1 lập từ yêu cầu; key của bảng yêu cầu (version 1) trùng key của hồ sơ đang mở (mã 1)
  // làm React gắn thêm bảng yêu cầu mỗi lần vẽ lại
  it('lapTuYeuCau_hoSoMa1_bamLoc_chiMotBangYeuCau', async () => {
    const first = { ...ENDING, id: 1 }
    api.on('GET', '/residency-ending-requests', json(200, [REQUEST]))
    api.on('GET', '/residency-ending-requests/7', json(200, { ...REQUEST, status: 'HANDLED' }))
    api.on('POST', '/residency-endings', json(201, first))
    api.on('GET', '/residency-endings/1', json(200, first))
    api.on('GET', '/residency-endings/1/conditions', json(200, CONDITIONS))
    render(
      <PermissionsProvider>
        <EndingsPage role="OFFICE_STAFF" onNavigate={vi.fn()} requestId={7} />
      </PermissionsProvider>,
    )
    fireEvent.click(await screen.findByRole('button', { name: 'Lập hồ sơ từ yêu cầu' }))
    const sheet = await screen.findByRole('dialog')
    api.on('GET', '/residency-ending-requests', json(200, []))
    api.on('GET', '/residency-endings', json(200, [first]))
    fireEvent.click(within(sheet).getByRole('button', { name: 'Lập hồ sơ' }))
    expect(await screen.findByText('Yêu cầu của Nguyễn Thị Lan đã được xử lý.')).toBeInTheDocument()
    // Góp ý demo 2026-12-06: thông báo hiện bằng hộp thoại; đóng hộp rồi mới bấm lọc
    fireEvent.click(within(screen.getByRole('dialog', { name: 'Thông báo' })).getByRole('button', { name: 'Đóng' }))
    for (const name of [/Đã kết thúc/, /Đã hủy/, /Đang chuẩn bị/]) fireEvent.click(screen.getByRole('button', { name }))
    await waitFor(() => expect(api.calls('GET', '/residency-endings/1/conditions').length).toBeGreaterThan(0))
    expect(screen.getAllByRole('heading', { name: 'Yêu cầu của người thân' })).toHaveLength(1)
  })

  it('yeuCauMoTuThongBaoDaHuy_baoTrangThai', async () => {
    api.on('GET', '/residency-ending-requests/7', json(200, { ...REQUEST, status: 'CANCELLED' }))
    render(
      <PermissionsProvider>
        <EndingsPage role="OFFICE_STAFF" onNavigate={vi.fn()} requestId={7} />
      </PermissionsProvider>,
    )
    expect(await screen.findByText('Yêu cầu của Nguyễn Thị Lan đã được người thân hủy.')).toBeInTheDocument()
  })

  it('FR_063_moTheoMa_hienDieuKien_vaHaiYCuaMucH', async () => {
    renderPage()
    await openEnding()

    expect(screen.getByRole('heading', { name: 'Nguyễn Thị Lan' })).toBeInTheDocument()
    expect(screen.getByText('Số dư và tiền cọc đã quyết toán')).toBeInTheDocument()
    expect(screen.getByText('Kế toán đã xác nhận quyết toán')).toBeInTheDocument()
    expect(screen.getByRole('group', { name: 'Điều kiện (h): số dư và tiền cọc đã quyết toán' })).toBeInTheDocument()
    // Demo 2026-11-26: (f) hợp đồng, (g) giường tự động nên không hiện
    expect(screen.queryByText(/Tự động/)).not.toBeInTheDocument()
    expect(screen.queryByText('Hợp đồng được xử lý')).not.toBeInTheDocument()
  })

  // Demo 2026-11-26: hồ sơ hiện người đại diện kèm số điện thoại, phòng và giường đang ở
  it('hoSo_hienNguoiDaiDien_soDienThoai_phongGiuong', async () => {
    api.on(
      'GET',
      '/residents/5/relationships',
      json(200, [
        { id: 1, status: 'ACTIVE', representative: false, familyMember: { id: 40, fullName: 'Lê Văn Khác' } },
        {
          id: 2,
          status: 'ACTIVE',
          representative: true,
          familyMember: { id: 41, fullName: 'Trần Văn Minh', phoneNumber: '0911000004' },
        },
      ]),
    )
    api.on('GET', '/residents/5/location', json(200, { location: { room: 'P102', bed: 'G2' } }))
    renderPage()
    await openEnding()
    expect(await screen.findByText('Trần Văn Minh · 0911000004')).toBeInTheDocument()
    expect(screen.getByText('Phòng P102, giường G2')).toBeInTheDocument()
  })

  // Góp ý demo BF-10 (2026-12-01): tên phòng đã có chữ "Phòng" thì không thêm lần nữa
  it('tenPhongDaCoChuPhong_khongLap', async () => {
    api.on('GET', '/residents/5/location', json(200, { location: { room: 'Phòng 102', bed: 'G3' } }))
    renderPage()
    await openEnding()
    expect(await screen.findByText('Phòng 102, giường G3')).toBeInTheDocument()
  })

  // Demo 2026-11-26: điều kiện bàn giao ở dòng cuối, sau quyết toán
  it('dieuKien_banGiaoODongCuoi', async () => {
    renderPage()
    await openEnding()
    const table = screen.getByRole('table', { name: 'Điều kiện kết thúc' })
    const names = within(table)
      .getAllByRole('row')
      .slice(1)
      .map((r) => r.querySelector('td')?.querySelector('span')?.textContent)
    expect(names).toEqual([
      'Chi phí kỳ cuối đã chốt',
      'Số dư và tiền cọc đã quyết toán',
      'Kế toán đã xác nhận quyết toán',
      'Đã bàn giao người cao tuổi',
    ])
  })

  // Demo 2026-11-25: điều kiện dạng bảng; dòng chưa đạt có nút Xử lý mở thẳng màn xử lý của người cao tuổi đó
  it('dieuKienChuaDat_coNutXuLy_moManXuLy', async () => {
    const onNavigate = vi.fn()
    api.on(
      'GET',
      '/me/permissions',
      json(200, [
        { function: 'RESIDENCY_END_DEATH', operation: 'VIEW' },
        { function: 'BALANCE_LEDGER', operation: 'CREATE' },
      ]),
    )
    renderPage('ACCOUNTANT', onNavigate)
    await openEnding()
    const table = screen.getByRole('table', { name: 'Điều kiện kết thúc' })
    const row = (name) => within(table).getByText(name).closest('tr')
    fireEvent.click(within(row('Chi phí kỳ cuối đã chốt')).getByRole('button', { name: /Xử lý/ }))
    // Quay lại mở lại đúng hồ sơ kết thúc đang xem
    expect(onNavigate).toHaveBeenLastCalledWith(
      'charges',
      { residentId: 5, workspace: 'sources', until: '2026-11-20' },
      { endingId: 14 },
    )
    fireEvent.click(within(row('Số dư và tiền cọc đã quyết toán')).getByRole('button', { name: /Xử lý/ }))
    expect(onNavigate).toHaveBeenLastCalledWith('balance', { residentId: 5, focus: 'resident' }, { endingId: 14 })
    expect(within(row('Đã bàn giao người cao tuổi')).queryByRole('button', { name: /Xử lý/ })).toBeNull()
  })

  // Nhóm chốt 2026-12-19: quyết toán là việc của Kế toán; vai trò khác thấy đang chờ ai, không có nút Xử lý
  it('quyetToan_hanhChinh_khongCoNutXuLy_hienChoKeToan', async () => {
    renderPage()
    await openEnding()
    const row = screen.getByText('Số dư và tiền cọc đã quyết toán').closest('tr')
    expect(within(row).queryByRole('button')).toBeNull()
    expect(within(row).getByText('Chờ Kế toán quyết toán')).toBeInTheDocument()
  })

  it('FR_063_dieuKien_datMauXanh_chuaDatMauDo_khongHienMaSpec', async () => {
    api.on(
      'GET',
      '/residency-endings/14/conditions',
      json(200, {
        conditions: [
          { code: 'END_B_BELONGINGS', name: 'Không còn đồ gửi cần nhận', status: 'MET', basis: 'FR-063 (b)' },
          {
            code: 'END_E_HANDOVER',
            name: 'Đã ghi nhận bàn giao người cao tuổi',
            status: 'NOT_MET',
            basis: 'Chưa ghi nhận bàn giao người cao tuổi',
          },
          { code: 'END_G_BED', name: 'Giường được giải phóng', status: 'AUTOMATIC', basis: 'FR-063 (g), FR-065' },
        ],
        warnings: [],
      }),
    )
    renderPage()
    fireEvent.click(await screen.findByRole('button', { name: 'Nguyễn Thị Lan' }))
    await screen.findByText('Không còn đồ gửi cần nhận')

    expect(screen.getByText('Đạt')).toHaveClass('text-success-foreground')
    expect(screen.getByText('Chưa đạt')).toHaveClass('text-destructive')
    expect(screen.getByText('Chưa ghi nhận bàn giao người cao tuổi')).toBeInTheDocument()
    expect(screen.queryByText(/FR-063/)).not.toBeInTheDocument()
  })

  // Demo 2026-11-25 (chủ dự án chốt): bỏ xin ngoại lệ; nút Xác nhận kết thúc khóa khi còn điều kiện khác (e) chưa đạt
  it('xacNhanKetThuc_khoaKhiConDieuKienKhacChuaDat_khongCoXinNgoaiLe', async () => {
    renderPage()
    await openEnding()
    expect(screen.queryByRole('button', { name: /Xin ngoại lệ/ })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Ghi nhận bàn giao/ })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Xác nhận kết thúc' })).toBeDisabled()
    expect(screen.getByText(/Còn 3 điều kiện chưa đạt/)).toBeInTheDocument()
  })

  // Hồ sơ quá ngày dự kiến thì lệnh Kết thúc bị chặn (FR-066a); điều này không nằm trong bảng điều kiện nên khóa nút
  it('xacNhanKetThuc_khoaKhiHoSoQuaNgayDuKien_baoDoiNgay', async () => {
    api.on('GET', '/residency-endings/14', json(200, { ...ENDING, overdueSince: '2026-11-21' }))
    api.on('GET', '/residency-endings/14/conditions', json(200, READY))
    renderPage()
    await openEnding()

    expect(screen.getByRole('button', { name: 'Xác nhận kết thúc' })).toBeDisabled()
    expect(screen.getByText(/Hồ sơ đã quá ngày kết thúc dự kiến/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Đổi ngày kết thúc…' })).toBeEnabled()
  })

  it('xacNhanKetThuc_ghiBanGiaoChoNguoiThan_roiGuiLenhKetThuc', async () => {
    api.on('GET', '/residency-endings/14/conditions', json(200, READY))
    api.on('POST', '/residency-endings/14/handover', json(201, {}))
    api.on('POST', '/residents/5/end-residency', json(200, {}))
    renderPage()
    await openEnding()
    fireEvent.click(screen.getByRole('button', { name: 'Xác nhận kết thúc' }))
    expect(screen.queryByRole('button', { name: 'Cơ sở tiếp nhận' })).not.toBeInTheDocument()
    expect(screen.queryByLabelText('Mã bản ghi đón')).not.toBeInTheDocument()
    fireEvent.change(await screen.findByLabelText('Người thân nhận'), { target: { value: '41' } })
    fireEvent.change(screen.getByLabelText('Thời điểm bàn giao, kết thúc'), { target: { value: '2026-11-20T09:00' } })
    fireEvent.change(await screen.findByLabelText('Nhân viên bàn giao'), { target: { value: '9' } })
    fireEvent.change(screen.getByLabelText('Lý do'), { target: { value: 'Xuất viện theo hợp đồng' } })
    fireEvent.click(
      within(screen.getByRole('heading', { name: 'Xác nhận kết thúc lưu trú' }).parentElement).getByRole('button', {
        name: 'Xác nhận kết thúc',
      }),
    )

    await waitFor(() => expect(api.calls('POST', '/residents/5/end-residency')).toHaveLength(1))
    expect(JSON.parse(api.calls('POST', '/residency-endings/14/handover')[0][1].body)).toEqual({
      recipientType: 'FAMILY_MEMBER',
      familyMemberId: 41,
      handoverAt: '2026-11-20T09:00:00+07:00',
      handoverStaffId: 9,
    })
    expect(JSON.parse(api.calls('POST', '/residents/5/end-residency')[0][1].body)).toEqual({
      reason: 'Xuất viện theo hợp đồng',
      details: { residencyEndingId: 14, effectiveAt: '2026-11-20T09:00:00+07:00' },
    })
  })

  // Lệnh Kết thúc chỉ nhận thời điểm trong ngày kết thúc dự kiến (FR-066): sai ngày thì chặn trước khi ghi bàn giao
  it('xacNhanKetThuc_thoiDiemKhacNgayDuKien_baoTaiO_khongGhiBanGiao', async () => {
    api.on('GET', '/residency-endings/14/conditions', json(200, READY))
    await fillConfirmForm('2026-11-19T09:00')

    expect(screen.getByText(/Thời điểm phải trong ngày kết thúc dự kiến 20\/11\/2026/)).toBeInTheDocument()
    expect(api.calls('POST', '/residency-endings/14/handover')).toHaveLength(0)
    expect(api.calls('POST', '/residents/5/end-residency')).toHaveLength(0)
  })

  // Bàn giao đã ghi mà lệnh Kết thúc lỗi: bấm lại chỉ gửi lệnh Kết thúc, không gửi lại bàn giao
  it('xacNhanKetThuc_lenhKetThucLoi_bamLaiKhongGhiBanGiaoLanHai', async () => {
    api.on('GET', '/residency-endings/14/conditions', json(200, READY))
    api.on('POST', '/residency-endings/14/handover', json(201, {}))
    api.on('POST', '/residents/5/end-residency', json(409, { title: 'Conflict', detail: 'Còn điều kiện chưa đạt' }))
    const confirm = await fillConfirmForm('2026-11-20T09:00')
    expect(await screen.findByText('Đã ghi nhận bàn giao, chỉ còn xác nhận kết thúc')).toBeInTheDocument()

    api.on('POST', '/residents/5/end-residency', json(200, {}))
    fireEvent.change(screen.getByLabelText('Thời điểm bàn giao, kết thúc'), { target: { value: '2026-11-20T10:00' } })
    await waitFor(() => expect(confirm).toBeEnabled())
    fireEvent.click(confirm)

    await waitFor(() => expect(api.calls('POST', '/residents/5/end-residency')).toHaveLength(2))
    expect(api.calls('POST', '/residency-endings/14/handover')).toHaveLength(1)
  })

  it('xacNhanKetThuc_lenhKetThucLoi_dongMoLaiForm_vanKhongGhiBanGiaoLanHai', async () => {
    api.on('GET', '/residency-endings/14/conditions', json(200, READY))
    api.on('POST', '/residency-endings/14/handover', json(201, {}))
    api.on('POST', '/residents/5/end-residency', json(409, { title: 'Conflict', detail: 'Còn điều kiện chưa đạt' }))
    await fillConfirmForm('2026-11-20T09:00')
    await screen.findByText('Đã ghi nhận bàn giao, chỉ còn xác nhận kết thúc')

    fireEvent.click(screen.getByRole('button', { name: 'Đóng' }))
    fireEvent.click(screen.getByRole('button', { name: 'Xác nhận kết thúc' }))

    expect(screen.getByText('Đã ghi nhận bàn giao, chỉ còn xác nhận kết thúc')).toBeInTheDocument()
    expect(screen.queryByLabelText('Người thân nhận')).not.toBeInTheDocument()
  })

  it('xacNhanKetThuc_hanhChinhKhongXemDuocNhanVien_hienTenNguoiGhi', async () => {
    api.on('GET', '/residency-endings/14/conditions', json(200, READY))
    api.on('GET', '/staff', json(200, []))
    api.on(
      'GET',
      '/me',
      json(200, { accountId: 3, type: 'STAFF', fullName: 'Nguyễn Thị Hạnh', roles: ['OFFICE_STAFF'] }),
    )
    renderPage()
    await openEnding()
    fireEvent.click(screen.getByRole('button', { name: 'Xác nhận kết thúc' }))
    expect(await screen.findByText('Nguyễn Thị Hạnh')).toBeInTheDocument()
    expect(screen.queryByText(/Chính bạn/)).not.toBeInTheDocument()
  })

  // Demo 2026-11-25: người đề nghị gõ tên để tìm, gợi ý người cao tuổi, người thân và nhân viên
  it('FR_062_nguoiDeNghi_goiYTheoTen', async () => {
    renderPage()
    fireEvent.click(await screen.findByRole('button', { name: 'Lập hồ sơ kết thúc' }))
    const dialog = screen.getByRole('dialog')
    await pickResident('Nguyễn Thị Lan', { container: dialog })
    const input = within(dialog).getByLabelText('Người đề nghị')
    fireEvent.focus(input)
    await waitFor(() =>
      expect(
        within(within(dialog).getByRole('listbox'))
          .getAllByRole('option')
          .map((o) => o.textContent),
      ).toEqual(['Nguyễn Thị Lan (người cao tuổi)', 'Trần Văn Minh (người thân)', 'Hoàng Thu Hà (nhân viên)']),
    )
  })

  // Demo 2026-11-26 (E): Hành chính chỉ lập hết hạn, chấm dứt hợp đồng; xuất viện, chuyển cơ sở (kèm nơi chuyển đến, lý do
  // y tế) còn ở form của Bác sĩ
  it('lapHoSo_hanhChinh_khongChonTruongHop_khongCoNoiChuyenDenVaLyDoYTe', async () => {
    renderPage()
    fireEvent.click(await screen.findByRole('button', { name: 'Lập hồ sơ kết thúc' }))
    const dialog = screen.getByRole('dialog')
    // 2026-11-27: không còn ô chọn hết hạn hay chấm dứt; hệ thống xác định theo ngày
    expect(within(dialog).queryByRole('group', { name: 'Trường hợp kết thúc' })).not.toBeInTheDocument()
    expect(within(dialog).queryByLabelText('Nơi chuyển đến')).not.toBeInTheDocument()
    expect(within(dialog).queryByText('Vì lý do y tế')).not.toBeInTheDocument()
  })

  // BF-10 (E chốt 2026-11-28, làm 2026-12-02): bỏ đường Bác sĩ; Bác sĩ không lập, không thao tác hồ sơ kết thúc (vẫn ghi
  // nhận qua đời ở màn riêng)
  it('FR_062_bacSi_khongLapKhongThaoTacHoSoKetThuc', async () => {
    renderPage('DOCTOR')
    await openEnding()
    expect(screen.queryByRole('button', { name: 'Lập hồ sơ kết thúc' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Ghi nhận bàn giao…' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Hủy hồ sơ…' })).not.toBeInTheDocument()
  })

  it('FR_067_hoSoDaKetThuc_khongCoNutLenh', async () => {
    api.on('GET', '/residency-endings/14', json(200, { ...ENDING, status: 'COMPLETED' }))
    renderPage()
    await openEnding()
    expect(screen.queryByRole('button', { name: 'Ghi nhận bàn giao…' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Xin ngoại lệ…' })).not.toBeInTheDocument()
  })

  it('FR_062_bangHoSo_locTheoTrangThai_kemSoDem', async () => {
    renderPage()
    const table = await screen.findByRole('table', { name: 'Hồ sơ kết thúc lưu trú' })
    expect(within(table).getAllByRole('row')).toHaveLength(2)
    fireEvent.click(screen.getByRole('button', { name: 'Đã hủy 1' }))
    expect(await within(table).findByText('Đã hủy')).toBeInTheDocument()
    expect(within(table).queryByText('Đang chuẩn bị')).not.toBeInTheDocument()
  })

  // Góp ý demo BF-10 (2026-12-01): dòng phụ dưới tên là mã hồ sơ người cao tuổi, không phải số hồ sơ kết thúc
  it('dongPhu_laMaHoSoNguoiCaoTuoi', async () => {
    renderPage()
    const table = await screen.findByRole('table', { name: 'Hồ sơ kết thúc lưu trú' })
    expect(await within(table).findByText('NCT-2026-000005')).toBeInTheDocument()
    expect(within(table).queryByText(/Hồ sơ mã/)).not.toBeInTheDocument()
  })
  // Góp ý demo BF-10 (2026-12-01): hồ sơ đã hủy không gọi điều kiện (backend trả 409), không hiện khung lỗi
  it('hoSoDaHuy_khongGoiDieuKien_khongHienLoi', async () => {
    api.on('GET', '/residency-endings/15/conditions', problem(409, 'RESIDENCY_ENDING_NOT_PREPARING'))
    api.on('GET', '/residency-endings/15', json(200, { ...ENDING, id: 15, status: 'CANCELLED' }))
    renderPage()
    fireEvent.click(await screen.findByRole('button', { name: 'Đã hủy 1' }))
    fireEvent.click(await screen.findByRole('button', { name: 'Nguyễn Thị Lan' }))
    expect(await screen.findByText('Hồ sơ đã hủy, các điều kiện kết thúc không còn áp dụng.')).toBeInTheDocument()
    expect(api.calls('GET', '/residency-endings/15/conditions')).toHaveLength(0)
    expect(screen.queryByText('Chưa thực hiện được')).not.toBeInTheDocument()
  })
  // Hủy xong không tải lại điều kiện (backend trả 409) và không để lại bảng điều kiện cũ
  it('huyHoSo_anBangDieuKien_khongTaiLaiDieuKien', async () => {
    api.on('POST', '/residency-endings/14/cancel', () => {
      api.on('GET', '/residency-endings/14', json(200, { ...ENDING, status: 'CANCELLED' }))
      api.on('GET', '/residency-endings/14/conditions', problem(409, 'RESIDENCY_ENDING_NOT_PREPARING'))
      return json(200, { ...ENDING, status: 'CANCELLED' })
    })
    renderPage()
    await openEnding()
    const before = api.calls('GET', '/residency-endings/14/conditions').length
    fireEvent.click(screen.getByRole('button', { name: 'Hủy hồ sơ…' }))
    fireEvent.change(screen.getByLabelText('Lý do'), { target: { value: 'Gia đình đổi ý' } })
    fireEvent.click(screen.getByRole('button', { name: 'Xác nhận hủy hồ sơ' }))
    expect(await screen.findByText('Hồ sơ đã hủy, các điều kiện kết thúc không còn áp dụng.')).toBeInTheDocument()
    expect(screen.queryByText('Chi phí kỳ cuối đã chốt')).not.toBeInTheDocument()
    expect(api.calls('GET', '/residency-endings/14/conditions')).toHaveLength(before)
  })
})
