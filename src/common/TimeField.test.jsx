import { describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import { useState } from 'react'
import { TimeField } from './TimeField'

// Ô giờ dùng chung (chủ dự án yêu cầu 2026-11-29): thay được ô type="time" của trình duyệt. Ô hiện chữ đang gõ, nhưng chỉ
// báo ra ngoài giờ HH:MM hợp lệ hoặc rỗng, như ô của trình duyệt
function Harness({ onChange, initial = '' }) {
  const [value, setValue] = useState(initial)
  return (
    <>
      <label htmlFor="t">Giờ</label>
      <TimeField
        id="t"
        value={value}
        onChange={(v) => {
          onChange(v)
          setValue(v)
        }}
      />
      <button type="button" onClick={() => setValue('')}>
        Xóa
      </button>
    </>
  )
}

describe('TimeField', () => {
  it('chiBaoGioHopLe_khiDangGoDoThiRong', () => {
    const onChange = vi.fn()
    render(<Harness onChange={onChange} />)
    const input = screen.getByLabelText('Giờ')

    fireEvent.change(input, { target: { value: '9' } })
    expect(input).toHaveValue('09:')
    expect(onChange).not.toHaveBeenCalled()

    fireEvent.change(input, { target: { value: '09:30' } })
    expect(onChange).toHaveBeenLastCalledWith('09:30')

    fireEvent.change(input, { target: { value: '09:3' } })
    expect(input).toHaveValue('09:3')
    expect(onChange).toHaveBeenLastCalledWith('')
  })

  it('giaTriBenNgoaiDoi_oHienTheo', () => {
    render(<Harness onChange={vi.fn()} initial="07:15" />)
    const input = screen.getByLabelText('Giờ')
    expect(input).toHaveValue('07:15')

    fireEvent.click(screen.getByRole('button', { name: 'Xóa' }))
    expect(input).toHaveValue('')
  })

  it('roiODangGoDo_baoSai', () => {
    render(<Harness onChange={vi.fn()} />)
    const input = screen.getByLabelText('Giờ')
    fireEvent.change(input, { target: { value: '1' } })
    fireEvent.blur(input)
    expect(input).toHaveAttribute('aria-invalid', 'true')
  })
})
