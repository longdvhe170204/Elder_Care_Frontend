import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { json, mockRoutes, problem } from '@/test/fetchRoutes'
import { PermissionsProvider } from '@/common/permissions/permissions'
import { FeedbackPage } from './FeedbackPage'

// 012 T030 (US6; FR-058 → FR-066, BR-M10-05): màn "Phản hồi" của nhân viên. Bảng phản hồi trong phạm vi, lọc theo
// trạng thái và "Quá hạn"; khung chi tiết có nội dung, các mục, lệnh theo trạng thái (Nhận xử lý, Trả lời có hướng xử lý
// và nội dung, Đổi mức, Giao lại chọn người trong phạm vi kèm lý do; nút theo allowedCommands); người gửi không có quyền xem sức khỏe thì cảnh báo lúc soạn trả lời.
// Test luồng BF-12 (2026-12-05): mặc định "Cần xử lý", nút lọc có số đếm; Hành chính ghi phản hồi thay người thân (FR-058).

let api

const COMPLAINT = {
  id: 91,
  residentId: 5,
  senderType: 'FAMILY_MEMBER',
  familyMemberId: 31,
  type: 'COMPLAINT',
  group: 'CARE',
  content: 'Phòng P201 không được dọn hai ngày',
  fileIds: [],
  status: 'NEW',
  priority: 'HIGH',
  dueAt: '2026-11-06T02:00:00Z',
  overdue: true,
  assignee: 'Lê Thu Trang',
  familyMemberName: 'Trần Văn Minh',
  submittedAt: '2026-11-05T02:00:00Z',
}

const QUESTION = {
  ...COMPLAINT,
  id: 92,
  type: 'QUESTION',
  group: 'HEALTH_MEDICATION',
  content: 'Vì sao đổi thuốc?',
  status: 'IN_PROGRESS',
  priority: 'NORMAL',
  overdue: false,
}

// Lệnh được phép của người phụ trách theo trạng thái (FR-066); backend tính, màn chỉ đọc allowedCommands
const COMMANDS_OF = {
  NEW: ['start-handling', 'change-priority', 'add-note', 'reassign'],
  IN_PROGRESS: ['reply', 'change-priority', 'add-note', 'reassign'],
  REPLIED: ['add-note'],
}

function detail(f, extra = {}) {
  return {
    ...f,
    source: 'PORTAL',
    allowedCommands: COMMANDS_OF[f.status] ?? [],
    items: [{ id: 1, type: 'CONTENT', content: f.content, fileIds: [], byAccountId: 7, at: '2026-11-05T02:00:00Z' }],
    senderHealthRightEffective: true,
    ...extra,
  }
}

beforeEach(() => {
  api = mockRoutes()
  api.on(
    'GET',
    '/me/permissions',
    json(200, [
      { function: 'FEEDBACK', operation: 'VIEW' },
      { function: 'FEEDBACK', operation: 'UPDATE' },
    ]),
  )
  api.on('GET', '/feedback', json(200, [COMPLAINT, QUESTION]))
  api.on(
    'GET',
    '/residents/5',
    json(200, { id: 5, profileCode: 'NCT-0005', personalInfo: { fullName: 'Nguyễn Thị Lan' } }),
  )
  api.on('GET', '/feedback/91', json(200, detail(COMPLAINT)))
  api.on('GET', '/feedback/92', json(200, detail(QUESTION, { senderHealthRightEffective: false })))
})

afterEach(() => {
  vi.unstubAllGlobals()
})

function renderPage(props = {}) {
  render(
    <PermissionsProvider>
      <FeedbackPage {...props} />
    </PermissionsProvider>,
  )
  return screen.findByRole('table', { name: 'Phản hồi' })
}

function bodyOf(call) {
  return JSON.parse(call[1].body)
}

