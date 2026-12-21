import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { json, mockRoutes } from '@/test/fetchRoutes'
import { NewPrescriptionPanel } from './NewPrescriptionPanel'
import { medicationListHtml } from './printMedicationList'
import { lineToItem } from './newPrescription'
import { todayVN } from './doseRound'

// 'YYYY-MM-DD' cộng n ngày
const plusDays = (date, n) => {
  const d = new Date(`${date}T00:00:00Z`)
  d.setUTCDate(d.getUTCDate() + n)
  return d.toISOString().slice(0, 10)
}

// Q-520: nhập đơn thuốc mới thay phiếu đối chiếu (api-006 POST /residents/{id}/prescriptions/new-prescription)

let api

const RESIDENT = { id: 9, profileCode: 'HS-0009', personalInfo: { fullName: 'Trần Thị Mai' } }
const MEDICATIONS = [{ id: 1, name: 'Amlodipin', concentration: '5 mg', usageUnit: 'viên', active: true }]
const PERIODIC = {
  id: 33,
  residentId: 9,
  medicationId: 1,
  dosage: 1,
  route: 'Uống',
  prescriptionType: 'PERIODIC',
  frequency: { type: 'TIMED_SLOTS', timedSlots: ['08:00'] },
  prescriber: { type: 'EXTERNAL', facilityName: 'PK Nội' },
  status: 'ACTIVE',
}
const PRN = { ...PERIODIC, id: 35, prescriptionType: 'PRN', frequency: null, indication: 'Khi sốt' }

