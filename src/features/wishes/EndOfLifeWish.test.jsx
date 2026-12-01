import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { json, mockRoutes, problem } from '@/test/fetchRoutes'
import { todayIso } from '@/common/dateText'
import { EndOfLifeWish } from './EndOfLifeWish'

// 001 T070 (US7; FR-023a → FR-023i): khối Nguyện vọng cuối đời. Thẻ phiếu hiện hành kèm nhận định chỉ bên trong phiếu,
// nút theo allowedCommands, form theo nhận định (tự quyết được thì người cao tuổi ký; không thì người đại diện), lịch sử
// các phiên bản, Hành chính và Kế toán chỉ thấy cờ có/không.

let api

beforeEach(() => {
  api = mockRoutes()
})

afterEach(() => {
  vi.unstubAllGlobals()
})

const ASSESSMENT = {
  canSelfDetermine: true,
  at: '2026-10-10T02:00:00Z',
  supportMethod: 'Dùng tranh minh họa, hỏi lại từng ý',
  reviewDate: '2026-11-20',
}

const CURRENT = {
  id: 12,
  choice: 'STAY_PALLIATIVE',
  firstContact: 'Con trai: 0901 234 567',
  note: 'Muốn có người thân bên cạnh',
  selfDeterminationAssessment: ASSESSMENT,
  signer: 'Nguyễn Văn A',
  signerType: 'RESIDENT',
  representativeSelection: null,
  otherOpinions: [
    {
      source: { type: 'FAMILY_MEMBER', familyMemberId: 31 },
      content: 'Muốn chuyển bệnh viện',
      recordedBy: 'Điều dưỡng Lan',
      at: '2026-10-10T03:00:00Z',
    },
  ],
  signedAt: '2026-10-10T02:00:00Z',
  source: 'ADMISSION',
  status: 'ACTIVE',
}

const OLD = {
  ...CURRENT,
  id: 7,
  choice: 'TRANSFER_TO_HOSPITAL',
  selfDeterminationAssessment: { ...ASSESSMENT, canSelfDetermine: false },
  signer: 'Trần Thị B',
  signerType: 'PATIENT_REPRESENTATIVE',
  representativeSelection: 'CHOSEN_BY_FAMILY',
  otherOpinions: [],
  source: 'FAMILY_REQUEST',
  status: 'SUPERSEDED',
}

function routes({ current = CURRENT, history = [CURRENT, OLD], forbidden = false } = {}) {
  api.on(
    'GET',
    '/residents/5/end-of-life-wishes',
    forbidden
      ? problem(403, 'PERMISSION_DENIED')
      : json(200, { hasEndOfLifeWish: !!current, current, history, hiddenFields: [] }),
  )
  // Demo 2026-11-25: Bác sĩ, người thân chọn theo tên thay cho ô nhập mã
  api.on('GET', '/staff', json(200, [{ id: 2, accountId: 8, fullName: 'Phạm Văn Bác', position: 'Bác sĩ' }]))
  api.on(
    'GET',
    '/residents/5/family-contacts',
    json(200, [
      { familyMemberId: 31, fullName: 'Trần Văn Minh', relationship: 'CHILD', phoneNumber: '0912345678' },
      { familyMemberId: 32, fullName: 'Đỗ Thị Lan' },
      { familyMemberId: 41, fullName: 'Lê Thị Hoa' },
      { familyMemberId: 99, fullName: 'Ngô Văn Khác' },
    ]),
  )
}

/// Chọn người thân theo mã khi danh sách đã tải (ô chọn theo tên)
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
  return render(<EndOfLifeWish residentId={5} status="IN_RESIDENCE" allowedCommands={[]} {...props} />)
}

const pdf = (name = 'ban-ky.pdf') => new File(['%PDF-1.4'], name, { type: 'application/pdf' })

