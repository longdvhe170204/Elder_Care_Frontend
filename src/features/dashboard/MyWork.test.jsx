import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, within } from '@testing-library/react'
import { json, mockRoutes } from '@/test/fetchRoutes'
import { MyWork } from './MyWork'

// Việc của tôi (000 FR-073 → FR-076, T118; chủ dự án duyệt 2026-11-29): thẻ đầu Tổng quan, thay "Cần chú ý". Trên là việc
// đang chờ bạn do backend tính (GET /me/work-items), nhóm theo luồng; dưới là thông báo chưa xem. Bấm Mở để xử lý ngay:
// lượt tiếp nhận mở màn Hồ sơ tiếp nhận, người cao tuổi (Bác sĩ, Điều dưỡng) mở khung Việc tiếp nhận tại chỗ.

let api

const ITEMS = {
  total: 2,
  items: [
    {
      flow: 'ADMISSION',
      subject: { type: 'ADMISSION_APPLICATION', id: 5 },
      residentId: 9109,
      title: 'Đặng Văn Long · NCT-2026-009109',
      steps: ['CONTRACT', 'DEPOSIT'],
      since: '2026-11-27T02:00:00Z',
    },
    {
      flow: 'ADMISSION',
      subject: { type: 'RESIDENT', id: 9111 },
      residentId: 9111,
      title: 'Trần Văn Thử Nghiệm · NCT-2026-009111',
      steps: ['ASSESSMENT'],
      since: '2026-11-29T02:00:00Z',
    },
  ],
}

beforeEach(() => {
  api = mockRoutes()
})

