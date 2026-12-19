import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { pickResident } from '@/test/pickResident'
import { json, mockRoutes, problem } from '@/test/fetchRoutes'
import { PermissionsProvider } from '@/common/permissions/permissions'
import { DeathsPage } from './DeathsPage'

// 004 T065, T109 (US8; FR-068 → FR-072, FR-071a, BR-M02-21, Q-522): bản ghi qua đời, nguyên nhân bị ẩn với Hành chính, Kế
// toán, bổ sung nguyên nhân bằng đính chính, danh sách việc bắt buộc sau qua đời; mục quyết toán không có ngoại lệ.

let api

const RECORD = {
  id: 8,
  deathAt: '2026-11-04T05:30:00Z',
  place: 'Phòng 201',
  discoveredBy: 'Hoàng Thu Hà',
  confirmedBy: 'Bác sĩ Lê Minh',
  cause: 'Suy tim',
  corrected: false,
  hiddenFields: [],
}
const TASKS = {
  items: [
    { code: 'BELONGINGS', status: 'COMPLETED', basis: 'Đã trả toàn bộ đồ gửi' },
    { code: 'FINAL_PERIOD_COSTS', status: 'NOT_COMPLETED', basis: 'Bảng kỳ cuối chưa chốt' },
    { code: 'SETTLEMENT', status: 'NOT_COMPLETED', basis: 'Còn nợ 2.000.000 đ' },
  ],
}

function renderPage(onNavigate) {
  return render(
    <PermissionsProvider>
      <DeathsPage onNavigate={onNavigate} />
    </PermissionsProvider>,
  )
}

async function chooseResident() {
  await pickResident('Nguyễn Thị Lan')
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
  api.on(
    'GET',
    '/residents',
    json(200, { items: [{ id: 5, profileCode: 'NCT-0005', personalInfo: { fullName: 'Nguyễn Thị Lan' } }] }),
  )
  api.on('GET', '/residents/5/death-record', json(200, RECORD))
  api.on('GET', '/residents/5/post-death-tasks', json(200, TASKS))
})