// Nhãn ô bắt buộc có dấu * ở cuối (khung ghi phiếu riêng, rà soát 2026-11-26)
const field = (label) => screen.getByLabelText(new RegExp(`^${label}`))

function choose(label, file) {
  fireEvent.change(field(label), { target: { files: [file] } })
}

async function openForm() {
  fireEvent.click(await screen.findByRole('button', { name: 'Ghi phiếu nguyện vọng' }))
  return screen.findByRole('dialog', { name: 'Ghi phiếu nguyện vọng cuối đời' })
}

// Nguồn "Khi tiếp nhận": phiếu ký cùng lúc tiếp nhận, không có ô Ngày ký (2026-11-30); nguồn khác thì nhập ngày ký
async function fillCommon({ self = true, source = 'Khi tiếp nhận' } = {}) {
  fireEvent.click(screen.getByRole('radio', { name: 'Đưa về nhà' }))
  fireEvent.change(field('Người cần liên hệ trước khi thực hiện'), { target: { value: 'Con gái 0912' } })
  fireEvent.click(screen.getByRole('radio', { name: source }))
  // Q-476: không có nhận định của Bác sĩ; người ghi chọn người ký
  fireEvent.click(
    within(screen.getByRole('radiogroup', { name: /Người ký phiếu/ })).getByRole('radio', {
      name: self ? 'Người cao tuổi tự ký' : 'Người khác ký thay',
    }),
  )
  choose('Bản ký đã scan', pdf())
  if (source !== 'Khi tiếp nhận') fireEvent.change(field('Ngày ký'), { target: { value: '10/10/2026' } })
}

