import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, within } from '@testing-library/react'
import { json, mockRoutes } from '@/test/fetchRoutes'
import { PaymentSheet } from './PaymentSheet'

// Q-484 (chủ dự án chốt 2026-12-01): một form ghi nhận tiền nộp cho tiền ban đầu và tiền hằng tháng; một ô số tiền, lấp đủ cọc
// còn thiếu trước, còn lại vào số dư; tiền mặt, chuyển khoản đều một lệnh; chuyển khoản nộp bill (Q-483)

let api

beforeEach(() => {
  api = mockRoutes()
})

afterEach(() => {
  vi.unstubAllGlobals()
})

const body = (call) => JSON.parse(call[1].body)
const valueOf = (summary, label) => within(summary).getByText(label).nextSibling

function open(props) {
  const onDone = vi.fn()
  render(
    <PaymentSheet
      residentId={5}
      residentName="Lý Văn Châu"
      residentCode="NCT-2026-009110"
      onClose={vi.fn()}
      onDone={onDone}
      {...props}
    />,
  )
  return onDone
}

describe('PaymentSheet', () => {
  it('banDau_tongCocVaUngTruoc_chuyenKhoanMotLenhHaiDongCungBill', async () => {
    api.on(
      'GET',
      '/residents/5/balance',
      json(200, {
        paymentCode: 'NCTQG0BHWP',
        depositBalance: 0,
        balance: 0,
        depositRequired: 27_000_000,
        advanceRequired: 27_000_000,
      }),
    )
    api.on('POST', '/files', json(201, { fileId: 91 }))
    api.on('POST', '/residents/5/bank-transfer-payments', json(201, { transactions: [], balance: {} }))
    const onDone = open({ mode: 'initial' })

    const summary = await screen.findByLabelText('Số cần thu')
    expect(valueOf(summary, 'Tiền cọc còn thiếu')).toHaveTextContent('27.000.000 đ')
    expect(valueOf(summary, 'Ứng trước tháng đầu còn thiếu')).toHaveTextContent('27.000.000 đ')
    expect(valueOf(summary, 'Tổng cần thu')).toHaveTextContent('54.000.000 đ')
    expect(screen.getByLabelText(/^Số tiền nhận/)).toHaveValue('54.000.000')
    expect(screen.getByText('Vào sổ cọc 27.000.000 đ · Vào số dư 27.000.000 đ')).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Chuyển khoản' }))
    fireEvent.change(screen.getByLabelText(/^Bill chuyển khoản/), {
      target: { files: [new File(['x'], 'bill.jpg', { type: 'image/jpeg' })] },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Ghi nhận tiền' }))

    await vi.waitFor(() => expect(onDone).toHaveBeenCalled())
    expect(body(api.calls('POST', '/residents/5/bank-transfer-payments')[0])).toMatchObject({
      lines: [
        { ledger: 'DEPOSIT', amount: 27_000_000 },
        { ledger: 'BALANCE', amount: 27_000_000 },
      ],
      billFileId: 91,
    })
  })

  it('banDau_nopThieu_tienMatMotLenh_lapCocTruoc', async () => {
    api.on(
      'GET',
      '/residents/5/balance',
      json(200, {
        paymentCode: 'NCTQG0BHWP',
        depositBalance: 0,
        balance: 0,
        depositRequired: 27_000_000,
        advanceRequired: 27_000_000,
      }),
    )
    api.on('POST', '/residents/5/cash-payments', json(201, { transactions: [], balance: {} }))
    const onDone = open({ mode: 'initial' })

    fireEvent.change(await screen.findByLabelText(/^Số tiền nhận/), { target: { value: '40000000' } })
    expect(screen.getByText('Vào sổ cọc 27.000.000 đ · Vào số dư 13.000.000 đ')).toBeInTheDocument()
    expect(screen.getByText('Còn thiếu 14.000.000 đ so với tổng cần thu')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Tiền mặt' }))
    fireEvent.change(screen.getByLabelText(/^Người nộp/), { target: { value: 'Lý Văn Bỏ' } })
    fireEvent.click(screen.getByRole('button', { name: 'Ghi nhận tiền' }))

    await vi.waitFor(() => expect(onDone).toHaveBeenCalled())
    const calls = api.calls('POST', '/residents/5/cash-payments')
    expect(calls).toHaveLength(1)
    expect(body(calls[0])).toMatchObject({
      lines: [
        { ledger: 'DEPOSIT', amount: 27_000_000 },
        { ledger: 'BALANCE', amount: 13_000_000 },
      ],
      payerName: 'Lý Văn Bỏ',
    })
  })

  it('hangThang_dienSanSoConNo_vaoSoDu', async () => {
    api.on(
      'GET',
      '/residents/5/balance',
      json(200, {
        paymentCode: 'NCTQG0BHWP',
        depositBalance: 27_000_000,
        balance: -8_500_000,
        depositRequired: 27_000_000,
        advanceRequired: 27_000_000,
      }),
    )
    open({ mode: 'regular' })

    const summary = await screen.findByLabelText('Số cần thu')
    expect(within(summary).queryByText('Tiền cọc còn thiếu')).toBeNull()
    expect(valueOf(summary, 'Còn nợ')).toHaveTextContent('8.500.000 đ')
    expect(screen.getByLabelText(/^Số tiền nhận/)).toHaveValue('8.500.000')
    expect(screen.getByText('Vào số dư 8.500.000 đ')).toBeInTheDocument()
    // Q-485: Kế toán không đọc hợp đồng, số cần thu lấy ở sổ số dư
    expect(api.calls('GET', '/contracts')).toHaveLength(0)
  })

  // Q-499 (chủ dự án chốt 2026-12-04, test BF-16): số dư còn dương nhưng chưa đủ trả chi phí chưa chốt (tình trạng Còn nợ
  // theo BR-M11-13) thì điền sẵn phần thiếu so với chi phí chưa chốt, trước đây điền 0
  it('Q499_hangThang_soDuDuongChuaDuChiPhiChuaChot_dienSanPhanThieu', async () => {
    api.on(
      'GET',
      '/residents/5/balance',
      json(200, {
        depositBalance: 27_000_000,
        balance: 27_000_000,
        unfinalizedTotal: 54_000_000,
        depositRequired: 27_000_000,
      }),
    )
    open({ mode: 'regular' })

    const summary = await screen.findByLabelText('Số cần thu')
    expect(valueOf(summary, 'Số dư hiện tại')).toHaveTextContent('27.000.000 đ')
    expect(valueOf(summary, 'Chi phí chưa chốt')).toHaveTextContent('54.000.000 đ')
    expect(within(summary).queryByText('Còn nợ')).toBeNull()
    expect(valueOf(summary, 'Tổng cần thu')).toHaveTextContent('27.000.000 đ')
    expect(screen.getByLabelText(/^Số tiền nhận/)).toHaveValue('27.000.000')
  })

  it('Q499_hangThang_soDuAmVaChiPhiChuaChot_congCaHai', async () => {
    api.on(
      'GET',
      '/residents/5/balance',
      json(200, { depositBalance: 0, balance: -8_500_000, unfinalizedTotal: 10_000_000, depositRequired: 5_000_000 }),
    )
    open({ mode: 'regular' })

    const summary = await screen.findByLabelText('Số cần thu')
    expect(valueOf(summary, 'Còn nợ')).toHaveTextContent('8.500.000 đ')
    expect(valueOf(summary, 'Tổng cần thu')).toHaveTextContent('23.500.000 đ')
    expect(screen.getByText('Vào sổ cọc 5.000.000 đ · Vào số dư 18.500.000 đ')).toBeInTheDocument()
  })
})
