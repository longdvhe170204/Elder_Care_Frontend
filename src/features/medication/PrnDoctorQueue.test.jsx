import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { json, mockRoutes } from '@/test/fetchRoutes'
import { PrnDoctorQueue } from './PrnDoctorQueue'

// Q-504: Bác sĩ xác nhận lại lần dùng thuốc khi cần đã đồng ý (api-006 prn-administrations/awaiting-doctor-confirmation,
// doctor-confirmation).

let api

beforeEach(() => {
  api = mockRoutes()
  api.on('GET', '/prn-administrations/awaiting-doctor-confirmation', json(200, [
    { id: 41, prescriptionId: 7, residentId: 9, administeredAt: '2026-12-08T03:00:00Z', reason: 'Sốt', measurements: [{ code: 'BODY_TEMPERATURE', value: 37.8 }], administeredBy: 'ĐD Hoa', doctorAgreementReason: 'CONDITION_NOT_MET' },
  ]))
  api.on('GET', '/residents/9', json(200, { id: 9, personalInfo: { fullName: 'Trần Thị Mai' } }))
  api.on('POST', '/prescriptions/7/prn-administrations/41/doctor-confirmation', json(201, {}))
})

afterEach(() => vi.unstubAllGlobals())

describe('PrnDoctorQueue', () => {
  it('Q504_hienLanDungChoXacNhan_vaXacNhanMotLanBam', async () => {
    const onSaved = vi.fn()
    render(<PrnDoctorQueue onSaved={onSaved} />)
    expect(await screen.findByText(/Trần Thị Mai/)).toBeTruthy()
    expect(screen.getByText(/Nhiệt độ 37.8 °C/)).toBeTruthy()
    expect(screen.getByText(/Chỉ số không đạt điều kiện dùng/)).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Xác nhận phù hợp hướng dẫn' }))
    await waitFor(() => expect(api.calls('POST', '/prescriptions/7/prn-administrations/41/doctor-confirmation')).toHaveLength(1))
    await waitFor(() => expect(onSaved).toHaveBeenCalled())
  })
})
