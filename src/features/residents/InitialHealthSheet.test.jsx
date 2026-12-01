import { beforeEach, describe, expect, it } from 'vitest'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { json, mockRoutes, problem } from '@/test/fetchRoutes'
import { InitialHealthSheet } from './InitialHealthSheet'

// Sức khỏe ban đầu mở từ Hồ sơ tiếp nhận. Q-476 (chủ dự án chốt 2026-11-30): không có nút xác nhận, không có nhãn "chưa
// kiểm chứng", gộp ô nhu cầu phục hồi chức năng vào ô ghi chú nhu cầu. Ô Dị nguyên (chủ dự án yêu cầu 2026-11-30): một ô
// gõ tự do kèm gợi ý; trùng tên mục danh mục thì gửi allergenId, không trùng thì gửi freeText và hiện câu cảnh báo.

let api

beforeEach(() => {
  api = mockRoutes()
  api.on('GET', '/residents/7/initial-health-record', problem(404, 'NOT_FOUND'))
  api.on('GET', '/residents/7/health-items', json(200, []))
  api.on('GET', '/catalogs/allergens', json(200, [{ id: 3, name: 'Penicillin', status: 'ACTIVE' }]))
  api.on('GET', '/catalogs/allergy-severities', json(200, [{ id: 2, name: 'Trung bình' }]))
  api.on('GET', '/catalogs/information-sources', json(200, [{ id: 4, name: 'Người thân' }]))
  api.on('POST', '/residents/7/health-items', json(201, { item: { id: 1 }, warnings: [] }))
})

function open(allowedCommands = ['WRITE_INITIAL_HEALTH_RECORD', 'RECORD_HEALTH_ITEM']) {
  render(
    <InitialHealthSheet
      residentId={7}
      residentName="Bà Lan"
      allowedCommands={allowedCommands}
      onClose={() => {}}
      onDone={() => {}}
    />,
  )
}

async function startAllergy() {
  fireEvent.click(await screen.findByRole('button', { name: 'Dị ứng' }))
}

function finishAllergy() {
  fireEvent.click(screen.getByRole('button', { name: 'Trung bình' }))
  fireEvent.click(screen.getByRole('button', { name: 'Người thân' }))
  fireEvent.click(screen.getByRole('button', { name: 'Ghi mục' }))
}

describe('InitialHealthSheet', () => {
  it('Q_476_khongCoNutXacNhan_vaGopOPhucHoi', async () => {
    open()

    expect(await screen.findByRole('button', { name: 'Lưu' })).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Xác nhận hồ sơ' })).toBeNull()
    expect(screen.queryByText('Nhu cầu phục hồi chức năng')).toBeNull()
    expect(screen.getByText('Ghi chú nhu cầu chăm sóc, phục hồi ban đầu')).toBeTruthy()
  })

  it('diNguyen_trungTenDanhMuc_guiAllergenId', async () => {
    open()
    await startAllergy()

    expect(screen.queryByRole('button', { name: 'Nhập tay' })).toBeNull()
    fireEvent.change(screen.getByLabelText(/Chất gây dị ứng/), { target: { value: 'penicillin' } })
    expect(screen.queryByText('Không kiểm tra tự động với thuốc và món ăn')).toBeNull()
    finishAllergy()

    await waitFor(() => expect(api.calls('POST', '/residents/7/health-items')).toHaveLength(1))
    const body = JSON.parse(api.calls('POST', '/residents/7/health-items')[0][1].body)
    expect(body).toMatchObject({ type: 'ALLERGY', allergenId: 3 })
    expect(body.freeText).toBeUndefined()
  })

  it('diNguyen_khongTrungDanhMuc_guiFreeText_vaBaoKhongKiemTraTuDong', async () => {
    open()
    await startAllergy()

    fireEvent.change(screen.getByLabelText(/Chất gây dị ứng/), { target: { value: 'Hải sản có vỏ' } })
    expect(screen.getByText('Không kiểm tra tự động với thuốc và món ăn')).toBeTruthy()
    finishAllergy()

    await waitFor(() => expect(api.calls('POST', '/residents/7/health-items')).toHaveLength(1))
    const body = JSON.parse(api.calls('POST', '/residents/7/health-items')[0][1].body)
    expect(body).toMatchObject({ type: 'ALLERGY', freeText: 'Hải sản có vỏ' })
    expect(body.allergenId).toBeUndefined()
  })
})