describe('EndOfLifeWish', () => {
  // Người cần liên hệ gợi ý từ người thân có quan hệ Hiệu lực, vẫn gõ tự do được (chủ dự án yêu cầu 2026-11-30)
  it('nguoiCanLienHe_goiYNguoiThan_bamDongThiDienHoTenQuanHeSoDienThoai', async () => {
    routes({ current: null, history: [] })
    open({ allowedCommands: ['RECORD_END_OF_LIFE_WISH'] })
    await openForm()

    const input = field('Người cần liên hệ trước khi thực hiện')
    fireEvent.focus(input)
    const minh = await screen.findByRole('button', { name: 'Trần Văn Minh (con) · 0912345678' })
    // người thân thiếu quan hệ, số điện thoại thì chỉ có họ tên
    expect(screen.getByRole('button', { name: 'Đỗ Thị Lan' })).toBeInTheDocument()
    fireEvent.mouseDown(minh)
    expect(input).toHaveValue('Trần Văn Minh (con) · 0912345678')
  })

  // Chọn người thân ký thay: ô Quan hệ lấy theo quan hệ đã ghi của người đó, vẫn sửa được (2026-11-30)
  it('nguoiKyThay_chonNguoiThan_quanHeLayTheoQuanHeDaGhi', async () => {
    routes({ current: null, history: [] })
    open({ allowedCommands: ['RECORD_END_OF_LIFE_WISH'] })
    await openForm()

    fireEvent.click(
      within(screen.getByRole('radiogroup', { name: /Người ký phiếu/ })).getByRole('radio', { name: 'Người khác ký thay' }),
    )
    await pickMember('Người thân là người ký', 31)
    expect(field('Quan hệ với người cao tuổi')).toHaveValue('Con')
    // người thân chưa ghi quan hệ thì giữ chữ đã gõ
    fireEvent.change(field('Quan hệ với người cao tuổi'), { target: { value: 'Con dâu' } })
    await pickMember('Người thân là người ký', 32)
    expect(field('Quan hệ với người cao tuổi')).toHaveValue('Con dâu')
  })

  it('hiện phiếu hiện hành: người quyết định, nhận định chỉ trong phiếu, ý kiến khác có nguồn; lịch sử có bản cũ', async () => {
    routes()
    open()

    const now = await screen.findByRole('region', { name: 'Nguyện vọng cuối đời' })
    expect(within(now).getByText('Hiệu lực')).toBeInTheDocument()
    expect(within(now).getByText('Ở lại viện chăm sóc giảm nhẹ')).toBeInTheDocument()
    expect(within(now).getByText(/Người cao tuổi · Nguyễn Văn A/)).toBeInTheDocument()
    const assessment = within(now).getByRole('region', { name: 'Nhận định của Bác sĩ cho phiếu này' })
    expect(within(assessment).getByText('Dùng tranh minh họa, hỏi lại từng ý')).toBeInTheDocument()
    expect(within(assessment).getByText('20/11/2026')).toBeInTheDocument()
    const opinions = within(now).getByRole('list', { name: 'Ý kiến khác' })
    // Rà soát 2026-11-26: ý kiến khác ghi tên người thân thay cho mã
    expect(await within(opinions).findByText(/Người thân \(Trần Văn Minh\)/)).toBeInTheDocument()
    expect(within(opinions).getByText('Muốn chuyển bệnh viện')).toBeInTheDocument()

    const history = screen.getByRole('list', { name: 'Lịch sử phiếu nguyện vọng cuối đời' })
    expect(within(history).getByText('Được thay thế')).toBeInTheDocument()
    expect(within(history).getByText('Chuyển bệnh viện điều trị tích cực')).toBeInTheDocument()
    expect(
      within(history).getByText(/Người đại diện của người bệnh · Trần Thị B · Do thành viên gia đình chọn/),
    ).toBeInTheDocument()
    // không có nhãn năng lực chung
    expect(screen.queryByText(/năng lực/i)).not.toBeInTheDocument()
  })

  // Phiếu ghi trước Q-476 vẫn hiện nhận định của Bác sĩ kèm ngày xem lại; ngày hiện DD/MM/YYYY
  it('BF_01_buoc3a_ngayKy_ngayXemLai_hienDdMmYyyy', async () => {
    routes({ history: [CURRENT] })
    open()
    expect(await screen.findByText('20/11/2026')).toBeInTheDocument()
    expect(screen.queryByText('2026-11-20')).not.toBeInTheDocument()
    // Ngày ký nhập bằng ô ngày: chỉ hiện ngày
    expect(screen.getAllByText('10/10/2026').length).toBeGreaterThan(0)
  })

  it('nút ghi phiếu chỉ hiện theo allowedCommands và hồ sơ chưa ở trạng thái cuối', async () => {
    routes()
    const view = open({ allowedCommands: ['RECORD_END_OF_LIFE_WISH'] })
    expect(await screen.findByRole('button', { name: 'Ghi phiếu mới' })).toBeInTheDocument()
    view.unmount()

    routes()
    const finalView = open({ status: 'DECEASED', allowedCommands: ['RECORD_END_OF_LIFE_WISH'] })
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
    routes({ current: null, history: [] })
    open({ allowedCommands: ['RECORD_END_OF_LIFE_WISH'] })

    expect(await screen.findByText('Chưa có phiếu')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Ghi phiếu nguyện vọng' })).toBeInTheDocument()
    expect(screen.queryByRole('list', { name: 'Lịch sử phiếu nguyện vọng cuối đời' })).not.toBeInTheDocument()
  })

  it('Hành chính, Kế toán không xem được nội dung: chỉ thấy đã có hay chưa có phiếu', async () => {
    routes({ forbidden: true })
    const view = open({ hasWish: true })
    expect(await screen.findByText('Đã có phiếu nguyện vọng cuối đời.')).toBeInTheDocument()
    expect(screen.queryByText('Ở lại viện chăm sóc giảm nhẹ')).not.toBeInTheDocument()
    view.unmount()

    routes({ forbidden: true })
    open({ hasWish: false })
    expect(await screen.findByText('Chưa có phiếu nguyện vọng cuối đời.')).toBeInTheDocument()
  })

  // Q-476: Hành chính ghi được phiếu nhưng không xem nội dung nhóm nguyện vọng; backend trả 200 kèm hiddenFields (không
  // có current, history) thay vì 403. Màn không lỗi, ghi đã có hay chưa có phiếu và vẫn có nút ghi phiếu
  it('Q_476_noiDungBiAn_khongLoi_vanGhiPhieuDuoc', async () => {
    api.on(
      'GET',
      '/residents/5/end-of-life-wishes',
      json(200, { hasEndOfLifeWish: true, hiddenFields: ['current', 'history'] }),
    )
    open({ allowedCommands: ['RECORD_END_OF_LIFE_WISH'] })

    expect(await screen.findByText('Đã có phiếu nguyện vọng cuối đời.')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Ghi phiếu mới' })).toBeInTheDocument()
  })

  // Phiếu theo yêu cầu gia đình (có thể ký ở nhà) vẫn nhập ngày ký; nguồn Khi tiếp nhận thì không có ô (2026-11-30)
  it('ngayKy_khiTiepNhanKhongHoi_theoYeuCauGiaDinhPhaiNhap', async () => {
    routes({ current: null, history: [] })
    api.on('POST', '/files', json(201, { fileId: 90 }))
    api.on('POST', '/residents/5/end-of-life-wishes', json(201, CURRENT))
    open({ allowedCommands: ['RECORD_END_OF_LIFE_WISH'] })

    await openForm()
    await fillCommon()
    expect(screen.queryByLabelText(/^Ngày ký/)).toBeNull()
    expect(screen.getByText('Ngày ký: hôm nay (phiếu ký cùng lúc tiếp nhận)')).toBeInTheDocument()

    fireEvent.click(screen.getByRole('radio', { name: 'Theo yêu cầu của gia đình' }))
    fireEvent.click(screen.getByRole('button', { name: 'Lưu phiếu' }))
    expect(await screen.findByText('Nhập ngày ký dạng DD/MM/YYYY')).toBeInTheDocument()
    expect(api.calls('POST', '/residents/5/end-of-life-wishes')).toHaveLength(0)

    fireEvent.change(field('Ngày ký'), { target: { value: '10/10/2026' } })
    fireEvent.click(screen.getByRole('button', { name: 'Lưu phiếu' }))
    await waitFor(() => expect(api.calls('POST', '/residents/5/end-of-life-wishes')).toHaveLength(1))
    const body = JSON.parse(api.calls('POST', '/residents/5/end-of-life-wishes')[0][1].body)
    expect(body).toMatchObject({ signedAt: '2026-10-09T17:00:00.000Z', source: 'FAMILY_REQUEST' })
  })

  it('người cao tuổi tự ký: tải bản ký lên, người ký là người cao tuổi, không gửi nhận định (Q-476)', async () => {
    routes({ current: null, history: [] })
    api.on('POST', '/files', json(201, { fileId: 90 }))
    api.on('POST', '/residents/5/end-of-life-wishes', json(201, CURRENT))
    const onChanged = vi.fn()
    open({ allowedCommands: ['RECORD_END_OF_LIFE_WISH'], onChanged })

    await openForm()
    await fillCommon()
    expect(screen.queryByText(/Bác sĩ nhận định/)).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Lưu phiếu' }))

    await waitFor(() => expect(api.calls('POST', '/residents/5/end-of-life-wishes')).toHaveLength(1))
    const body = JSON.parse(api.calls('POST', '/residents/5/end-of-life-wishes')[0][1].body)
    expect(body).toMatchObject({
      choice: 'RETURN_HOME',
      firstContact: 'Con gái 0912',
      respondentType: 'RESIDENT',
      signerType: 'RESIDENT',
      // ký cùng lúc tiếp nhận: ngày ký là hôm nay (giờ Việt Nam)
      signedAt: new Date(`${todayIso()}T00:00:00+07:00`).toISOString(),
      signedCopyFileId: 90,
      source: 'ADMISSION',
    })
    expect(body.signerFamilyMemberId).toBeUndefined()
    expect(body.courtDecision).toBeUndefined()
    expect(body.selfDeterminationAssessment).toBeUndefined()
    expect(body.assessingDoctorId).toBeUndefined()
    await waitFor(() => expect(onChanged).toHaveBeenCalled())
    expect(await screen.findByText('Đã ghi phiếu nguyện vọng cuối đời.')).toBeInTheDocument()
  })

  it('thiếu lựa chọn, người ký hoặc bản ký thì báo tại ô và không gọi backend', async () => {
    routes({ current: null, history: [] })
    open({ allowedCommands: ['RECORD_END_OF_LIFE_WISH'] })

    await openForm()
    fireEvent.click(screen.getByRole('button', { name: 'Lưu phiếu' }))

    expect(await screen.findByText('Chọn một lựa chọn')).toBeInTheDocument()
    expect(screen.getByText('Nhập người cần liên hệ trước khi thực hiện')).toBeInTheDocument()
    expect(screen.getByText('Chọn nguồn phiếu')).toBeInTheDocument()
    expect(screen.getByText('Chọn người ký phiếu')).toBeInTheDocument()
    expect(screen.getByText('Chọn tệp bản ký đã scan')).toBeInTheDocument()
    expect(screen.getByText('Nhập ngày ký dạng DD/MM/YYYY')).toBeInTheDocument()
    expect(api.calls('POST', '/residents/5/end-of-life-wishes')).toHaveLength(0)
    expect(api.calls('POST', '/files')).toHaveLength(0)
  })

  // Bỏ người đại diện theo pháp luật (chủ dự án yêu cầu 2026-11-30): ký thay luôn là người đại diện của người bệnh
  it('người khác ký thay: bắt buộc người thân, quan hệ và cách được chọn; không còn người đại diện theo pháp luật', async () => {
    routes({ current: null, history: [] })
    api.on('POST', '/files', json(201, { fileId: 91 }))
    api.on('POST', '/residents/5/end-of-life-wishes', json(201, OLD))
    open({ allowedCommands: ['RECORD_END_OF_LIFE_WISH'] })

    await openForm()
    await fillCommon({ self: false })
    expect(screen.queryByRole('radio', { name: 'Người đại diện theo pháp luật' })).toBeNull()
    expect(screen.queryByLabelText(/^Số quyết định/)).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Lưu phiếu' }))
    expect(await screen.findByText('Chọn người thân là người ký')).toBeInTheDocument()
    expect(screen.getByText('Nhập quan hệ với người cao tuổi')).toBeInTheDocument()
    // không còn câu hỏi cách người đại diện được chọn (2026-11-30)
    expect(screen.queryByRole('radiogroup', { name: /được chọn theo cách nào/ })).toBeNull()
    expect(api.calls('POST', '/residents/5/end-of-life-wishes')).toHaveLength(0)

    await pickMember('Người thân là người ký', 41)
    fireEvent.change(field('Quan hệ với người cao tuổi'), { target: { value: 'Con gái' } })
    fireEvent.click(screen.getByRole('button', { name: 'Lưu phiếu' }))

    await waitFor(() => expect(api.calls('POST', '/residents/5/end-of-life-wishes')).toHaveLength(1))
    const body = JSON.parse(api.calls('POST', '/residents/5/end-of-life-wishes')[0][1].body)
    expect(body).toMatchObject({
      respondentType: 'PATIENT_REPRESENTATIVE',
      respondentFamilyMemberId: 41,
      relationship: 'Con gái',
      signerType: 'PATIENT_REPRESENTATIVE',
      signerFamilyMemberId: 41,
    })
    expect(body.representativeSelection).toBeUndefined()
    expect(body.courtDecision).toBeUndefined()
  })

  it('ý kiến khác: mỗi ý kiến một mục có nguồn, ý kiến người thân cần chọn người thân', async () => {
    routes({ current: null, history: [] })
    api.on('POST', '/files', json(201, { fileId: 90 }))
    api.on('POST', '/residents/5/end-of-life-wishes', json(201, CURRENT))
    open({ allowedCommands: ['RECORD_END_OF_LIFE_WISH'] })

    await openForm()
    await fillCommon()
    // Ý kiến khác gập lại; không chọn sẵn nguồn ý kiến (Q-307)
    fireEvent.click(screen.getByRole('button', { name: 'Thêm ý kiến khác' }))
    fireEvent.change(screen.getByLabelText('Nội dung ý kiến'), { target: { value: 'Muốn chuyển bệnh viện' } })
    fireEvent.click(screen.getByRole('button', { name: 'Thêm ý kiến' }))
    expect(await screen.findByText('Chọn nguồn ý kiến')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('radio', { name: 'Người thân' }))
    fireEvent.click(screen.getByRole('button', { name: 'Thêm ý kiến' }))
    expect(await screen.findByText('Chọn người thân nêu ý kiến')).toBeInTheDocument()

    await pickMember('Người thân nêu ý kiến', 31)
    fireEvent.click(screen.getByRole('button', { name: 'Thêm ý kiến' }))
    fireEvent.click(screen.getByRole('radio', { name: 'Nhân viên quan sát' }))
    fireEvent.change(screen.getByLabelText('Nội dung ý kiến'), { target: { value: 'Cụ hay nhắc nhớ nhà' } })
    fireEvent.click(screen.getByRole('button', { name: 'Thêm ý kiến' }))
    expect(within(screen.getByRole('list', { name: 'Ý kiến khác đã thêm' })).getAllByRole('listitem')).toHaveLength(2)
    fireEvent.click(screen.getByRole('button', { name: 'Lưu phiếu' }))

    await waitFor(() => expect(api.calls('POST', '/residents/5/end-of-life-wishes')).toHaveLength(1))
    const body = JSON.parse(api.calls('POST', '/residents/5/end-of-life-wishes')[0][1].body)
    expect(body.otherOpinions).toEqual([
      { source: { type: 'FAMILY_MEMBER', familyMemberId: 31 }, content: 'Muốn chuyển bệnh viện' },
      { source: { type: 'OBSERVING_STAFF' }, content: 'Cụ hay nhắc nhớ nhà' },
    ])
  })

  it('backend từ chối người ký không có quan hệ: báo tại ô người ký', async () => {
    routes({ current: null, history: [] })
    api.on('POST', '/files', json(201, { fileId: 5 }))
    api.on('POST', '/residents/5/end-of-life-wishes', problem(409, 'INVALID_SIGNER'))
    open({ allowedCommands: ['RECORD_END_OF_LIFE_WISH'] })

    await openForm()
    await fillCommon({ self: false })
    await pickMember('Người thân là người ký', 99)
    fireEvent.change(field('Quan hệ với người cao tuổi'), { target: { value: 'Bạn' } })
    fireEvent.click(screen.getByRole('button', { name: 'Lưu phiếu' }))

    expect(await screen.findByText(/người thân có quan hệ Hiệu lực/)).toBeInTheDocument()
  })

  it('lỗi tải tệp quá lớn báo tại ô bản ký, lỗi khác hiện cảnh báo chung', async () => {
    routes({ current: null, history: [] })
    api.on('POST', '/files', problem(422, 'FILE_TOO_LARGE'))
    open({ allowedCommands: ['RECORD_END_OF_LIFE_WISH'] })

    await openForm()
    await fillCommon()
    fireEvent.click(screen.getByRole('button', { name: 'Lưu phiếu' }))

    expect(await screen.findByText('Tệp quá 10 MB')).toBeInTheDocument()
    expect(api.calls('POST', '/residents/5/end-of-life-wishes')).toHaveLength(0)
  })
})
