import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { json, mockRoutes, problem } from '@/test/fetchRoutes'
import { NewPrescriptionPanel } from './NewPrescriptionPanel'
import { medicationListHtml } from './printMedicationList'
import { lineToItem } from './newPrescription'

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

function fill() {
  fireEvent.change(screen.getByLabelText('Cơ sở kê đơn *'), { target: { value: 'BV Bạch Mai' } })
  fireEvent.change(screen.getByLabelText('Bác sĩ kê đơn *'), { target: { value: 'BS. Trần Thị B' } })
  fireEvent.change(screen.getByLabelText('Tên thuốc dòng 1'), { target: { value: 'Amlodipin' } })
  fireEvent.change(screen.getByLabelText('Liều dòng 1'), { target: { value: '2' } })
  fireEvent.change(screen.getByLabelText('Số lượng dòng 1'), { target: { value: '60' } })
}

describe('NewPrescriptionPanel', () => {
  it('Q520_thieuYKienThuocKhiCan_khongGui', async () => {
    await open()
    fill()
    fireEvent.click(screen.getByRole('button', { name: 'Lưu đơn mới và dùng ngay' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Chọn Tiếp tục hoặc Ngừng')
    expect(api.calls('POST', '/residents/9/prescriptions/new-prescription')).toHaveLength(0)
  })

  it('Q520_luuDonMoi_guiCaDon_yKienThuocKhiCan_vaBaoNgung', async () => {
    const { onSaved, onDone } = await open()
    fill()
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

  it('Q520_trungHoatChat_ghiLyDoTheoDong_roiGuiLai', async () => {
    api.on(
      'POST',
      '/residents/9/prescriptions/new-prescription',
      problem(409, 'ISSUES_REQUIRE_CONFIRMATION', {
        issues: [{ issueCode: 'DUP-1', issueType: 'DUPLICATE_ACTIVE_INGREDIENT', activeIngredient: 'Amlodipin', lineNumber: 1 }],
      }),
    )
    await open()
    fill()
    fireEvent.click(screen.getByRole('button', { name: 'Ngừng' }))
    fireEvent.click(screen.getByRole('button', { name: 'Lưu đơn mới và dùng ngay' }))
    expect(await screen.findByText(/Dòng 1: Trùng hoạt chất Amlodipin/)).toBeTruthy()
  })
})

describe('NewPrescriptionPanel – đơn gốc', () => {
  it('Q520_taiAnhDonGoc_hienCanhBang_vaGuiMaTepKemYLenh', async () => {
    vi.stubGlobal('URL', Object.assign(URL, { createObjectURL: () => 'blob:don', revokeObjectURL: () => {} }))
    api.on('POST', '/files', json(201, { fileId: 77 }))
    api.on('GET', '/files/77', json(200, {}))
    await open()
    fill()
    const file = new File(['%PDF'], 'don.pdf', { type: 'application/pdf' })
    fireEvent.change(screen.getByLabelText('Tải ảnh hoặc PDF đơn thuốc'), { target: { files: [file] } })
    expect(await screen.findByTitle('Đơn thuốc gốc')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Tiếp tục' }))
    fireEvent.click(screen.getByRole('button', { name: 'Lưu đơn mới và dùng ngay' }))
    await waitFor(() => expect(api.calls('POST', '/residents/9/prescriptions/new-prescription')).toHaveLength(1))
    const body = JSON.parse(api.calls('POST', '/residents/9/prescriptions/new-prescription')[0][1].body)
    expect(body.items[0].prescription.prescriber.prescriptionFileId).toBe(77)
  })
})

describe('lineToItem', () => {
  it('Q520_khacHamLuongVoiDanhMuc_guiDungHamLuongDaNhap', () => {
    const header = { facility: 'BV', prescriber: 'BS', date: '2026-12-11', source: 'Đơn thuốc khám ngoài' }
    const catalog = [{ id: 5, name: 'Atorvastatin', concentration: '20 mg', active: true }]
    const line = { name: 'Atorvastatin', strength: '10 mg', dose: '1', unit: 'viên', times: '21:00', qty: '', expiry: '' }
    expect(lineToItem(line, header, catalog).prescription).toMatchObject({ customMedicationName: 'Atorvastatin', customConcentration: '10 mg' })
    expect(lineToItem({ ...line, strength: '20 mg' }, header, catalog).prescription.medicationId).toBe(5)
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
