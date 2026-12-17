import { beforeEach, describe, expect, it } from 'vitest'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { json, mockRoutes } from '@/test/fetchRoutes'
import { PermissionsProvider } from '@/common/permissions/permissions'
import { ActivitiesPage } from './ActivitiesPage'

// 014 US1 (FR-002, UC-44; R55-D47): Trưởng tầng khai báo hoạt động.

let api

beforeEach(() => {
  api = mockRoutes()
  api.on(
    'GET',
    '/me/permissions',
    json(
      200,
      ['VIEW', 'CREATE', 'UPDATE'].map((operation) => ({ function: 'ACTIVITY_OUTING', operation })),
    ),
  )
  api.on('GET', '/activities', json(200, []))
  api.on('GET', '/activity-types', json(200, [{ id: 9502, name: 'Sinh hoạt văn nghệ', status: 'ACTIVE' }]))
  api.on('GET', '/floors', json(200, [{ id: 9001, name: 'Tầng 3', status: 'ACTIVE' }]))
  api.on('POST', '/activities', json(201, null))
})

describe('ActivitiesPage', () => {
  it('FR_002_truongTangLapHoatDongCoSoNguoiToiDa', async () => {
    render(
      <PermissionsProvider>
        <ActivitiesPage />
      </PermissionsProvider>,
    )
    fireEvent.click(await screen.findByRole('button', { name: 'Lập hoạt động' }))
    const form = await screen.findByRole('dialog')
    const save = within(form).getByRole('button', { name: 'Lưu hoạt động' })
    fireEvent.change(within(form).getByLabelText(/^Tên hoạt động/), { target: { value: 'Hát chiều' } })
    fireEvent.change(within(form).getByLabelText(/^Loại hoạt động/), { target: { value: '9502' } })
    fireEvent.change(within(form).getByLabelText(/^Tầng/), { target: { value: '9001' } })
    expect(save).toBeDisabled()
    fireEvent.change(within(form).getByLabelText(/^Số người tối đa/), { target: { value: '5' } })
    fireEvent.click(save)

    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent('Đã lập hoạt động'))
    const post = api.calls('POST', '/activities')[0]
    expect(JSON.parse(post[1].body)).toEqual({
      name: 'Hát chiều',
      typeId: 9502,
      scope: 'FLOOR',
      floorAreaId: 9001,
      maxParticipants: 5,
      charged: false,
    })
    expect(post[1].headers['Idempotency-Key']).toBeTruthy()
  })
})