describe('DeathsPage', () => {
  it('FR_069_hienBanGhiQuaDoi_vaViecSauQuaDoiVoiCanCu', async () => {
    renderPage()
    await chooseResident()

    expect(await screen.findByText('Phòng 201')).toBeInTheDocument()
    expect(screen.getByText('Suy tim')).toBeInTheDocument()
    expect(screen.getByText('Đồ gửi')).toBeInTheDocument()
    expect(screen.getByText(/Bảng kỳ cuối chưa chốt/)).toBeInTheDocument()
    expect(screen.getByText(/Còn nợ 2\.000\.000/)).toBeInTheDocument()
  })

  it('BR_M02_21_nguyenNhanBiAn_khongHienOCauNguyenNhan', async () => {
    api.on('GET', '/residents/5/death-record', json(200, { ...RECORD, cause: undefined, hiddenFields: ['cause'] }))
    renderPage()
    await chooseResident()

    expect(await screen.findByText('Phòng 201')).toBeInTheDocument()
    expect(screen.getByText(/Nguyên nhân được ẩn theo quyền/)).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Đính chính bản ghi…' }))
    expect(screen.queryByLabelText('Nguyên nhân đúng')).not.toBeInTheDocument()
  })

  it('FR_069_dinhChinhNguyenNhan_guiLoaiVaNoiDungDung', async () => {
    api.on('POST', '/death-records/8/correct', json(201, {}))
    renderPage()
    await chooseResident()
    fireEvent.click(await screen.findByRole('button', { name: 'Đính chính bản ghi…' }))

    fireEvent.click(screen.getByRole('button', { name: 'Lưu đính chính' }))
    expect(await screen.findByText('Nhập lý do')).toBeInTheDocument()
    fireEvent.change(screen.getByLabelText('Nguyên nhân đúng'), { target: { value: 'Suy hô hấp' } })
    fireEvent.change(screen.getByLabelText('Lý do'), { target: { value: 'Kết luận của bác sĩ' } })
    fireEvent.click(screen.getByRole('button', { name: 'Lưu đính chính' }))

    await waitFor(() => expect(api.calls('POST', '/death-records/8/correct')).toHaveLength(1))
    expect(JSON.parse(api.calls('POST', '/death-records/8/correct')[0][1].body)).toEqual({
      type: 'EDIT_CONTENT',
      correctedContent: { cause: 'Suy hô hấp' },
      reason: 'Kết luận của bác sĩ',
    })
  })

  it('Q_522_mucQuyetToanChuaXong_khongCoNutNgoaiLe', async () => {
    renderPage()
    await chooseResident()
    expect(await screen.findByText('Còn nợ 2.000.000 đ')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /ngoại lệ/ })).not.toBeInTheDocument()
  })

  it('FR_071_mucQuyetToanDaXong_khongCoNutNgoaiLe', async () => {
    api.on(
      'GET',
      '/residents/5/post-death-tasks',
      json(200, { items: [{ code: 'SETTLEMENT', status: 'COMPLETED' }], closedAt: '2026-11-05T01:00:00Z' }),
    )
    renderPage()
    await chooseResident()
    expect(await screen.findByText('Phòng 201')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Xin ngoại lệ mục quyết toán…' })).not.toBeInTheDocument()
    expect(screen.getByText(/Hồ sơ lưu trú đã đóng/)).toBeInTheDocument()
  })

  // Nhóm chốt 2026-12-19: quyết toán là việc của Kế toán
  it('quyetToan_hanhChinh_khongCoNutXuLy_hienChoKeToan', async () => {
    renderPage(vi.fn())
    await chooseResident()
    expect(await screen.findByText('Chờ Kế toán quyết toán')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Xử lý ở Số dư →' })).toBeNull()
  })

  it('FR_071_viecChuaXong_coNutXuLy_moManCuaViecDo', async () => {
    const onNavigate = vi.fn()
    api.on(
      'GET',
      '/me/permissions',
      json(200, [
        { function: 'RESIDENCY_END_DEATH', operation: 'VIEW' },
        { function: 'BALANCE_LEDGER', operation: 'CREATE' },
      ]),
    )
    renderPage(onNavigate)
    await chooseResident()

    fireEvent.click(await screen.findByRole('button', { name: 'Xử lý ở Chi phí →' }))
    // Gom chi phí tới ngày mất theo giờ Việt Nam (05:30Z ngày 04/11 là 12:30 ngày 04/11); Quay lại giữ người đã chọn
    expect(onNavigate).toHaveBeenLastCalledWith(
      'charges',
      { residentId: 5, workspace: 'sources', until: '2026-11-04' },
      { residentId: '5' },
    )
    fireEvent.click(screen.getByRole('button', { name: 'Xử lý ở Số dư →' }))
    expect(onNavigate).toHaveBeenLastCalledWith('balance', { residentId: 5, focus: 'resident' }, { residentId: '5' })
    // Việc đã xong không có nút
    expect(screen.queryByRole('button', { name: 'Xử lý ở Đồ gửi →' })).not.toBeInTheDocument()
  })

  it('FR_071_viecDoGuiThuocChuaXong_moManTuongUng', async () => {
    api.on(
      'GET',
      '/residents/5/post-death-tasks',
      json(200, {
        items: [
          { code: 'BELONGINGS', status: 'NOT_COMPLETED' },
          { code: 'STORED_MEDICATION', status: 'NOT_COMPLETED' },
        ],
      }),
    )
    const onNavigate = vi.fn()
    renderPage(onNavigate)
    await chooseResident()

    fireEvent.click(await screen.findByRole('button', { name: 'Xử lý ở Đồ gửi →' }))
    expect(onNavigate).toHaveBeenLastCalledWith('belongings', { residentId: 5 }, { residentId: '5' })
    fireEvent.click(screen.getByRole('button', { name: 'Xử lý ở Thuốc →' }))
    expect(onNavigate).toHaveBeenLastCalledWith('medication', { residentId: 5 }, { residentId: '5' })
  })

  it('FR_071_bangViecSauQuaDoi_cungKieuDieuKienKetThuc_DatXanhChuaDatDo', async () => {
    renderPage(vi.fn())
    await chooseResident()

    const table = await screen.findByRole('table', { name: 'Việc bắt buộc sau qua đời' })
    expect(within(table).getByRole('columnheader', { name: 'Việc cần làm' })).toBeInTheDocument()
    const belongings = within(table).getByRole('row', { name: /Đồ gửi/ })
    expect(within(belongings).getByText('Đạt')).toBeInTheDocument()
    const costs = within(table).getByRole('row', { name: /Chi phí kỳ cuối/ })
    expect(within(costs).getByText('Chưa đạt')).toBeInTheDocument()
    expect(within(costs).getByRole('button', { name: 'Xử lý ở Chi phí →' })).toBeInTheDocument()
  })

  it('FR_071_quayLaiTuManXuLy_vanChonSanNguoiCaoTuoi', async () => {
    render(
      <PermissionsProvider>
        <DeathsPage residentId="5" />
      </PermissionsProvider>,
    )
    expect(await screen.findByText('Phòng 201')).toBeInTheDocument()
  })

  it('FR_069_404_chuaCoBanGhiQuaDoi', async () => {
    api.on('GET', '/residents/5/death-record', problem(404, 'NOT_FOUND'))
    renderPage()
    await chooseResident()
    expect(await screen.findByText('Người cao tuổi này chưa có bản ghi qua đời.')).toBeInTheDocument()
  })

  it('FR_069_403_hienKhongCoQuyenXem', async () => {
    api.on('GET', '/residents/5/death-record', problem(403, 'PERMISSION_DENIED'))
    renderPage()
    await chooseResident()
    expect(await screen.findByText(/Bạn không có quyền xem/)).toBeInTheDocument()
  })
})
