import { afterEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { json, mockRoutes, problem } from '@/test/fetchRoutes'
import { ReturnForm } from './ReturnForm'

const LEVELS = [{ id: 11, name: 'Nguyên vẹn', order: 1, unusable: false, status: 'ACTIVE' }]
const ITEMS = [
  { id: 90, description: 'Điện thoại Nokia', quantity: 1, status: 'HELD', version: 2 },
  { id: 92, description: 'Tiền mặt', cashAmount: 2000000, status: 'HELD', version: 1 },
]

function renderForm(onDone = vi.fn()) {
  render(<ReturnForm residentId={7} role="OFFICE_STAFF" belongings={ITEMS} levels={LEVELS} onDone={onDone} />)
  return onDone
}

function pick(description, level = '11') {
  const id = ITEMS.find((i) => i.description === description).id
  fireEvent.click(screen.getByRole('checkbox', { name: `Trả ${description}, mã ${id}` }))
  fireEvent.change(screen.getByLabelText(`Tình trạng lúc trả của ${description}`), { target: { value: level } })
}

const pdf = () => new File(['k'], 'chu-ky.pdf', { type: 'application/pdf' })

describe('ReturnForm (013 T019, US3)', () => {
  afterEach(() => vi.unstubAllGlobals())

  // Demo 2026-11-25: bỏ ô số trả, họ tên, loại và số giấy tờ; họ tên người thân lấy theo hồ sơ
  it('BR_M12_04_traNhieuDoChoNguoiThan_macDinhNguoiThan_khongNhapGiayTo', async () => {
    const api = mockRoutes()
    api.on(
      'GET',
      '/residents/7/belongings/family-contacts',
      json(200, [{ familyMemberId: 33, fullName: 'Trần Văn Bình', representative: true, pickupAllowed: false }]),
    )
    api.on('POST', '/files', json(201, { fileId: 700 }))
    api.on('POST', '/belongings/returns', json(201, { handovers: [], belongings: [] }))
    const onDone = renderForm()
    pick('Điện thoại Nokia')
    pick('Tiền mặt')
    expect(screen.queryByLabelText(/Số trả của/)).not.toBeInTheDocument()
    expect(screen.getByLabelText('Người nhận')).toHaveValue('FAMILY_MEMBER')
    await waitFor(() => expect(screen.getByRole('button', { name: 'Lưu trả đồ' })).toBeEnabled())
    expect(screen.queryByLabelText('Người thân nhận')).not.toBeInTheDocument()
    expect(screen.queryByLabelText('Họ tên người nhận')).not.toBeInTheDocument()
    expect(screen.queryByLabelText('Số giấy tờ')).not.toBeInTheDocument()
    fireEvent.change(screen.getByLabelText('Phiếu trả có chữ ký người nhận'), { target: { files: [pdf()] } })
    fireEvent.click(screen.getByRole('button', { name: 'Lưu trả đồ' }))

    await waitFor(() => expect(onDone).toHaveBeenCalled())
    const [, init] = api.calls('POST', '/belongings/returns')[0]
    expect(init.headers['Idempotency-Key']).toBeTruthy()
    expect(JSON.parse(init.body)).toEqual({
      items: [
        { belongingId: 90, version: 2, condition: { levelId: 11 } },
        { belongingId: 92, version: 1, condition: { levelId: 11 } },
      ],
      recipient: { type: 'FAMILY_MEMBER', familyMemberId: 33, fullName: 'Trần Văn Bình' },
      signatureFileId: 700,
    })
  })

  // Chủ dự án yêu cầu 2026-12-23: không còn ô chọn người thân nhận; nhiều người có quyền nhận thì lấy người đại diện
  it('FR_016_nhieuNguoiThan_tuLayNguoiDaiDien_khongHienOChon', async () => {
    const api = mockRoutes()
    api.on(
      'GET',
      '/residents/7/belongings/family-contacts',
      json(200, [
        { familyMemberId: 35, fullName: 'Ngô Văn Khác', primaryContact: true },
        { familyMemberId: 34, fullName: 'Lê Thị Đón', pickupAllowed: true },
        { familyMemberId: 33, fullName: 'Trần Văn Bình', representative: true },
      ]),
    )
    api.on('POST', '/files', json(201, { fileId: 700 }))
    api.on('POST', '/belongings/returns', json(201, { handovers: [], belongings: [] }))
    const onDone = renderForm()
    pick('Điện thoại Nokia')
    await waitFor(() => expect(screen.getByRole('button', { name: 'Lưu trả đồ' })).toBeEnabled())
    expect(screen.queryByLabelText('Người thân nhận')).not.toBeInTheDocument()
    fireEvent.change(screen.getByLabelText('Phiếu trả có chữ ký người nhận'), { target: { files: [pdf()] } })
    fireEvent.click(screen.getByRole('button', { name: 'Lưu trả đồ' }))
    await waitFor(() => expect(onDone).toHaveBeenCalledWith('Đã trả đồ.'))
    expect(JSON.parse(api.calls('POST', '/belongings/returns')[0][1].body).recipient).toEqual({
      type: 'FAMILY_MEMBER',
      familyMemberId: 33,
      fullName: 'Trần Văn Bình',
    })
  })

  it('FR_016_khongCoNguoiThanCoQuyenNhan_hienONhapMa', async () => {
    const api = mockRoutes()
    api.on(
      'GET',
      '/residents/7/belongings/family-contacts',
      json(200, [{ familyMemberId: 35, fullName: 'Ngô Văn Khác' }]),
    )
    renderForm()
    expect(await screen.findByLabelText('Mã người thân')).toHaveValue('')
  })

  // Test luồng BF-14 2026-11-23 (FR-020): người trả so được tình trạng lúc trả với lúc tiếp nhận
  it('FR_020_chonDo_hienTinhTrangLucTiepNhan', async () => {
    const api = mockRoutes()
    api.on(
      'GET',
      '/belongings/90',
      json(200, {
        belonging: ITEMS[0],
        handovers: [
          { id: 1, kind: 'INTAKE', conditionLevelId: 11, conditionDescription: 'Màn hình trầy nhẹ', photoFileIds: [] },
          { id: 2, kind: 'TRANSFER_CUSTODY', conditionLevelId: null, photoFileIds: [] },
        ],
      }),
    )
    renderForm()
    pick('Điện thoại Nokia')
    expect(await screen.findByText('Lúc tiếp nhận: Nguyên vẹn, Màn hình trầy nhẹ')).toBeInTheDocument()
  })

  it('FR_008_traDoCoGiaTri_batBuocAnhTinhTrang_vaGuiPhotoFileIds', async () => {
    const api = mockRoutes()
    api.on('POST', '/files', json(201, { fileId: 710 }))
    api.on('POST', '/belongings/returns', json(201, { handovers: [], belongings: [] }))
    const onDone = vi.fn()
    render(<ReturnForm belongings={ITEMS} levels={LEVELS} isValuable={(b) => b.id === 92} onDone={onDone} />)
    pick('Tiền mặt')
    fireEvent.change(screen.getByLabelText('Người nhận'), { target: { value: 'RESIDENT' } })
    fireEvent.change(screen.getByLabelText('Lý do không ký'), { target: { value: 'Run tay' } })
    fireEvent.click(screen.getByRole('button', { name: 'Lưu trả đồ' }))
    expect(await screen.findByText('Chọn ảnh tình trạng của đồ có giá trị.')).toBeInTheDocument()
    expect(api.calls('POST', '/belongings/returns')).toHaveLength(0)

    const png = new File(['x'], 'tinh-trang.png', { type: 'image/png' })
    fireEvent.change(screen.getByLabelText('Ảnh tình trạng của Tiền mặt'), { target: { files: [png] } })
    fireEvent.click(screen.getByRole('button', { name: 'Lưu trả đồ' }))
    await waitFor(() => expect(onDone).toHaveBeenCalled())
    const body = JSON.parse(api.calls('POST', '/belongings/returns')[0][1].body)
    expect(body.items).toEqual([{ belongingId: 92, version: 1, condition: { levelId: 11 }, photoFileIds: [710] }])
  })

  it('FR_019_nguoiCaoTuoiKhongKy_batBuocLyDo_khongGuiChuKy', async () => {
    const api = mockRoutes()
    api.on('POST', '/belongings/returns', json(201, { handovers: [], belongings: [] }))
    const onDone = renderForm()
    pick('Điện thoại Nokia')
    fireEvent.change(screen.getByLabelText('Người nhận'), { target: { value: 'RESIDENT' } })
    fireEvent.click(screen.getByRole('button', { name: 'Lưu trả đồ' }))
    expect(await screen.findByText('Chọn bản ký hoặc ghi lý do người cao tuổi không ký.')).toBeInTheDocument()

    fireEvent.change(screen.getByLabelText('Lý do không ký'), { target: { value: 'Run tay, không cầm bút được' } })
    fireEvent.click(screen.getByRole('button', { name: 'Lưu trả đồ' }))
    await waitFor(() => expect(onDone).toHaveBeenCalled())
    const body = JSON.parse(api.calls('POST', '/belongings/returns')[0][1].body)
    expect(body.recipient).toEqual({ type: 'RESIDENT' })
    expect(body.noSignatureReason).toBe('Run tay, không cầm bút được')
    expect(body.signatureFileId).toBeUndefined()
  })

  it('FR_016_biChan_hienLyDo_vaGhiLanChan', async () => {
    const api = mockRoutes()
    api.on(
      'GET',
      '/residents/7/belongings/family-contacts',
      json(200, [{ familyMemberId: 33, fullName: 'Trần Văn Bình', representative: true, pickupAllowed: false }]),
    )
    api.on('POST', '/files', json(201, { fileId: 701 }))
    api.on(
      'POST',
      '/belongings/returns',
      problem(409, 'RETURN_BLOCKED', { detail: 'Người nhận không có quyền nhận đồ.' }),
    )
    const onDone = renderForm()
    pick('Điện thoại Nokia')
    expect(screen.getByLabelText('Người nhận')).toHaveValue('FAMILY_MEMBER')
    await waitFor(() => expect(screen.getByRole('button', { name: 'Lưu trả đồ' })).toBeEnabled())
    expect(screen.queryByLabelText('Người thân nhận')).not.toBeInTheDocument()
    fireEvent.change(screen.getByLabelText('Phiếu trả có chữ ký người nhận'), { target: { files: [pdf()] } })
    fireEvent.click(screen.getByRole('button', { name: 'Lưu trả đồ' }))

    expect(await screen.findByText('Người nhận không có quyền nhận đồ.')).toBeInTheDocument()
    expect(screen.getByText('Lần chặn trả đã được ghi vào lịch sử của đồ.')).toBeInTheDocument()
    expect(onDone).toHaveBeenCalledWith(null)
  })
})

// Chọn hoặc lập xác nhận người nhận khác ngay trong màn Trả đồ (FR-016a, FR-017, FR-018, FR-019, Q-253; BF-14)
describe('ReturnForm: xác nhận người nhận khác ngay trong màn trả', () => {
  afterEach(() => vi.unstubAllGlobals())

  const SWEATERS = [
    { id: 18, description: 'Áo len', quantity: 3, status: 'HELD', version: 1 },
    { id: 19, description: 'Áo len', quantity: 2, status: 'HELD', version: 1 },
    { id: 92, description: 'Tiền mặt', cashAmount: 2000000, status: 'HELD', version: 1 },
  ]
  const FUTURE = '2099-01-01T00:00:00Z'
  const conf = (o = {}) => ({
    id: 8,
    residentId: 7,
    recipientName: 'Lê Văn Nam',
    recipientIdDocument: 'CCCD 079000000102',
    recipientIsResident: false,
    belongingIds: [18],
    status: 'EFFECTIVE',
    method: 'SIGNED_FORM',
    expiresAt: FUTURE,
    ...o,
  })

  // list: mảng hoặc hàm trả mảng (đổi sau khi lập); POST /files trả mã tăng dần để phân biệt hai tệp
  function setupForm({ list = [], role = 'OFFICE_STAFF', onCreated = vi.fn(), allowOther = true } = {}) {
    const api = mockRoutes()
    api.on('GET', '/recipient-confirmations', () => json(200, typeof list === 'function' ? list() : list))
    let fileId = 700
    api.on('POST', '/files', () => json(201, { fileId: fileId++ }))
    api.on('POST', '/belongings/returns', json(201, { handovers: [], belongings: [] }))
    const onDone = vi.fn()
    render(
      <ReturnForm
        residentId={7}
        residentName="Nguyễn Thị Lan"
        role={role}
        belongings={SWEATERS}
        levels={LEVELS}
        isValuable={(b) => b.id === 92}
        requiresConsent={(b) => b.id === 92}
        onConfirmationCreated={onCreated}
        onDone={onDone}
        allowOtherRecipient={allowOther}
      />,
    )
    return { api, onDone, onCreated }
  }

  function pickId(id, description) {
    fireEvent.click(screen.getByRole('checkbox', { name: `Trả ${description}, mã ${id}` }))
    fireEvent.change(screen.getAllByLabelText(`Tình trạng lúc trả của ${description}`).at(-1), {
      target: { value: '11' },
    })
  }

  // Demo 2026-11-25: không còn ô họ tên, giấy tờ; người nhận khác lấy theo xác nhận được chọn
  function otherPerson() {
    fireEvent.change(screen.getByLabelText('Người nhận'), { target: { value: 'OTHER_PERSON' } })
  }

  const signRecipient = () =>
    fireEvent.change(screen.getByLabelText('Phiếu trả có chữ ký người nhận'), { target: { files: [pdf()] } })
  const returnBodies = (api) => api.calls('POST', '/belongings/returns').map(([, init]) => JSON.parse(init.body))

  it('FR_017_nguoiKhac_chonXacNhanTuDanhSach_layHoTenGiayToTuXacNhan', async () => {
    const { api, onDone } = setupForm({ list: [conf(), conf({ id: 9, belongingIds: [19] })] })
    pickId(18, 'Áo len')
    otherPerson()
    fireEvent.click(await screen.findByRole('button', { name: 'Chọn xác nhận mã 8' }))
    expect(screen.queryByRole('button', { name: 'Chọn xác nhận mã 9' })).not.toBeInTheDocument()
    expect(screen.queryByLabelText('Mã xác nhận người nhận khác')).not.toBeInTheDocument()
    expect(api.calls('GET', '/recipient-confirmations')[0][0]).toContain('status=EFFECTIVE%2CPENDING_CONFIRMATION')
    signRecipient()
    fireEvent.click(screen.getByRole('button', { name: 'Lưu trả đồ' }))

    await waitFor(() => expect(onDone).toHaveBeenCalledWith('Đã trả đồ.'))
    expect(returnBodies(api)[0]).toMatchObject({
      items: [{ belongingId: 18, version: 1, condition: { levelId: 11 } }],
      recipient: { type: 'OTHER_PERSON', fullName: 'Lê Văn Nam', presentedIdDocument: { number: 'CCCD 079000000102' } },
      recipientConfirmationId: 8,
    })
  })

  it('FR_017_haiDoCungTen_chiXacNhanGomDungMaDoMoiHien', async () => {
    const { api } = setupForm({ list: [conf()] })
    pickId(19, 'Áo len')
    otherPerson()
    await waitFor(() => expect(api.calls('GET', '/recipient-confirmations')).toHaveLength(1))
    expect(await screen.findByText(/Chưa có xác nhận phù hợp/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Chọn xác nhận mã 8' })).not.toBeInTheDocument()
  })

  it('FR_017_traNhieuDo_xacNhanChiGomMotDo_khongKhop', async () => {
    setupForm({ list: [conf()] })
    pickId(18, 'Áo len')
    pickId(19, 'Áo len')
    otherPerson()
    expect(await screen.findByText(/Chưa có xác nhận phù hợp/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Chọn xác nhận mã 8' })).not.toBeInTheDocument()
  })

  it('FR_017_xacNhanGomNhieuDoHonSoDoDangTra_hienCanhBao', async () => {
    setupForm({ list: [conf({ belongingIds: [18, 19] })] })
    pickId(18, 'Áo len')
    otherPerson()
    fireEvent.click(await screen.findByRole('button', { name: 'Chọn xác nhận mã 8' }))
    // Demo 2026-11-26: đồ còn lại nêu bằng tên, số lượng (không hiện mã đồ gửi)
    expect(screen.getByText(/xác nhận chuyển Đã dùng/)).toHaveTextContent('Áo len, 2')
    expect(screen.getByText(/xác nhận chuyển Đã dùng/)).not.toHaveTextContent('mã 19')
  })

  it('FR_017_nguoiKhacChuaChonXacNhan_baoLoiTaiCho_khongGui', async () => {
    const { api } = setupForm({ list: [conf()] })
    pickId(18, 'Áo len')
    otherPerson()
    await screen.findByRole('button', { name: 'Chọn xác nhận mã 8' })
    signRecipient()
    fireEvent.click(screen.getByRole('button', { name: 'Lưu trả đồ' }))
    expect(await screen.findByText('Chọn xác nhận người nhận khác.')).toBeInTheDocument()
    expect(api.calls('POST', '/belongings/returns')).toHaveLength(0)
  })

  it('FR_017_xacNhanQuaHan_khongHienDuTrangThaiHieuLuc', async () => {
    setupForm({ list: [conf({ expiresAt: '2020-01-01T00:00:00Z' })] })
    pickId(18, 'Áo len')
    otherPerson()
    expect(await screen.findByText(/Chưa có xác nhận phù hợp/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Chọn xác nhận mã 8' })).not.toBeInTheDocument()
  })

  it('FR_017_FR_019_lapNgayCoBanKy_dungLaiNguoiNhanVaDo_tuChonMaMoi_haiTepRieng', async () => {
    let created = false
    const { api, onCreated } = setupForm({ list: () => (created ? [conf({ id: 10 })] : []) })
    api.on('POST', '/recipient-confirmations', () => {
      created = true
      return json(201, { id: 10 })
    })
    pickId(18, 'Áo len')
    otherPerson()
    fireEvent.click(await screen.findByRole('button', { name: 'Lập xác nhận ngay' }))
    fireEvent.change(screen.getByLabelText('Họ tên người nhận khác'), { target: { value: 'Lê Văn Nam' } })
    fireEvent.change(screen.getByLabelText('Giấy tờ của người nhận'), { target: { value: 'CCCD 079000000102' } })
    fireEvent.change(screen.getByLabelText('Bản ký của người đại diện (không bắt buộc)'), {
      target: { files: [pdf()] },
    })
    fireEvent.change(screen.getByLabelText('Mã người đại diện đã ký'), { target: { value: '1' } })
    fireEvent.click(screen.getByRole('button', { name: 'Lập xác nhận' }))

    expect(await screen.findByRole('button', { name: 'Chọn xác nhận mã 10' })).toHaveAttribute('aria-pressed', 'true')
    expect(JSON.parse(api.calls('POST', '/recipient-confirmations')[0][1].body)).toEqual({
      residentId: 7,
      recipientName: 'Lê Văn Nam',
      recipientIdDocument: 'CCCD 079000000102',
      recipientIsResident: false,
      belongingIds: [18],
      signedForm: { representativeId: 1, fileId: 700 },
    })
    expect(onCreated).toHaveBeenCalled()
    expect(api.calls('POST', '/belongings/returns')).toHaveLength(0)

    signRecipient()
    fireEvent.click(screen.getByRole('button', { name: 'Lưu trả đồ' }))
    await waitFor(() => expect(api.calls('POST', '/belongings/returns')).toHaveLength(1))
    expect(returnBodies(api)[0]).toMatchObject({ recipientConfirmationId: 10, signatureFileId: 701 })
  })

  it('FR_017_lapNgayKhongBanKy_choXacNhan_khongChonDuocDeTra', async () => {
    let created = false
    const pending = conf({ id: 11, status: 'PENDING_CONFIRMATION', method: 'PORTAL', expiresAt: null })
    const { api } = setupForm({ list: () => (created ? [pending] : []) })
    api.on('POST', '/recipient-confirmations', () => {
      created = true
      return json(201, { id: 11 })
    })
    pickId(18, 'Áo len')
    otherPerson()
    fireEvent.click(await screen.findByRole('button', { name: 'Lập xác nhận ngay' }))
    fireEvent.change(screen.getByLabelText('Họ tên người nhận khác'), { target: { value: 'Lê Văn Nam' } })
    fireEvent.change(screen.getByLabelText('Giấy tờ của người nhận'), { target: { value: 'CCCD 079000000102' } })
    fireEvent.click(screen.getByRole('button', { name: 'Lập xác nhận' }))

    expect(await screen.findByText(/Đang chờ xác nhận, chưa thể trả đồ/)).toHaveTextContent('mã 11')
    expect(screen.queryByRole('button', { name: 'Chọn xác nhận mã 11' })).not.toBeInTheDocument()
  })

  it('FR_017_lapXongTraLoi_thuLaiDungMaCu_khongLapLan2', async () => {
    let created = false
    const { api } = setupForm({ list: () => (created ? [conf({ id: 10 })] : []) })
    api.on('POST', '/recipient-confirmations', () => {
      created = true
      return json(201, { id: 10 })
    })
    let attempt = 0
    api.on('POST', '/belongings/returns', () =>
      attempt++ === 0
        ? problem(422, 'INVALID_VALUE', { detail: 'Thiếu thông tin người nhận.' })
        : json(201, { handovers: [], belongings: [] }),
    )
    pickId(18, 'Áo len')
    otherPerson()
    fireEvent.click(await screen.findByRole('button', { name: 'Lập xác nhận ngay' }))
    fireEvent.change(screen.getByLabelText('Họ tên người nhận khác'), { target: { value: 'Lê Văn Nam' } })
    fireEvent.change(screen.getByLabelText('Giấy tờ của người nhận'), { target: { value: 'CCCD 079000000102' } })
    fireEvent.change(screen.getByLabelText('Bản ký của người đại diện (không bắt buộc)'), {
      target: { files: [pdf()] },
    })
    fireEvent.change(screen.getByLabelText('Mã người đại diện đã ký'), { target: { value: '1' } })
    fireEvent.click(screen.getByRole('button', { name: 'Lập xác nhận' }))
    await screen.findByRole('button', { name: 'Chọn xác nhận mã 10' })
    signRecipient()
    fireEvent.click(screen.getByRole('button', { name: 'Lưu trả đồ' }))
    expect(await screen.findByText('Thiếu thông tin người nhận.')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Lưu trả đồ' }))

    await waitFor(() => expect(api.calls('POST', '/belongings/returns')).toHaveLength(2))
    expect(api.calls('POST', '/recipient-confirmations')).toHaveLength(1)
    expect(returnBodies(api).map((b) => b.recipientConfirmationId)).toEqual([10, 10])
  })

  it('Q_253_nguoiCaoTuoiNhanTienMat_chonXacNhanCuaNguoiCaoTuoi_guiMa', async () => {
    const lan = conf({
      id: 12,
      recipientIsResident: true,
      recipientName: 'Nguyễn Thị Lan',
      recipientIdDocument: 'CCCD 001',
      belongingIds: [92],
    })
    const { api, onDone } = setupForm({ list: [conf(), lan] })
    pickId(92, 'Tiền mặt')
    fireEvent.change(screen.getByLabelText('Ảnh tình trạng của Tiền mặt'), {
      target: { files: [new File(['x'], 'tien.png', { type: 'image/png' })] },
    })
    fireEvent.change(screen.getByLabelText('Người nhận'), { target: { value: 'RESIDENT' } })
    fireEvent.click(await screen.findByRole('button', { name: 'Chọn xác nhận mã 12' }))
    expect(screen.queryByRole('button', { name: 'Chọn xác nhận mã 8' })).not.toBeInTheDocument()
    fireEvent.change(screen.getByLabelText('Lý do không ký'), { target: { value: 'Run tay' } })
    fireEvent.click(screen.getByRole('button', { name: 'Lưu trả đồ' }))

    await waitFor(() => expect(onDone).toHaveBeenCalledWith('Đã trả đồ.'))
    expect(returnBodies(api)[0]).toMatchObject({ recipient: { type: 'RESIDENT' }, recipientConfirmationId: 12 })
  })

  it('Q_253_lapNgayChoChinhNguoiCaoTuoi_dienSanTen_nhapGiayTo', async () => {
    const { api } = setupForm({ list: [] })
    api.on('POST', '/recipient-confirmations', json(201, { id: 13 }))
    pickId(92, 'Tiền mặt')
    fireEvent.change(screen.getByLabelText('Người nhận'), { target: { value: 'RESIDENT' } })
    fireEvent.click(await screen.findByRole('button', { name: 'Lập xác nhận ngay' }))
    expect(screen.getByLabelText('Họ tên người nhận khác')).toHaveValue('Nguyễn Thị Lan')
    fireEvent.change(screen.getByLabelText('Giấy tờ của người nhận'), { target: { value: 'CCCD 001' } })
    fireEvent.click(screen.getByRole('button', { name: 'Lập xác nhận' }))

    await waitFor(() => expect(api.calls('POST', '/recipient-confirmations')).toHaveLength(1))
    expect(JSON.parse(api.calls('POST', '/recipient-confirmations')[0][1].body)).toEqual({
      residentId: 7,
      recipientName: 'Nguyễn Thị Lan',
      recipientIdDocument: 'CCCD 001',
      recipientIsResident: true,
      belongingIds: [92],
    })
  })

  it('Q_253_nguoiCaoTuoiNhanDoThuong_khongHienKhoiXacNhan', async () => {
    const { api } = setupForm({ list: [conf()] })
    pickId(18, 'Áo len')
    fireEvent.change(screen.getByLabelText('Người nhận'), { target: { value: 'RESIDENT' } })
    expect(screen.queryByRole('region', { name: 'Chọn xác nhận người nhận khác' })).not.toBeInTheDocument()
    expect(api.calls('GET', '/recipient-confirmations')).toHaveLength(0)
  })

  it('FR_016a_dieuDuong_khongCoNguoiKhac_khongLapXacNhan_nhacChiHanhChinhTra', async () => {
    const { api } = setupForm({ list: [conf()], role: 'NURSING_STAFF' })
    expect(within(screen.getByLabelText('Người nhận')).queryByRole('option', { name: /Người khác/ })).toBeNull()
    pickId(92, 'Tiền mặt')
    fireEvent.change(screen.getByLabelText('Người nhận'), { target: { value: 'RESIDENT' } })
    expect(screen.getByText(/chỉ Hành chính trả/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Lập xác nhận ngay' })).not.toBeInTheDocument()
    expect(api.calls('GET', '/recipient-confirmations')).toHaveLength(0)
  })
})

// Q-503 (test luồng BF-14 2026-12-04): chọn tất cả, trạng thái từng đồ, điền sẵn tình trạng hiện tại, in phiếu trả
describe('ReturnForm: dễ thao tác (Q-503)', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  })

  it('Q_503_chonTatCa_dienSanTinhTrangHienTai_hienTrangThai_inPhieuTra', async () => {
    const api = mockRoutes()
    api.on(
      'GET',
      '/residents/7/belongings/return-document',
      () => new Response('%PDF', { status: 200, headers: { 'Content-Type': 'application/pdf' } }),
    )
    const create = vi.fn(() => 'blob:phieu')
    vi.stubGlobal('URL', Object.assign(URL, { createObjectURL: create, revokeObjectURL: vi.fn() }))
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
    const items = [
      { ...ITEMS[0], conditionLevelId: 11 },
      { ...ITEMS[1], status: 'IN_USE' },
    ]
    render(<ReturnForm residentId={7} role="OFFICE_STAFF" belongings={items} levels={LEVELS} onDone={vi.fn()} />)
    expect(screen.getByRole('button', { name: 'In phiếu trả cho người nhận ký' })).toBeDisabled()
    expect(screen.getByText('Đang được người cao tuổi sử dụng')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Chọn tất cả' }))
    expect(screen.getByRole('checkbox', { name: 'Trả Điện thoại Nokia, mã 90' })).toBeChecked()
    expect(screen.getByRole('checkbox', { name: 'Trả Tiền mặt, mã 92' })).toBeChecked()
    expect(screen.getByLabelText('Tình trạng lúc trả của Điện thoại Nokia')).toHaveValue('11')
    expect(screen.getByLabelText('Tình trạng lúc trả của Tiền mặt')).toHaveValue('')

    fireEvent.click(screen.getByRole('button', { name: 'In phiếu trả cho người nhận ký' }))
    await waitFor(() => expect(create).toHaveBeenCalled())
    const [url] = api.calls('GET', '/residents/7/belongings/return-document')[0]
    expect(new URL(url, 'http://localhost').searchParams.getAll('belongingIds')).toEqual(['90', '92'])
  })
})
