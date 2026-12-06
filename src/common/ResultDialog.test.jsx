import { describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import { ResultDialog } from './ResultDialog'

// Góp ý demo BF-10 (2026-12-06, E): kết quả lệnh ở màn của E hiện bằng hộp thoại giữa màn thay dòng trong trang
describe('ResultDialog', () => {
  it('dong_khiKhongMo_khongHienGi', () => {
    render(<ResultDialog open={false} onClose={vi.fn()}>Đã lưu.</ResultDialog>)
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('mo_hienTieuDeNoiDung_bamDongGoiOnClose', async () => {
    const onClose = vi.fn()
    render(
      <ResultDialog open onClose={onClose}>
        <p>Đã xử lý 2 khoản.</p>
      </ResultDialog>,
    )
    const dialog = await screen.findByRole('dialog', { name: 'Đã thực hiện' })
    expect(dialog).toHaveTextContent('Đã xử lý 2 khoản.')
    fireEvent.click(screen.getByRole('button', { name: 'Đóng' }))
    expect(onClose).toHaveBeenCalledOnce()
  })

  it('tieuDeRieng', async () => {
    render(
      <ResultDialog open title="Đã gom chi phí" onClose={vi.fn()}>
        Lập 3 khoản.
      </ResultDialog>,
    )
    expect(await screen.findByRole('dialog', { name: 'Đã gom chi phí' })).toHaveTextContent('Lập 3 khoản.')
  })
})
