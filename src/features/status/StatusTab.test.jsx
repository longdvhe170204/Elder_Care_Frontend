import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { json, mockRoutes, problem } from '@/test/fetchRoutes'
import { StatusTab } from './StatusTab'

// 001 T052 (US4; FR-044 → FR-047b): tab Trạng thái trong khung chi tiết hồ sơ. Nút lệnh theo allowedCommands, xem trước
// điều kiện chưa thỏa trước khi gửi, lý do bắt buộc, lỗi 409 và 422 báo trong khung, lịch sử trạng thái.

let api

beforeEach(() => {
  api = mockRoutes()
})

afterEach(() => {
  vi.unstubAllGlobals()
})

const HISTORY = [
  {
    from: null,
    to: 'ADMISSION_IN_PROGRESS',
    command: 'CREATE_PROFILE',
    at: '2026-10-01T02:00:00Z',
    performedBy: 'Hành chính Lan',
    bySystem: false,
    reason: null,
    basis: null,
    conditionWaiver: null,
  },
  {
    from: 'IN_RESIDENCE',
    to: 'OFF_SITE_ACTIVITY',
    command: 'ROLL_CALL_DEPARTURE',
    at: '2026-10-10T01:00:00Z',
    performedBy: 'Điều dưỡng Hoa',
    bySystem: true,
    reason: null,
    basis: { type: 'SOURCE_RECORD', id: 4 },
    conditionWaiver: null,
  },
  {
    from: 'IN_RESIDENCE',
    to: 'RESIDENCY_ENDED',
    command: 'END_RESIDENCY',
    at: '2026-10-20T01:00:00Z',
    performedBy: 'Hành chính Lan',
    bySystem: false,
    reason: 'Gia đình đón về',
    basis: null,
    conditionWaiver: { approvalRequestId: 501, conditionCodes: ['UNPAID_FEES'] },
  },
]

// Hồ sơ kết thúc lưu trú Đang chuẩn bị của người cao tuổi 5 (004), lệnh Kết thúc lưu trú gửi mã hồ sơ này
const ENDING = { id: 12, residentId: 5, endCase: 'DISCHARGE', expectedEndDate: '2026-11-30', status: 'PREPARING' }

function routes({ history = HISTORY, conditions = [], forbidden = false, endings = [ENDING] } = {}) {
  api.on('GET', '/me', json(200, { staffId: 7, fullName: 'Điều dưỡng Mai' }))
  api.on('GET', '/staff', json(200, []))
  api.on('GET', '/residents/5/status-history', forbidden ? problem(403, 'PERMISSION_DENIED') : json(200, history))
  api.on('GET', (u) => u.pathname.startsWith('/api/v1/residents/5/conditions/'), json(200, conditions))
  api.on('GET', '/residency-endings', json(200, endings))
}

const pdf = (name = 'giay-to.pdf') => new File(['%PDF-1.4'], name, { type: 'application/pdf' })

function pick(label, files) {
  fireEvent.change(screen.getByLabelText(label), { target: { files } })
}

function open(props = {}) {
  return render(<StatusTab residentId={5} status="IN_RESIDENCE" allowedCommands={[]} {...props} />)
}

// Nút xác nhận bị khóa tới khi xem trước điều kiện xong
async function submitReady(name) {
  const button = await screen.findByRole('button', { name })
  await waitFor(() => expect(button).toBeEnabled())
  fireEvent.click(button)
}

const result = (status) => json(200, { status, history: HISTORY[0], warnings: [] })

// Ô lý do có nhãn theo từng lệnh (góp ý test demo 2026-11-23): Lý do …, Ghi chú …, Tình trạng khi về …
const REASON = /Lý do|Ghi chú|Tình trạng khi về/

