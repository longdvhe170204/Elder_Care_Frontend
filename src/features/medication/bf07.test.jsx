import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { json, mockRoutes } from '@/test/fetchRoutes'
import { DoseSheet } from './DoseSheet'
import { FamilyMedicationPanel } from './FamilyMedicationPanel'
import { LateDoseSheet } from './LateDoseSheet'
import { PrnPanel } from './PrnPanel'
import { handoffDoseReceipt, receiveDoses, recordDoses, returnDose } from './doseRound'
import { newPrescriptionBody } from './prescriptionView'

// Sửa BF-07 (Q-427 → Q-437): Hoãn, Nhận liều, chỉ số đo trước khi dùng, đã dùng muộn bằng đính chính, thuốc gia đình gửi,
// hiệu quả PRN, mức quan trọng và chỉ số của đơn.

let api
beforeEach(() => {
  api = mockRoutes()
})
afterEach(() => vi.unstubAllGlobals())

const RESIDENT = { name: 'Trần Thị Mai', code: '9', initials: 'TM', room: '201', allergies: [], photo: null }
const DOSE = {
  id: '10-202611050800',
  time: '08:00',
  from: '07:30',
  to: '08:30',
  drug: 'Insulin',
  dose: '10 IU',
  route: 'Tiêm',
  source: 'Viện',
  status: 'Đến giờ',
  lots: [],
  critical: true,
  postponed: false,
  received: true,
  receivedByMe: true,
  receiverLabel: "Đã nhận: Bạn · 07:52",
  measurements: ['BLOOD_GLUCOSE'],
}
const group = (dose = DOSE) => ({ key: 'g', time: '08:00', resident: RESIDENT, doses: [dose] })