beforeEach(() => {
  api = mockRoutes()
  api.on('GET', '/residents', json(200, { items: [RESIDENT] }))
  api.on('GET', '/residents/9', json(200, RESIDENT))
  api.on('GET', '/residents/9/prescriptions', json(200, [PERIODIC, PRN]))
  api.on('GET', '/prescriptions/35/prn-administrations', json(200, []))
  api.on('GET', '/medications', json(200, MEDICATIONS))
  api.on('POST', '/residents/9/prescriptions/new-prescription', json(201, [{ ...PERIODIC, id: 36, dosage: 2 }]))
  // Ảnh, PDF đơn bắt buộc (D yêu cầu 2026-12-19)
  api.on('POST', '/files', json(201, { fileId: 77 }))
  api.on('GET', '/files/77', json(200, {}))
  vi.stubGlobal('URL', Object.assign(URL, { createObjectURL: () => 'blob:don', revokeObjectURL: () => {} }))
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

async function open() {
  const onSaved = vi.fn()
  const onDone = vi.fn()
  render(<NewPrescriptionPanel onSaved={onSaved} onDone={onDone} />)
  fireEvent.click(await screen.findByRole('button', { name: /Trần Thị Mai\s*HS-0009/ }))
  await screen.findByRole('button', { name: 'Lưu đơn mới và dùng ngay' })
  await screen.findByText(/Lưu xong sẽ ngừng: 33 Amlodipin/)
  return { onSaved, onDone }
}

async function fill() {
  fireEvent.change(screen.getByLabelText('Tải ảnh hoặc PDF đơn thuốc'), {
    target: { files: [new File(['%PDF'], 'don.pdf', { type: 'application/pdf' })] },
  })
  await screen.findByRole('button', { name: 'Xem đơn gốc' })
  fireEvent.change(screen.getByLabelText('Cơ sở kê đơn *'), { target: { value: 'BV Bạch Mai' } })
  fireEvent.change(screen.getByLabelText('Bác sĩ kê đơn *'), { target: { value: 'BS. Trần Thị B' } })
  fireEvent.change(screen.getByLabelText('Tên thuốc dòng 1'), { target: { value: 'Amlodipin' } })
  fireEvent.change(screen.getByLabelText('Liều dòng 1'), { target: { value: '2' } })
  fireEvent.change(screen.getByLabelText('Số lượng dòng 1'), { target: { value: '60' } })
  // Mọi ô bắt buộc (D yêu cầu 2026-12-19)
  fireEvent.change(screen.getByLabelText('Người giao thuốc *'), { target: { value: 'Con gái' } })
  fireEvent.change(screen.getByLabelText('Hàm lượng dòng 1'), { target: { value: '5mg' } })
  fireEvent.change(screen.getByLabelText('Ghi chú dòng 1'), { target: { value: 'Sau ăn' } })
  fireEvent.change(screen.getByLabelText('Dùng đến ngày dòng 1'), { target: { value: plusDays(todayVN(), 30) } })
  fireEvent.change(screen.getByLabelText('Hạn dùng dòng 1'), { target: { value: plusDays(todayVN(), 365) } })
}

describe('NewPrescriptionPanel', () => {
  it('Q520_thieuYKienThuocKhiCan_khongGui', async () => {
    await open()
    await fill()
    fireEvent.click(screen.getByRole('button', { name: 'Lưu đơn mới và dùng ngay' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Chọn Tiếp tục hoặc Ngừng')
    expect(api.calls('POST', '/residents/9/prescriptions/new-prescription')).toHaveLength(0)
  })

  it('Q520_luuDonMoi_guiCaDon_yKienThuocKhiCan_vaBaoNgung', async () => {
    const { onSaved, onDone } = await open()
    await fill()
    fireEvent.click(screen.getByRole('button', { name: 'Tiếp tục' }))
    fireEvent.click(screen.getByRole('button', { name: 'Lưu đơn mới và dùng ngay' }))

    await waitFor(() => expect(api.calls('POST', '/residents/9/prescriptions/new-prescription')).toHaveLength(1))
    const call = api.calls('POST', '/residents/9/prescriptions/new-prescription')[0][1]
    expect(call.headers['Idempotency-Key'] ?? new Headers(call.headers).get('Idempotency-Key')).toBeTruthy()
    const body = JSON.parse(call.body)
    expect(body.prnDecisions).toEqual([{ prescriptionId: 35, keep: true }])
    expect(body.items).toHaveLength(1)
    expect(body.items[0]).toMatchObject({ quantity: 60, unit: 'viên' })
    expect(body.items[0].prescription).toMatchObject({
      medicationId: 1,
      dosage: 2,
      prescriptionType: 'PERIODIC',
      frequency: { type: 'TIMED_SLOTS', timedSlots: ['08:00'] },
      prescriber: { type: 'EXTERNAL', facilityName: 'BV Bạch Mai', prescriberName: 'BS. Trần Thị B' },
    })
    await waitFor(() => expect(onSaved).toHaveBeenCalled())
    expect(onSaved.mock.calls[0][0]).toContain('Đã ngừng: 33 Amlodipin')
    expect(onDone).toHaveBeenCalled()
  })

})

describe('NewPrescriptionPanel – báo lỗi tại ô', () => {
  it('thieuHoacSai_toDoVaBaoLoiNgayTaiO', async () => {
    await open()
    fireEvent.change(screen.getByLabelText('Tên thuốc dòng 1'), { target: { value: 'Amlodipin' } })
    fireEvent.change(screen.getByLabelText('Liều dòng 1'), { target: { value: '0' } })
    fireEvent.change(screen.getByLabelText('Giờ dùng dòng 1'), { target: { value: '8h' } })
    fireEvent.change(screen.getByLabelText('Dùng đến ngày dòng 1'), { target: { value: plusDays(todayVN(), -1) } })
    fireEvent.click(screen.getByRole('button', { name: 'Tiếp tục' }))
    fireEvent.click(screen.getByRole('button', { name: 'Lưu đơn mới và dùng ngay' }))

    for (const label of ['Cơ sở kê đơn *', 'Bác sĩ kê đơn *', 'Liều dòng 1', 'Giờ dùng dòng 1', 'Dùng đến ngày dòng 1']) {
      expect(screen.getByLabelText(label)).toHaveAttribute('aria-invalid', 'true')
    }
    expect(screen.getByLabelText('Ngày kê *')).not.toHaveAttribute('aria-invalid')
    expect(screen.getByText('Nhập cơ sở kê đơn')).toBeTruthy()
    expect(screen.getByText('Nhập bác sĩ kê đơn')).toBeTruthy()
    expect(screen.getByText('Liều phải là số lớn hơn 0')).toBeTruthy()
    expect(screen.getByText('Giờ dạng HH:mm, cách nhau dấu phẩy')).toBeTruthy()
    expect(screen.getByText('Không được trước hôm nay')).toBeTruthy()
    expect(api.calls('POST', '/residents/9/prescriptions/new-prescription')).toHaveLength(0)

    // Sửa ô nào thì ô đó hết đỏ
    fireEvent.change(screen.getByLabelText('Liều dòng 1'), { target: { value: '1' } })
    expect(screen.getByLabelText('Liều dòng 1')).not.toHaveAttribute('aria-invalid')
    expect(screen.queryByText('Liều lớn hơn 0')).toBeNull()
  })

  // Lịch không cho chọn ngày đã qua; gõ tay ngày đã qua, số lượng sai thì báo tại ô và không gửi (D yêu cầu 2026-12-19)
  it('ngayDaQua_biChan_soLuongVaHanDungSai_baoTaiO', async () => {
    await open()
    const today = todayVN()
    expect(screen.getByLabelText('Dùng đến ngày dòng 1')).toHaveAttribute('min', today)
    expect(screen.getByLabelText('Hạn dùng dòng 1')).toHaveAttribute('min', today)
    fireEvent.change(screen.getByLabelText('Tên thuốc dòng 1'), { target: { value: 'Amlodipin' } })
    fireEvent.change(screen.getByLabelText('Số lượng dòng 1'), { target: { value: '0' } })
    fireEvent.change(screen.getByLabelText('Hạn dùng dòng 1'), { target: { value: plusDays(today, -1) } })
    fireEvent.click(screen.getByRole('button', { name: 'Tiếp tục' }))
    fireEvent.click(screen.getByRole('button', { name: 'Lưu đơn mới và dùng ngay' }))
    expect(screen.getByLabelText('Số lượng dòng 1')).toHaveAttribute('aria-invalid', 'true')
    expect(screen.getByLabelText('Hạn dùng dòng 1')).toHaveAttribute('aria-invalid', 'true')
    expect(screen.getByText('Nhập số lớn hơn 0')).toBeTruthy()
    expect(screen.getByText('Thuốc đã hết hạn')).toBeTruthy()
    expect(api.calls('POST', '/residents/9/prescriptions/new-prescription')).toHaveLength(0)
  })

  // Ngày kết thúc chọn thẳng; bỏ dòng gợi ý số ngày dưới ô (tràn sang ô Số lượng giao, D yêu cầu 2026-12-19)
  it('dungDenNgay_khongConDongGoiY_vaKhongConLoaiGiay', async () => {
    await open()
    expect(screen.queryByText('Loại giấy *')).toBeNull()
    const end = plusDays(todayVN(), 4)
    fireEvent.change(screen.getByLabelText('Dùng đến ngày dòng 1'), { target: { value: end } })
    expect(screen.queryByText(/Từ hôm nay đến/)).toBeNull()
  })

  // Phải nhập tất cả các ô mới lưu được; ô nào chưa nhập thì đỏ (D yêu cầu 2026-12-19)
  it('chuaNhapGi_moiOTrongDeuDo_khongGui', async () => {
    await open()
    fireEvent.click(screen.getByRole('button', { name: 'Tiếp tục' }))
    fireEvent.click(screen.getByRole('button', { name: 'Lưu đơn mới và dùng ngay' }))
    for (const label of [
      'Người giao thuốc *',
      'Tải ảnh hoặc PDF đơn thuốc',
      'Tên thuốc dòng 1',
      'Hàm lượng dòng 1',
      'Dùng đến ngày dòng 1',
      'Số lượng dòng 1',
      'Hạn dùng dòng 1',
    ]) {
      expect(screen.getByLabelText(label)).toHaveAttribute('aria-invalid', 'true')
    }
    expect(screen.getByText('Nhập tên thuốc')).toBeTruthy()
    expect(screen.getByText('Nhập người giao thuốc')).toBeTruthy()
    expect(screen.getByText('Tải ảnh hoặc PDF đơn thuốc')).toBeTruthy()
    expect(api.calls('POST', '/residents/9/prescriptions/new-prescription')).toHaveLength(0)
  })
})

describe('NewPrescriptionPanel – đơn gốc', () => {
  it('Q520_taiAnhDonGoc_hienCanhBang_vaGuiMaTepKemYLenh', async () => {
    vi.stubGlobal('URL', Object.assign(URL, { createObjectURL: () => 'blob:don', revokeObjectURL: () => {} }))
    api.on('POST', '/files', json(201, { fileId: 77 }))
    api.on('GET', '/files/77', json(200, {}))
    await open()
    await fill()
    const file = new File(['%PDF'], 'don.pdf', { type: 'application/pdf' })
    fireEvent.change(screen.getByLabelText('Tải ảnh hoặc PDF đơn thuốc'), { target: { files: [file] } })
    const view = await screen.findByRole('button', { name: 'Xem đơn gốc' })
    expect(screen.queryByTitle('Đơn thuốc gốc')).toBeNull()
    fireEvent.click(view)
    expect(screen.getByTitle('Đơn thuốc gốc')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Ẩn đơn gốc' }))
    expect(screen.queryByTitle('Đơn thuốc gốc')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Tiếp tục' }))
    fireEvent.click(screen.getByRole('button', { name: 'Lưu đơn mới và dùng ngay' }))
    await waitFor(() => expect(api.calls('POST', '/residents/9/prescriptions/new-prescription')).toHaveLength(1))
    const body = JSON.parse(api.calls('POST', '/residents/9/prescriptions/new-prescription')[0][1].body)
    expect(body.items[0].prescription.prescriber.prescriptionFileId).toBe(77)
  })

  it('anhDonGoc_phongToThuNho_deDocKhiNhap', async () => {
    vi.stubGlobal('URL', Object.assign(URL, { createObjectURL: () => 'blob:don', revokeObjectURL: () => {} }))
    api.on('POST', '/files', json(201, { fileId: 78 }))
    api.on('GET', '/files/78', json(200, {}))
    await open()
    const file = new File(['img'], 'don.jpg', { type: 'image/jpeg' })
    fireEvent.change(screen.getByLabelText('Tải ảnh hoặc PDF đơn thuốc'), { target: { files: [file] } })
    fireEvent.click(await screen.findByRole('button', { name: 'Xem đơn gốc' }))
    const img = await screen.findByAltText('Ảnh đơn thuốc gốc')
    expect(screen.getByText('100%')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Phóng to đơn' }))
    fireEvent.click(screen.getByRole('button', { name: 'Phóng to đơn' }))
    expect(screen.getByText('150%')).toBeTruthy()
    expect(img.style.width).toBe('150%')
    fireEvent.click(screen.getByRole('button', { name: 'Thu nhỏ đơn' }))
    expect(screen.getByText('125%')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Vừa khung' }))
    expect(screen.getByText('100%')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Thu nhỏ đơn' }).disabled).toBe(true)
  })
})

describe('lineToItem', () => {
  it('Q520_khacHamLuongVoiDanhMuc_guiDungHamLuongDaNhap', () => {
    const header = { facility: 'BV', prescriber: 'BS', date: '2026-12-11' }
    const catalog = [{ id: 5, name: 'Atorvastatin', concentration: '20 mg', active: true }]
    const line = { name: 'Atorvastatin', strength: '10 mg', dose: '1', unit: 'viên', times: '21:00', qty: '', expiry: '' }
    expect(lineToItem(line, header, catalog).prescription).toMatchObject({ customMedicationName: 'Atorvastatin', customConcentration: '10 mg' })
    expect(lineToItem({ ...line, strength: '20 mg' }, header, catalog).prescription.medicationId).toBe(5)
  })

  it('ghiChuVaDungDenNgay_guiDungGhiChuVaNgayKetThuc', () => {
    const header = { facility: 'BV', prescriber: 'BS', date: '2026-12-06' }
    const line = { name: 'Tamiflu', strength: '75mg', dose: '1', unit: 'viên', times: '07:30, 18:30', note: ' sau ăn ', endDate: '2027-01-03', qty: '10', expiry: '' }
    const p = lineToItem(line, header, []).prescription
    expect(p.instructionNote).toBe('sau ăn')
    expect(p.endedAt).toBe('2027-01-03')
    const longTerm = lineToItem({ ...line, note: '', endDate: '' }, header, []).prescription
    expect(longTerm).not.toHaveProperty('instructionNote')
    expect(longTerm).not.toHaveProperty('endedAt')
  })
})

describe('printMedicationList', () => {
  it('Q520_banIn_coMoiThuocDangDung_vaCotYKienBacSiKham', () => {
    const html = medicationListHtml({
      residentName: 'Trần Thị Mai',
      prescriptions: [
        { statusCode: 'ACTIVE', drug: 'Amlodipin 5 mg', dose: '1 viên', type: 'PERIODIC', frequencyText: 'Các mốc giờ: 08:00' },
        { statusCode: 'DISCONTINUED', drug: 'Aspirin', dose: '1 viên', type: 'PERIODIC' },
      ],
    })
    expect(html).toContain('Amlodipin 5 mg')
    expect(html).not.toContain('Aspirin')
    expect(html).toContain('Ý kiến bác sĩ khám')
  })
})
