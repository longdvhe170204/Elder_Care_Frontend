import { render, screen } from '@testing-library/react'
import { expect, it, vi } from 'vitest'
import { ShiftDutySection } from './ShiftDutySection'

const duty = (id, status, startsAt, endsAt) => ({
  id,
  staffId: 7,
  targetType: 'FLOOR',
  targetId: 2,
  status,
  startsAt,
  endsAt,
})

it('giờ trực đã hết giờ chỉ để xem: không đổi người, không bỏ được', () => {
  render(
    <ShiftDutySection
      shift={{ id: 5, startsAt: '2026-12-01T11:00:00Z', endsAt: '2026-12-02T00:00:00Z', floorAreaId: 2 }}
      duties={[
        duty(1, 'ENDED', '2026-12-01T11:00:00Z', '2026-12-01T12:00:00Z'),
        duty(2, 'ACTIVE', '2026-12-01T12:00:00Z', '2026-12-01T14:00:00Z'),
      ]}
      places={[{ key: 'FLOOR:2', targetType: 'FLOOR', targetId: 2, name: 'Tầng 2' }]}
      members={[{ staffId: 7, role: 'CAREGIVER' }]}
      staffName={() => 'Trịnh Văn Long'}
      canEdit
      busy={false}
      onChange={vi.fn()}
      onRemove={vi.fn()}
      onAdd={vi.fn()}
    />,
  )
  const [ended, active] = screen.getAllByRole('combobox', { name: /^Người trực \d/ })
  expect(ended).toBeDisabled()
  expect(active).toBeEnabled()
  expect(screen.getAllByRole('button', { name: /^Bỏ giờ trực/ })).toHaveLength(1)
})
