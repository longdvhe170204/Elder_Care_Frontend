import { expect, it } from 'vitest'
import { careChecklistView } from './careChecklistView'

// Checklist ca hiện tên mốc sinh hoạt làm tên chính, tên loại công việc thành dòng phụ
it('tenMocLamTenChinh_loaiCongViecLaDongPhu', () => {
  const view = careChecklistView({
    loadedAt: '2026-12-09T01:00:00Z',
    tasks: [
      { id: 1, residentId: 5, taskType: 'Xoa bóp, tập nhẹ', title: 'Luyện tập xoa bóp buổi sáng', plannedAt: '2026-12-09T01:30:00Z' },
      { id: 2, residentId: 5, taskType: 'Hỗ trợ ăn', title: null, plannedAt: '2026-12-09T04:00:00Z' },
      { id: 3, residentId: 5, taskType: 'Tắm', title: 'Tắm', plannedAt: '2026-12-09T05:00:00Z' },
    ],
  })
  expect(view.tasks.map((t) => [t.title, t.taskType])).toEqual([
    ['Luyện tập xoa bóp buổi sáng', 'Xoa bóp, tập nhẹ'],
    ['Hỗ trợ ăn', null],
    ['Tắm', null],
  ])
})
