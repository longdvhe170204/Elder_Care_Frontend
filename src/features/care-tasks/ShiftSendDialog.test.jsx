import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { expect, it, vi } from 'vitest'
import { ShiftSendDialog } from './ShiftSendDialog'

vi.mock('@/api', () => ({
  postShiftsByShiftIdCareTasksPlanFromCarePlans: vi.fn(async () => ({ data: { created: 119, skipped: 0 } })),
}))

const board = {
  staffInvolved: 2,
  withCaregiver: 17,
  present: 17,
  withNurse: 17,
  needNurse: 17,
  duties: [],
  pending: 119,
  missing: [],
  sent: false,
}

it('gửi cả tuần báo đang ở ngày nào, bước nào; xong thì bỏ dòng tiến độ', async () => {
  let finish
  const onWeek = vi.fn(
    (report) =>
      new Promise((resolve) => {
        report('Ngày 19/12/2026 (1/2): chép người phụ trách 12/34')
        finish = () => resolve({ shifts: 2, assigned: 34, created: 238, failed: 0, missed: 0, missedDays: [] })
      }),
  )
  const onSent = vi.fn()
  render(
    <ShiftSendDialog
      open
      onOpenChange={vi.fn()}
      shiftId={5}
      context="Ca 07:00–18:00 · Tầng 1"
      board={board}
      onSent={onSent}
      weekLabel="ca 07:00 (19/12/2026 – Chủ nhật 20/12/2026)"
      onWeek={onWeek}
    />,
  )
  fireEvent.click(screen.getByRole('button', { name: 'Gửi cả tuần' }))

  expect(await screen.findByRole('status')).toHaveTextContent('Ngày 19/12/2026 (1/2): chép người phụ trách 12/34')
  expect(screen.getByRole('button', { name: 'Đang gửi…' })).toBeDisabled()

  finish()
  await waitFor(() => expect(onSent).toHaveBeenCalled())
  expect(onSent.mock.calls[0][1]).toMatchObject({ shifts: 2, created: 238 })
  expect(screen.queryByRole('status')).not.toBeInTheDocument()
})
