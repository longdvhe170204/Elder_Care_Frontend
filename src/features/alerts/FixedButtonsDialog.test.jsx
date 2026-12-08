import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { json, mockRoutes } from '@/test/fetchRoutes'
import { FixedButtonsEntry } from './FixedButtonsDialog'

// Nút khẩn cấp cố định (BF-06): Quản lý viện xem, thêm, tắt nút trên trang Cảnh báo; khóa nút chỉ hiện một lần.

let api

const LIST = {
  buttons: [{ id: 2, floorAreaId: 9, floorName: 'Tầng 2, Nhà A', locationLabel: 'Phòng khách', active: true }],
  floors: [{ id: 9, name: 'Tầng 2, Nhà A' }],
}

beforeEach(() => {
  api = mockRoutes()
  api.on('GET', '/alert-buttons', json(200, LIST))
})

afterEach(() => vi.unstubAllGlobals())

async function openDialog() {
  api.on('GET', '/me', json(200, { roles: ['AC-01'] }))
  render(<FixedButtonsEntry />)
  fireEvent.click(await screen.findByRole('button', { name: 'Nút khẩn cấp' }))
  await screen.findByText('Phòng khách')
}

describe('FixedButtonsEntry', () => {
  it('BR_47_vaiTroKhac_khongCoNutQuanLy', async () => {
    api.on('GET', '/me', json(200, { roles: ['AC-04'] }))
    render(<FixedButtonsEntry />)
    await waitFor(() => expect(api.calls('GET', '/me')).toHaveLength(1))
    expect(screen.queryByRole('button', { name: 'Nút khẩn cấp' })).toBeNull()
  })

  it('BR_47_themNut_hienKhoaMotLan', async () => {
    api.on('POST', '/alert-buttons', json(201, { id: 3, key: 'khoa-thu' }))
    await openDialog()
    fireEvent.change(screen.getByLabelText('Tầng'), { target: { value: '9' } })
    fireEvent.change(screen.getByLabelText('Vị trí đặt nút'), { target: { value: 'Hành lang' } })
    fireEvent.click(screen.getByRole('button', { name: 'Thêm nút' }))
    expect(await screen.findByText('khoa-thu')).toBeTruthy()
    expect(JSON.parse(api.calls('POST', '/alert-buttons')[0][1].body)).toEqual({
      floorAreaId: 9,
      locationLabel: 'Hành lang',
    })
  })

  it('BR_47_tatNut_guiTrangThaiMoi', async () => {
    api.on('PUT', '/alert-buttons/2', new Response(null, { status: 204 }))
    await openDialog()
    fireEvent.click(screen.getByRole('button', { name: 'Tắt' }))
    await waitFor(() => expect(api.calls('PUT', '/alert-buttons/2')).toHaveLength(1))
    expect(JSON.parse(api.calls('PUT', '/alert-buttons/2')[0][1].body)).toEqual({ active: false })
  })
})
