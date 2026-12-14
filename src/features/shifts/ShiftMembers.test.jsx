import { expect, it } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import { ShiftMembers } from './ShiftMembers'

const STAFF = [
  { id: 1, fullName: 'Trần Văn Bảo', position: 'Nhân viên chăm sóc' },
  { id: 2, fullName: 'Lê Thu Hà', position: 'Điều dưỡng' },
  { id: 3, fullName: 'An Thị Lan', position: 'Nhân viên chăm sóc' },
  { id: 4, fullName: 'Ngô Minh Đức', position: 'Bác sĩ' },
  { id: 5, fullName: 'Đỗ Hoàng', position: 'Điều dưỡng' },
]

it('gomTheoChucDanh_phuTrachVaBacSiTrucLenDau_daoNhomTheoThuTuVaiTro', () => {
  render(
    <ShiftMembers
      shift={{
        leadStaffId: 5,
        staff: [
          { staffId: 1 },
          { staffId: 2 },
          { staffId: 3 },
          { staffId: 4, onDutyDoctor: true },
          { staffId: 5 },
          { staffId: 9 },
        ],
      }}
      staff={STAFF}
    />,
  )
  expect(screen.getByRole('heading', { name: 'Nhân viên cùng ca (6)' })).toBeVisible()
  expect(screen.getByText('Phụ trách ca: Đỗ Hoàng · Bác sĩ trực: Ngô Minh Đức')).toBeVisible()
  const groups = screen.getAllByRole('heading', { level: 4 }).map((h) => h.textContent)
  expect(groups).toEqual(['Bác sĩ · 1', 'Điều dưỡng · 2', 'Nhân viên chăm sóc · 2', 'Khác · 1'])
  const nurses = within(screen.getAllByRole('list')[1]).getAllByRole('listitem')
  expect(nurses[0]).toHaveTextContent('Đỗ HoàngPhụ trách ca')
  expect(nurses[1]).toHaveTextContent('Lê Thu Hà')
  expect(screen.getByText('Nhân viên #9')).toBeVisible()
})

it('caKhongCoNguoiPhuTrach_vaCaTrong', () => {
  const { rerender } = render(<ShiftMembers shift={{ staff: [{ staffId: 2 }] }} staff={STAFF} />)
  expect(screen.getByText('Chưa có người phụ trách ca')).toBeVisible()
  rerender(<ShiftMembers shift={{ staff: [] }} staff={STAFF} />)
  expect(screen.getByText('Ca chưa có nhân viên.')).toBeVisible()
})
