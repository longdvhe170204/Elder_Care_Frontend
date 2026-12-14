import { afterEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { json, mockRoutes, problem } from '@/test/fetchRoutes'
import { HandoverForm } from './HandoverForm'

const LEVELS = [
  { id: 11, name: 'Nguyên vẹn', order: 1, unusable: false, status: 'ACTIVE' },
  { id: 12, name: 'Trầy xước', order: 2, unusable: false, status: 'ACTIVE' },
]
const LOCATIONS = [{ id: 21, name: 'Kho tầng 2', status: 'ACTIVE' }]
const CLOTHES = {
  id: 90,
  residentId: 7,
  description: 'Áo len',
  quantity: 5,
  unit: 'cái',
  status: 'HELD',
  holder: 'STAFF',
  version: 3,
}

function renderForm(type, belonging = CLOTHES, onDone = vi.fn(), extra = {}) {
  render(
    <HandoverForm belonging={belonging} type={type} levels={LEVELS} locations={LOCATIONS} onDone={onDone} {...extra} />,
  )
  return onDone
}

const sent = (api) => {
  const [, init] = api.calls('POST', '/belongings/handovers')[0]
  return { body: JSON.parse(init.body), headers: init.headers }
}
const save = () => fireEvent.click(screen.getByRole('button', { name: 'Lưu bàn giao' }))

describe('HandoverForm (013 T015, US2)', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('FR_012_giaoMotPhan_guiSoLuongVaPhienBan', async () => {
    const api = mockRoutes()
    api.on('POST', '/belongings/handovers', json(200, { handovers: [], belongings: [] }))
    const onDone = renderForm('GIVE_FOR_USE')
    // Giao sử dụng: không có người nhận giữ, vị trí, số đếm lại
    expect(screen.queryByLabelText('Người nhận giữ')).not.toBeInTheDocument()
    expect(screen.queryByLabelText('Vị trí lưu giữ')).not.toBeInTheDocument()
    expect(screen.queryByLabelText('Đếm lại được (nếu thiếu)')).not.toBeInTheDocument()
    expect(screen.getByLabelText('Số lượng giao')).toHaveAttribute('placeholder', 'Toàn bộ (5 cái)')
    fireEvent.change(screen.getByLabelText('Số lượng giao'), { target: { value: '2' } })
    save()

    await waitFor(() => expect(onDone).toHaveBeenCalledWith('Đã giao đồ cho người cao tuổi dùng.'))
    const { body, headers } = sent(api)
    expect(body.type).toBe('GIVE_FOR_USE')
    expect(body.items).toEqual([{ belongingId: 90, version: 3, quantity: 2 }])
    expect(body.at).toMatch(/\+07:00$/)
    expect(headers['Idempotency-Key']).toBeTruthy()
  })

  it('FR_021_baoThatLac_lyDoBatBuoc_suCoMoiMacDinhTrungBinh_khongCoNguoiNhanViTri', async () => {
    const api = mockRoutes()
    api.on('POST', '/belongings/handovers', json(200, { handovers: [], belongings: [] }))
    const onDone = renderForm('REPORT_LOST')
    expect(screen.queryByLabelText('Người nhận giữ')).not.toBeInTheDocument()
    expect(screen.queryByLabelText('Vị trí lưu giữ')).not.toBeInTheDocument()
    save()
    expect(await screen.findByText('Nhập lý do.')).toBeInTheDocument()
    expect(api.calls('POST', '/belongings/handovers')).toHaveLength(0)

    fireEvent.change(screen.getByLabelText('Lý do'), { target: { value: 'Không thấy trong tủ' } })
    fireEvent.change(screen.getByLabelText('Sự cố'), { target: { value: 'NEW' } })
    expect(screen.getByLabelText('Mức sự cố')).toHaveValue('MEDIUM')
    fireEvent.change(screen.getByLabelText('Số lượng thất lạc'), { target: { value: '1' } })
    save()

    await waitFor(() => expect(onDone).toHaveBeenCalledWith('Đã báo thất lạc.'))
    const { body } = sent(api)
    expect(body).toMatchObject({ type: 'REPORT_LOST', reason: 'Không thấy trong tủ' })
    expect(body.items[0]).toMatchObject({ quantity: 1, incident: { method: 'NEW', level: 'MEDIUM' } })
  })

  it('FR_015_chenhLechTinhTrang_chonXuLy_nguoiGiuVangMat_chonNguoiNhanTheoTen', async () => {
    const api = mockRoutes()
    api.on(
      'GET',
      '/belongings/custodians',
      json(200, [
        { staffId: 15, fullName: 'Lê Văn Giữ', position: 'Điều dưỡng' },
        { staffId: 16, fullName: 'Bùi Thị Hạnh', position: 'Hành chính' },
      ]),
    )
    // Test demo 2026-12-05: người đang ghi là dòng "Tôi", không lặp lại theo tên
    api.on('GET', '/me', json(200, { staffId: 16, fullName: 'Bùi Thị Hạnh' }))
    api.on('POST', '/belongings/handovers', json(200, { handovers: [], belongings: [] }))
    const onDone = renderForm('TRANSFER_CUSTODY')
    fireEvent.change(screen.getByLabelText('Lý do'), { target: { value: 'Chuyển kho' } })
    fireEvent.change(screen.getByLabelText('Vị trí lưu giữ'), { target: { value: '21' } })
    await screen.findByRole('option', { name: 'Lê Văn Giữ (Điều dưỡng)' })
    await waitFor(() =>
      expect(screen.queryByRole('option', { name: 'Bùi Thị Hạnh (Hành chính)' })).not.toBeInTheDocument(),
    )
    fireEvent.change(screen.getByLabelText('Người nhận giữ'), { target: { value: '15' } })
    fireEvent.change(screen.getByLabelText('Tình trạng lúc bàn giao'), { target: { value: '12' } })
    fireEvent.change(screen.getByLabelText('Xử lý chênh lệch tình trạng'), { target: { value: 'ACKNOWLEDGE' } })
    fireEvent.click(screen.getByRole('checkbox', { name: 'Người đang giữ vắng mặt' }))
    save()

    await waitFor(() => expect(onDone).toHaveBeenCalledWith('Đã chuyển người giữ.'))
    const { body } = sent(api)
    expect(body).toMatchObject({
      type: 'TRANSFER_CUSTODY',
      recipientStaffId: 15,
      storageLocationId: 21,
      conditionHandling: 'ACKNOWLEDGE',
      holderAbsent: true,
    })
    expect(body.items[0].condition).toEqual({ levelId: 12 })
  })

  // Q-503: thu lại từ người cao tuổi thì không hỏi "người đang giữ vắng mặt"
  it('Q_503_thuLaiTuNguoiCaoTuoi_khongCoOVangMat', () => {
    mockRoutes()
    renderForm('TAKE_BACK', { ...CLOTHES, status: 'IN_USE', holder: 'RESIDENT' })
    expect(screen.queryByRole('checkbox', { name: 'Người đang giữ vắng mặt' })).not.toBeInTheDocument()
    expect(screen.getByLabelText('Đếm lại được (nếu thiếu)')).toBeInTheDocument()
  })

  // BF-14 test web 2026-11-22: trước đây chỉ biết phải chọn xử lý sau khi backend chặn
  it('FR_015_hienChenhLechSoVoiLanTruoc_batChonXuLyTruocKhiGui', async () => {
    const api = mockRoutes()
    api.on('POST', '/belongings/handovers', json(200, { handovers: [], belongings: [] }))
    const onDone = renderForm('GIVE_FOR_USE', CLOTHES, vi.fn(), { lastLevelId: 11 })
    fireEvent.change(screen.getByLabelText('Tình trạng lúc bàn giao'), { target: { value: '11' } })
    expect(screen.queryByLabelText('Xử lý chênh lệch tình trạng')).not.toBeInTheDocument()

    fireEvent.change(screen.getByLabelText('Tình trạng lúc bàn giao'), { target: { value: '12' } })
    expect(screen.getByText(/Nguyên vẹn → Trầy xước/)).toBeInTheDocument()
    save()
    expect(await screen.findByText('Chọn cách xử lý chênh lệch tình trạng.')).toBeInTheDocument()
    expect(api.calls('POST', '/belongings/handovers')).toHaveLength(0)

    fireEvent.change(screen.getByLabelText('Xử lý chênh lệch tình trạng'), { target: { value: 'ACKNOWLEDGE' } })
    save()
    await waitFor(() => expect(onDone).toHaveBeenCalled())
    expect(sent(api).body.conditionHandling).toBe('ACKNOWLEDGE')
  })

  // BF-14 test web 2026-11-22: loại sự cố đồ gửi mặc định Trung bình, chọn Nhẹ phải ghi lý do (007 FR-042)
  it('FR_023_suCoMoiMucNhe_batBuocLyDoChonMucThap', async () => {
    const api = mockRoutes()
    api.on('POST', '/belongings/handovers', json(200, { handovers: [], belongings: [] }))
    const onDone = renderForm('REPORT_LOST')
    fireEvent.change(screen.getByLabelText('Lý do'), { target: { value: 'Không thấy trong tủ' } })
    fireEvent.change(screen.getByLabelText('Sự cố'), { target: { value: 'NEW' } })
    fireEvent.change(screen.getByLabelText('Mức sự cố'), { target: { value: 'LOW' } })
    save()
    expect(await screen.findByText('Nhập lý do chọn mức thấp hơn mặc định.')).toBeInTheDocument()
    expect(api.calls('POST', '/belongings/handovers')).toHaveLength(0)

    fireEvent.change(screen.getByLabelText('Lý do chọn mức thấp hơn mặc định'), {
      target: { value: 'Đồ giá trị thấp' },
    })
    save()
    await waitFor(() => expect(onDone).toHaveBeenCalled())
    expect(sent(api).body.items[0].incident).toEqual({
      method: 'NEW',
      level: 'LOW',
      lowerLevelReason: 'Đồ giá trị thấp',
    })
  })

  // Q-503: liên kết sự cố chọn trong sự cố đang mở của người cao tuổi
  it('Q_503_lienKetSuCo_chonTrongSuCoDangMo', async () => {
    const api = mockRoutes()
    api.on(
      'GET',
      '/incidents',
      json(200, [{ id: 44, content: { description: 'Mất áo len', discoveredAt: '2026-12-04T08:00:00+07:00' } }]),
    )
    api.on('POST', '/belongings/handovers', json(200, { handovers: [], belongings: [] }))
    const onDone = renderForm('REPORT_LOST')
    fireEvent.change(screen.getByLabelText('Lý do'), { target: { value: 'Không thấy' } })
    fireEvent.change(screen.getByLabelText('Sự cố'), { target: { value: 'LINK' } })
    const picker = await screen.findByLabelText('Sự cố liên kết')
    await within(picker).findByRole('option', { name: /Mất áo len/ })
    fireEvent.change(picker, { target: { value: '44' } })
    save()
    await waitFor(() => expect(onDone).toHaveBeenCalled())
    expect(sent(api).body.items[0].incident).toEqual({ method: 'LINK', incidentId: 44 })
    const [url] = api.calls('GET', '/incidents')[0]
    expect(url).toContain('residentId=7')
  })

  it('FR_008_ghiHuHong_dienSanViTriHienTai_batBuocAnh_noiDungGuiDuViTri', async () => {
    const api = mockRoutes()
    api.on('POST', '/files', json(201, { fileId: 720 }))
    api.on('POST', '/belongings/handovers', json(200, { handovers: [], belongings: [] }))
    const onDone = renderForm('RECORD_DAMAGE', { ...CLOTHES, storageLocationId: 21 })
    fireEvent.change(screen.getByLabelText('Lý do'), { target: { value: 'Bị mốc' } })
    expect(screen.getByLabelText('Vị trí lưu giữ')).toHaveValue('21')
    save()
    expect(await screen.findByText('Chọn ít nhất một ảnh.')).toBeInTheDocument()
    expect(api.calls('POST', '/belongings/handovers')).toHaveLength(0)

    const png = new File(['x'], 'hu-hong.png', { type: 'image/png' })
    fireEvent.change(screen.getByLabelText('Ảnh lúc bàn giao'), { target: { files: [png] } })
    // Q-503: chọn tệp xong thì lỗi ảnh không còn
    expect(screen.queryByText('Chọn ít nhất một ảnh.')).not.toBeInTheDocument()
    save()
    await waitFor(() => expect(onDone).toHaveBeenCalledWith('Đã ghi hư hỏng.'))
    const { body } = sent(api)
    expect(body).toMatchObject({ type: 'RECORD_DAMAGE', storageLocationId: 21 })
    expect(body.items[0].photoFileIds).toEqual([720])
    expect(body.items[0].incident).toBeUndefined()
  })

  it('FR_008_ghiHuHong_doChuaCoViTri_phaiChonViTri', async () => {
    mockRoutes()
    renderForm('RECORD_DAMAGE', { ...CLOTHES, storageLocationId: undefined })
    fireEvent.change(screen.getByLabelText('Lý do'), { target: { value: 'Bị mốc' } })
    save()
    expect(await screen.findByText('Chọn vị trí lưu giữ.')).toBeInTheDocument()
  })

  it('FR_011b_409_hienLyDo', async () => {
    const api = mockRoutes()
    api.on('POST', '/belongings/handovers', problem(409, 'STATE_CHANGED', { detail: 'Đồ đã thay đổi, tải lại.' }))
    renderForm('GIVE_FOR_USE')
    save()
    expect(await screen.findByText('Đồ đã thay đổi, tải lại.')).toBeInTheDocument()
  })

  // Q-503: đồ cần đồng ý mà chưa có thì báo trước, mời ghi đồng ý, không cho lưu
  it('FR_015a_giaoDoCanDongY_chuaCoDongY_baoTruoc_moiGhiDongY', () => {
    mockRoutes()
    const onRecordConsent = vi.fn()
    renderForm('GIVE_FOR_USE', CLOTHES, vi.fn(), { needsConsent: true, onRecordConsent })
    expect(screen.getByText('Cần giấy đồng ý cho tự giữ trước khi giao')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Lưu bàn giao' })).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Ghi đồng ý' }))
    expect(onRecordConsent).toHaveBeenCalled()
  })
})

