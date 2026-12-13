import { useEffect, useState } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import { json, mockRoutes } from '@/test/fetchRoutes'
import { OverdueTaskChoice } from './OverdueTaskChoice'
import { TASK_CHOICE } from './overdueTaskClose'

let api
const seen = { current: null }

function Host({ taskId = 7 }) {
  const [value, setValue] = useState({ choice: TASK_CHOICE.keep, reasonId: '' })
  useEffect(() => {
    seen.current = value
  })
  return <OverdueTaskChoice taskId={taskId} value={value} onChange={setValue} onOpenTask={() => {}} showError />
}

beforeEach(() => {
  api = mockRoutes()
  api.on('GET', '/non-performance-reason-types', json(200, [{ id: 3, name: 'Cụ từ chối', status: 'ACTIVE' }]))
})

afterEach(() => vi.unstubAllGlobals())

describe('OverdueTaskChoice', () => {
  it('việc ghi nhanh được: cho chọn hoàn thành muộn và không thực hiện kèm loại lý do', async () => {
    api.on(
      'GET',
      '/care-tasks/7',
      json(200, { id: 7, content: 'Tập phục hồi', resultType: 'PERFORMED', allowedCommands: ['record', 'notPerform'] }),
    )
    render(<Host />)
    fireEvent.click(await screen.findByLabelText(/ghi hoàn thành muộn/))
    expect(seen.current.choice).toBe(TASK_CHOICE.done)
    fireEvent.click(screen.getByLabelText(/ghi không thực hiện/))
    expect(seen.current.choice).toBe(TASK_CHOICE.skip)
    expect(screen.getByText('Chọn loại lý do không thực hiện')).toBeInTheDocument()
    fireEvent.click(await screen.findByLabelText('Cụ từ chối'))
    expect(seen.current.reasonId).toBe('3')
  })

  it('người không có quyền ghi việc thì không thấy lựa chọn nào', async () => {
    api.on('GET', '/care-tasks/7', json(200, { id: 7, resultType: 'PERFORMED', allowedCommands: [] }))
    const { container } = render(<Host />)
    await new Promise((r) => setTimeout(r, 50))
    expect(container).toBeEmptyDOMElement()
  })

  it('việc cần đo kết quả thì dẫn sang việc, không ghi nhanh', async () => {
    api.on(
      'GET',
      '/care-tasks/7',
      json(200, { id: 7, content: 'Đo huyết áp', resultType: 'MEASURED_VALUE', allowedCommands: ['record', 'notPerform'] }),
    )
    render(<Host />)
    expect(await screen.findByRole('button', { name: 'Mở việc' })).toBeInTheDocument()
    expect(screen.queryByLabelText(/ghi hoàn thành muộn/)).toBeNull()
  })
})