describe('MyWork', () => {
  it('hiển thị loại cảnh báo, giờ phát sinh tại Việt Nam và tên loại thủ công', async () => {
    const items = Array.from({ length: 6 }, (_, id) => ({
      flow: 'ALERT',
      subject: { type: 'ALERT', id },
      steps: ['RECEIVE_ALERT'],
      title: 'Cảnh báo ' + id,
      since: '2026-12-20T19:05:00Z',
      alertType: id === 5 ? 'FALL' : 'CHI_SO',
      alertTypeName: id === 5 ? 'Té ngã' : null,
    }))
    api.on('GET', '/me/work-items', json(200, { total: 6, items }))
    render(<MyWork />)
    const all = await screen.findByRole('button', { name: 'Xem tất cả' })
    expect(screen.getAllByText('Chỉ số vượt ngưỡng · 21/12/2026 02:05 · Tiếp nhận')).toHaveLength(5)
    fireEvent.click(all)
    expect(await screen.findByText('Té ngã · 21/12/2026 02:05 · Tiếp nhận')).toBeInTheDocument()
  })

  it('FR_076 giữ thứ tự xen kẽ, xem trước năm việc và lọc toàn bộ danh sách', async () => {
    const items = ['ALERT', 'INCIDENT', 'ALERT', 'INCIDENT', 'ALERT', 'INCIDENT'].map((flow, id) => ({
      flow,
      subject: { type: flow, id },
      steps: ['RECEIVE_' + flow],
      since: '2026-12-15T02:00:00Z',
      title: 'Việc ' + id,
      priority: id < 3 ? 'CRITICAL' : 'MEDIUM',
    }))
    api.on('GET', '/me/work-items', json(200, { total: 6, items }))
    render(<MyWork />)
    const all = await screen.findByRole('button', { name: 'Xem tất cả' })
    expect(screen.getAllByText(/^Việc [0-9]/).map((el) => el.textContent)).toEqual(
      items.slice(0, 5).map((i) => i.title),
    )
    fireEvent.click(all)
    const popup = within(await screen.findByRole('dialog'))
    fireEvent.change(popup.getByRole('combobox'), { target: { value: 'MEDIUM' } })
    expect(popup.getAllByText(/^Việc [0-9]/).map((el) => el.textContent)).toEqual(['Việc 3', 'Việc 4', 'Việc 5'])
  })

  it('viecChoBan_nhomTheoLuong_tenBuoc_moManXuLy', async () => {
    api.on('GET', '/me/work-items', json(200, ITEMS))
    const onNavigate = vi.fn()
    render(<MyWork inbox={null} onNavigate={onNavigate} />)

    const card = await screen.findByRole('region', { name: 'Việc của tôi (2)' })
    const admission = within(card).getByRole('group', { name: 'Tiếp nhận (2)' })
    expect(within(admission).getByText('Đặng Văn Long · NCT-2026-009109')).toBeInTheDocument()
    expect(
      within(admission).getByText('Lập hoặc sửa hợp đồng, Thu tiền ban đầu · chờ từ 27/11/2026'),
    ).toBeInTheDocument()
    expect(within(admission).getByText('Đánh giá đầu vào · chờ từ 29/11/2026')).toBeInTheDocument()

    fireEvent.click(within(admission).getByRole('button', { name: 'Mở Đặng Văn Long · NCT-2026-009109' }))
    expect(onNavigate).toHaveBeenCalledWith('admission-workspace', { id: 5 })
  })

  it('doiTuongNguoiCaoTuoi_moKhungViecTiepNhanTaiCho', async () => {
    api.on('GET', '/me/work-items', json(200, ITEMS))
    render(<MyWork inbox={null} onNavigate={vi.fn()} />)

    fireEvent.click(await screen.findByRole('button', { name: 'Mở Trần Văn Thử Nghiệm · NCT-2026-009111' }))

    await vi.waitFor(() => expect(api.calls('GET', '/residents/9111').length).toBeGreaterThan(0))
  })

  // Kiểm thử bán trú 2026-12-09: Bác sĩ nhận việc kiểu lượt đăng ký nhưng không vào được màn Hồ sơ tiếp nhận
  it('viecChiDanhGiaDauVao_kieuLuotDangKy_moKhungViecTiepNhanTaiCho', async () => {
    api.on(
      'GET',
      '/me/work-items',
      json(200, { total: 1, items: [{ ...ITEMS.items[1], subject: { type: 'ADMISSION_APPLICATION', id: 7 } }] }),
    )
    const onNavigate = vi.fn()
    render(<MyWork inbox={null} onNavigate={onNavigate} />)

    fireEvent.click(await screen.findByRole('button', { name: 'Mở Trần Văn Thử Nghiệm · NCT-2026-009111' }))

    await vi.waitFor(() => expect(api.calls('GET', '/residents/9111').length).toBeGreaterThan(0))
    expect(onNavigate).not.toHaveBeenCalledWith('admission-workspace', expect.anything())
  })

  // Trưởng tầng, người không xem được lượt đăng ký: Mở theo bước của việc (giường mở khung phân bổ giường tại chỗ,
  // người thân mở màn Người thân và quyền), không mở khung Việc tiếp nhận của Bác sĩ
  it('doiTuongNguoiCaoTuoi_moTheoBuoc_giuongVaNguoiThan', async () => {
    const resident = (steps) => ({
      flow: 'ADMISSION',
      subject: { type: 'RESIDENT', id: 9111 },
      residentId: 9111,
      title: 'Trần Văn Thử Nghiệm · NCT-2026-009111',
      steps,
      since: '2026-11-29T02:00:00Z',
    })
    api.on('GET', '/me/work-items', json(200, { total: 1, items: [resident(['CONTACTS'])] }))
    const onNavigate = vi.fn()
    const { unmount } = render(<MyWork inbox={null} onNavigate={onNavigate} />)
    fireEvent.click(await screen.findByRole('button', { name: 'Mở Trần Văn Thử Nghiệm · NCT-2026-009111' }))
    expect(onNavigate).toHaveBeenCalledWith('family-members', { residentId: 9111, openAdd: true })
    unmount()

    api.on('GET', '/me/work-items', json(200, { total: 1, items: [resident(['BED'])] }))
    render(<MyWork inbox={null} onNavigate={vi.fn()} />)
    fireEvent.click(await screen.findByRole('button', { name: 'Mở Trần Văn Thử Nghiệm · NCT-2026-009111' }))
    expect(await screen.findByRole('dialog')).toBeInTheDocument()
    expect(api.calls('GET', '/residents/9111')).toHaveLength(0)
  })

  // Kế toán chỉ có bước Thu tiền ban đầu (chủ dự án 2026-12-01): Mở mở thẳng popup ghi nhận tiền tại Tổng quan, không sang
  // màn Hồ sơ tiếp nhận
  it('thuTienBanDau_moThangPopupTaiCho_khongSangHoSoTiepNhan', async () => {
    api.on(
      'GET',
      '/me/work-items',
      json(200, {
        total: 1,
        items: [
          {
            flow: 'ADMISSION',
            subject: { type: 'RESIDENT', id: 9109 },
            residentId: 9109,
            title: 'Đặng Văn Long · NCT-2026-009109',
            steps: ['DEPOSIT'],
            since: '2026-11-27T02:00:00Z',
          },
        ],
      }),
    )
    api.on(
      'GET',
      '/residents/9109/balance',
      json(200, {
        paymentCode: 'NCTQG0BHWP',
        depositBalance: 0,
        balance: 0,
        depositRequired: 27_000_000,
        advanceRequired: 27_000_000,
      }),
    )
    const onNavigate = vi.fn()
    render(<MyWork inbox={null} onNavigate={onNavigate} />)

    fireEvent.click(await screen.findByRole('button', { name: 'Mở Đặng Văn Long · NCT-2026-009109' }))

    const dialog = await screen.findByRole('dialog', { name: /Thu tiền ban đầu/ })
    expect(within(dialog).getByText(/Đặng Văn Long · NCT-2026-009109/)).toBeInTheDocument()
    expect(await within(dialog).findByLabelText('Số cần thu')).toBeInTheDocument()
    expect(onNavigate).not.toHaveBeenCalled()
  })

  // FR-075a: yêu cầu phê duyệt chờ bạn duyệt, Mở tới đúng yêu cầu ở màn Yêu cầu phê duyệt
  it('yeuCauChoDuyet_moManYeuCauPheDuyet', async () => {
    api.on(
      'GET',
      '/me/work-items',
      json(200, {
        total: 1,
        items: [
          {
            flow: 'APPROVAL',
            subject: { type: 'APPROVAL_REQUEST', id: 77 },
            residentId: 9109,
            title: 'YC-2026-000077',
            steps: ['APPROVE'],
            since: '2026-11-28T02:00:00Z',
          },
        ],
      }),
    )
    const onNavigate = vi.fn()
    render(<MyWork inbox={null} onNavigate={onNavigate} />)

    const group = await screen.findByRole('group', { name: 'Yêu cầu chờ duyệt (1)' })
    expect(within(group).getByText('Duyệt · chờ từ 28/11/2026')).toBeInTheDocument()
    fireEvent.click(within(group).getByRole('button', { name: 'Mở YC-2026-000077' }))
    expect(onNavigate).toHaveBeenCalledWith('approval-requests', { requestId: 77 })
  })

  // Góp ý demo BF-10 (2026-12-08): chỉ có mã YC-… thì người duyệt không biết là việc gì
  it('yeuCauChoDuyet_ghiRoLoai_nguoiCaoTuoi_soTien_nguoiGui', async () => {
    api.on(
      'GET',
      '/me/work-items',
      json(200, {
        total: 1,
        items: [
          {
            flow: 'APPROVAL',
            subject: { type: 'APPROVAL_REQUEST', id: 78 },
            residentId: 9108,
            title: 'YC-2026-000078',
            steps: ['APPROVE'],
            since: '2026-11-28T02:00:00Z',
          },
        ],
      }),
    )
    api.on(
      'GET',
      '/approval-requests/78',
      json(200, {
        id: 78,
        displayCode: 'YC-2026-000078',
        type: 'M11.BALANCE_TRANSACTION',
        content: { type: 'DEPOSIT_REFUND', amount: -3000000, residentId: 9108 },
        requester: { type: 'USER', id: 9, fullName: 'Ngô Văn Kiên' },
      }),
    )
    api.on('GET', '/residents/9108', json(200, { id: 9108, personalInfo: { fullName: 'Bùi Thị Lan' } }))
    const onNavigate = vi.fn()
    render(<MyWork onNavigate={onNavigate} />)

    const title = 'Hoàn tiền cọc · Bùi Thị Lan · 3.000.000 đồng'
    expect(await screen.findByText(title)).toBeInTheDocument()
    expect(screen.getByText('YC-2026-000078 · Ngô Văn Kiên gửi · chờ từ 28/11/2026')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: `Mở ${title}` }))
    expect(onNavigate).toHaveBeenCalledWith('approval-requests', { requestId: 78 })
  })

  // 000 FR-075b: luồng khác mở đúng màn của luồng, kèm mã khi màn nhận được
  it('luongKhac_nhanVaManMo', async () => {
    const item = (flow, type, id, steps) => ({
      flow,
      subject: { type, id },
      residentId: null,
      title: `${type} ${id}`,
      steps,
      since: '2026-11-28T02:00:00Z',
    })
    api.on(
      'GET',
      '/me/work-items',
      json(200, {
        total: 4,
        items: [
          item('PROCUREMENT', 'PROCUREMENT_REQUEST', 12, ['RECONCILE_PURCHASE']),
          item('RESIDENCY_ENDING', 'RESIDENCY_ENDING', 4, ['ENDING_COSTS', 'ENDING_BELONGINGS']),
          item('INVENTORY_CHECK', 'INVENTORY_CHECK', 3, ['COUNT_INVENTORY']),
          item('SHIFT_SWAP', 'SHIFT_SWAP', 8, ['ACCEPT_SWAP']),
        ],
      }),
    )
    const onNavigate = vi.fn()
    render(<MyWork inbox={null} onNavigate={onNavigate} />)

    const ending = await screen.findByRole('group', { name: 'Kết thúc lưu trú (1)' })
    expect(within(ending).getByText('Gửi chốt chi phí kỳ cuối, Trả đồ gửi · chờ từ 28/11/2026')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Mở PROCUREMENT_REQUEST 12' }))
    expect(onNavigate).toHaveBeenLastCalledWith('procurement', { requestId: 12 })
    fireEvent.click(screen.getByRole('button', { name: 'Mở RESIDENCY_ENDING 4' }))
    expect(onNavigate).toHaveBeenLastCalledWith('residency-endings', { endingId: 4 })
    fireEvent.click(screen.getByRole('button', { name: 'Mở INVENTORY_CHECK 3' }))
    expect(onNavigate).toHaveBeenLastCalledWith('belongings', { tab: 'inventory', checkId: 3 })
    fireEvent.click(screen.getByRole('button', { name: 'Mở SHIFT_SWAP 8' }))
    expect(onNavigate).toHaveBeenLastCalledWith('shift-swaps', undefined)
    expect(screen.getByRole('group', { name: 'Đổi ca (1)' })).toBeInTheDocument()
  })

  // Kiểm thử 2026-12-15: Trưởng tầng, Quản lý viện nhận thông báo mà Việc của tôi trống
  it('viecCuaTruongTangQuanLyVien_tenBuocVaManMo', async () => {
    const item = (flow, type, id, steps) => ({
      flow,
      subject: { type, id },
      residentId: 9105,
      title: `${type} ${id}`,
      steps: [steps],
      since: '2026-12-15T02:00:00Z',
    })
    api.on(
      'GET',
      '/me/work-items',
      json(200, {
        total: 7,
        items: [
          item('CALL_REMINDER', 'CALL_REMINDER', 3, 'RECORD_CALL'),
          item('COST_STATEMENT', 'COST_PERIOD', 1, 'FINALIZE_STATEMENTS'),
          item('PURCHASE_ASSISTANCE', 'PURCHASE_ASSISTANCE_REQUEST', 81, 'DECIDE_PURCHASE_ASSISTANCE'),
          item('PICKUP_EXCEPTION', 'PICKUP_EXCEPTION', 75, 'DECIDE_PICKUP_EXCEPTION'),
          item('BED_READINESS', 'BED', 9107, 'CONFIRM_BED_READY'),
          item('ALERT', 'ALERT', 2, 'RECEIVE_ALERT'),
          item('INCIDENT', 'INCIDENT', 5, 'ASSIGN_INCIDENT'),
        ],
      }),
    )
    const onNavigate = vi.fn()
    render(<MyWork onNavigate={onNavigate} />)

    const costs = await screen.findByRole('group', { name: 'Chốt chi phí (1)' })
    expect(within(costs).getByText('Chốt hoặc trả lại · chờ từ 15/12/2026')).toBeInTheDocument()
    expect(screen.queryByText('ALERT 2')).toBeNull()
    const seeAll = screen.getByRole('button', { name: 'Xem tất cả' })
    const opens = [
      ['COST_PERIOD 1', 'charges', { periodId: 1 }],
      ['PURCHASE_ASSISTANCE_REQUEST 81', 'charges', { workspace: 'purchases', purchaseId: 81 }],
      ['PICKUP_EXCEPTION 75', 'pickups', { residentId: 9105, exceptionId: 75 }],
      ['ALERT 2', 'alerts', { alertId: 2 }],
      ['INCIDENT 5', 'incidents', { incidentId: 5 }],
      ['CALL_REMINDER 3', 'notifications', undefined],
    ]
    for (const [title, page, params] of opens) {
      if (['ALERT 2', 'INCIDENT 5'].includes(title)) {
        fireEvent.click(seeAll)
        const dialog = await screen.findByRole('dialog')
        fireEvent.click(within(dialog).getByRole('button', { name: `Mở ${title}` }))
      } else {
        fireEvent.click(screen.getByRole('button', { name: `Mở ${title}` }))
      }
      expect(onNavigate).toHaveBeenLastCalledWith(page, params)
    }
    // Web không có màn xác nhận giường: nêu việc, không có nút Mở
    expect(screen.getByText('Xác nhận sẵn sàng · chờ từ 15/12/2026 · Làm trên app')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Mở BED 9107' })).toBeNull()
  })

  // Q-542: việc sau qua đời chưa xong, Mở vào màn Qua đời đã chọn sẵn người đó
  it('Q542_viecSauQuaDoi_nhomQuaDoi_moManQuaDoiCuaNguoiDo', async () => {
    api.on(
      'GET',
      '/me/work-items',
      json(200, {
        total: 1,
        items: [
          {
            flow: 'POST_DEATH',
            subject: { type: 'DEATH_RECORD', id: 21 },
            residentId: 9041,
            title: 'Trịnh Văn Giáp · NCT-2026-009041',
            steps: ['ENDING_COSTS', 'ENDING_BELONGINGS'],
            since: '2026-12-15T02:00:00Z',
          },
        ],
      }),
    )
    const onNavigate = vi.fn()
    render(<MyWork inbox={null} onNavigate={onNavigate} />)

    const group = await screen.findByRole('group', { name: 'Qua đời (1)' })
    expect(within(group).getByText('Gửi chốt chi phí kỳ cuối, Trả đồ gửi · chờ từ 15/12/2026')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Mở Trịnh Văn Giáp · NCT-2026-009041' }))
    expect(onNavigate).toHaveBeenLastCalledWith('deaths', { residentId: 9041 })
  })

  // Q-542: bảng chi phí Chờ chốt của Quản lý viện; bảng kỳ cuối mở thẳng bảng, bảng tháng gộp mở màn Chi phí
  it('Q542_bangChoChot_quanLyVien_moBangHoacManChiPhi', async () => {
    api.on(
      'GET',
      '/me/work-items',
      json(200, {
        total: 2,
        items: [
          {
            flow: 'COST_CLOSING',
            subject: { type: 'COST_STATEMENT', id: 14 },
            residentId: 9041,
            title: 'Trịnh Văn Giáp · NCT-2026-009041 · Bảng kỳ cuối tháng 12/2026',
            steps: ['FINALIZE_STATEMENT'],
            since: '2026-12-15T04:46:00Z',
          },
          {
            flow: 'COST_CLOSING',
            subject: { type: 'COST_PERIOD', id: 1 },
            residentId: null,
            title: 'Bảng chi phí tháng 12/2026 · 2 bảng',
            steps: ['FINALIZE_STATEMENT'],
            since: '2026-12-15T05:00:00Z',
          },
        ],
      }),
    )
    const onNavigate = vi.fn()
    render(<MyWork inbox={null} onNavigate={onNavigate} />)

    const group = await screen.findByRole('group', { name: 'Chốt bảng chi phí (2)' })
    expect(within(group).getAllByText('Duyệt và chốt bảng · chờ từ 15/12/2026')).toHaveLength(2)
    fireEvent.click(
      screen.getByRole('button', { name: 'Mở Trịnh Văn Giáp · NCT-2026-009041 · Bảng kỳ cuối tháng 12/2026' }),
    )
    expect(onNavigate).toHaveBeenLastCalledWith('charges', { statementId: 14 })
    fireEvent.click(screen.getByRole('button', { name: 'Mở Bảng chi phí tháng 12/2026 · 2 bảng' }))
    expect(onNavigate).toHaveBeenLastCalledWith('charges', { periodId: 1 })
  })

  // Q-515: phiếu đối chiếu chờ Bác sĩ xác nhận hoặc bị trả lại, Mở vào thẳng tab Đối chiếu thuốc của người đó
  it('Q515_phieuDoiChieu_moThangTabDoiChieuCuaNguoiDo', async () => {
    const item = (id, steps) => ({
      flow: 'MEDICATION_RECONCILIATION',
      subject: { type: 'MEDICATION_RECONCILIATION', id },
      residentId: 9107,
      title: `Bùi Văn Long · NCT-2026-009107 #${id}`,
      steps,
      since: '2026-12-08T14:47:00Z',
    })
    api.on(
      'GET',
      '/me/work-items',
      json(200, {
        total: 2,
        items: [item(14, ['CONFIRM_RECONCILIATION']), item(15, ['REVISE_RECONCILIATION'])],
      }),
    )
    const onNavigate = vi.fn()
    render(<MyWork inbox={null} onNavigate={onNavigate} />)

    const group = await screen.findByRole('group', { name: 'Đối chiếu thuốc (2)' })
    expect(within(group).getByText('Xác nhận phiếu đối chiếu · chờ từ 08/12/2026')).toBeInTheDocument()
    expect(within(group).getByText('Sửa và gửi lại phiếu · chờ từ 08/12/2026')).toBeInTheDocument()
    fireEvent.click(within(group).getByRole('button', { name: 'Mở Bùi Văn Long · NCT-2026-009107 #14' }))
    expect(onNavigate).toHaveBeenCalledWith('medication', { mode: 'reconciliation', residentId: 9107 })
  })

  // 2026-12-11: người cao tuổi trong hàng chờ "Cần lập hoặc sửa kế hoạch" là việc của Bác sĩ, Mở vào thẳng kế hoạch của người đó
  // BF-08 (kiểm thử 2026-12-14): yêu cầu điều chỉnh hợp đồng chờ Hành chính vào Việc của tôi, mở thẳng chi tiết yêu cầu
  it('BF08_dieuChinhHopDong_tenBuocTheoTrangThai_moThangYeuCau', async () => {
    const item = (id, step, since) => ({
      flow: 'RESIDENCY_CHANGE',
      subject: { type: 'RESIDENCY_CHANGE_REQUEST', id },
      residentId: 9101,
      title: `Lê Thị Cúc · NCT-2026-009101 #${id}`,
      steps: [step],
      since,
    })
    api.on(
      'GET',
      '/me/work-items',
      json(200, {
        total: 3,
        items: [
          item(18, 'COMPLETE_CHANGE_REQUEST', '2026-12-13T19:01:00Z'),
          item(19, 'REVISE_CHANGE_REQUEST', '2026-12-14T00:08:00Z'),
          item(17, 'SIGN_ADDENDUM', '2026-12-14T01:00:00Z'),
        ],
      }),
    )
    const onNavigate = vi.fn()
    render(<MyWork inbox={null} onNavigate={onNavigate} />)

    const group = await screen.findByRole('group', { name: 'Điều chỉnh hợp đồng (3)' })
    expect(within(group).getByText(/^Hoàn thiện và gửi duyệt/)).toBeInTheDocument()
    expect(within(group).getByText(/^Người đại diện không đồng ý: sửa, gửi lại hoặc hủy/)).toBeInTheDocument()
    expect(within(group).getByText(/^Ghi nhận phụ lục đã ký/)).toBeInTheDocument()
    fireEvent.click(within(group).getByRole('button', { name: 'Mở Lê Thị Cúc · NCT-2026-009101 #17' }))
    expect(onNavigate).toHaveBeenCalledWith('residency-changes', { id: 17 })
  })

  // D yêu cầu 2026-12-19: Bác sĩ mở việc đánh giá lại mức chăm sóc thì vào thẳng phần Đánh giá của người đó
  it('Q564_danhGiaLaiMuc_moThangPhanDanhGia', async () => {
    api.on(
      'GET',
      '/me/work-items',
      json(200, {
        total: 1,
        items: [
          {
            flow: 'RESIDENCY_CHANGE',
            subject: { type: 'RESIDENCY_CHANGE_REQUEST', id: 21 },
            residentId: 9109,
            title: 'Mạnh nv · NCT-2026-009109',
            steps: ['REASSESS_CARE_LEVEL'],
            since: '2026-12-19T03:00:00Z',
          },
        ],
      }),
    )
    api.on('GET', '/residents/9109', json(200, { id: 9109, status: 'IN_RESIDENCE', personalInfo: { fullName: 'Mạnh nv' } }))
    const draft = { id: 7, residentId: 9109, type: 'REASSESSMENT', status: 'DRAFT', bases: [], careNeeds: [] }
    api.on('GET', '/residents/9109/assessments', json(200, [draft]))
    api.on('GET', '/assessments/7', json(200, draft, { ETag: '"1"' }))
    const onNavigate = vi.fn()
    render(<MyWork inbox={null} onNavigate={onNavigate} />)
    fireEvent.click(await screen.findByRole('button', { name: 'Mở Mạnh nv · NCT-2026-009109' }))
    // D yêu cầu 2026-12-20: phiếu đánh giá lại mở ngay tại Tổng quan, không chuyển màn
    expect(await screen.findByRole('dialog', { name: /Đánh giá lại/ })).toBeInTheDocument()
    expect(onNavigate).not.toHaveBeenCalled()
  })

  it('BF06_keHoachChamSocCanXemLai_moThangKeHoachCuaNguoiDo', async () => {
    api.on(
      'GET',
      '/me/work-items',
      json(200, {
        total: 1,
        items: [
          {
            flow: 'CARE_PLAN_REVIEW',
            subject: { type: 'CARE_PLAN', id: 9109 },
            residentId: 9109,
            title: 'Nguyễn Văn Sơn · NCT-2026-009109',
            steps: ['REVIEW_CARE_PLAN'],
            since: '2026-12-09T18:45:00Z',
          },
        ],
      }),
    )
    const onNavigate = vi.fn()
    render(<MyWork inbox={null} onNavigate={onNavigate} />)

    const group = await screen.findByRole('group', { name: 'Kế hoạch chăm sóc (1)' })
    expect(within(group).getByText('Lập hoặc sửa kế hoạch chăm sóc · chờ từ 10/12/2026')).toBeInTheDocument()
    fireEvent.click(within(group).getByRole('button', { name: 'Mở Nguyễn Văn Sơn · NCT-2026-009109' }))
    expect(onNavigate).toHaveBeenCalledWith('care-plans', { residentId: 9109 })
  })

  // BF-02 bước 1 (kiểm thử 2026-12-07): ca sắp tới còn người cao tuổi chưa có người chăm sóc là việc của Trưởng tầng;
  // Mở thì sang màn Phân công ca, chọn sẵn ca đó và người cao tuổi đó
  it('BF02_caConNguoiChuaPhan_moManPhanCongCaDungCa', async () => {
    api.on(
      'GET',
      '/me/work-items',
      json(200, {
        total: 1,
        items: [
          {
            flow: 'SHIFT_ASSIGNMENT',
            subject: { type: 'SHIFT', id: 28 },
            residentId: 9114,
            title: 'Ca 18:00–07:00 ngày 07/12: 1 người cao tuổi chưa có người chăm sóc',
            steps: ['ASSIGN_CARE'],
            since: '2026-12-07T09:00:00Z',
          },
        ],
      }),
    )
    const onNavigate = vi.fn()
    render(<MyWork inbox={null} onNavigate={onNavigate} />)
    const group = await screen.findByRole('group', { name: 'Phân công ca (1)' })
    expect(within(group).getByText('Phân người chăm sóc · chờ từ 07/12/2026')).toBeInTheDocument()
    fireEvent.click(within(group).getByRole('button', { name: /^Mở Ca 18:00–07:00/ }))
    expect(onNavigate).toHaveBeenLastCalledWith('care-task-planning', { shiftId: 28, residentId: 9114 })
  })

  it('khongCoViec_khongCoThongBao_motDong', async () => {
    api.on('GET', '/me/work-items', json(200, { total: 0, items: [] }))
    render(<MyWork inbox={{ unreadCount: 0, items: [] }} onNavigate={vi.fn()} />)

    const card = await screen.findByRole('region', { name: 'Việc của tôi' })
    expect(await within(card).findByText('Không có việc chờ bạn.')).toBeInTheDocument()
  })

  // Chủ dự án 2026-11-29: thẻ chỉ gồm việc cần xử lý (000 FR-073 → FR-076); thông báo xem ở mục menu Thông báo
  it('chiViecCanXuLy_khongLietKeThongBao', async () => {
    api.on('GET', '/me/work-items', json(200, { total: 0, items: [] }))
    render(<MyWork onNavigate={vi.fn()} />)

    const card = await screen.findByRole('region', { name: 'Việc của tôi' })
    expect(await within(card).findByText('Không có việc chờ bạn.')).toBeInTheDocument()
    expect(within(card).queryByText(/Thông báo chưa xem/)).toBeNull()
    expect(within(card).queryByRole('button', { name: /Xử lý/ })).toBeNull()
    expect(api.calls('GET', '/me/notifications')).toHaveLength(0)
  })
})
