import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { json, mockRoutes, problem } from '@/test/fetchRoutes'
import { Sheet, SheetContent, SheetDescription, SheetTitle } from '@/components/ui/sheet'
import { PermissionsProvider } from '@/common/permissions/permissions'
import { ResidentDetail } from './ResidentDetail'

// 001 T022: chi tiết hồ sơ và cập nhật thông tin cá nhân (US1 #6 → #9; FR-006, FR-007).

let api

beforeEach(() => {
  api = mockRoutes()
})

afterEach(() => {
  vi.unstubAllGlobals()
})

function profile(overrides = {}) {
  return {
    id: 7,
    profileCode: 'NCT-2026-000007',
    personalInfo: {
      fullName: 'Nguyễn Văn An',
      dateOfBirth: '1948-03-14',
      gender: 'MALE',
      idDocumentType: 'CITIZEN_ID',
      idDocumentNumber: '001048000123',
      contact: { phoneNumber: '0901234567' },
    },
    status: 'ADMISSION_IN_PROGRESS',
    allowedCommands: ['UPDATE_PERSONAL_INFO'],
    hiddenFields: [],
    ...overrides,
  }
}

function open() {
  return render(
    <Sheet open>
      <SheetContent>
        <ResidentDetail residentId={7} onChanged={() => {}} Title={SheetTitle} Description={SheetDescription} />
      </SheetContent>
    </Sheet>,
  )
}

function routes({ view = profile(), linked = [] } = {}) {
  api.on('GET', '/residents/7', json(200, view, { ETag: '"1"' }))
  api.on('GET', '/residents/7/linked-profiles', json(200, linked))
}

