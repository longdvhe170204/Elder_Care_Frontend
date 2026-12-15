import { beforeEach, describe, expect, it } from 'vitest'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { json, mockRoutes } from '@/test/fetchRoutes'
import { TakeAwayPanel } from './TakeAwayPanel'

// 006 FR-048a (R55-D48): giao thuốc mang theo và nhận lại.

let api
const handover = {
  id: 7,
  status: 'WAITING_RETURN',
  handoverTime: '2026-12-15T02:00:00Z',
  recipient: { type: 'FAMILY_MEMBER', id: 4, fullName: 'Trần Thị Bình' },
  items: [{ prescriptionId: 11, quantity: 3 }],
}

beforeEach(() => {
  api = mockRoutes()
  api.on('GET', '/residents', json(200, { items: [{ id: 5, profileCode: 'NCT-5', personalInfo: { fullName: 'Cụ An' } }] }))
  api.on(
    'GET',
    '/residents/5/medications-to-bring',
    json(200, [
      { prescriptionId: 11, medicationName: 'Amlodipin', dosage: 1, dosageUnit: 'viên', prescriptionType: 'PERIODIC', medicationSource: 'FACILITY', usableBatches: [], totalQuantityNeeded: 3 },
    ]),
  )
  api.on('GET', '/residents/5/medication-handovers', json(200, [handover]))
  api.on('GET', '/residents/5/belongings/family-contacts', json(200, [{ familyMemberId: 4, fullName: 'Trần Thị Bình' }]))
  api.on('POST', '/residents/5/medication-handovers', json(201, null))
  api.on('POST', '/medication-handovers/7/return', json(200, null))
})

async function open() {
  render(<TakeAwayPanel canRecord onSaved={() => {}} />)
  fireEvent.click(await screen.findByRole('button', { name: /Cụ An/ }))
  await screen.findByLabelText('Số lượng giao Amlodipin')
}

describe('TakeAwayPanel', () => {
  it('FR_048a_giaoThuocChoNguoiThanVoiSoLuongCanMang', async () => {
    await open()
    const give = screen.getByRole('button', { name: 'Giao thuốc mang theo' })
    expect(give).toBeDisabled()
    fireEvent.change(await screen.findByLabelText(/^Người nhận/), { target: { value: '4' } })
    fireEvent.click(give)

    await waitFor(() => expect(api.calls('POST', '/residents/5/medication-handovers')).toHaveLength(1))
    expect(JSON.parse(api.calls('POST', '/residents/5/medication-handovers')[0][1].body)).toEqual({
      recipient: { type: 'FAMILY_MEMBER', id: 4, fullName: 'Trần Thị Bình' },
      items: [{ prescriptionId: 11, quantity: 3 }],
    })
  })

  it('FR_048a_nhanLaiKhongCanThuocNaoThiPhaiGhiLyDo', async () => {
    await open()
    fireEvent.change(screen.getByLabelText('Nhận lại Amlodipin'), { target: { value: '0' } })
    const take = screen.getByRole('button', { name: 'Nhận lại thuốc' })
    expect(take).toBeDisabled()
    fireEvent.change(screen.getByLabelText(/^Lý do không còn thuốc/), { target: { value: 'Đã dùng hết' } })
    fireEvent.click(take)

    await waitFor(() => expect(api.calls('POST', '/medication-handovers/7/return')).toHaveLength(1))
    expect(JSON.parse(api.calls('POST', '/medication-handovers/7/return')[0][1].body)).toEqual({
      items: [{ prescriptionId: 11, quantity: 0 }],
      reason: 'Đã dùng hết',
    })
  })
})