describe('StatusTab', () => {
  it('hiện trạng thái hiện tại và lịch sử: dòng do hệ thống ghi rõ, miễn điều kiện có dấu', async () => {
    routes()
    open()

    expect(await screen.findByText('Hành chính Lan, tạo hồ sơ')).toBeInTheDocument()
    const list = screen.getByRole('list', { name: 'Lịch sử trạng thái' })
    expect(within(list).getByText(/Hệ thống \(điểm danh\)/)).toBeInTheDocument()
    expect(within(list).getByText('Gia đình đón về')).toBeInTheDocument()
    expect(within(list).getByText('Miễn điều kiện')).toBeInTheDocument()
    expect(screen.getByText('Trạng thái hiện tại')).toBeInTheDocument()
  })

  it('lý do, căn cứ bị ẩn theo quyền sức khỏe (hiddenFields): vẫn hiện trạng thái, báo rõ có phần bị ẩn', async () => {
    const hidden = HISTORY.map((entry) => {
      const shown = { ...entry, hiddenFields: ['reason', 'basis', 'conditionWaiver'] }
      delete shown.reason
      delete shown.basis
      delete shown.conditionWaiver
      return shown
    })
    routes({ history: hidden })
    open()

    const list = await screen.findByRole('list', { name: 'Lịch sử trạng thái' })
    expect(within(list).getByText('Hành chính Lan, tạo hồ sơ')).toBeInTheDocument()
    expect(within(list).queryByText('Gia đình đón về')).not.toBeInTheDocument()
    expect(within(list).queryByText('Miễn điều kiện')).not.toBeInTheDocument()
    expect(within(list).getAllByText(/Lý do và căn cứ chỉ hiện với người được xem thông tin sức khỏe/)).toHaveLength(
      hidden.length,
    )
  })

  it('đủ quyền thì không có dòng báo ẩn', async () => {
    routes()
    open()

    await screen.findByText('Hành chính Lan, tạo hồ sơ')
    expect(screen.queryByText(/chỉ hiện với người được xem thông tin sức khỏe/)).not.toBeInTheDocument()
  })

  it('FR_004a_hoanTatTiepNhan_hienYKienVaoO_truocKhiNhapLyDo', async () => {
    routes()
    api.on(
      'GET',
      '/admission-applications',
      json(200, [
        { id: 6, residentId: 9, status: 'IN_PROGRESS' },
        { id: 7, residentId: 5, status: 'IN_PROGRESS' },
      ]),
    )
    api.on(
      'GET',
      '/admission-applications/7/admission-conditions',
      json(200, {
        conditions: [],
        warnings: [],
        admissionOpinion: { id: 1, opinion: 'DISAGREE', source: { type: 'RESIDENT' }, note: 'Muốn ở nhà', status: 'CURRENT' },
      }),
    )
    open({ status: 'ADMISSION_IN_PROGRESS', allowedCommands: ['COMPLETE_ADMISSION'] })

    fireEvent.click(await screen.findByRole('button', { name: 'Hoàn tất tiếp nhận' }))
    const form = await screen.findByRole('form', { name: 'Hoàn tất tiếp nhận' })
    const opinion = await within(form).findByRole('region', { name: 'Ý kiến của người cao tuổi về việc vào ở' })
    expect(within(opinion).getByText(/Không đồng ý/)).toBeInTheDocument()
    expect(within(opinion).getByText(/Muốn ở nhà/)).toBeInTheDocument()
  })

  it('FR_004a_hoanTatTiepNhan_chuaGhiYKien_baoChuaGhi', async () => {
    routes()
    api.on('GET', '/admission-applications', json(200, [{ id: 7, residentId: 5, status: 'IN_PROGRESS' }]))
    api.on(
      'GET',
      '/admission-applications/7/admission-conditions',
      json(200, { conditions: [], warnings: [], admissionOpinion: null }),
    )
    open({ status: 'ADMISSION_IN_PROGRESS', allowedCommands: ['COMPLETE_ADMISSION'] })

    fireEvent.click(await screen.findByRole('button', { name: 'Hoàn tất tiếp nhận' }))
    const opinion = await screen.findByRole('region', { name: 'Ý kiến của người cao tuổi về việc vào ở' })
    expect(within(opinion).getByText('Chưa ghi ý kiến về việc vào ở.')).toBeInTheDocument()
  })

  it('nút lệnh chỉ hiện theo allowedCommands; hồ sơ trạng thái cuối không có nút', async () => {
    routes()
    const view = open({ allowedCommands: ['GRANT_TEMPORARY_ABSENCE', 'END_RESIDENCY'] })
    expect(await screen.findByRole('button', { name: 'Cho tạm vắng' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Kết thúc lưu trú' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Chuyển viện' })).not.toBeInTheDocument()
    view.unmount()

    routes()
    open({ status: 'DECEASED', allowedCommands: [] })
    expect(await screen.findByText(/chỉ xem/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Cho tạm vắng|Kết thúc/ })).not.toBeInTheDocument()
  })

  it('Kế toán không có lệnh trạng thái: chỉ xem, không có nút nào (hồi quy NCT-2026-000008)', async () => {
    routes()
    open({ allowedCommands: [] })
    expect(await screen.findByText('Bạn không có lệnh nào dùng được ở trạng thái này.')).toBeInTheDocument()
    expect(
      screen.queryByRole('button', {
        name: /Hoàn tất tiếp nhận|Hủy tiếp nhận|Cho tạm vắng|Ghi nhận trở về|Chuyển viện|Kết thúc lưu trú|Ghi nhận qua đời/,
      }),
    ).not.toBeInTheDocument()
  })

  it('máy chủ từ chối 403 khi gửi: báo không có quyền trong khung, không báo đã chuyển trạng thái', async () => {
    routes()
    api.on('POST', '/residents/5/end-residency', problem(403, 'PERMISSION_DENIED', { detail: 'Không có quyền' }))
    const onChanged = vi.fn()
    open({ allowedCommands: ['END_RESIDENCY'], onChanged })

    fireEvent.click(await screen.findByRole('button', { name: 'Kết thúc lưu trú' }))
    fireEvent.change(await screen.findByLabelText(REASON), { target: { value: 'Hết hợp đồng' } })
    fireEvent.change(screen.getByLabelText(/Thời điểm kết thúc/), { target: { value: '2026-11-30T09:00' } })
    await submitReady('Xác nhận kết thúc lưu trú')

    const alerts = await screen.findAllByRole('alert')
    expect(alerts.some((a) => a.textContent.includes('Không có quyền'))).toBe(true)
    expect(screen.queryByText(/Đã chuyển sang/)).not.toBeInTheDocument()
    expect(onChanged).not.toHaveBeenCalled()
  })

  it('Kết thúc lưu trú gửi mã hồ sơ kết thúc Đang chuẩn bị và thời điểm kết thúc (004 FR-065, FR-066)', async () => {
    routes()
    api.on('POST', '/residents/5/end-residency', result('RESIDENCY_ENDED'))
    open({ allowedCommands: ['END_RESIDENCY'] })

    fireEvent.click(await screen.findByRole('button', { name: 'Kết thúc lưu trú' }))
    expect(await screen.findByText(/30\/11\/2026/)).toBeInTheDocument()
    fireEvent.change(await screen.findByLabelText(/Lý do/), { target: { value: 'Gia đình đón về' } })
    fireEvent.change(screen.getByLabelText(/Thời điểm kết thúc/), { target: { value: '2026-11-30T09:00' } })
    await submitReady('Xác nhận kết thúc lưu trú')

    await waitFor(() => expect(api.calls('POST', '/residents/5/end-residency')).toHaveLength(1))
    const [url] = api.calls('GET', '/residency-endings')[0]
    expect(new URL(url, 'http://localhost').searchParams.get('residentId')).toBe('5')
    expect(new URL(url, 'http://localhost').searchParams.get('status')).toBe('PREPARING')
    expect(JSON.parse(api.calls('POST', '/residents/5/end-residency')[0][1].body).details).toEqual({
      residencyEndingId: 12,
      effectiveAt: '2026-11-30T09:00:00+07:00',
    })
  })

  // Test BF-12 (2026-11-24): Cho tạm vắng gửi đủ details của 004 (loại vắng, dự kiến trở lại, bản ghi đón của 012, người
  // đón, nhân viên bàn giao, mang thuốc); điều kiện "bản ghi đón" của xem trước không khóa nút vì form chọn bản ghi đón
  it('Cho tạm vắng chọn bản ghi đón, gửi đủ chi tiết (004 FR-048, 012 FR-021)', async () => {
    routes({
      conditions: [{ code: 'ABS_PICKUP_RECORD', description: 'Người đón chưa có bản ghi đón hợp lệ (feature 012)' }],
    })
    api.on(
      'GET',
      '/residents/5/pickup-records',
      json(200, [
        { id: 53, type: 'TEMPORARY_ABSENCE', familyMemberId: 32, status: 'UNUSED', at: '2026-11-24T09:00:00Z' },
        { id: 54, type: 'TEMPORARY_ABSENCE', basis: 'MANAGER_EXCEPTION', status: 'UNUSED', at: '2026-11-24T09:05:00Z' },
        { id: 50, type: 'TEMPORARY_ABSENCE', familyMemberId: 32, status: 'USED', at: '2026-11-20T09:00:00Z' },
      ]),
    )
    api.on('GET', '/residents/5/pickup-list', json(200, [{ familyMemberId: 32, fullName: 'Trần Thu Hà' }]))
    api.on('GET', '/staff', json(200, []))
    api.on('GET', '/me', json(200, { accountId: 7, type: 'STAFF', fullName: 'Bùi Thị Hạnh', staffId: 9010 }))
    api.on('POST', '/residents/5/grant-temporary-absence', result('TEMPORARILY_ABSENT'))
    open({ allowedCommands: ['GRANT_TEMPORARY_ABSENCE'] })

    fireEvent.click(await screen.findByRole('button', { name: 'Cho tạm vắng' }))
    fireEvent.change(await screen.findByLabelText('Lý do tạm vắng (bắt buộc)'), {
      target: { value: 'Gia đình đón về chơi' },
    })
    fireEvent.click(screen.getByRole('radio', { name: 'Về nhà' }))
    fireEvent.change(screen.getByLabelText('Dự kiến trở lại'), { target: { value: '2026-11-26T17:00' } })
    const record = await screen.findByLabelText('Bản ghi đón')
    expect(within(record).queryByRole('option', { name: /20\/11/ })).not.toBeInTheDocument()
    fireEvent.change(record, { target: { value: '53' } })
    expect(await screen.findByRole('option', { name: 'Tôi (Bùi Thị Hạnh)' })).toBeInTheDocument()
    fireEvent.change(screen.getByLabelText('Nhân viên bàn giao'), { target: { value: '9010' } })
    fireEvent.click(screen.getByText('Có mang thuốc theo'))
    await submitReady('Xác nhận cho tạm vắng')

    await waitFor(() => expect(api.calls('POST', '/residents/5/grant-temporary-absence')).toHaveLength(1))
    expect(JSON.parse(api.calls('POST', '/residents/5/grant-temporary-absence')[0][1].body).details).toEqual({
      absenceType: 'HOME_VISIT',
      expectedReturnAt: '2026-11-26T17:00:00+07:00',
      pickupRecordId: 53,
      pickedUpById: 32,
      handoverStaffId: 9010,
      takesMedication: true,
    })
  })

  it('Kết thúc lưu trú thiếu thời điểm kết thúc thì báo tại ô và không gửi', async () => {
    routes()
    open({ allowedCommands: ['END_RESIDENCY'] })

    fireEvent.click(await screen.findByRole('button', { name: 'Kết thúc lưu trú' }))
    fireEvent.change(await screen.findByLabelText(/Lý do/), { target: { value: 'Gia đình đón về' } })
    await submitReady('Xác nhận kết thúc lưu trú')

    expect(await screen.findByText('Nhập thời điểm kết thúc')).toBeInTheDocument()
    expect(api.calls('POST', '/residents/5/end-residency')).toHaveLength(0)
  })

  it('vai trò không được xem thì hiện trạng thái không có quyền', async () => {
    routes({ forbidden: true })
    open()
    expect(await screen.findByText('Không có quyền xem lịch sử trạng thái')).toBeInTheDocument()
  })

  it('mở lệnh thì xem trước điều kiện: còn điều kiện chưa thỏa thì không gửi được', async () => {
    routes({
      conditions: [
        { code: 'BELONGINGS', description: 'Còn đồ gửi chưa trả', basis: 'BR-M12-03', waivable: false },
        { code: 'UNPAID', description: 'Còn khoản chưa thanh toán', basis: 'BR-M11-22', waivable: true },
      ],
    })
    open({ allowedCommands: ['END_RESIDENCY'] })

    fireEvent.click(await screen.findByRole('button', { name: 'Kết thúc lưu trú' }))

    expect(await screen.findByText('Còn đồ gửi chưa trả')).toBeInTheDocument()
    expect(screen.getByText('Còn khoản chưa thanh toán')).toBeInTheDocument()
    expect(screen.getByText('Miễn được')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Xác nhận kết thúc lưu trú' })).toBeDisabled()
  })

  it('thiếu lý do thì báo tại ô và không gửi', async () => {
    routes()
    open({ allowedCommands: ['GRANT_TEMPORARY_ABSENCE'] })

    fireEvent.click(await screen.findByRole('button', { name: 'Cho tạm vắng' }))
    await submitReady('Xác nhận cho tạm vắng')

    expect(await screen.findByText('Nhập lý do tạm vắng')).toBeInTheDocument()
    expect(api.calls('POST', '/residents/5/grant-temporary-absence')).toHaveLength(0)
  })

  it('gửi lệnh: POST có Idempotency-Key và lý do; xong báo kết quả và nạp lại', async () => {
    // Test BF-12 (2026-11-24): đổi từ Cho tạm vắng (nay cần chi tiết riêng, test ở trên) sang Ghi nhận trở về
    routes()
    api.on('POST', '/residents/5/record-return', result('IN_RESIDENCE'))
    const onChanged = vi.fn()
    open({ status: 'TEMPORARILY_ABSENT', allowedCommands: ['RECORD_RETURN'], onChanged })

    fireEvent.click(await screen.findByRole('button', { name: 'Ghi nhận trở về' }))
    fireEvent.change(await screen.findByLabelText(REASON), { target: { value: 'Gia đình đưa về sau cuối tuần' } })
    await submitReady('Xác nhận ghi nhận trở về')

    await waitFor(() => expect(api.calls('POST', '/residents/5/record-return')).toHaveLength(1))
    const [, init] = api.calls('POST', '/residents/5/record-return')[0]
    expect(new Headers(init.headers).get('Idempotency-Key')).toBeTruthy()
    expect(JSON.parse(init.body)).toMatchObject({ reason: 'Gia đình đưa về sau cuối tuần' })
    expect(await screen.findByRole('status')).toHaveTextContent('Đã chuyển sang Đang lưu trú')
    expect(onChanged).toHaveBeenCalled()
  })

  it('Chuyển viện bắt buộc căn cứ: gửi details.basis theo loại đã chọn', async () => {
    routes()
    api.on('POST', '/residents/5/transfer-out', result('HOSPITALIZED'))
    open({ allowedCommands: ['TRANSFER_OUT'] })

    fireEvent.click(await screen.findByRole('button', { name: 'Chuyển viện' }))
    fireEvent.change(await screen.findByLabelText(REASON), { target: { value: 'Đau ngực' } })
    await submitReady('Xác nhận chuyển viện')
    expect(await screen.findByText('Chọn và nhập căn cứ chuyển viện')).toBeInTheDocument()
    expect(api.calls('POST', '/residents/5/transfer-out')).toHaveLength(0)

    fireEvent.click(screen.getByRole('radio', { name: 'Chỉ định của Bác sĩ' }))
    fireEvent.change(screen.getByLabelText('Nội dung căn cứ'), { target: { value: 'Chuyển cấp cứu tim mạch' } })
    // Máy chủ bắt buộc bệnh viện nhận và nhân viên bàn giao
    fireEvent.change(screen.getByLabelText('Bệnh viện nhận'), { target: { value: 'Bệnh viện Lão khoa' } })
    await screen.findByRole('option', { name: 'Tôi (Điều dưỡng Mai)' })
    fireEvent.change(screen.getByLabelText('Nhân viên bàn giao'), { target: { value: '7' } })
    await submitReady('Xác nhận chuyển viện')

    await waitFor(() => expect(api.calls('POST', '/residents/5/transfer-out')).toHaveLength(1))
    expect(JSON.parse(api.calls('POST', '/residents/5/transfer-out')[0][1].body).details).toEqual({
      basis: { doctorOrder: 'Chuyển cấp cứu tim mạch' },
      transferUnit: 'Bệnh viện Lão khoa',
      handoverStaffId: 7,
    })
  })

  it('409 điều kiện chưa thỏa khi gửi: liệt kê trong khung đang thao tác', async () => {
    routes()
    api.on(
      'POST',
      '/residents/5/end-residency',
      problem(409, 'UNMET_CONDITIONS', {
        detail: 'Còn điều kiện chưa thỏa',
        unmetConditions: [{ code: 'X', description: 'Còn thuốc gửi chưa trả', basis: 'BR-M07-01', waivable: false }],
      }),
    )
    open({ allowedCommands: ['END_RESIDENCY'] })

    fireEvent.click(await screen.findByRole('button', { name: 'Kết thúc lưu trú' }))
    fireEvent.change(await screen.findByLabelText(REASON), { target: { value: 'Hết hợp đồng' } })
    fireEvent.change(screen.getByLabelText(/Thời điểm kết thúc/), { target: { value: '2026-11-30T09:00' } })
    await submitReady('Xác nhận kết thúc lưu trú')

    const alerts = await screen.findAllByRole('alert')
    expect(alerts.some((a) => a.textContent.includes('Còn thuốc gửi chưa trả'))).toBe(true)
  })

  // Ô bắt buộc của lệnh Ghi nhận qua đời (004 FR-069; details của api-001 record-death): thời điểm, nơi mất, người phát
  // hiện, người xác nhận (nhân viên); nguyên nhân không bắt buộc
  function deathRoutes() {
    api.on('GET', '/staff', json(200, [{ id: 9005, fullName: 'Hoàng Thị Dung' }]))
    api.on('GET', '/me', json(200, { accountId: 4, type: 'STAFF', fullName: 'Phạm Đức Bình', staffId: 9004 }))
  }

  async function fillDeath() {
    fireEvent.click(await screen.findByRole('button', { name: 'Ghi nhận qua đời' }))
    fireEvent.change(await screen.findByLabelText(REASON), { target: { value: 'Mất tại nhà' } })
    fireEvent.change(screen.getByLabelText(/Thời điểm qua đời/), { target: { value: '2026-12-03T05:30' } })
    fireEvent.change(screen.getByLabelText(/Nơi mất/), { target: { value: 'Nhà riêng' } })
    fireEvent.change(screen.getByLabelText(/Người phát hiện/), { target: { value: 'Con trai' } })
    await screen.findByRole('option', { name: 'Tôi (Phạm Đức Bình)' })
    fireEvent.change(screen.getByLabelText(/Người xác nhận/), { target: { value: '9004' } })
  }

  it('FR_069_ghiNhanQuaDoi_thieuThoiDiemNoiMatNguoiPhatHienNguoiXacNhan_baoTaiO_khongGui', async () => {
    routes()
    deathRoutes()
    api.on('POST', '/residents/5/record-death', result('DECEASED'))
    open({ allowedCommands: ['RECORD_DEATH'] })

    fireEvent.click(await screen.findByRole('button', { name: 'Ghi nhận qua đời' }))
    fireEvent.change(await screen.findByLabelText(REASON), { target: { value: 'Mất tại viện' } })
    await submitReady('Xác nhận ghi nhận qua đời')

    expect(await screen.findByText('Nhập thời điểm qua đời')).toBeInTheDocument()
    expect(screen.getByText('Nhập nơi mất')).toBeInTheDocument()
    expect(screen.getByText('Nhập người phát hiện')).toBeInTheDocument()
    expect(screen.getByText('Chọn người xác nhận')).toBeInTheDocument()
    expect(api.calls('POST', '/residents/5/record-death')).toHaveLength(0)
  })

  it('FR_069_bacSiGhiNhanQuaDoiTaiVien_guiDuThoiDiemNoiMatNguoiPhatHienNguoiXacNhanNguyenNhan', async () => {
    routes()
    deathRoutes()
    api.on('POST', '/residents/5/record-death', result('DECEASED'))
    open({ allowedCommands: ['RECORD_DEATH'] })

    await fillDeath()
    fireEvent.change(screen.getByLabelText(/Nguyên nhân/), { target: { value: 'Suy tim' } })
    await submitReady('Xác nhận ghi nhận qua đời')

    await waitFor(() => expect(api.calls('POST', '/residents/5/record-death')).toHaveLength(1))
    expect(api.calls('POST', '/files')).toHaveLength(0)
    expect(JSON.parse(api.calls('POST', '/residents/5/record-death')[0][1].body).details).toEqual({
      deathAt: '2026-12-03T05:30:00+07:00',
      place: 'Nhà riêng',
      discoveredBy: 'Con trai',
      confirmedById: 9004,
      cause: 'Suy tim',
    })
  })

  it('Ghi nhận qua đời thiếu giấy tờ bằng chứng (422) báo tại ô chọn tệp', async () => {
    routes()
    deathRoutes()
    api.on('POST', '/residents/5/record-death', problem(422, 'EVIDENCE_REQUIRED', { detail: 'Phải kèm giấy tờ' }))
    open({ status: 'TEMPORARILY_ABSENT', allowedCommands: ['RECORD_DEATH'] })

    await fillDeath()
    await submitReady('Xác nhận ghi nhận qua đời')

    expect(await screen.findByText(/Phải kèm giấy tờ bằng chứng/)).toBeInTheDocument()
    expect(screen.getByLabelText(/Giấy tờ bằng chứng/)).toHaveAttribute('aria-invalid', 'true')
  })

  it('Ghi nhận qua đời: tải tệp bằng chứng lên rồi gửi details.evidenceFileId', async () => {
    routes()
    deathRoutes()
    api.on('POST', '/files', json(201, { fileId: 4242 }))
    api.on('POST', '/residents/5/record-death', result('DECEASED'))
    open({ status: 'TEMPORARILY_ABSENT', allowedCommands: ['RECORD_DEATH'] })

    await fillDeath()
    pick(/Giấy tờ bằng chứng/, [pdf('giay-bao-tu.pdf')])
    await submitReady('Xác nhận ghi nhận qua đời')

    await waitFor(() => expect(api.calls('POST', '/residents/5/record-death')).toHaveLength(1))
    expect(api.calls('POST', '/files')).toHaveLength(1)
    expect(JSON.parse(api.calls('POST', '/residents/5/record-death')[0][1].body).details).toEqual({
      deathAt: '2026-12-03T05:30:00+07:00',
      place: 'Nhà riêng',
      discoveredBy: 'Con trai',
      confirmedById: 9004,
      evidenceFileId: 4242,
    })
  })

  describe('giấy tờ bệnh viện (T082; FR-047c)', () => {
    it('Ghi nhận trở về từ Điều trị tại bệnh viện: tải từng tệp rồi gửi attachmentFileIds', async () => {
      routes()
      let next = 90
      api.on('POST', '/files', () => json(201, { fileId: next++ }))
      api.on('POST', '/residents/5/record-return', result('IN_RESIDENCE'))
      open({ status: 'HOSPITALIZED', allowedCommands: ['RECORD_RETURN'] })

      fireEvent.click(await screen.findByRole('button', { name: 'Ghi nhận trở về' }))
      fireEvent.change(await screen.findByLabelText(REASON), { target: { value: 'Ra viện' } })
      pick(/Giấy tờ bệnh viện/, [pdf('giay-ra-vien.pdf'), pdf('don-thuoc.pdf')])
      expect(screen.getByText('giay-ra-vien.pdf')).toBeInTheDocument()
      expect(screen.getByText('don-thuoc.pdf')).toBeInTheDocument()
      await submitReady('Xác nhận ghi nhận trở về')

      await waitFor(() => expect(api.calls('POST', '/residents/5/record-return')).toHaveLength(1))
      expect(api.calls('POST', '/files')).toHaveLength(2)
      expect(JSON.parse(api.calls('POST', '/residents/5/record-return')[0][1].body)).toMatchObject({
        reason: 'Ra viện',
        attachmentFileIds: [90, 91],
      })
    })

    it('bỏ một tệp đã chọn thì không tải và không gửi tệp đó', async () => {
      routes()
      api.on('POST', '/files', json(201, { fileId: 7 }))
      api.on('POST', '/residents/5/transfer-out', result('HOSPITALIZED'))
      open({ allowedCommands: ['TRANSFER_OUT'] })

      fireEvent.click(await screen.findByRole('button', { name: 'Chuyển viện' }))
      fireEvent.change(await screen.findByLabelText(REASON), { target: { value: 'Đau ngực' } })
      fireEvent.click(screen.getByRole('radio', { name: 'Chỉ định của Bác sĩ' }))
      fireEvent.change(screen.getByLabelText('Nội dung căn cứ'), { target: { value: 'Cấp cứu' } })
      pick(/Giấy tờ bệnh viện/, [pdf('a.pdf'), pdf('b.pdf')])
      fireEvent.click(screen.getByRole('button', { name: 'Bỏ a.pdf' }))
      fireEvent.change(screen.getByLabelText('Bệnh viện nhận'), { target: { value: 'Bệnh viện Lão khoa' } })
      await screen.findByRole('option', { name: 'Tôi (Điều dưỡng Mai)' })
      fireEvent.change(screen.getByLabelText('Nhân viên bàn giao'), { target: { value: '7' } })
      await submitReady('Xác nhận chuyển viện')

      await waitFor(() => expect(api.calls('POST', '/residents/5/transfer-out')).toHaveLength(1))
      expect(api.calls('POST', '/files')).toHaveLength(1)
      expect(JSON.parse(api.calls('POST', '/residents/5/transfer-out')[0][1].body).attachmentFileIds).toEqual([7])
    })

    it('không chọn tệp: gửi lệnh bình thường, không có attachmentFileIds', async () => {
      routes()
      api.on('POST', '/residents/5/record-return', result('IN_RESIDENCE'))
      open({ status: 'HOSPITALIZED', allowedCommands: ['RECORD_RETURN'] })

      fireEvent.click(await screen.findByRole('button', { name: 'Ghi nhận trở về' }))
      fireEvent.change(await screen.findByLabelText(REASON), { target: { value: 'Ra viện' } })
      await submitReady('Xác nhận ghi nhận trở về')

      await waitFor(() => expect(api.calls('POST', '/residents/5/record-return')).toHaveLength(1))
      expect(api.calls('POST', '/files')).toHaveLength(0)
      expect(JSON.parse(api.calls('POST', '/residents/5/record-return')[0][1].body)).not.toHaveProperty(
        'attachmentFileIds',
      )
    })

    it('Ghi nhận trở về từ bệnh viện: ô ghi tình trạng khi về, nêu thuốc tạm dừng, đối chiếu, đánh giá lại', async () => {
      routes()
      open({ status: 'HOSPITALIZED', allowedCommands: ['RECORD_RETURN'] })

      fireEvent.click(await screen.findByRole('button', { name: 'Ghi nhận trở về' }))

      expect(await screen.findByLabelText('Tình trạng khi về (kết luận của bệnh viện) (bắt buộc)')).toBeInTheDocument()
      expect(screen.getByText(/Thuốc cũ vẫn tạm dừng tới khi phiếu đối chiếu thuốc được xác nhận/)).toBeInTheDocument()
    })

    it('Ghi nhận trở về từ Tạm vắng không có ô giấy tờ bệnh viện', async () => {
      routes()
      open({ status: 'TEMPORARILY_ABSENT', allowedCommands: ['RECORD_RETURN'] })

      fireEvent.click(await screen.findByRole('button', { name: 'Ghi nhận trở về' }))
      await screen.findByLabelText(REASON)
      expect(screen.queryByLabelText(/Giấy tờ bệnh viện/)).not.toBeInTheDocument()
    })

    it('chọn quá 10 tệp: báo tại ô, không tải và không gửi lệnh', async () => {
      routes()
      open({ status: 'HOSPITALIZED', allowedCommands: ['RECORD_RETURN'] })

      fireEvent.click(await screen.findByRole('button', { name: 'Ghi nhận trở về' }))
      fireEvent.change(await screen.findByLabelText(REASON), { target: { value: 'Ra viện' } })
      pick(
        /Giấy tờ bệnh viện/,
        Array.from({ length: 11 }, (_, n) => pdf(`t${n}.pdf`)),
      )
      await submitReady('Xác nhận ghi nhận trở về')

      expect(await screen.findByText('Tối đa 10 tệp')).toBeInTheDocument()
      expect(api.calls('POST', '/files')).toHaveLength(0)
      expect(api.calls('POST', '/residents/5/record-return')).toHaveLength(0)
    })

    it('tệp quá lớn (422 FILE_TOO_LARGE) báo tại ô; lệnh không được gửi', async () => {
      routes()
      api.on('POST', '/files', problem(422, 'FILE_TOO_LARGE'))
      open({ status: 'HOSPITALIZED', allowedCommands: ['RECORD_RETURN'] })

      fireEvent.click(await screen.findByRole('button', { name: 'Ghi nhận trở về' }))
      fireEvent.change(await screen.findByLabelText(REASON), { target: { value: 'Ra viện' } })
      pick(/Giấy tờ bệnh viện/, [pdf()])
      await submitReady('Xác nhận ghi nhận trở về')

      expect(await screen.findByText('Tệp quá 10 MB')).toBeInTheDocument()
      expect(api.calls('POST', '/residents/5/record-return')).toHaveLength(0)
    })

    it('lệnh lỗi sau khi tải: gửi lại không tải lên lần nữa', async () => {
      routes()
      api.on('POST', '/files', json(201, { fileId: 55 }))
      let attempts = 0
      api.on('POST', '/residents/5/record-return', () =>
        attempts++ === 0 ? problem(500, 'INTERNAL') : result('IN_RESIDENCE'),
      )
      open({ status: 'HOSPITALIZED', allowedCommands: ['RECORD_RETURN'] })

      fireEvent.click(await screen.findByRole('button', { name: 'Ghi nhận trở về' }))
      fireEvent.change(await screen.findByLabelText(REASON), { target: { value: 'Ra viện' } })
      pick(/Giấy tờ bệnh viện/, [pdf()])
      await submitReady('Xác nhận ghi nhận trở về')
      await waitFor(() => expect(api.calls('POST', '/residents/5/record-return')).toHaveLength(1))
      await submitReady('Xác nhận ghi nhận trở về')

      await waitFor(() => expect(api.calls('POST', '/residents/5/record-return')).toHaveLength(2))
      expect(api.calls('POST', '/files')).toHaveLength(1)
    })
  })
})