describe('ResidentDetail', () => {
  // Chủ dự án yêu cầu 2026-12-03: hồ sơ ghi người đại diện có quan hệ Hiệu lực; vai trò không được xem quan hệ thì bỏ mục
  it('nguoiDaiDien_chiQuanHeHieuLuc_coQuanHeVaDienThoai', async () => {
    routes()
    api.on(
      'GET',
      '/residents/7/relationships',
      json(200, [
        {
          id: 1,
          status: 'ACTIVE',
          representative: true,
          relationship: 'CHILD',
          familyMember: { id: 41, fullName: 'Trần Văn Minh', phoneNumber: '0912345678' },
        },
        {
          id: 2,
          status: 'ACTIVE',
          representative: false,
          relationship: 'GRANDCHILD',
          familyMember: { id: 42, fullName: 'Trần Thị Hoa', phoneNumber: '0987654321' },
        },
        {
          id: 3,
          status: 'ENDED',
          representative: true,
          relationship: 'SPOUSE',
          familyMember: { id: 43, fullName: 'Lê Thị Cũ', phoneNumber: '0900000000' },
        },
      ]),
    )
    open()
    expect(await screen.findByText('Trần Văn Minh · Con · 0912345678')).toBeTruthy()
    expect(screen.getByRole('heading', { name: 'Người đại diện' })).toBeTruthy()
    expect(screen.queryByText(/Trần Thị Hoa/)).toBeNull()
    expect(screen.queryByText(/Lê Thị Cũ/)).toBeNull()
  })

  it('nguoiDaiDien_khongDuocXemQuanHe_boMuc', async () => {
    routes()
    api.on('GET', '/residents/7/relationships', problem(403, 'PERMISSION_DENIED'))
    open()
    expect(await screen.findByText('NCT-2026-000007')).toBeTruthy()
    await waitFor(() => expect(api.calls('GET', '/residents/7/relationships')).toHaveLength(1))
    expect(screen.queryByRole('heading', { name: 'Người đại diện' })).toBeNull()
  })

  it('FR_050a_hoSo_baSiGhiDauNguyKichKhiChuaCoSuCo', async () => {
    routes({ view: profile({ status: 'IN_RESIDENCE' }) })
    api.on('GET', '/me/permissions', json(200, [{ function: 'CRITICAL_SIGN', operation: 'CREATE' }]))
    api.on('GET', '/alerts', json(200, []))
    render(
      <PermissionsProvider>
        <Sheet open>
          <SheetContent>
            <ResidentDetail residentId={7} onChanged={() => {}} Title={SheetTitle} Description={SheetDescription} />
          </SheetContent>
        </Sheet>
      </PermissionsProvider>,
    )
    expect(await screen.findByRole('button', { name: 'Ghi dấu nguy kịch' })).toBeTruthy()
  })

  it('FR_050a_hoSo_nutGhiDauNguyKichNamDuoiCacPhanCuaHoSo_tongDoNhe', async () => {
    routes({ view: profile({ status: 'IN_RESIDENCE' }) })
    api.on('GET', '/me/permissions', json(200, [{ function: 'CRITICAL_SIGN', operation: 'CREATE' }]))
    api.on('GET', '/alerts', json(200, []))
    render(
      <PermissionsProvider>
        <Sheet open>
          <SheetContent>
            <ResidentDetail residentId={7} onChanged={() => {}} Title={SheetTitle} Description={SheetDescription} />
          </SheetContent>
        </Sheet>
      </PermissionsProvider>,
    )
    const flag = await screen.findByRole('button', { name: 'Ghi dấu nguy kịch' })
    // Nút các phần của hồ sơ nằm ngay dưới khối An toàn (rà soát 2026-11-26, bỏ tiêu đề "Các phần của hồ sơ")
    const parts = screen.getByRole('button', { name: 'Trạng thái' })
    expect(parts.compareDocumentPosition(flag) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(flag.className).toMatch(/text-destructive/)
  })

  it('FR_050a_hoSoDaKetThuc_khongHienNutGhiDauNguyKich', async () => {
    routes({ view: profile({ status: 'RESIDENCY_ENDED' }) })
    api.on('GET', '/me/permissions', json(200, [{ function: 'CRITICAL_SIGN', operation: 'CREATE' }]))
    api.on('GET', '/alerts', json(200, []))
    render(
      <PermissionsProvider>
        <Sheet open>
          <SheetContent>
            <ResidentDetail residentId={7} onChanged={() => {}} Title={SheetTitle} Description={SheetDescription} />
          </SheetContent>
        </Sheet>
      </PermissionsProvider>,
    )
    await screen.findByText('Nguyễn Văn An')
    expect(screen.queryByRole('button', { name: 'Ghi dấu nguy kịch' })).toBeNull()
  })

  it('hiện thông tin hồ sơ và chuỗi hồ sơ trước', async () => {
    routes({ linked: [{ id: 3, profileCode: 'NCT-2025-000003', status: 'RESIDENCY_ENDED', viewable: true }] })

    open()

    expect(await screen.findByText('Nguyễn Văn An')).toBeTruthy()
    expect(screen.getByText('14/03/1948')).toBeTruthy()
    expect(await screen.findByText(/NCT-2025-000003/)).toBeTruthy()
  })

  it('không có nút sửa khi allowedCommands không có UPDATE_PERSONAL_INFO, và báo trường bị ẩn theo quyền', async () => {
    routes({ view: profile({ allowedCommands: [], hiddenFields: ['activeHealthItems'] }) })

    open()

    await screen.findByText('Nguyễn Văn An')
    expect(screen.queryByRole('button', { name: 'Cập nhật thông tin' })).toBeNull()
    expect(screen.getByText('Một số thông tin không hiển thị theo quyền của bạn.')).toBeTruthy()
  })

  it('bắt buộc lý do rồi gửi cập nhật kèm If-Match theo ETag', async () => {
    routes()
    api.on(
      'POST',
      '/residents/7/update-personal-info',
      json(200, profile({ personalInfo: { ...profile().personalInfo, fullName: 'Nguyễn Văn Bình' } }), { ETag: '"2"' }),
    )

    open()
    fireEvent.click(await screen.findByRole('button', { name: 'Cập nhật thông tin' }))
    fireEvent.change(screen.getByLabelText('Họ tên'), { target: { value: 'Nguyễn Văn Bình' } })

    fireEvent.click(screen.getByRole('button', { name: 'Lưu thay đổi' }))
    expect(screen.getByText('Nhập lý do cập nhật')).toBeTruthy()
    expect(api.calls('POST', '/residents/7/update-personal-info')).toHaveLength(0)

    fireEvent.change(screen.getByLabelText('Lý do cập nhật'), { target: { value: 'Sửa lỗi chính tả' } })
    fireEvent.click(screen.getByRole('button', { name: 'Lưu thay đổi' }))

    await waitFor(() => expect(api.calls('POST', '/residents/7/update-personal-info')).toHaveLength(1))
    const [, init] = api.calls('POST', '/residents/7/update-personal-info')[0]
    expect(init.headers['If-Match']).toBe('"1"')
    expect(init.headers['Idempotency-Key']).toBeTruthy()
    expect(JSON.parse(init.body)).toMatchObject({ fullName: 'Nguyễn Văn Bình', reason: 'Sửa lỗi chính tả' })
    expect(await screen.findByText('Nguyễn Văn Bình')).toBeTruthy()
  })

  it('412 thì báo dữ liệu đã đổi và cho xem giá trị mới', async () => {
    routes()
    api.on('POST', '/residents/7/update-personal-info', problem(412, 'PRECONDITION_FAILED'))

    open()
    fireEvent.click(await screen.findByRole('button', { name: 'Cập nhật thông tin' }))
    fireEvent.change(screen.getByLabelText('Lý do cập nhật'), { target: { value: 'Sửa' } })
    fireEvent.click(screen.getByRole('button', { name: 'Lưu thay đổi' }))

    expect(await screen.findByText('Dữ liệu đã thay đổi')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Xem giá trị mới' })).toBeTruthy()
  })

  it('BUG-UI-001: bấm Xem giá trị mới thì đóng form cũ, hiện giá trị người khác vừa lưu, lần sửa sau dùng ETag mới', async () => {
    routes()
    api.on('POST', '/residents/7/update-personal-info', problem(412, 'PRECONDITION_FAILED'))

    open()
    fireEvent.click(await screen.findByRole('button', { name: 'Cập nhật thông tin' }))
    fireEvent.change(screen.getByLabelText('Lý do cập nhật'), { target: { value: 'Sửa' } })
    fireEvent.click(screen.getByRole('button', { name: 'Lưu thay đổi' }))
    const reload = await screen.findByRole('button', { name: 'Xem giá trị mới' })

    api.on(
      'GET',
      '/residents/7',
      json(200, profile({ personalInfo: { ...profile().personalInfo, fullName: 'Tên Tab Khác' } }), { ETag: '"2"' }),
    )
    fireEvent.click(reload)

    expect(await screen.findByText('Tên Tab Khác')).toBeTruthy()
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Lưu thay đổi' })).toBeNull())
    expect(screen.queryByText('Dữ liệu đã thay đổi')).toBeNull()

    fireEvent.click(screen.getByRole('button', { name: 'Cập nhật thông tin' }))
    expect(screen.getByLabelText('Họ tên').value).toBe('Tên Tab Khác')
  })

  it('BUG-07: họ tên quá 200 ký tự báo tại ô bằng tiếng Việt, không gọi backend', async () => {
    routes()

    open()
    fireEvent.click(await screen.findByRole('button', { name: 'Cập nhật thông tin' }))
    fireEvent.change(screen.getByLabelText('Họ tên'), { target: { value: 'A'.repeat(201) } })
    fireEvent.change(screen.getByLabelText('Lý do cập nhật'), { target: { value: 'Sửa' } })
    fireEvent.click(screen.getByRole('button', { name: 'Lưu thay đổi' }))

    expect(await screen.findByText('Họ tên tối đa 200 ký tự')).toBeTruthy()
    expect(api.calls('POST', '/residents/7/update-personal-info')).toHaveLength(0)
  })

  it('BUG-03: khối An toàn hiện dị ứng và lưu ý; đóng phần chi tiết thì nạp lại hồ sơ', async () => {
    routes({
      view: profile({
        activeHealthItems: [{ id: 1, type: 'ALLERGY', status: 'ACTIVE', allergen: { id: 2, name: 'Penicillin' } }],
        careNote: 'Dễ ngã',
      }),
    })
    api.on('GET', '/residents/7/initial-health-record', problem(404, 'NOT_FOUND'))
    api.on('GET', '/residents/7/health-items', json(200, []))

    open()

    expect(await screen.findByText(/Penicillin/)).toBeTruthy()
    expect(screen.getByText(/Dễ ngã/)).toBeTruthy()
    expect(screen.queryByText('Chưa ghi nhận')).toBeNull()
    const before = api.calls('GET', '/residents/7').length
    fireEvent.click(screen.getByRole('button', { name: 'Sức khỏe' }))
    const part = await screen.findByRole('dialog', { name: 'Sức khỏe: Nguyễn Văn An' })
    fireEvent.keyDown(part, { key: 'Escape' })
    await waitFor(() => expect(api.calls('GET', '/residents/7').length).toBe(before + 1))
  })

  it('001 T033: nút Sức khỏe mở khung riêng chồng lên hồ sơ, nạp hồ sơ ban đầu và mục sức khỏe (DESIGN.md 5)', async () => {
    routes()
    api.on(
      'GET',
      '/residents/7/initial-health-record',
      json(200, { id: 5, confirmed: false, corrected: false }, { ETag: '"1"' }),
    )
    api.on('GET', '/residents/7/health-items', json(200, []))

    open()
    fireEvent.click(await screen.findByRole('button', { name: 'Sức khỏe' }))

    const part = await screen.findByRole('dialog', { name: 'Sức khỏe: Nguyễn Văn An' })
    expect(await within(part).findByText('Hồ sơ sức khỏe ban đầu')).toBeTruthy()
    expect(await within(part).findByText('Chưa ghi nhận dị ứng, bệnh nền hay tiền sử bệnh')).toBeTruthy()
    expect(within(part).queryByText('Ngày sinh')).toBeNull()
  })

  it('001 T033: không có nút Sức khỏe khi backend bỏ phần sức khỏe theo quyền (hiddenFields)', async () => {
    routes({ view: profile({ allowedCommands: [], hiddenFields: ['activeHealthItems'] }) })

    open()

    await screen.findByText('Nguyễn Văn An')
    expect(screen.queryByRole('button', { name: 'Sức khỏe' })).toBeNull()
    expect(api.calls('GET', '/residents/7/health-items')).toHaveLength(0)
  })

  it('BR_M01_17_hanhChinhGhiTuKhai_coNutSucKhoe_duBackendAnPhanSucKhoe', async () => {
    // Hành chính không xem dữ liệu sức khỏe (hiddenFields) nhưng được lập Nháp, thêm mục tự khai khi Đang tiếp nhận
    routes({
      view: profile({
        allowedCommands: ['WRITE_INITIAL_HEALTH_RECORD', 'RECORD_HEALTH_ITEM'],
        hiddenFields: ['activeHealthItems'],
      }),
    })

    open()

    await screen.findByText('Nguyễn Văn An')
    expect(screen.getByRole('button', { name: 'Sức khỏe' })).toBeTruthy()
  })

  it('CCCD trùng hiện lỗi ở ô số giấy tờ', async () => {
    routes()
    api.on(
      'POST',
      '/residents/7/update-personal-info',
      problem(409, 'CITIZEN_ID_IN_USE', { profileCode: 'NCT-2026-000002' }),
    )

    open()
    fireEvent.click(await screen.findByRole('button', { name: 'Cập nhật thông tin' }))
    fireEvent.change(screen.getByLabelText('Lý do cập nhật'), { target: { value: 'Đổi CCCD' } })
    fireEvent.click(screen.getByRole('button', { name: 'Lưu thay đổi' }))

    expect(await screen.findByText('CCCD đang dùng ở hồ sơ NCT-2026-000002')).toBeTruthy()
  })
})
