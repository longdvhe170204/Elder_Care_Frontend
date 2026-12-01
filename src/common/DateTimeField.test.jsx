import { describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import { useState } from 'react'
import { DateTimeField } from './DateTimeField'

// Mục 2 việc để sau BF-01: ô ngày giờ dùng chung thay ô datetime-local (trình duyệt hiện SA/CH, mm/dd theo ngôn ngữ máy):
// ô ngày DD/MM/YYYY và ô giờ HH:MM 24 giờ; giá trị yyyy-MM-ddTHH:mm như ô datetime-local, onChange nhận đối tượng kiểu sự
// kiện ({ target: { value } }) để thay ô cũ ít sửa nhất. Thiếu một nửa thì giá trị là "". Không tự điền sẵn (Q-307).

function Harness({ initial = '', onValue = () => {} }) {
  const [value, setValue] = useState(initial)
  return (
    <>
      <label htmlFor="when">Bắt đầu</label>
      <DateTimeField
        id="when"
        value={value}
        onChange={(e) => {
          setValue(e.target.value)
          onValue(e.target.value)
        }}
      />
      <output data-testid="value">{value}</output>
    </>
  )
}

describe('DateTimeField', () => {
  it('hienGiaTriISO_thanhNgayVaGio', () => {
    render(<Harness initial="2026-11-20T08:05" />)
    expect(screen.getByLabelText('Bắt đầu')).toHaveValue('20/11/2026')
    expect(screen.getByLabelText('Giờ')).toHaveValue('08:05')
  })

  it('goDuNgayVaGio_moiPhatGiaTri_thieuMotNuaThiRong', () => {
    const onValue = vi.fn()
    render(<Harness onValue={onValue} />)
    fireEvent.change(screen.getByLabelText('Bắt đầu'), { target: { value: '21112026' } })
    expect(screen.getByLabelText('Bắt đầu')).toHaveValue('21/11/2026')
    expect(screen.getByTestId('value')).toHaveTextContent('')
    fireEvent.change(screen.getByLabelText('Giờ'), { target: { value: '930' } })
    expect(screen.getByTestId('value')).toHaveTextContent('2026-11-21T09:30')
    fireEvent.change(screen.getByLabelText('Giờ'), { target: { value: '' } })
    expect(onValue).toHaveBeenLastCalledWith('')
  })

  // Dán (hoặc test gửi) chuỗi yyyy-MM-ddTHH:mm vào ô ngày thì tách đủ ngày và giờ
  it('danChuoiISO_vaoONgay_tachNgayGio', () => {
    render(<Harness />)
    fireEvent.change(screen.getByLabelText('Bắt đầu'), { target: { value: '2026-11-22T14:00' } })
    expect(screen.getByTestId('value')).toHaveTextContent('2026-11-22T14:00')
    expect(screen.getByLabelText('Bắt đầu')).toHaveValue('22/11/2026')
    expect(screen.getByLabelText('Giờ')).toHaveValue('14:00')
  })

  it('giaTriBenNgoaiXoa_thiOXoaTheo', () => {
    const { rerender } = render(<DateTimeField id="x" aria-label="Lúc" value="2026-11-20T08:00" onChange={() => {}} />)
    rerender(<DateTimeField id="x" aria-label="Lúc" value="" onChange={() => {}} />)
    expect(screen.getByLabelText('Lúc')).toHaveValue('')
    expect(screen.getByLabelText('Giờ, Lúc')).toHaveValue('')
  })
})
