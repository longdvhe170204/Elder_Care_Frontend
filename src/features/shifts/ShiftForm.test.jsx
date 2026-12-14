import { expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import { ShiftForm } from './ShiftForm'

const STAFF = [
  { id: 1, fullName: 'Điều dưỡng tầng 5', position: 'Điều dưỡng', workFloorId: 5 },
  { id: 2, fullName: 'Chăm sóc tầng 5', position: 'Nhân viên chăm sóc', workFloorId: 5 },
  { id: 3, fullName: 'Điều dưỡng tầng 6', position: 'Điều dưỡng', workFloorId: 6 },
  { id: 4, fullName: 'Trưởng tầng 5', position: 'Trưởng tầng', workFloorId: 5 },
  { id: 5, fullName: 'Bác sĩ', position: 'Bác sĩ' },
]

it('Q_528_caTang_chiHienDieuDuongVaChamSocCuaTang', () => {
  render(
    <ShiftForm
      schedule={{ id: 7, month: '2026-11', scopeType: 'FLOOR', scopeId: 5 }}
      templates={[]}
      staff={STAFF}
      onDone={vi.fn()}
    />,
  )
  expect(screen.getByLabelText('Điều dưỡng tầng 5')).toBeInTheDocument()
  expect(screen.getByLabelText('Chăm sóc tầng 5')).toBeInTheDocument()
  for (const name of ['Điều dưỡng tầng 6', 'Trưởng tầng 5', 'Bác sĩ'])
    expect(screen.queryByLabelText(name)).not.toBeInTheDocument()
})

it('Q_528_lichToanVien_khongLoc', () => {
  render(
    <ShiftForm
      schedule={{ id: 8, month: '2026-11', scopeType: 'FACILITY', scopeId: null }}
      templates={[]}
      staff={STAFF}
      onDone={vi.fn()}
    />,
  )
  expect(screen.getByLabelText('Bác sĩ')).toBeInTheDocument()
  expect(screen.getByLabelText('Trưởng tầng 5')).toBeInTheDocument()
})
