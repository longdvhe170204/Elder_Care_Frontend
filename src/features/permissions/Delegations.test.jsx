import { afterEach, expect, it, vi } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import { json, mockRoutes } from '@/test/fetchRoutes'
import { Delegations } from './Delegations'

afterEach(() => vi.unstubAllGlobals())

it('FR_024 lọc tên không dấu và chỉ lưu quyền của nhân viên đã chọn', async () => {
  const api = mockRoutes()
  const items = ['Đỗ Lan', 'Mai', 'Bác sĩ'].map((fullName, i) => ({
    id: i + 1,
    fullName,
    roles: [['AC-04'], ['AC-02'], ['AC-03']][i],
    status: 'ACTIVE',
    type: 'STAFF',
  }))
  api.on('GET', '/accounts', json(200, { items }))
  api.on('GET', '/accounts/1/permissions', json(200, { additionalGrants: [] }, { ETag: '"2"' }))
  api.on(
    'POST',
    '/accounts/1/delegations',
    json(
      200,
      {
        additionalGrants: [{ function: 'CARE_TASK_CATALOG', operation: 'CREATE' }],
      },
      { ETag: '"3"' },
    ),
  )
  render(<Delegations />)
  await screen.findByText('Mai')
  expect(screen.queryByText('Bác sĩ')).toBeNull()
  fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'do lan' } })
  expect(screen.queryByText('Mai')).toBeNull()
  fireEvent.click(await screen.findByRole('switch', { name: /Thêm mục/ }))
  fireEvent.change(screen.getByLabelText('Lý do'), { target: { value: 'Phụ trách danh mục' } })
  fireEvent.click(screen.getByText('Lưu thay đổi'))
  await screen.findByText('Đã lưu thay đổi.')
  const request = api.calls('POST', '/accounts/1/delegations')[0][1]
  expect(JSON.parse(request.body).grants).toEqual(['CARE_CREATE'])
  expect(new Headers(request.headers).get('If-Match')).toBe('"2"')
})

it('FR_024 lọc Trưởng tầng, hủy và thu hồi mà không gửi quyền nghiệp vụ', async () => {
  const api = mockRoutes()
  const items = ['An', 'Bình'].map((fullName, i) => ({
    id: i + 1,
    fullName,
    roles: [i ? 'AC-02' : 'AC-04'],
    status: 'ACTIVE',
    type: 'STAFF',
  }))
  api.on('GET', '/accounts', json(200, { items }))
  api.on(
    'GET',
    '/accounts/2/permissions',
    json(
      200,
      {
        additionalGrants: [
          { function: 'CARE_PLAN', operation: 'APPROVE' },
          { function: 'CARE_TASK_CATALOG', operation: 'UPDATE' },
        ],
      },
      { ETag: '"7"' },
    ),
  )
  api.on('POST', '/accounts/2/delegations', json(200, { additionalGrants: [] }, { ETag: '"8"' }))
  render(<Delegations />)
  await screen.findByText('Bình')
  fireEvent.change(screen.getByRole('combobox'), { target: { value: 'AC-02' } })
  expect(screen.queryByText('An')).toBeNull()
  const edit = await screen.findByRole('switch', { name: /Chỉnh sửa/ })
  expect(edit.getAttribute('aria-checked')).toBe('true')
  fireEvent.click(edit)
  expect(screen.getByRole('combobox').disabled).toBe(true)
  fireEvent.click(screen.getByText('Hủy'))
  expect(edit.getAttribute('aria-checked')).toBe('true')
  fireEvent.click(edit)
  fireEvent.change(screen.getByLabelText('Lý do'), { target: { value: 'Kết thúc bàn giao' } })
  fireEvent.click(screen.getByText('Lưu thay đổi'))
  await screen.findByText('Đã lưu thay đổi.')
  expect(JSON.parse(api.calls('POST', '/accounts/2/delegations')[0][1].body).grants).toEqual([])
})
