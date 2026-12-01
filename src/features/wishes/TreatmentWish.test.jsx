import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { json, mockRoutes, problem } from '@/test/fetchRoutes'
import { TreatmentWish } from './TreatmentWish'

// Danh mục tỉnh, phường thu gọn (bản thật 3.321 phường tải động chậm trong test)
vi.mock('@/common/administrativeUnits.json', () => ({
  default: [{ code: '01', name: 'Thành phố Hà Nội', wards: [['00229', 'Phường Kim Liên']] }],
}))

// 001 T080 (US7 #9 → #11; FR-023j → FR-023m): khối Nguyện vọng khi điều trị. Thẻ phiếu hiện hành, form một hoặc hai bệnh
// viện, người cần báo, ý kiến khác có nguồn, cảnh báo thiếu người cần báo, lịch sử phiên bản; Hành chính chỉ thấy "Đã có
// phiếu", Kế toán không thấy khối này.

let api

beforeEach(() => {
  api = mockRoutes()
})

afterEach(() => {
  vi.unstubAllGlobals()
})

const ACTIVE = {
  id: 12,
  preferredHospitals: [
    { name: 'Bệnh viện X', address: '12 Lê Lợi' },
    { name: 'Bệnh viện Y', address: '5 Hai Bà Trưng' },
  ],
  healthInsurance: {
    initialRegistrationPlace: 'Trạm y tế P1',
    cardNumber: 'GD4797912345678',
    cardExpiry: '2027-06-30',
  },
  askFamilyFirst: true,
  notifyFamilyMembers: [
    { familyMemberId: 31, fullName: 'Nguyễn Thị Con', relationship: 'CHILD', phoneNumber: '0912345678' },
  ],
  accompaniedBy: 'FACILITY_STAFF',
  note: 'Dị ứng penicillin',
  respondent: { type: 'RESIDENT', familyMemberId: null },
  otherOpinions: [
    {
      source: { type: 'FAMILY_MEMBER', familyMemberId: 31 },
      content: 'Muốn bệnh viện Z',
      recordedBy: 'Điều dưỡng Lan',
      at: '2026-10-10T03:00:00Z',
    },
  ],
  signedCopyFileId: null,
  recordedBy: 'Điều dưỡng Lan',
  at: '2026-10-10T02:00:00Z',
  status: 'ACTIVE',
}

const OLD = {
  ...ACTIVE,
  id: 7,
  preferredHospitals: [{ name: 'Bệnh viện Cũ', address: '1 Nguyễn Huệ' }],
  healthInsurance: null,
  otherOpinions: [],
  status: 'EXPIRED',
}

function routes({ active = ACTIVE, history = [ACTIVE, OLD], forbidden = false } = {}) {
  api.on(
    'GET',
    '/residents/5/treatment-wishes',
    forbidden ? problem(403, 'PERMISSION_DENIED') : json(200, { active, history, hiddenFields: [] }),
  )
  // Demo 2026-11-25: Bác sĩ, người thân chọn theo tên thay cho ô nhập mã
  api.on('GET', '/staff', json(200, [{ id: 2, accountId: 8, fullName: 'Phạm Văn Bác', position: 'Bác sĩ' }]))
  api.on(
    'GET',
    '/residents/5/family-contacts',
    json(200, [
      { familyMemberId: 31, fullName: 'Trần Văn Minh' },
      { familyMemberId: 32, fullName: 'Đỗ Thị Lan' },
      { familyMemberId: 41, fullName: 'Lê Thị Hoa' },
      { familyMemberId: 99, fullName: 'Ngô Văn Khác' },
    ]),
  )
}

// Chọn người thân theo mã khi danh sách đã tải (ô chọn theo tên)
async function pickMember(label, id) {
  const select = field(label)
  await waitFor(() =>
    expect(
      within(select)
        .getAllByRole('option')
        .map((o) => o.value),
    ).toContain(String(id)),
  )
  fireEvent.change(select, { target: { value: String(id) } })
}