// Demo 2026-11-25: bàn giao tiền mặt, ô số tiền dạng xxx.xxx.xxx đ
it('banGiaoTienMat_oSoTienDinhDang', () => {
  renderForm('TRANSFER_CUSTODY', {
    id: 92,
    description: 'Tiền mặt',
    cashAmount: 2000000,
    status: 'HELD',
    holder: 'STAFF',
    version: 1,
  })
  fireEvent.change(screen.getByLabelText('Số tiền chuyển'), { target: { value: '500000' } })
  expect(screen.getByLabelText('Số tiền chuyển')).toHaveValue('500.000')
})

// Chạy UAT 2026-12-14: chọn dòng "Tôi" phải gửi mã nhân viên của người ghi; bỏ trống thì máy chủ giữ người đang giữ
describe('người ghi tự nhận giữ', () => {
  it('chuyenNguoiGiu_chonToi_guiMaCuaNguoiGhi', async () => {
    const api = mockRoutes()
    api.on('GET', '/belongings/custodians', json(200, [{ staffId: 15, fullName: 'Lê Văn Giữ', position: 'Điều dưỡng' }]))
    api.on('GET', '/me', json(200, { staffId: 16, fullName: 'Bùi Thị Hạnh' }))
    api.on('POST', '/belongings/handovers', json(200, { handovers: [], belongings: [] }))
    const onDone = renderForm('TRANSFER_CUSTODY')
    await screen.findByRole('option', { name: 'Lê Văn Giữ (Điều dưỡng)' })
    await waitFor(() => expect(api.calls('GET', '/me')).toHaveLength(1))
    fireEvent.change(screen.getByLabelText('Lý do'), { target: { value: 'Nhận lại để trả gia đình' } })
    fireEvent.change(screen.getByLabelText('Vị trí lưu giữ'), { target: { value: '21' } })
    save()

    await waitFor(() => expect(onDone).toHaveBeenCalled())
    expect(sent(api).body.recipientStaffId).toBe(16)
  })
})
