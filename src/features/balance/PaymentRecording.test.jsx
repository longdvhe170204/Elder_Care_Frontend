import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, within } from '@testing-library/react'
import { json, mockRoutes, problem } from '@/test/fetchRoutes'
import { PaymentRecording } from './PaymentRecording'

// 017 T015 (US2, US3; FR-005 → FR-007; quickstart Q4 → Q6): tìm hồ sơ theo mã nộp tiền rồi ghi nhận tiền nộp bằng popup dùng
// chung (Q-484; chi tiết popup ở PaymentSheet.test.jsx).

const BALANCE = {
  residentId: 41,
  paymentCode: 'NCT7K2M9XA',
  balance: 0,
  depositBalance: 0,
  status: 'NORMAL',
  depositStatus: 'NOT_SATISFIED',
}

let api

beforeEach(() => {
  api = mockRoutes()
  api.on('GET', '/balances/by-payment-code', json(200, BALANCE))
  // Hồ sơ đúng dạng api-001: họ tên nằm trong personalInfo
  api.on('GET', '/residents/41', json(200, { id: 41, personalInfo: { fullName: 'Nguyễn Thị Lan' } }))
})

afterEach(() => {
  vi.unstubAllGlobals()
})

function type(label, value) {
  fireEvent.change(screen.getByLabelText(label), { target: { value } })
}

function body(call) {
  return JSON.parse(call[1].body)
}

async function find() {
  render(<PaymentRecording />)
  type('Mã nộp tiền', 'nct7k2-m9xa')
  fireEvent.click(screen.getByRole('button', { name: 'Tìm hồ sơ' }))
  await screen.findByText('Nguyễn Thị Lan')
}

describe('PaymentRecording', () => {
  // Q-484: tìm hồ sơ rồi mở popup "Ghi nhận tiền nộp" dùng chung; tiền mặt một lệnh, không có hợp đồng thì vào số dư
  it('Q484_timTheoMa_moPopupDungChung_tienMatVaoSoDu', async () => {
    api.on('GET', '/residents/41/balance', json(200, BALANCE))
    api.on('GET', '/contracts', json(200, []))
    api.on(
      'POST',
      '/residents/41/cash-payments',
      json(201, { transactions: [], balance: { ...BALANCE, balance: 5_000_000 } }),
    )
    await find()
    expect(api.calls('GET', '/balances/by-payment-code')[0][0]).toContain('code=nct7k2-m9xa')
    fireEvent.click(screen.getByRole('button', { name: 'Ghi nhận tiền nộp' }))

    const dialog = await screen.findByRole('dialog')
    fireEvent.change(await within(dialog).findByLabelText(/^Số tiền nhận/), { target: { value: '5000000' } })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Tiền mặt' }))
    fireEvent.change(within(dialog).getByLabelText(/^Người nộp/), { target: { value: 'Lê Văn Hải' } })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Ghi nhận tiền' }))

    expect(await screen.findByText(/Đã ghi nhận 5.000.000 đ. Số dư mới/)).toBeInTheDocument()
    expect(body(api.calls('POST', '/residents/41/cash-payments')[0])).toMatchObject({
      lines: [{ ledger: 'BALANCE', amount: 5_000_000 }],
      payerName: 'Lê Văn Hải',
    })
  })

  it('FR_007_maSai_baoKhongTimThay', async () => {
    api.on('GET', '/balances/by-payment-code', problem(404, 'NOT_FOUND'))
    render(<PaymentRecording />)
    type('Mã nộp tiền', 'NCT0000001')
    fireEvent.click(screen.getByRole('button', { name: 'Tìm hồ sơ' }))
    expect(await screen.findByText(/Không tìm thấy hồ sơ với mã này/)).toBeInTheDocument()
  })

  // Audit luồng tiếp nhận 2026-11-18: mở từ bước Đặt cọc của Hồ sơ tiếp nhận thì chọn sẵn người cao tuổi
  it('audit_moTuHoSoTiepNhan_chonSanNguoiCaoTuoi', async () => {
    api.on('GET', '/residents/41/balance', json(200, BALANCE))
    render(<PaymentRecording residentId={41} />)
    expect(await screen.findByText('Nguyễn Thị Lan')).toBeInTheDocument()
    expect(api.calls('GET', '/balances/by-payment-code')).toHaveLength(0)
  })
})