function open(props = {}) {
  return render(<TreatmentWish residentId={5} status="IN_RESIDENCE" allowedCommands={[]} {...props} />)
}

// Nhãn ô bắt buộc có dấu * ở cuối (khung ghi phiếu riêng, rà soát 2026-11-26)
const field = (label) => screen.getByLabelText(new RegExp(`^${label}`))

async function openForm() {
  fireEvent.click(await screen.findByRole('button', { name: 'Ghi phiếu nguyện vọng' }))
  return screen.findByRole('dialog', { name: 'Ghi phiếu nguyện vọng khi điều trị' })
}

// Người trả lời không chọn sẵn (Q-307; rà soát 2026-11-26)
// Chọn một mục của ô chọn có tìm (SearchSelect): gõ chữ rồi bấm dòng
async function pick(label, text, option) {
  // danh mục tỉnh, phường tải động: chờ tải xong mới gõ
  await waitFor(() => expect(field(label).getAttribute('placeholder')).not.toBe('Đang tải danh mục…'))
  fireEvent.change(field(label), { target: { value: text } })
  // mở danh sách bằng nút mũi tên cạnh ô (Combobox của Base UI)
  fireEvent.click(field(label).parentElement.querySelector('button'))
  // danh sách vẽ ở portal ngoài khung ghi phiếu (khung modal ẩn phần ngoài với công cụ đọc màn hình)
  const found = (await screen.findAllByRole('option', { hidden: true })).find((o) => o.textContent === option)
  fireEvent.click(found)
}

// Địa chỉ bệnh viện như địa chỉ hồ sơ: Tỉnh/Thành phố, Phường/Xã chọn, địa chỉ chi tiết gõ (2026-11-30)
async function fillHospital(index, name, street) {
  fireEvent.change(field(`Tên bệnh viện ${index}`), { target: { value: name } })
  await pick(`Tỉnh/Thành phố bệnh viện ${index}`, 'Hà Nội', 'Thành phố Hà Nội')
  await pick(`Phường/Xã bệnh viện ${index}`, 'Kim Liên', 'Phường Kim Liên')
  fireEvent.change(field(`Địa chỉ chi tiết bệnh viện ${index}`), { target: { value: street } })
}

async function fillMinimum() {
  await fillHospital(1, 'Bệnh viện X', '12 Lê Lợi')
  // Hai lựa chọn bắt buộc, không chọn sẵn (2026-11-30)
  fireEvent.click(screen.getByRole('radio', { name: 'Viện tự quyết đưa đi, báo gia đình sau' }))
  fireEvent.click(screen.getByRole('radio', { name: 'Gia đình' }))
  fireEvent.click(
    within(screen.getByRole('radiogroup', { name: /^Người trả lời/ })).getByRole('radio', { name: 'Người cao tuổi' }),
  )
}

// Ý kiến khác gập lại, không chọn sẵn nguồn ý kiến
function openOpinions(source) {
  fireEvent.click(screen.getByRole('button', { name: 'Thêm ý kiến khác' }))
  fireEvent.click(within(screen.getByRole('radiogroup', { name: 'Nguồn ý kiến' })).getByRole('radio', { name: source }))
}

