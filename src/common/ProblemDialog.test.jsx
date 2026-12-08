import { describe, expect, it } from 'vitest'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { ProblemDialog } from './ProblemDialog'

// Góp ý demo BF-10 (2026-12-06, E): lỗi lệnh ở màn của E hiện bằng hộp thoại giữa màn thay khung trong trang
const problem = (detail) => ({
  title: 'Chưa thực hiện được',
  detail,
  unmetConditions: [{ code: 'A', description: 'Bảng kỳ cuối chưa chốt' }],
})

describe('ProblemDialog', () => {
  it('khongCoLoi_khongHienGi', () => {
    render(<ProblemDialog problem={null} />)
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('coLoi_hienHopThoai_dongDuoc_loiMoiMoLai', async () => {
    const { rerender } = render(<ProblemDialog problem={problem('Chưa qua ngày cuối của bảng')} />)
    const dialog = await screen.findByRole('dialog', { name: 'Chưa thực hiện được' })
    expect(dialog).toHaveTextContent('Chưa qua ngày cuối của bảng')
    expect(dialog).toHaveTextContent('Bảng kỳ cuối chưa chốt')

    fireEvent.click(screen.getByRole('button', { name: 'Đóng' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())

    rerender(<ProblemDialog problem={problem('Yêu cầu không còn chờ xử lý')} />)
    expect(await screen.findByRole('dialog')).toHaveTextContent('Yêu cầu không còn chờ xử lý')
  })

  it('tieuDeRieng_vaNoiDungThem', async () => {
    render(
      <ProblemDialog problem={problem('Dữ liệu đã đổi')} title="Không lưu được">
        <p>Giá trị mới: 5</p>
      </ProblemDialog>,
    )
    const dialog = await screen.findByRole('dialog', { name: 'Không lưu được' })
    expect(dialog).toHaveTextContent('Giá trị mới: 5')
  })
})