describe('DoseSheet BF-07', () => {
  it('BR_M07_26_hoan_batBuocLyDo_roiGuiKetQuaHoan', () => {
    const onSave = vi.fn()
    render(<DoseSheet group={group()} now="08:10" onOpenChange={() => { }} onSave={onSave} />)
    expect(screen.getByText('Quan trọng về thời gian')).toBeTruthy()

    fireEvent.click(screen.getByRole('button', { name: 'Hoãn có chủ đích' }))
    fireEvent.click(screen.getByRole('button', { name: 'Lưu xác nhận' }))
    expect(screen.getByText('Nhập lý do hoãn có chủ đích')).toBeTruthy()
    expect(onSave).not.toHaveBeenCalled()

    fireEvent.change(screen.getByLabelText('Lý do'), { target: { value: 'Đang ăn chưa xong' } })
    fireEvent.click(screen.getByRole('button', { name: 'Lưu xác nhận' }))
    expect(onSave).toHaveBeenCalledOnce()
    expect(onSave.mock.calls[0][0][0]).toMatchObject({ result: 'Hoãn có chủ đích', reason: 'Đang ăn chưa xong' })
  })

  // Q-514: chỉ số đo trước khi dùng không bắt buộc; có nhập thì gửi kèm
  it('Q514_chiSo_khongBatBuoc_coNhapThiGuiKem', () => {
    const onSave = vi.fn()
    const { unmount } = render(<DoseSheet group={group()} now="08:10" onOpenChange={() => { }} onSave={onSave} />)
    fireEvent.click(screen.getByRole('button', { name: 'Đã dùng' }))
    fireEvent.click(screen.getByRole('button', { name: 'Lưu xác nhận' }))
    expect(onSave).toHaveBeenCalledTimes(1)
    unmount()

    const withValue = vi.fn()
    render(<DoseSheet group={group()} now="08:10" onOpenChange={() => { }} onSave={withValue} />)
    fireEvent.click(screen.getByRole('button', { name: 'Đã dùng' }))
    fireEvent.change(screen.getByLabelText('Đường huyết'), { target: { value: '6,4' } })
    fireEvent.click(screen.getByRole('button', { name: 'Lưu xác nhận' }))
    expect(withValue.mock.calls[0][0][0].measure).toEqual({ BLOOD_GLUCOSE: '6,4' })
  })

  // Q-512: ngưỡng chỉ số của đơn hiện cạnh ô nhập để Điều dưỡng biết khi nào tạm giữ
  it('Q512_nguongChiSo_hienCanhONhap', () => {
    const dose = {
      ...DOSE,
      measurementConditions: [{ metric: 'BLOOD_GLUCOSE', minValue: 4, maxValue: null, holdInstruction: 'Tạm giữ, báo Bác sĩ' }],
    }
    render(<DoseSheet group={group(dose)} now="08:10" onOpenChange={() => { }} onSave={vi.fn()} />)
    fireEvent.click(screen.getByRole('button', { name: 'Đã dùng' }))
    expect(screen.getByText('Ngưỡng của đơn: Đường huyết từ 4 mmol/L. Ngoài ngưỡng: Tạm giữ, báo Bác sĩ')).toBeTruthy()
  })

  // Q-463: Nhận thuốc bắt buộc trước khi cho uống
  const NOT_RECEIVED = { ...DOSE, received: false, receivedByMe: false, receiverLabel: null, measurements: [] }

  it('Q_463_chuaNhan_chiChoHoanTamGiuKhongThucHien_vaCoNutNhanThuoc', () => {
    const onReceive = vi.fn()
    render(<DoseSheet group={group(NOT_RECEIVED)} now="08:10" onOpenChange={() => { }} onSave={() => { }} onReceive={onReceive} />)
    expect(screen.queryByRole('button', { name: 'Đã dùng' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Từ chối' })).toBeNull()
    expect(screen.getByRole('button', { name: 'Không thực hiện' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Hoãn có chủ đích' })).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Nhận thuốc' }))
    expect(onReceive).toHaveBeenCalledWith([NOT_RECEIVED])
  })

  it('Q_463_nhanTatCaThuocGioNay_nhanMoiLieuChuaNhan', () => {
    const onReceive = vi.fn()
    const second = { ...NOT_RECEIVED, id: '11-202611050800', drug: 'Metformin' }
    const g = { key: 'g', time: '08:00', resident: RESIDENT, doses: [NOT_RECEIVED, second, DOSE] }
    render(<DoseSheet group={g} now="08:10" onOpenChange={() => { }} onSave={() => { }} onReceive={onReceive} />)
    fireEvent.click(screen.getByRole('button', { name: 'Nhận tất cả thuốc giờ này' }))
    expect(onReceive).toHaveBeenCalledWith([NOT_RECEIVED, second])
  })

  it('Q_463_nhanThuoc_doiGioDungThanhGioNhan', () => {
    const props = { onOpenChange: () => { }, onSave: () => { }, onReceive: () => { } }
    const { rerender } = render(<DoseSheet group={group(NOT_RECEIVED)} now="08:10" {...props} />)
    rerender(<DoseSheet group={group(NOT_RECEIVED)} now="08:12" {...props} />)
    fireEvent.click(screen.getByRole('button', { name: 'Nhận thuốc' }))
    rerender(<DoseSheet group={group({ ...DOSE, measurements: [] })} now="08:12" {...props} />)
    fireEvent.click(screen.getByRole('button', { name: 'Đã dùng' }))
    expect(screen.getByLabelText('Thời điểm dùng').value).toBe('08:12')
  })

  it('Q_490_dongHoTrangCham_gioDungKhongTruocGioNhanMayChuGhi', () => {
    const onSave = vi.fn()
    const props = { onOpenChange: () => { }, onReceive: () => { }, onSave }
    const { rerender } = render(<DoseSheet group={group(NOT_RECEIVED)} now="08:10" {...props} />)
    fireEvent.click(screen.getByRole('button', { name: 'Nhận thuốc' }))
    // Máy chủ ghi giờ nhận 08:11 trong khi đồng hồ trang (cập nhật mỗi 30 giây) vẫn là 08:10
    rerender(<DoseSheet group={group({ ...DOSE, measurements: [], receivedTime: '08:11' })} now="08:10" {...props} />)
    fireEvent.click(screen.getByRole('button', { name: 'Đã dùng' }))
    expect(screen.getByLabelText('Thời điểm dùng').value).toBe('08:11')
    fireEvent.click(screen.getByRole('button', { name: /Lưu xác nhận/ }))
    expect(onSave).toHaveBeenCalled()
  })

  it('Q_463_nguoiKhacNhan_hienTenVaKhongChoGhi', () => {
    const other = { ...DOSE, receivedByMe: false, locked: true, receiverLabel: 'Đã nhận: Trần Thu Hà · 07:52' }
    render(<DoseSheet group={group(other)} now="08:10" onOpenChange={() => { }} onSave={() => { }} onReceive={() => { }} />)
    expect(screen.getByText('Đã nhận: Trần Thu Hà · 07:52')).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Đã dùng' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Nhận thuốc' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Trả lại' })).toBeNull()
  })

  it('Q_463_traLai_canLyDo_roiGoiOnReturn', () => {
    const onReturn = vi.fn()
    render(<DoseSheet group={group()} now="08:10" onOpenChange={() => { }} onSave={() => { }} onReturn={onReturn} />)
    expect(screen.getByText('Đã nhận: Bạn · 07:52')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Trả lại' }))
    fireEvent.click(screen.getByRole('button', { name: 'Xác nhận trả lại' }))
    expect(screen.getByText('Nhập lý do trả lại')).toBeTruthy()
    expect(onReturn).not.toHaveBeenCalled()
    fireEvent.change(screen.getByLabelText('Lý do trả lại'), { target: { value: 'Cầm nhầm' } })
    fireEvent.click(screen.getByRole('button', { name: 'Xác nhận trả lại' }))
    expect(onReturn).toHaveBeenCalledWith(DOSE, 'Cầm nhầm')
  })

  it('Q_463_receiveDoses_goiReceiveTungLieu_returnDose_guiLyDo', async () => {
    api.on('POST', '/medication-doses/10-202611050800/receive', json(200, {}))
    api.on('POST', '/medication-doses/11-202611050800/receive', json(200, {}))
    api.on('POST', '/medication-doses/10-202611050800/return', json(200, {}))
    await receiveDoses([{ id: '10-202611050800' }, { id: '11-202611050800' }])
    await returnDose({ id: '10-202611050800' }, '  Cầm nhầm ')
    expect(api.calls('POST', '/medication-doses/10-202611050800/receive')).toHaveLength(1)
    expect(api.calls('POST', '/medication-doses/11-202611050800/receive')).toHaveLength(1)
    const [, ret] = api.calls('POST', '/medication-doses/10-202611050800/return')[0]
    expect(JSON.parse(ret.body)).toEqual({ reason: 'Cầm nhầm' })
  })

  it('M07_11_tamGiu1Lieu_batBuocLyDo_vaGuiHold', async () => {
    api.on('POST', '/medication-doses/10-202611050800/hold', json(200, {}))
    const onSave = vi.fn()
    render(<DoseSheet group={group()} now="08:10" onOpenChange={() => { }} onSave={onSave} />)
    fireEvent.click(screen.getByRole('button', { name: 'Tạm giữ 1 liều' }))
    fireEvent.click(screen.getByRole('button', { name: 'Lưu xác nhận' }))
    expect(screen.getByText('Nhập lý do tạm giữ liều (chỉ số bất thường)')).toBeTruthy()
    fireEvent.change(screen.getByLabelText('Lý do'), { target: { value: 'Huyết áp 175/100' } })
    fireEvent.click(screen.getByRole('button', { name: 'Lưu xác nhận' }))
    expect(onSave).toHaveBeenCalledOnce()
    await recordDoses(onSave.mock.calls[0][0], new Date('2026-11-05T08:10:00+07:00'))
    expect(api.calls('POST', '/medication-doses/10-202611050800/hold')).toHaveLength(1)
  })

  it('Q_490_xuLyLieuKhiDieuDuongGapSuCo_guiHandoffReceipt', async () => {
    api.on('POST', '/medication-doses/10-202611050800/handoff-receipt', json(200, {}))
    const onHandoff = vi.fn()
    const lockedDose = { ...DOSE, received: true, receivedByMe: false, locked: true, receiverName: 'ĐD A' }
    render(<DoseSheet group={group(lockedDose)} now="08:10" onOpenChange={() => { }} onSave={() => { }} onHandoff={onHandoff} />)
    fireEvent.click(screen.getByRole('button', { name: 'Xử lý liều thuốc khi Điều dưỡng trong ca gặp sự cố' }))
    fireEvent.click(screen.getByRole('button', { name: 'Xác nhận xử lý' }))
    expect(onHandoff).not.toHaveBeenCalled()
    expect(screen.getByText('Nhập lý do xử lý')).toBeTruthy()
    fireEvent.click(screen.getByLabelText(/Thuốc bị mất \/ rơi hỏng/))
    fireEvent.change(screen.getByLabelText('Lý do xử lý'), { target: { value: 'ĐD A bị ngất, rơi hỏng liều' } })
    fireEvent.click(screen.getByRole('button', { name: 'Xác nhận xử lý' }))
    expect(onHandoff).toHaveBeenCalledWith(lockedDose, { outcome: 'LOST_OR_DAMAGED', reason: 'ĐD A bị ngất, rơi hỏng liều' })
    await handoffDoseReceipt(lockedDose, { outcome: 'LOST_OR_DAMAGED', reason: '  ĐD A bị ngất, rơi hỏng liều  ' })
    const [, init] = api.calls('POST', '/medication-doses/10-202611050800/handoff-receipt')[0]
    expect(JSON.parse(init.body)).toEqual({ outcome: 'LOST_OR_DAMAGED', reason: 'ĐD A bị ngất, rơi hỏng liều' })
  })
})

describe('recordDoses BF-07', () => {
  it('BR_M07_26_guiHoanVaChiSo', async () => {
    api.on('POST', '/medication-doses/10-202611050800/postpone', json(200, {}))
    api.on('POST', '/medication-doses/11-202611050800/administer', json(200, {}))
    await recordDoses(
      [
        { dose: { id: '10-202611050800' }, result: 'Hoãn có chủ đích', reason: ' Đang ăn ', key: 'k1' },
        { dose: { id: '11-202611050800', status: 'Đến giờ' }, result: 'Đã dùng', time: '08:05', reaction: '', measure: { HEART_RATE: '72', BLOOD_GLUCOSE: '' }, key: 'k2' },
      ],
      new Date('2026-11-05T01:10:00Z'),
    )
    const [, postpone] = api.calls('POST', '/medication-doses/10-202611050800/postpone')[0]
    expect(JSON.parse(postpone.body)).toEqual({ reason: 'Đang ăn' })
    const [, administer] = api.calls('POST', '/medication-doses/11-202611050800/administer')[0]
    expect(JSON.parse(administer.body).measurements).toEqual([{ code: 'HEART_RATE', value: 72 }])
  })
})

describe('LateDoseSheet', () => {
  it('Q327_boLo_ghiDaDungMuon_guiBanDinhChinhApi000', async () => {
    api.on('POST', '/corrections/M07.DOSE_RESULT/555', json(201, { id: 1 }))
    const onSaved = vi.fn()
    render(<LateDoseSheet dose={{ ...DOSE, status: 'Bỏ lỡ', resultId: 555 }} now="09:30" onSaved={onSaved} onClose={() => { }} />)
    fireEvent.click(screen.getByRole('button', { name: 'Ghi đã dùng muộn' }))
    expect(screen.getByText('Nhập lý do')).toBeTruthy()

    fireEvent.change(screen.getByLabelText('Lý do đính chính'), { target: { value: 'Quên ghi, đã cho dùng' } })
    fireEvent.click(screen.getByRole('button', { name: 'Ghi đã dùng muộn' }))
    await waitFor(() => expect(onSaved).toHaveBeenCalled())
    const [, init] = api.calls('POST', '/corrections/M07.DOSE_RESULT/555')[0]
    const body = JSON.parse(init.body)
    expect(body).toMatchObject({ type: 'AMEND_CONTENT', reason: '[Uống muộn thực tế] Quên ghi, đã cho dùng' })
    expect(body.correctedContent.resultType).toBe('ADMINISTERED')
    expect(body.correctedContent.administeredAt).toMatch(/T09:30:00\+07:00$/)
    expect(init.headers['Idempotency-Key']).toMatch(/^[0-9a-f-]{36}$/)
  })
})

describe('newPrescriptionBody BF-07', () => {
  const form = {
    medicationId: '4',
    dosage: '1',
    route: 'Tiêm',
    prescriptionType: 'PRN',
    minIntervalMinutes: '240',
    maxDosesPer24h: '3',
    medicationSource: 'FAMILY_SENT',
    prescriberType: 'EXTERNAL',
    facilityName: 'BV X',
    prescriberName: 'BS. Y',
    prescribedAt: '2026-11-07',
    instructionNote: '',
    timeCriticality: 'CRITICAL',
    requiredMeasurements: ['BLOOD_GLUCOSE'],
    indication: ' đau ',
    confirmations: {},
  }
  it('BR_M07_27_mucQuanTrongChiSoChiDinh_vaoThanLenh', () => {
    expect(newPrescriptionBody(form)).toMatchObject({
      timeCriticality: 'CRITICAL',
      requiredMeasurements: ['BLOOD_GLUCOSE'],
      indication: 'đau',
    })
  })
  it('BR_M07_27_mucThuong_khongGuiTruongThua', () => {
    const body = newPrescriptionBody({ ...form, timeCriticality: 'NORMAL', requiredMeasurements: [], indication: '' })
    expect(body).not.toHaveProperty('timeCriticality')
    expect(body).not.toHaveProperty('requiredMeasurements')
    expect(body).not.toHaveProperty('indication')
  })
})

describe('FamilyMedicationPanel', () => {
  const RES = { id: 5, profileCode: 'HS-0005', personalInfo: { fullName: 'Nguyễn Thị Lan' } }
  const CHECKED = { labelOk: true, expiryOk: true, packagingOk: true, nameOk: true }
  const batches = [
    { id: 31, customName: 'Paracetamol', concentration: '500 mg', quantity: 20, unit: 'viên', expiryDate: '2030-01-01', status: 'PENDING_RECONCILIATION', intakeChecks: { ...CHECKED, nameOk: false } },
    { id: 32, customName: 'Vitamin C', concentration: '1 g', quantity: 10, unit: 'viên', expiryDate: '2030-01-01', status: 'HOLD_ONLY', intakeChecks: CHECKED },
  ]

  beforeEach(() => {
    api.on('GET', '/residents', json(200, { items: [RES] }))
    api.on('GET', '/residents/5/family-medications', json(200, batches))
    api.on('GET', '/residents/5/prescriptions', json(200, []))
  })

  async function open() {
    render(<FamilyMedicationPanel canRecord onSaved={() => { }} />)
    fireEvent.click(await screen.findByRole('button', { name: /Nguyễn Thị Lan\s*HS-0005/ }))
    await screen.findByText('Paracetamol')
  }

  // Bảng lô: bấm tên thuốc mở khung chi tiết (Sheet khi hẹp), lệnh của lô nằm trong khung
  async function openBatch(drug) {
    fireEvent.click((await screen.findAllByRole('button', { name: drug }))[0])
    return (await screen.findAllByRole('dialog')).at(-1)
  }

  it('BR_M07_30_mucKhongDat_khongChonDuocDuocSuDung', async () => {
    await open()
    const detail = await openBatch('Paracetamol')
    expect(within(detail).getByText(/Đúng tên người cao tuổi không đạt/)).toBeTruthy()
    expect(within(detail).getByRole('button', { name: 'Xác nhận sử dụng' }).disabled).toBe(true)
  })

  it('BR_M07_30_hoanTra_batBuocNguoiChungKien', async () => {
    api.on('POST', '/family-medications/32/return', json(200, {}))
    api.on('GET', '/residents/5/belongings/family-contacts', json(200, [{ familyMemberId: 3, fullName: 'Con gái', relationship: 'CHILD', representative: true }]))
    await open()
    fireEvent.click(within(await openBatch('Vitamin C')).getByRole('button', { name: 'Hoàn trả' }))
    fireEvent.change(await screen.findByLabelText('Số lượng đếm thực tế lúc trả'), { target: { value: '10' } })
    await screen.findByRole('option', { name: 'Con gái' })
    fireEvent.change(screen.getByLabelText('Người nhận'), { target: { value: '3' } })
    fireEvent.click(screen.getAllByRole('button', { name: 'Hoàn trả' }).at(-1))
    expect(await screen.findByText('Nhập đủ các ô bắt buộc')).toBeTruthy()
    expect(api.calls('POST', '/family-medications/32/return')).toHaveLength(0)

    fireEvent.change(screen.getByLabelText('Người chứng kiến'), { target: { value: 'Điều dưỡng Mai' } })
    fireEvent.click(screen.getAllByRole('button', { name: 'Hoàn trả' }).at(-1))
    await waitFor(() => expect(api.calls('POST', '/family-medications/32/return')).toHaveLength(1))
    const [, init] = api.calls('POST', '/family-medications/32/return')[0]
    expect(JSON.parse(init.body)).toMatchObject({ witness: 'Điều dưỡng Mai', quantity: 10, recipient: { type: 'FAMILY_MEMBER', id: 3, fullName: 'Con gái' } })
    expect(JSON.parse(init.body).recipient).not.toHaveProperty('relationship')
  })

  it('M07_11_4_bacSiDuocXacNhanSuDungHoacGiuHo_khongCoNutTiepNhanVaHoanTra', async () => {
    api.on('GET', '/residents/5', json(200, { id: 5, personalInfo: { fullName: 'Nguyễn Thị Lan' }, activeHealthItems: [] }))
    api.on('GET', '/medications', json(200, [{ id: 10, name: 'Vitamin C', concentration: '1 g', usageUnit: 'viên', defaultRoute: 'Uống' }]))
    api.on('GET', '/residents/5/family-medications', json(200, [
      { id: 33, medicationId: 10, customName: 'Vitamin C', concentration: '1 g', quantity: 10, unit: 'viên', expiryDate: '2030-01-01', status: 'PENDING_RECONCILIATION', intakeChecks: CHECKED, boundPrescriptionIds: [] },
    ]))
    api.on('GET', '/residents/5/prescriptions', json(200, [
      { id: 70, residentId: 5, medicationId: 10, dosage: 1, medicationSource: 'FAMILY_SENT', status: 'ACTIVE' },
    ]))
    api.on('POST', '/family-medications/33/confirm-use', json(200, {}))

    render(<FamilyMedicationPanel role="DOCTOR" canRecord={false} onSaved={() => { }} />)
    fireEvent.click(await screen.findByRole('button', { name: /Nguyễn Thị Lan\s*HS-0005/ }))
    await screen.findByText('Vitamin C')

    expect(screen.queryByRole('button', { name: /Tiếp nhận lô thuốc mới/ })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Hoàn trả' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Hủy' })).toBeNull()

    const detail = await openBatch('Vitamin C')
    expect(within(detail).getByRole('button', { name: 'Chỉ giữ hộ' })).toBeTruthy()
    fireEvent.click(within(detail).getByRole('button', { name: 'Xác nhận sử dụng' }))
    fireEvent.click(await screen.findByLabelText(/Đơn #70/))
    fireEvent.click(screen.getAllByRole('button', { name: 'Xác nhận sử dụng' }).at(-1))

    await waitFor(() => expect(api.calls('POST', '/family-medications/33/confirm-use')).toHaveLength(1))
    expect(JSON.parse(api.calls('POST', '/family-medications/33/confirm-use')[0][1].body)).toMatchObject({
      prescriptionIds: [70],
      packagingRecognizable: true,
    })
  })

  it('Q461_loChonTuDanhMuc_hienTenThuocThayVoiMa', async () => {
    api.on('GET', '/residents/5', json(200, { id: 5, personalInfo: { fullName: 'Nguyễn Thị Lan' }, activeHealthItems: [] }))
    api.on('GET', '/medications', json(200, [{ id: 10, name: 'Vitamin C', concentration: '1 g', usageUnit: 'viên', defaultRoute: 'Uống' }]))
    api.on('GET', '/residents/5/family-medications', json(200, [
      { id: 35, medicationId: 10, customName: null, concentration: '1 g', quantity: 10, unit: 'viên', expiryDate: '2030-01-01', status: 'PENDING_RECONCILIATION', intakeChecks: CHECKED, boundPrescriptionIds: [], history: [] },
    ]))
    api.on('GET', '/residents/5/prescriptions', json(200, []))
    render(<FamilyMedicationPanel role="NURSING_STAFF" canRecord onSaved={() => { }} />)
    fireEvent.click(await screen.findByRole('button', { name: /Nguyễn Thị Lan\s*HS-0005/ }))
    expect(await screen.findByText('Vitamin C')).toBeTruthy()
    expect(screen.queryByText(/Thuốc #10/)).toBeNull()
  })

  it('Q512_dieuDuongVaBacSiLapDonDungKhiCanTheoHuongDanGiaDinhChoLo', async () => {
    api.on('GET', '/residents/5', json(200, { id: 5, personalInfo: { fullName: 'Nguyễn Thị Lan' }, activeHealthItems: [] }))
    api.on('GET', '/medications', json(200, [{ id: 10, name: 'Vitamin C', concentration: '1 g', usageUnit: 'viên', defaultRoute: 'Uống' }]))
    api.on('GET', '/residents/5/family-medications', json(200, [
      { id: 34, medicationId: null, customName: 'Vitamin C', concentration: '1 g', quantity: 10, unit: 'viên', expiryDate: '2030-01-01', hasPrescription: false, status: 'PENDING_RECONCILIATION', intakeChecks: CHECKED, boundPrescriptionIds: [] },
    ]))
    api.on('GET', '/residents/5/prescriptions', json(200, []))

    const { unmount } = render(<FamilyMedicationPanel role="NURSING_STAFF" canRecord onSaved={() => { }} />)
    fireEvent.click(await screen.findByRole('button', { name: /Nguyễn Thị Lan\s*HS-0005/ }))
    await screen.findByText('Vitamin C')
    expect(screen.getByText('Tủ thuốc khi cần (Sẵn sàng)')).toBeTruthy()
    const nurseDetail = await openBatch('Vitamin C')
    expect(within(nurseDetail).queryByRole('button', { name: /Tạo đơn cho lô này/ })).toBeNull()
    expect(within(nurseDetail).getByRole('button', { name: /Lập đơn dùng khi cần/ })).toBeTruthy()
    unmount()

    render(<FamilyMedicationPanel role="DOCTOR" canRecord={false} onSaved={() => { }} />)
    fireEvent.click(await screen.findByRole('button', { name: /Nguyễn Thị Lan\s*HS-0005/ }))
    await screen.findByText('Vitamin C')
    fireEvent.click(within(await openBatch('Vitamin C')).getByRole('button', { name: /Lập đơn dùng khi cần/ }))
    const dialog = (await screen.findAllByRole('dialog')).at(-1)
    // Viện không kê đơn (Q-461, Q-512): đơn ghi theo hướng dẫn của gia đình
    expect(dialog.textContent).toContain('Hướng dẫn của gia đình')
    expect(dialog.querySelector('#guideName')).not.toBeNull()
  })

  it('BF_07_lapDonDungKhiCanChoLo_tuyChonXacNhanSuDungNgaySauKhiLuu', async () => {
    api.on('GET', '/residents/5', json(200, { id: 5, personalInfo: { fullName: 'Nguyễn Thị Lan' }, activeHealthItems: [] }))
    api.on('GET', '/medications', json(200, [{ id: 10, name: 'Vitamin C', concentration: '1 g', usageUnit: 'viên', defaultRoute: 'Uống' }]))
    api.on('GET', '/residents/5/family-medications', json(200, [
      { id: 34, medicationId: 10, customName: 'Vitamin C', concentration: '1 g', quantity: 10, unit: 'viên', expiryDate: '2030-01-01', hasPrescription: false, status: 'PENDING_RECONCILIATION', intakeChecks: CHECKED, boundPrescriptionIds: [] },
    ]))
    api.on('GET', '/residents/5/prescriptions', json(200, []))
    api.on('POST', '/residents/5/prescriptions', json(201, { id: 88, residentId: 5, medicationId: 10, medicationSource: 'FAMILY_SENT', status: 'ACTIVE' }))
    api.on('POST', '/family-medications/34/confirm-use', json(200, {}))

    render(<FamilyMedicationPanel role="DOCTOR" canRecord={false} onSaved={() => { }} />)
    fireEvent.click(await screen.findByRole('button', { name: /Nguyễn Thị Lan\s*HS-0005/ }))
    await screen.findByText('Vitamin C')

    fireEvent.click(within(await openBatch('Vitamin C')).getByRole('button', { name: /Lập đơn dùng khi cần/ }))
    const dialog = (await screen.findAllByRole('dialog')).at(-1)
    fireEvent.change(within(dialog).getByLabelText('Người đại diện hướng dẫn *'), { target: { value: 'Con gái' } })
    const confirmCheckbox = within(dialog).getByLabelText('Xác nhận lô thuốc này Được sử dụng ngay sau khi lưu đơn')
    expect(confirmCheckbox.checked).toBe(true)

    fireEvent.change(within(dialog).getByLabelText(/Liều mỗi lần/), { target: { value: '1' } })
    fireEvent.change(within(dialog).getByLabelText(/Ngày kết thúc/), { target: { value: '2030-01-01' } })
    fireEvent.change(within(dialog).getByLabelText(/Dùng khi nào/), { target: { value: 'Sốt trên 38,5 °C' } })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Lưu đơn thuốc' }))

    await waitFor(() => expect(api.calls('POST', '/residents/5/prescriptions')).toHaveLength(1))
    expect(JSON.parse(api.calls('POST', '/residents/5/prescriptions')[0][1].body)).toMatchObject({
      prescriptionType: 'PRN',
      prescriber: { type: 'FAMILY', prescriberName: 'Con gái' },
    })
    await waitFor(() => expect(api.calls('POST', '/family-medications/34/confirm-use')).toHaveLength(1))
    expect(JSON.parse(api.calls('POST', '/family-medications/34/confirm-use')[0][1].body)).toMatchObject({
      prescriptionIds: [88],
      packagingRecognizable: true,
    })
  })

  it('BF_07_loChoDoiChieu_hienGoiYTheoPhanLoai_vaNutMoDoiChieu', async () => {
    const onReconcile = vi.fn()
    api.on('GET', '/residents/5', json(200, { id: 5, personalInfo: { fullName: 'Nguyễn Thị Lan' }, activeHealthItems: [] }))
    api.on('GET', '/medications', json(200, [
      { id: 10, name: 'Vitamin C', concentration: '1 g', usageUnit: 'viên', defaultRoute: 'Uống' },
      { id: 11, name: 'Amlodipin', concentration: '5 mg', usageUnit: 'viên', defaultRoute: 'Uống' },
    ]))
    api.on('GET', '/residents/5/family-medications', json(200, [
      { id: 34, medicationId: 10, customName: 'Vitamin C', concentration: '1 g', quantity: 10, unit: 'viên', expiryDate: '2030-01-01', hasPrescription: false, status: 'PENDING_RECONCILIATION', intakeChecks: CHECKED, boundPrescriptionIds: [] },
      { id: 35, medicationId: 11, customName: 'Amlodipin', concentration: '5 mg', quantity: 20, unit: 'viên', expiryDate: '2030-01-01', hasPrescription: true, status: 'PENDING_RECONCILIATION', intakeChecks: CHECKED, boundPrescriptionIds: [] },
    ]))
    api.on('GET', '/residents/5/prescriptions', json(200, [
      { id: 70, residentId: 5, medicationId: 10, dosage: 1, medicationSource: 'FAMILY_SENT', status: 'ACTIVE' },
    ]))

    render(<FamilyMedicationPanel role="NURSING_STAFF" canRecord onSaved={() => { }} onReconcile={onReconcile} />)
    fireEvent.click(await screen.findByRole('button', { name: /Nguyễn Thị Lan\s*HS-0005/ }))
    await screen.findByText('Vitamin C')

    expect(within(await openBatch('Vitamin C')).getByText(/Đã có đơn thuốc phù hợp đang Hiệu lực/)).toBeTruthy()
    fireEvent.keyDown(document.activeElement, { key: 'Escape' })
    await waitFor(() => expect(screen.queryAllByRole('dialog')).toHaveLength(0))
    const toa = await openBatch('Amlodipin')
    expect(within(toa).getByText(/Thuốc định kỳ \/ theo toa: đang chờ Bác sĩ xác nhận đối chiếu/)).toBeTruthy()
    fireEvent.click(within(toa).getByRole('button', { name: 'Đi tới Đối chiếu thuốc' }))
    expect(onReconcile).toHaveBeenCalledWith({ id: 5, name: 'Nguyễn Thị Lan' })
  })

  it('BF_07_xacNhanSuDung_hienTenThuocGioUongVaLocDungThuoc', async () => {
    api.on('GET', '/residents/5', json(200, { id: 5, personalInfo: { fullName: 'Nguyễn Thị Lan' }, activeHealthItems: [] }))
    api.on('GET', '/medications', json(200, [
      { id: 10, name: 'Vitamin C', concentration: '1 g', usageUnit: 'viên', defaultRoute: 'Uống' },
      { id: 11, name: 'Metformin', concentration: '500 mg', usageUnit: 'viên', defaultRoute: 'Uống' },
    ]))
    api.on('GET', '/residents/5/family-medications', json(200, [
      { id: 34, medicationId: 11, customName: 'Metformin', concentration: '500 mg', quantity: 20, unit: 'viên', expiryDate: '2030-01-01', status: 'PENDING_RECONCILIATION', intakeChecks: CHECKED, boundPrescriptionIds: [] },
    ]))
    api.on('GET', '/residents/5/prescriptions', json(200, [
      { id: 70, residentId: 5, medicationId: 10, dosage: 1, route: 'Uống', prescriptionType: 'PRN', medicationSource: 'FAMILY_SENT', status: 'ACTIVE', indication: 'Tăng đề kháng' },
      { id: 71, residentId: 5, medicationId: 11, dosage: 1, route: 'Uống', prescriptionType: 'PERIODIC', frequency: { type: 'TIMED_SLOTS', timedSlots: ['08:00', '20:00'] }, medicationSource: 'FAMILY_SENT', status: 'ACTIVE' },
    ]))

    render(<FamilyMedicationPanel role="NURSING_STAFF" canRecord onSaved={() => { }} />)
    fireEvent.click(await screen.findByRole('button', { name: /Nguyễn Thị Lan\s*HS-0005/ }))
    await screen.findByText('Metformin')
    fireEvent.click(within(await openBatch('Metformin')).getByRole('button', { name: 'Xác nhận sử dụng' }))

    const dialog = (await screen.findAllByRole('dialog')).at(-1)
    expect(within(dialog).getByLabelText(/Metformin 500 mg.*Định kỳ.*08:00, 20:00.*Đơn #71/)).toBeTruthy()
    expect(within(dialog).queryByLabelText(/Đơn #70/)).toBeNull()
  })

  it('BF_07_loCoToaKemTheo_anNutTaoDonVaDanSangDoiChieu', async () => {
    const onReconcile = vi.fn()
    api.on('GET', '/residents/5', json(200, { id: 5, personalInfo: { fullName: 'Nguyễn Thị Lan' }, activeHealthItems: [] }))
    api.on('GET', '/medications', json(200, [{ id: 11, name: 'Amlodipin', concentration: '5 mg', usageUnit: 'viên', defaultRoute: 'Uống' }]))
    api.on('GET', '/residents/5/family-medications', json(200, [
      { id: 36, medicationId: 11, customName: 'Amlodipin', concentration: '5 mg', quantity: 20, unit: 'viên', expiryDate: '2030-01-01', hasPrescription: true, status: 'PENDING_RECONCILIATION', intakeChecks: CHECKED, boundPrescriptionIds: [] },
    ]))
    api.on('GET', '/residents/5/prescriptions', json(200, []))

    render(<FamilyMedicationPanel role="NURSING_STAFF" canRecord onSaved={() => { }} onReconcile={onReconcile} />)
    fireEvent.click(await screen.findByRole('button', { name: /Nguyễn Thị Lan\s*HS-0005/ }))
    await screen.findByText('Amlodipin')

    expect(screen.getByText('Định kỳ / Theo toa')).toBeTruthy()
    const detail = await openBatch('Amlodipin')
    expect(within(detail).queryByRole('button', { name: /Tạo đơn cho lô này/ })).toBeNull()
    fireEvent.click(within(detail).getByRole('button', { name: 'Đi tới Đối chiếu thuốc' }))
    expect(onReconcile).toHaveBeenCalledWith({ id: 5, name: 'Nguyễn Thị Lan' })
  })

  it('Q517_cuChuaCoDonNao_tiepNhanThuocTheoToa_lapDonDungDuocNgay_khongDoiChieu', async () => {
    api.on('GET', '/residents/5', json(200, { id: 5, personalInfo: { fullName: 'Nguyễn Thị Lan' }, activeHealthItems: [] }))
    api.on('GET', '/medications', json(200, []))
    api.on('GET', '/residents/5/prescriptions', json(200, []))
    api.on('POST', '/residents/5/family-medications', json(201, { id: 99, status: 'IN_USE', boundPrescriptionIds: [700] }))

    const onSaved = vi.fn()
    render(<FamilyMedicationPanel role="NURSING_STAFF" canRecord onSaved={onSaved} />)
    fireEvent.click(await screen.findByRole('button', { name: /Nguyễn Thị Lan\s*HS-0005/ }))
    await screen.findByText('Paracetamol')

    fireEvent.click(screen.getByRole('button', { name: /Tiếp nhận lô thuốc mới/ }))
    const dialog = await screen.findByRole('dialog')
    fireEvent.change(within(dialog).getByLabelText('Tên thuốc *'), { target: { value: 'Glucophage' } })
    fireEvent.change(within(dialog).getByLabelText('Hoạt chất chính'), { target: { value: 'Metformin' } })
    fireEvent.change(within(dialog).getByLabelText('Hàm lượng *'), { target: { value: '500 mg' } })
    fireEvent.change(within(dialog).getByLabelText('Số lượng lúc nhận *'), { target: { value: '30' } })
    fireEvent.change(within(dialog).getByLabelText('Hạn dùng *'), { target: { value: '2030-01-01' } })
    fireEvent.change(within(dialog).getByLabelText('Tình trạng bao bì *'), { target: { value: 'Nguyên vẹn' } })
    fireEvent.change(within(dialog).getByLabelText('Người giao *'), { target: { value: 'Con trai' } })
    fireEvent.click(within(dialog).getByLabelText(/Thuốc định kỳ \/ Theo toa/))
    fireEvent.change(within(dialog).getByLabelText('Cơ sở kê đơn *'), { target: { value: 'BV Bạch Mai' } })
    fireEvent.change(within(dialog).getByLabelText('Bác sĩ kê *'), { target: { value: 'BS. Minh' } })
    expect(within(dialog).getByText(/Cụ chưa có đơn thuốc nào đang dùng nên không cần đối chiếu/)).toBeTruthy()
    expect(within(dialog).queryByLabelText('Loại đối chiếu')).toBeNull()
    fireEvent.click(within(dialog).getByRole('button', { name: 'Tiếp nhận & đưa vào sử dụng' }))

    await waitFor(() => expect(api.calls('POST', '/residents/5/family-medications')).toHaveLength(1))
    const body = JSON.parse(api.calls('POST', '/residents/5/family-medications')[0][1].body)
    expect(body).toMatchObject({
      customName: 'Glucophage',
      customActiveIngredient: 'Metformin',
      hasPrescription: true,
      reconciliationOrder: {
        facilityName: 'BV Bạch Mai',
        prescriberName: 'BS. Minh',
        newPrescription: {
          customMedicationName: 'Glucophage',
          customActiveIngredient: 'Metformin',
          prescriptionType: 'PERIODIC',
        },
      },
    })
    await waitFor(() =>
      expect(onSaved).toHaveBeenLastCalledWith(expect.stringContaining('lập đơn theo toa cho Nguyễn Thị Lan: dùng được ngay')),
    )
  })

  it('BF_07_conDonCuaToaKhac_tiepNhanThuocDinhKy_guiThangBacSiDoiChieuTrongCungLenh', async () => {
    api.on('GET', '/residents/5', json(200, { id: 5, personalInfo: { fullName: 'Nguyễn Thị Lan' }, activeHealthItems: [] }))
    api.on('GET', '/medications', json(200, []))
    api.on('GET', '/residents/5/prescriptions', json(200, [
      { id: 40, residentId: 5, medicationId: 12, dosage: 1, route: 'Uống', prescriptionType: 'PERIODIC', frequency: { type: 'TIMED_SLOTS', timedSlots: ['08:00'] }, medicationSource: 'FAMILY_SENT', status: 'ACTIVE', prescriber: { type: 'EXTERNAL', facilityName: 'BV Khác', prescriberName: 'BS. An', prescribedAt: '2026-11-01' } },
    ]))
    api.on('POST', '/residents/5/family-medications', json(201, { id: 99, status: 'PENDING_RECONCILIATION' }))

    render(<FamilyMedicationPanel role="NURSING_STAFF" canRecord onSaved={() => { }} />)
    fireEvent.click(await screen.findByRole('button', { name: /Nguyễn Thị Lan\s*HS-0005/ }))
    await screen.findByText('Paracetamol')

    fireEvent.click(screen.getByRole('button', { name: /Tiếp nhận lô thuốc mới/ }))
    const dialog = await screen.findByRole('dialog')
    fireEvent.change(within(dialog).getByLabelText('Tên thuốc *'), { target: { value: 'Glucophage' } })
    fireEvent.change(within(dialog).getByLabelText('Hoạt chất chính'), { target: { value: 'Metformin' } })
    fireEvent.change(within(dialog).getByLabelText('Hàm lượng *'), { target: { value: '500 mg' } })
    fireEvent.change(within(dialog).getByLabelText('Số lượng lúc nhận *'), { target: { value: '30' } })
    fireEvent.change(within(dialog).getByLabelText('Hạn dùng *'), { target: { value: '2030-01-01' } })
    fireEvent.change(within(dialog).getByLabelText('Tình trạng bao bì *'), { target: { value: 'Nguyên vẹn' } })
    fireEvent.change(within(dialog).getByLabelText('Người giao *'), { target: { value: 'Con trai' } })
    fireEvent.click(within(dialog).getByLabelText(/Thuốc định kỳ \/ Theo toa/))
    fireEvent.change(within(dialog).getByLabelText('Cơ sở kê đơn *'), { target: { value: 'BV Bạch Mai' } })
    fireEvent.change(within(dialog).getByLabelText('Bác sĩ kê *'), { target: { value: 'BS. Minh' } })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Tiếp nhận & Gửi bác sĩ đối chiếu' }))

    await waitFor(() => expect(api.calls('POST', '/residents/5/family-medications')).toHaveLength(1))
    const body = JSON.parse(api.calls('POST', '/residents/5/family-medications')[0][1].body)
    expect(body).toMatchObject({
      customName: 'Glucophage',
      customActiveIngredient: 'Metformin',
      hasPrescription: true,
      reconciliationOrder: {
        facilityName: 'BV Bạch Mai',
        prescriberName: 'BS. Minh',
        newPrescription: {
          customMedicationName: 'Glucophage',
          customActiveIngredient: 'Metformin',
          prescriptionType: 'PERIODIC',
        },
      },
    })
  })

  it('Q512_tiepNhanTrungHoatChat_baoGhiLyDoXacNhan_khongBaoThieuThongTinLo', async () => {
    api.on('GET', '/residents/5', json(200, { id: 5, personalInfo: { fullName: 'Nguyễn Thị Lan' }, activeHealthItems: [] }))
    api.on('GET', '/medications', json(200, []))
    api.on('GET', '/residents/5/prescriptions', json(200, []))
    api.on('POST', '/residents/5/family-medications', json(409, {
      errorCode: 'ISSUES_REQUIRE_CONFIRMATION',
      issues: [{ issueCode: 'DUPLICATE_ACTIVE_INGREDIENT', message: 'Trùng hoạt chất Paracetamol với đơn #2' }],
    }))

    render(<FamilyMedicationPanel role="NURSING_STAFF" canRecord onSaved={() => { }} />)
    fireEvent.click(await screen.findByRole('button', { name: /Nguyễn Thị Lan\s*HS-0005/ }))
    await screen.findByText('Paracetamol')
    fireEvent.click(screen.getByRole('button', { name: /Tiếp nhận lô thuốc mới/ }))
    const dialog = await screen.findByRole('dialog')
    fireEvent.change(within(dialog).getByLabelText('Tên thuốc *'), { target: { value: 'Hapacol' } })
    fireEvent.change(within(dialog).getByLabelText('Hàm lượng *'), { target: { value: '500 mg' } })
    fireEvent.change(within(dialog).getByLabelText('Số lượng lúc nhận *'), { target: { value: '10' } })
    fireEvent.change(within(dialog).getByLabelText('Hạn dùng *'), { target: { value: '2030-01-01' } })
    fireEvent.change(within(dialog).getByLabelText('Tình trạng bao bì *'), { target: { value: 'Nguyên vẹn' } })
    fireEvent.change(within(dialog).getByLabelText('Người giao *'), { target: { value: 'Con trai' } })
    fireEvent.change(within(dialog).getByLabelText(/Dùng khi nào/), { target: { value: 'Sốt' } })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Lưu tiếp nhận' }))

    expect(await within(dialog).findByText('Ghi lý do xác nhận cho cảnh báo ở trên để lưu.')).toBeTruthy()
    expect(within(dialog).queryByText(/Nhập đủ: tên thuốc/)).toBeNull()
  })

  // Gia đình mang nhiều thuốc một lượt: lưu từng thuốc, form giữ người giao và thông tin toa, xóa phần của thuốc
  it('BF_07_tiepNhanNhieuThuoc_luuVaTiepNhanThuocKhac_giuNguoiGiao', async () => {
    api.on('GET', '/residents/5', json(200, { id: 5, personalInfo: { fullName: 'Nguyễn Thị Lan' }, activeHealthItems: [] }))
    api.on('GET', '/medications', json(200, []))
    api.on('GET', '/residents/5/prescriptions', json(200, []))
    api.on('POST', '/residents/5/family-medications', json(201, { id: 99, status: 'PENDING_RECONCILIATION' }))
    const onSaved = vi.fn()

    render(<FamilyMedicationPanel role="NURSING_STAFF" canRecord onSaved={onSaved} />)
    fireEvent.click(await screen.findByRole('button', { name: /Nguyễn Thị Lan\s*HS-0005/ }))
    await screen.findByText('Paracetamol')
    fireEvent.click(screen.getByRole('button', { name: /Tiếp nhận lô thuốc mới/ }))
    const dialog = await screen.findByRole('dialog')
    const fill = (name) => {
      fireEvent.change(within(dialog).getByLabelText('Tên thuốc *'), { target: { value: name } })
      fireEvent.change(within(dialog).getByLabelText('Hàm lượng *'), { target: { value: '500 mg' } })
      fireEvent.change(within(dialog).getByLabelText('Số lượng lúc nhận *'), { target: { value: '30' } })
      fireEvent.change(within(dialog).getByLabelText('Hạn dùng *'), { target: { value: '2030-01-01' } })
      fireEvent.change(within(dialog).getByLabelText('Tình trạng bao bì *'), { target: { value: 'Nguyên vẹn' } })
    }
    fireEvent.change(within(dialog).getByLabelText('Người giao *'), { target: { value: 'Con trai' } })
    fireEvent.click(within(dialog).getByLabelText(/Thuốc định kỳ \/ Theo toa/))
    fireEvent.change(within(dialog).getByLabelText('Cơ sở kê đơn *'), { target: { value: 'BV Bạch Mai' } })
    fireEvent.change(within(dialog).getByLabelText('Bác sĩ kê *'), { target: { value: 'BS. Minh' } })
    fill('Metformin')
    fireEvent.click(within(dialog).getByRole('button', { name: 'Lưu và tiếp nhận thuốc khác' }))

    await waitFor(() => expect(api.calls('POST', '/residents/5/family-medications')).toHaveLength(1))
    expect(await within(dialog).findByText('Đã tiếp nhận trong lượt này: Metformin')).toBeTruthy()
    expect(within(dialog).getByLabelText('Tên thuốc *').value).toBe('')
    expect(within(dialog).getByLabelText('Người giao *').value).toBe('Con trai')
    expect(within(dialog).getByLabelText('Cơ sở kê đơn *').value).toBe('BV Bạch Mai')

    fill('Amlodipin')
    fireEvent.click(within(dialog).getByRole('button', { name: 'Tiếp nhận & đưa vào sử dụng' }))
    await waitFor(() => expect(api.calls('POST', '/residents/5/family-medications')).toHaveLength(2))
    const second = JSON.parse(api.calls('POST', '/residents/5/family-medications')[1][1].body)
    expect(second).toMatchObject({
      customName: 'Amlodipin',
      deliverer: { fullName: 'Con trai' },
      reconciliationOrder: { facilityName: 'BV Bạch Mai', prescriberName: 'BS. Minh' },
    })
    await waitFor(() => expect(onSaved).toHaveBeenLastCalledWith(expect.stringContaining('Metformin, Amlodipin')))
    // Thuốc mới vừa vào danh mục: tải lại danh mục để lần tiếp nhận sau nhận ra đơn đang dùng (Q-513)
    await waitFor(() => expect(api.calls('GET', '/medications').length).toBeGreaterThanOrEqual(3))
  })

  // Màn rộng: mở khung chi tiết thì bảng lô gọn (Thuốc kèm dòng phụ số lượng, hạn; Trạng thái), không phải kéo ngang
  it('BF_07_bangLoThuoc_moKhungManRong_bangGon', async () => {
    vi.stubGlobal('matchMedia', () => ({ matches: true, addEventListener() {}, removeEventListener() {} }))
    await open()
    const headers = () => screen.getAllByRole('columnheader').map((h) => h.textContent)
    expect(headers()).toContain('Hạn dùng')
    fireEvent.click(screen.getByRole('button', { name: 'Vitamin C' }))
    await screen.findByRole('complementary', { name: 'Chi tiết lô thuốc' })
    expect(headers()).toEqual(['Thuốc', 'Trạng thái'])
    expect(within(screen.getByRole('table')).getByText(/10 viên · hạn 2030-01-01/)).toBeTruthy()
  })

  it('BF_07_bangLoThuoc_bamDongMoKhungChiTietCoLenh', async () => {
    await open()
    const table = screen.getByRole('table')
    expect(within(table).getByText('Có mục không đạt')).toBeTruthy()
    expect(within(table).getByText('Đạt')).toBeTruthy()
    expect(within(table).getByText('20 viên')).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Xác nhận sử dụng' })).toBeNull()
    const detail = await openBatch('Vitamin C')
    expect(within(detail).getByRole('button', { name: 'Xác nhận sử dụng' }).disabled).toBe(false)
  })

  it('BF_07_oTuDienTheoDanhMuc_bamVaoChonHet_goThayKhongNoiChu', async () => {
    api.on('GET', '/residents/5', json(200, { id: 5, personalInfo: { fullName: 'Nguyễn Thị Lan' }, activeHealthItems: [] }))
    api.on('GET', '/medications', json(200, []))
    api.on('GET', '/residents/5/prescriptions', json(200, []))

    render(<FamilyMedicationPanel role="NURSING_STAFF" canRecord onSaved={() => { }} />)
    fireEvent.click(await screen.findByRole('button', { name: /Nguyễn Thị Lan\s*HS-0005/ }))
    await screen.findByText('Paracetamol')
    fireEvent.click(screen.getByRole('button', { name: /Tiếp nhận lô thuốc mới/ }))
    const dialog = await screen.findByRole('dialog')
    for (const label of ['Hàm lượng *', 'Dạng thuốc', 'Đường dùng', 'Đơn vị *']) {
      const input = within(dialog).getByLabelText(label)
      fireEvent.change(input, { target: { value: '500 mg' } })
      fireEvent.focus(input)
      expect([input.selectionStart, input.selectionEnd]).toEqual([0, input.value.length])
    }
  })
})

describe('PrnPanel hiệu quả', () => {
  it('BR_M07_04_lanDungChuaGhiHieuQua_hienNutVaGui', async () => {
    const recent = new Date(Date.now() - 2 * 60 * 60 * 1000).toISOString()
    api.on('GET', '/residents', json(200, { items: [{ id: 9, profileCode: 'HS-0009', personalInfo: { fullName: 'Trần Thị Mai' } }] }))
    api.on('GET', '/residents/9', json(200, { id: 9, personalInfo: { fullName: 'Trần Thị Mai' } }))
    api.on('GET', '/residents/9/prescriptions', json(200, [
      { id: 7, residentId: 9, medicationId: 4, dosage: 1, route: 'Uống', prescriptionType: 'PRN', minIntervalMinutes: 240, maxDosesPer24h: 3, medicationSource: 'FACILITY', status: 'ACTIVE', indication: 'đau' },
    ]))
    api.on('GET', '/medications', json(200, [{ id: 4, name: 'Paracetamol', concentration: '500mg', usageUnit: 'viên' }]))
    api.on('GET', '/prescriptions/7/prn-administrations', json(200, { prescriptionId: 7, indication: 'đau', canAdministerNow: true, administrations: [{ id: 88, administeredAt: recent }] }))
    api.on('POST', '/prescriptions/7/prn-administrations/88/effectiveness', json(201, {}))
    render(<PrnPanel canRecord now="10:00" onSaved={() => { }} />)
    fireEvent.click(await screen.findByRole('button', { name: /Trần Thị Mai\s*HS-0009/ }))
    expect(await screen.findByText(/Chỉ định: đau/)).toBeTruthy()
    fireEvent.click(await screen.findByRole('button', { name: 'Ghi hiệu quả' }))
    fireEvent.click(await screen.findByRole('button', { name: 'Lưu hiệu quả' }))
    expect(await screen.findByText('Nhập hiệu quả sau khi dùng thuốc')).toBeTruthy()

    fireEvent.change(screen.getByLabelText('Hiệu quả'), { target: { value: 'Hết đau sau 30 phút' } })
    fireEvent.click(screen.getByRole('button', { name: 'Lưu hiệu quả' }))
    await waitFor(() => expect(api.calls('POST', '/prescriptions/7/prn-administrations/88/effectiveness')).toHaveLength(1))
    const [, init] = api.calls('POST', '/prescriptions/7/prn-administrations/88/effectiveness')[0]
    expect(JSON.parse(init.body)).toEqual({ effectiveness: 'Hết đau sau 30 phút' })
  })
})