describe('TreatmentWish', () => {
  it('hiện phiếu hiện hành đủ bệnh viện, bảo hiểm, người cần báo, người đi kèm; lịch sử có bản hết hiệu lực', async () => {
    routes()
    open()

    const now = await screen.findByRole('region', { name: 'Nguyện vọng khi điều trị' })
    expect(within(now).getByText('Hiệu lực')).toBeInTheDocument()
    expect(within(now).getByText('Bệnh viện X · 12 Lê Lợi')).toBeInTheDocument()
    expect(within(now).getByText('Bệnh viện Y · 5 Hai Bà Trưng')).toBeInTheDocument()
    expect(within(now).getByText(/Số thẻ GD4797912345678/)).toBeInTheDocument()
    expect(within(now).getByText('Nguyễn Thị Con, Con, 0912345678')).toBeInTheDocument()
    expect(within(now).getByText('Viện cử nhân viên')).toBeInTheDocument()
    expect(within(now).getByText('Muốn bệnh viện Z')).toBeInTheDocument()

    const history = screen.getByRole('list', { name: 'Lịch sử phiếu nguyện vọng khi điều trị' })
    expect(within(history).getByText('Hết hiệu lực')).toBeInTheDocument()
    expect(within(history).getByText('Bệnh viện Cũ · 1 Nguyễn Huệ')).toBeInTheDocument()
  })

  // Q-476: Hành chính ghi được phiếu nhưng không xem nội dung; backend trả hiddenFields, không 403
  it('Q_476_noiDungBiAn_khongLoi_vanGhiPhieuDuoc', async () => {
    api.on('GET', '/residents/5/treatment-wishes', json(200, { hiddenFields: ['active', 'history'] }))
    open({ allowedCommands: ['RECORD_TREATMENT_WISH'], hasWish: true })

    expect(await screen.findByText('Đã có phiếu nguyện vọng khi điều trị.')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Ghi phiếu mới' })).toBeInTheDocument()
  })

  it('nút ghi phiếu chỉ hiện theo allowedCommands và hồ sơ chưa ở trạng thái cuối', async () => {
    routes()
    const view = open({ allowedCommands: ['RECORD_TREATMENT_WISH'] })
    expect(await screen.findByRole('button', { name: 'Ghi phiếu mới' })).toBeInTheDocument()
    view.unmount()

    routes()
    const finalView = open({ status: 'RESIDENCY_ENDED', allowedCommands: ['RECORD_TREATMENT_WISH'] })
    await screen.findByText('Hiệu lực')
    expect(screen.queryByRole('button', { name: /Ghi phiếu/ })).not.toBeInTheDocument()
    finalView.unmount()

    routes()
    open()
    await screen.findByText('Hiệu lực')
    expect(screen.queryByRole('button', { name: /Ghi phiếu/ })).not.toBeInTheDocument()
  })

  // Rà soát 2026-11-26: chưa có phiếu Hiệu lực chỉ ghi một dòng; ẩn lịch sử khi trống
  it('chưa có phiếu: một dòng và mời ghi phiếu', async () => {
    routes({ active: null, history: [] })
    open({ allowedCommands: ['RECORD_TREATMENT_WISH'] })

    expect(await screen.findByText('Chưa có phiếu')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Ghi phiếu nguyện vọng' })).toBeInTheDocument()
    expect(screen.queryByRole('list', { name: 'Lịch sử phiếu nguyện vọng khi điều trị' })).not.toBeInTheDocument()
  })

  it('Hành chính thấy "Đã có phiếu" không thấy nội dung; Kế toán không thấy khối này', async () => {
    routes({ forbidden: true })
    const office = open({ hasWish: true })
    expect(await screen.findByText('Đã có phiếu nguyện vọng khi điều trị.')).toBeInTheDocument()
    expect(screen.queryByText(/Bệnh viện/)).not.toBeInTheDocument()
    office.unmount()

    routes({ forbidden: true })
    const accountant = open({ hasWish: undefined })
    await waitFor(() => expect(api.calls('GET', '/residents/5/treatment-wishes')).toHaveLength(2))
    await waitFor(() => expect(accountant.container).toBeEmptyDOMElement())
  })

  it('ghi phiếu tối thiểu: một bệnh viện, gia đình đi kèm, người cao tuổi trả lời, không bản ký thì không tải tệp', async () => {
    routes({ active: null, history: [] })
    api.on('POST', '/residents/5/treatment-wishes', json(201, { wish: ACTIVE, warnings: [] }))
    const onChanged = vi.fn()
    open({ allowedCommands: ['RECORD_TREATMENT_WISH'], onChanged })

    await openForm()
    await fillMinimum()
    fireEvent.click(screen.getByRole('button', { name: 'Lưu phiếu' }))

    await waitFor(() => expect(api.calls('POST', '/residents/5/treatment-wishes')).toHaveLength(1))
    const body = JSON.parse(api.calls('POST', '/residents/5/treatment-wishes')[0][1].body)
    expect(body).toMatchObject({
      preferredHospitals: [{ name: 'Bệnh viện X', address: '12 Lê Lợi, Phường Kim Liên, Thành phố Hà Nội' }],
      askFamilyFirst: false,
      notifyFamilyMemberIds: [],
      accompaniedBy: 'FAMILY',
      respondent: { type: 'RESIDENT' },
      otherOpinions: [],
    })
    expect(body.healthInsurance).toBeUndefined()
    expect(body.signedCopyFileId).toBeUndefined()
    expect(api.calls('POST', '/files')).toHaveLength(0)
    await waitFor(() => expect(onChanged).toHaveBeenCalled())
    expect(await screen.findByText('Đã ghi phiếu nguyện vọng khi điều trị.')).toBeInTheDocument()
  })

  it('thiếu bệnh viện, người đi kèm hoặc người trả lời thì báo tại ô và không gọi backend', async () => {
    routes({ active: null, history: [] })
    open({ allowedCommands: ['RECORD_TREATMENT_WISH'] })

    await openForm()
    fireEvent.click(screen.getByRole('button', { name: 'Lưu phiếu' }))

    expect(await screen.findByText('Nhập tên bệnh viện ưu tiên, chọn Tỉnh/Thành phố và Phường/Xã')).toBeInTheDocument()
    expect(screen.getByText('Chọn hỏi ý kiến gia đình trước hay viện tự quyết')).toBeInTheDocument()
    expect(screen.getByText('Chọn người đi kèm')).toBeInTheDocument()
    expect(screen.getByText('Chọn người trả lời')).toBeInTheDocument()
    expect(api.calls('POST', '/residents/5/treatment-wishes')).toHaveLength(0)
  })

  it('bệnh viện thứ hai: thêm được, bỏ được, tối đa hai; bệnh viện thứ hai dở dang bị chặn', async () => {
    routes({ active: null, history: [] })
    api.on('POST', '/residents/5/treatment-wishes', json(201, { wish: ACTIVE, warnings: [] }))
    open({ allowedCommands: ['RECORD_TREATMENT_WISH'] })

    await openForm()
    await fillMinimum()
    fireEvent.click(screen.getByRole('button', { name: /Thêm bệnh viện thứ hai/ }))
    expect(screen.queryByRole('button', { name: /Thêm bệnh viện thứ hai/ })).not.toBeInTheDocument()
    fireEvent.change(field('Tên bệnh viện 2'), { target: { value: 'Bệnh viện Y' } })
    fireEvent.click(screen.getByRole('button', { name: 'Lưu phiếu' }))
    expect(await screen.findByText(/Nhập đủ tên, Tỉnh\/Thành phố, Phường\/Xã của bệnh viện thứ hai/)).toBeInTheDocument()
    expect(api.calls('POST', '/residents/5/treatment-wishes')).toHaveLength(0)

    await fillHospital(2, 'Bệnh viện Y', '5 Hai Bà Trưng')
    fireEvent.click(screen.getByRole('button', { name: 'Lưu phiếu' }))
    await waitFor(() => expect(api.calls('POST', '/residents/5/treatment-wishes')).toHaveLength(1))
    const body = JSON.parse(api.calls('POST', '/residents/5/treatment-wishes')[0][1].body)
    expect(body.preferredHospitals).toHaveLength(2)
  })

  it('bảo hiểm y tế, hỏi trước, người cần báo và ý kiến gia đình có nguồn được gửi đủ', async () => {
    routes({ active: null, history: [] })
    api.on('POST', '/residents/5/treatment-wishes', json(201, { wish: ACTIVE, warnings: [] }))
    open({ allowedCommands: ['RECORD_TREATMENT_WISH'] })

    await openForm()
    await fillMinimum()
    // Bảo hiểm y tế gập lại (không bắt buộc)
    fireEvent.click(screen.getByRole('button', { name: 'Thêm bảo hiểm y tế' }))
    fireEvent.change(field('Số thẻ'), { target: { value: 'GD4797912345678' } })
    fireEvent.change(field('Hạn thẻ'), { target: { value: '30/06/2027' } })
    fireEvent.click(screen.getByRole('radio', { name: 'Hỏi ý kiến gia đình trước, gia đình đồng ý mới đưa đi' }))
    expect(screen.queryByLabelText('Mã người thân cần báo')).not.toBeInTheDocument()
    fireEvent.click(await screen.findByRole('checkbox', { name: 'Báo Trần Văn Minh' }))
    openOpinions('Người thân')
    await pickMember('Người thân nêu ý kiến', 32)
    fireEvent.change(screen.getByLabelText('Nội dung ý kiến'), { target: { value: 'Muốn bệnh viện Z' } })
    fireEvent.click(screen.getByRole('button', { name: 'Thêm ý kiến' }))
    fireEvent.click(screen.getByRole('button', { name: 'Lưu phiếu' }))

    await waitFor(() => expect(api.calls('POST', '/residents/5/treatment-wishes')).toHaveLength(1))
    const body = JSON.parse(api.calls('POST', '/residents/5/treatment-wishes')[0][1].body)
    expect(body).toMatchObject({
      healthInsurance: { cardNumber: 'GD4797912345678', cardExpiry: '2027-06-30' },
      askFamilyFirst: true,
      notifyFamilyMemberIds: [31],
      otherOpinions: [{ source: { type: 'FAMILY_MEMBER', familyMemberId: 32 }, content: 'Muốn bệnh viện Z' }],
    })
  })

  it('hỏi trước mà không có người cần báo: lưu được và hiện cảnh báo', async () => {
    routes({ active: null, history: [] })
    api.on(
      'POST',
      '/residents/5/treatment-wishes',
      json(201, { wish: ACTIVE, warnings: [{ code: 'NO_FAMILY_MEMBER_TO_NOTIFY', description: 'x' }] }),
    )
    open({ allowedCommands: ['RECORD_TREATMENT_WISH'] })

    await openForm()
    await fillMinimum()
    fireEvent.click(screen.getByRole('radio', { name: 'Hỏi ý kiến gia đình trước, gia đình đồng ý mới đưa đi' }))
    fireEvent.click(screen.getByRole('button', { name: 'Lưu phiếu' }))

    expect(await screen.findByText(/chưa chọn người thân cần báo/)).toBeInTheDocument()
    expect(screen.getByText('Đã ghi phiếu nguyện vọng khi điều trị.')).toBeInTheDocument()
  })

  it('backend từ chối người cần báo không có quan hệ: báo tại ô mã người thân', async () => {
    routes({ active: null, history: [] })
    api.on('POST', '/residents/5/treatment-wishes', problem(409, 'INVALID_FAMILY_MEMBER'))
    open({ allowedCommands: ['RECORD_TREATMENT_WISH'] })

    await openForm()
    await fillMinimum()
    fireEvent.click(await screen.findByRole('checkbox', { name: 'Báo Ngô Văn Khác' }))
    fireEvent.click(screen.getByRole('button', { name: 'Lưu phiếu' }))

    expect(await screen.findByText(/Người cần báo phải là người thân có quan hệ Hiệu lực/)).toBeInTheDocument()
  })

  it('bản ký tùy chọn: có thì tải lên rồi gửi mã tệp', async () => {
    routes({ active: null, history: [] })
    api.on('POST', '/files', json(201, { fileId: 77 }))
    api.on('POST', '/residents/5/treatment-wishes', json(201, { wish: ACTIVE, warnings: [] }))
    open({ allowedCommands: ['RECORD_TREATMENT_WISH'] })

    await openForm()
    await fillMinimum()
    fireEvent.change(field('Bản ký đã scan'), {
      target: { files: [new File(['%PDF-1.4'], 'phieu.pdf', { type: 'application/pdf' })] },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Lưu phiếu' }))

    await waitFor(() => expect(api.calls('POST', '/residents/5/treatment-wishes')).toHaveLength(1))
    expect(JSON.parse(api.calls('POST', '/residents/5/treatment-wishes')[0][1].body).signedCopyFileId).toBe(77)
  })
})