describe('Phản hồi của người thân', () => {
  it('BR_M10_05_bangPhanHoi_quaHanChuDo_locQuaHan', async () => {
    const table = await renderPage()

    const row = within(table).getByRole('row', { name: /Phòng P201/ })
    expect(row).toHaveTextContent('Khiếu nại')
    expect(row).toHaveTextContent('Mới, quá hạn')
    expect(row).toHaveTextContent('Lê Thu Trang')
    expect(row).toHaveTextContent('Trần Văn Minh')
    expect(await within(row).findByText('Nguyễn Thị Lan')).toBeInTheDocument()

    fireEvent.click(
      within(screen.getByRole('group', { name: 'Lọc phản hồi' })).getByRole('button', { name: 'Quá hạn (1)' }),
    )
    await waitFor(() => {
      const calls = api.calls('GET', '/feedback')
      const query = new URL(calls[calls.length - 1][0], 'http://x').searchParams
      expect(query.get('overdue')).toBe('true')
    })
  })

  it('BR_M10_05_quaHanLenDau_roiTheoHanGanNhat', async () => {
    const LATER = { ...QUESTION, id: 93, content: 'Hỏi lịch thăm cuối tuần', dueAt: '2026-11-09T02:00:00Z' }
    const SOONER = { ...QUESTION, id: 94, content: 'Hỏi giờ tắm', dueAt: '2026-11-07T02:00:00Z' }
    api.on('GET', '/feedback', json(200, [LATER, SOONER, COMPLAINT]))
    const table = await renderPage()

    const rows = within(table).getAllByRole('row').slice(1)
    expect(rows.map((r) => within(r).getAllByRole('button')[0].textContent)).toEqual([
      'Phòng P201 không được dọn hai ngày',
      'Hỏi giờ tắm',
      'Hỏi lịch thăm cuối tuần',
    ])
  })

  it('FR_066_nhanXuLy_goiLenh', async () => {
    api.on('POST', '/feedback/91/start-handling', json(200, detail({ ...COMPLAINT, status: 'IN_PROGRESS' })))
    const table = await renderPage()

    fireEvent.click(within(table).getByRole('button', { name: /Phòng P201/ }))
    fireEvent.click(await screen.findByRole('button', { name: 'Nhận xử lý' }))

    await waitFor(() => expect(api.calls('POST', '/feedback/91/start-handling')).toHaveLength(1))
    expect(await screen.findByRole('status')).toHaveTextContent('Đã nhận xử lý')
  })

  it('FR_058_traLoi_canhBaoQuyenSucKhoe_batBuocHaiO', async () => {
    api.on('POST', '/feedback/92/reply', json(200, detail({ ...QUESTION, status: 'REPLIED' })))
    const table = await renderPage()

    fireEvent.click(within(table).getByRole('button', { name: /Vì sao đổi thuốc/ }))
    expect(await screen.findByText(/Người gửi không có quyền xem sức khỏe/)).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Gửi trả lời' }))
    expect(await screen.findByText('Nhập hướng xử lý')).toBeInTheDocument()
    expect(api.calls('POST', '/feedback/92/reply')).toHaveLength(0)

    fireEvent.change(screen.getByLabelText('Hướng xử lý'), { target: { value: 'Mời gia đình gặp Bác sĩ' } })
    fireEvent.change(screen.getByLabelText('Nội dung trả lời'), { target: { value: 'Mời liên hệ trực tiếp' } })
    fireEvent.click(screen.getByRole('button', { name: 'Gửi trả lời' }))

    await waitFor(() => expect(api.calls('POST', '/feedback/92/reply')).toHaveLength(1))
    expect(bodyOf(api.calls('POST', '/feedback/92/reply')[0])).toEqual({
      handlingDirection: 'Mời gia đình gặp Bác sĩ',
      content: 'Mời liên hệ trực tiếp',
    })
  })

  it('FR_062_doiMuc_batBuocLyDo', async () => {
    api.on('POST', '/feedback/92/change-priority', json(200, detail({ ...QUESTION, priority: 'HIGH' })))
    const table = await renderPage()

    fireEvent.click(within(table).getByRole('button', { name: /Vì sao đổi thuốc/ }))
    fireEvent.click(await screen.findByRole('button', { name: 'Đổi mức' }))
    fireEvent.click(screen.getByRole('button', { name: 'Lưu mức mới' }))
    expect(await screen.findByText('Nhập lý do')).toBeInTheDocument()

    fireEvent.change(screen.getByLabelText('Lý do'), { target: { value: 'Ảnh hưởng sức khỏe' } })
    fireEvent.click(screen.getByRole('button', { name: 'Lưu mức mới' }))
    await waitFor(() => expect(api.calls('POST', '/feedback/92/change-priority')).toHaveLength(1))
    expect(bodyOf(api.calls('POST', '/feedback/92/change-priority')[0])).toEqual({
      priority: 'HIGH',
      reason: 'Ảnh hưởng sức khỏe',
    })
  })

  it('FR_066_nutLenhTheoAllowedCommands_hienNguoiGui', async () => {
    api.on('GET', '/feedback/91', json(200, detail(COMPLAINT, { allowedCommands: ['add-note'] })))
    const table = await renderPage()

    fireEvent.click(within(table).getByRole('button', { name: /Phòng P201/ }))
    expect(await screen.findByRole('button', { name: 'Ghi chú' })).toBeInTheDocument()
    expect(screen.getByText(/Trần Văn Minh/, { selector: 'p' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Nhận xử lý' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Đổi mức' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Giao lại' })).not.toBeInTheDocument()
  })

  // Test BF-12 (2026-11-24): phản hồi Đóng cho biết đóng lúc nào và cách đóng (FR-064)
  it('FR_064_dong_hienThoiDiemVaCachDong', async () => {
    api.on(
      'GET',
      '/feedback/91',
      json(
        200,
        detail(
          { ...COMPLAINT, status: 'CLOSED', overdue: false },
          { closedAt: '2026-12-01T08:30:00Z', closeMethod: 'AUTO' },
        ),
      ),
    )
    const table = await renderPage()

    fireEvent.click(within(table).getByRole('button', { name: /Phòng P201/ }))
    expect(await screen.findByText('Đóng lúc')).toBeInTheDocument()
    expect(screen.getByText('01/12/2026 15:30')).toBeInTheDocument()
    expect(screen.getByText('Tự đóng khi người gửi không xác nhận trong thời hạn')).toBeInTheDocument()
  })

  it('FR_060_giaoLai_chonNguoiTrongPhamVi', async () => {
    api.on(
      'GET',
      '/feedback/91/assignable-staff',
      json(200, [
        { accountId: 41, fullName: 'Phạm Thu Hà', role: 'NURSING_STAFF' },
        { accountId: 42, fullName: 'Lê Thu Trang', role: 'FLOOR_MANAGER' },
        { accountId: 43, fullName: null, role: 'OFFICE_STAFF' },
      ]),
    )
    api.on('POST', '/feedback/91/reassign', json(200, detail(COMPLAINT)))
    const table = await renderPage()

    fireEvent.click(within(table).getByRole('button', { name: /Phòng P201/ }))
    fireEvent.click(await screen.findByRole('button', { name: 'Giao lại' }))
    const select = await screen.findByLabelText('Người được giao')
    expect(await within(select).findByRole('option', { name: 'Phạm Thu Hà, Điều dưỡng' })).toBeInTheDocument()
    // Tài khoản chưa có hồ sơ nhân viên: hiện mã như khung chung (AppShell)
    expect(within(select).getByRole('option', { name: 'Tài khoản 43, Hành chính' })).toBeInTheDocument()

    fireEvent.change(screen.getByLabelText('Lý do'), { target: { value: 'Nhờ Điều dưỡng hỗ trợ' } })
    fireEvent.click(screen.getByRole('button', { name: 'Giao lại' }))
    expect(await screen.findByText('Chọn người được giao')).toBeInTheDocument()
    expect(api.calls('POST', '/feedback/91/reassign')).toHaveLength(0)

    fireEvent.change(select, { target: { value: '41' } })
    fireEvent.click(screen.getByRole('button', { name: 'Giao lại' }))
    await waitFor(() => expect(api.calls('POST', '/feedback/91/reassign')).toHaveLength(1))
    expect(bodyOf(api.calls('POST', '/feedback/91/reassign')[0])).toEqual({
      assigneeId: 41,
      reason: 'Nhờ Điều dưỡng hỗ trợ',
    })
  })

  it('FR_066_macDinhCanXuLy_nutLocCoSoDem', async () => {
    const REPLIED = { ...QUESTION, id: 95, content: 'Đã trả lời giờ thăm', status: 'REPLIED' }
    api.on('GET', '/feedback', json(200, [COMPLAINT, QUESTION, REPLIED]))
    const table = await renderPage()

    const filters = screen.getByRole('group', { name: 'Lọc phản hồi' })
    expect(within(filters).getByRole('button', { name: 'Cần xử lý (2)' })).toHaveAttribute('aria-pressed', 'true')
    expect(within(filters).getByRole('button', { name: 'Tất cả (3)' })).toBeInTheDocument()
    expect(within(filters).getByRole('button', { name: 'Đã phản hồi (1)' })).toBeInTheDocument()
    expect(within(table).queryByRole('button', { name: /Đã trả lời giờ thăm/ })).not.toBeInTheDocument()
    expect(within(table).getByRole('button', { name: /Phòng P201/ })).toBeInTheDocument()
  })

  // Test luồng BF-12 (2026-12-05): người phụ trách mặc định thấy việc giao cho mình, hoặc cho nhóm vai trò mình khi chưa ai nhận
  it('BF12_macDinhCanToiXuLy_theoTaiKhoanHoacNhomVaiTro', async () => {
    const mine = { ...COMPLAINT, assigneeRole: 'FLOOR_MANAGER', assigneeId: 7 }
    const group = { ...QUESTION, id: 96, content: 'Nhóm Trưởng tầng chưa ai nhận', assigneeRole: 'FLOOR_MANAGER', assigneeId: null }
    const other = { ...QUESTION, id: 97, content: 'Việc của Hành chính', assigneeRole: 'OFFICE_STAFF', assigneeId: null }
    const otherPerson = { ...QUESTION, id: 98, content: 'Trưởng tầng khác nhận', assigneeRole: 'FLOOR_MANAGER', assigneeId: 8 }
    api.on('GET', '/feedback', json(200, [mine, group, other, otherPerson]))
    const table = await renderPage({ role: 'FLOOR_MANAGER', accountId: 7 })

    const filters = screen.getByRole('group', { name: 'Lọc phản hồi' })
    expect(await within(filters).findByRole('button', { name: 'Cần tôi xử lý (2)' })).toHaveAttribute('aria-pressed', 'true')
    expect(within(filters).getByRole('button', { name: 'Cần xử lý (4)' })).toBeInTheDocument()
    expect(within(table).getByRole('button', { name: /Phòng P201/ })).toBeInTheDocument()
    expect(within(table).getByRole('button', { name: /Nhóm Trưởng tầng chưa ai nhận/ })).toBeInTheDocument()
    expect(within(table).queryByRole('button', { name: /Việc của Hành chính/ })).not.toBeInTheDocument()
    expect(within(table).queryByRole('button', { name: /Trưởng tầng khác nhận/ })).not.toBeInTheDocument()
  })

  it('FR_058_hanhChinhGhiThayNguoiThan_chonSanKhiMotNguoi', async () => {
    api.on(
      'GET',
      '/me/permissions',
      json(200, [
        { function: 'FEEDBACK', operation: 'VIEW' },
        { function: 'FEEDBACK', operation: 'CREATE' },
      ]),
    )
    api.on(
      'GET',
      '/residents',
      json(200, {
        items: [{ id: 5, profileCode: 'NCT-0005', personalInfo: { fullName: 'Nguyễn Thị Lan' }, status: 'IN_RESIDENCE' }],
        nextCursor: null,
      }),
    )
    api.on(
      'GET',
      '/residents/5/relationships',
      json(200, [{ id: 11, familyMember: { id: 31, fullName: 'Trần Văn Minh' }, relationship: 'CHILD', status: 'ACTIVE' }]),
    )
    api.on('POST', '/feedback', json(201, { ...COMPLAINT, id: 96 }))
    await renderPage({ role: 'OFFICE_STAFF' })

    fireEvent.click(screen.getByRole('button', { name: 'Ghi phản hồi của người thân' }))
    const sheet = await screen.findByRole('dialog', { name: 'Ghi phản hồi của người thân' })
    expect(within(sheet).queryByRole('button', { name: 'Mong muốn' })).not.toBeInTheDocument()
    fireEvent.change(within(sheet).getByLabelText('Người cao tuổi'), { target: { value: 'Lan' } })
    fireEvent.mouseDown(await within(sheet).findByRole('option', { name: /Nguyễn Thị Lan/ }))
    await waitFor(() => expect(within(sheet).getByLabelText('Người thân gửi')).toHaveValue('31'))
    fireEvent.click(within(sheet).getByRole('button', { name: 'Hỏi đáp' }))
    fireEvent.click(within(sheet).getByRole('button', { name: 'Chi phí, hợp đồng' }))
    fireEvent.change(within(sheet).getByLabelText('Nội dung người thân gửi'), {
      target: { value: 'Cho hỏi khoản giặt là tính thế nào' },
    })
    fireEvent.click(within(sheet).getByRole('button', { name: 'Lưu phản hồi' }))

    await waitFor(() => expect(api.calls('POST', '/feedback')).toHaveLength(1))
    expect(bodyOf(api.calls('POST', '/feedback')[0])).toEqual({
      residentId: 5,
      senderType: 'FAMILY_MEMBER',
      familyMemberId: 31,
      type: 'QUESTION',
      group: 'COSTS_CONTRACT',
      content: 'Cho hỏi khoản giặt là tính thế nào',
    })
  })

  it('FR_058_khongPhaiHanhChinh_khongCoNutGhiThayNguoiThan', async () => {
    await renderPage({ role: 'NURSING_STAFF' })
    expect(screen.queryByRole('button', { name: 'Ghi phản hồi của người thân' })).not.toBeInTheDocument()
  })

  it('FR_067_khongPhaiNguoiPhuTrach_hienLoi', async () => {
    api.on(
      'POST',
      '/feedback/91/start-handling',
      problem(403, 'PERMISSION_DENIED', { detail: 'Chỉ người phụ trách xử lý phản hồi' }),
    )
    const table = await renderPage()

    fireEvent.click(within(table).getByRole('button', { name: /Phòng P201/ }))
    fireEvent.click(await screen.findByRole('button', { name: 'Nhận xử lý' }))
    expect(await screen.findByText('Chỉ người phụ trách xử lý phản hồi')).toBeInTheDocument()
  })
})
