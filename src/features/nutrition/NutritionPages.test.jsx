import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { PermissionsProvider } from '@/common/permissions/permissions'
import { json, mockRoutes, problem } from '@/test/fetchRoutes'
import { MealsPage } from './meals/MealsPage'
import { NutritionCatalogPage } from './catalog/NutritionCatalogPage'

let api

function permissions(pairs) {
  api.on(
    'GET',
    '/me/permissions',
    json(
      200,
      pairs.map(([f, o]) => ({ function: f, operation: o })),
    ),
  )
}

beforeEach(() => {
  api = mockRoutes()
  api.on('GET', '/floors', json(200, [{ id: 5, name: 'Tầng 1' }]))
  api.on(
    'GET',
    '/nutrition/diets',
    json(200, [{ id: 1, name: 'Thường', status: 'ACTIVE', restrictions: [], version: 0 }]),
  )
  api.on('GET', '/nutrition/dishes', json(200, []))
  api.on('GET', '/nutrition/meals', json(200, []))
  api.on('GET', '/menus', json(200, []))
  api.on('GET', '/residents', json(200, { items: [] }))
  api.on('GET', (u) => u.pathname.startsWith('/api/v1/catalogs/'), json(200, []))
})

afterEach(() => vi.unstubAllGlobals())

it('Dinh dưỡng chỉ hiện tab theo quyền; bếp thấy nút tạo thực đơn', async () => {
  permissions([
    ['DISH_MENU', 'VIEW'],
    ['DISH_MENU', 'CREATE'],
  ])
  render(
    <PermissionsProvider>
      <NutritionCatalogPage today="2026-11-08" />
    </PermissionsProvider>,
  )
  expect(await screen.findByRole('button', { name: 'Tạo thực đơn tuần' })).toBeTruthy()
  expect(screen.getByText('Thực đơn tuần')).toBeTruthy()
  expect(screen.queryByText('Bữa ăn')).toBeNull()
  expect(screen.queryByText('Loại đồ ăn cấm')).toBeNull()
})

it('Thực đơn: Bác sĩ công bố từ danh sách chờ duyệt thì khung chi tiết cập nhật trạng thái', async () => {
  permissions([
    ['DISH_MENU', 'VIEW'],
    ['DISH_MENU', 'APPROVE'],
  ])
  const summary = { id: 2, weekStart: '2026-11-30', status: 'PENDING_PUBLICATION', version: 1 }
  let published = false
  api.on('GET', '/menus', () => json(200, published ? [] : [summary]))
  api.on('GET', '/menus/2', () =>
    json(200, {
      ...summary,
      status: published ? 'PUBLISHED' : 'PENDING_PUBLICATION',
      version: published ? 2 : 1,
      content: { dishes: [] },
    }),
  )
  api.on('POST', '/menus/2/publish', () => {
    published = true
    return json(200, {})
  })
  render(
    <PermissionsProvider>
      <NutritionCatalogPage today="2026-11-25" />
    </PermissionsProvider>,
  )
  fireEvent.click(await screen.findByRole('button', { name: 'Thực đơn tuần 30/11/2026' }))
  fireEvent.click(await screen.findByRole('button', { name: 'Công bố thực đơn' }))
  await waitFor(() => expect(api.calls('POST', '/menus/2/publish')).toHaveLength(1))
  expect(await screen.findByText('Đã công bố')).toBeTruthy()
  expect(screen.queryByRole('button', { name: 'Công bố thực đơn' })).toBeNull()
})

it('Suất ăn: bếp chốt suất sau bước xác nhận, ghi Idempotency-Key', async () => {
  permissions([
    ['MEAL_COUNT_TICKET', 'VIEW'],
    ['MEAL_PREPARATION', 'CREATE'],
  ])
  api.on(
    'GET',
    '/daily-meals',
    json(200, [
      { dailyMealId: 9, mealId: 1, mealName: 'Bữa trưa', date: '2026-11-08', expectedTime: null, closed: false },
    ]),
  )
  api.on(
    'GET',
    '/daily-meals/9/precomputed',
    json(200, {
      portionsByGroup: [{ group: 'FLOOR', floorAreaId: 5, portionCount: 4 }],
      staffPortions: 0,
      familyMealPortions: 0,
      flags: [],
      missingData: [],
    }),
  )
  api.on('POST', '/daily-meals/9/close-portions', json(201, {}))
  render(
    <PermissionsProvider>
      <MealsPage initialDate="2026-11-08" />
    </PermissionsProvider>,
  )
  fireEvent.click(await screen.findByRole('button', { name: 'Bữa trưa' }))
  fireEvent.click(await screen.findByRole('button', { name: 'Chốt suất…' }))
  expect(await screen.findByText(/mỗi bữa chỉ chốt một lần/)).toBeTruthy()
  expect(api.calls('POST', '/daily-meals/9/close-portions')).toHaveLength(0)
  fireEvent.click(screen.getByRole('button', { name: 'Chốt suất' }))
  await waitFor(() => expect(api.calls('POST', '/daily-meals/9/close-portions')).toHaveLength(1))
  expect(api.calls('POST', '/daily-meals/9/close-portions')[0][1].headers['Idempotency-Key']).toBeTruthy()
})

it('Suất ăn: người không có quyền xem bữa nhận trạng thái không có quyền', async () => {
  permissions([])
  api.on('GET', '/daily-meals', problem(403, 'PERMISSION_DENIED'))
  render(
    <PermissionsProvider>
      <MealsPage initialDate="2026-11-08" />
    </PermissionsProvider>,
  )
  expect(await screen.findByText(/không có quyền/i)).toBeTruthy()
})

it('Lưu mẫu: đổi sang bữa có món rồi bỏ tick một món, mọi món vẫn gửi kèm đã lưu hay không', async () => {
  permissions([
    ['MEAL_PREPARATION', 'VIEW'],
    ['MEAL_PREPARATION', 'CREATE'],
  ])
  api.on(
    'GET',
    '/daily-meals',
    json(200, [
      { dailyMealId: 9, mealId: 1, mealName: 'Bữa trưa', date: '2026-11-08', closed: true },
      { dailyMealId: 10, mealId: 2, mealName: 'Bữa tối', date: '2026-11-08', closed: true },
    ]),
  )
  api.on('GET', '/daily-meals/9/retained-samples', json(200, { sample: null, dishes: [] }))
  let answerDinner
  api.on(
    'GET',
    '/daily-meals/10/retained-samples',
    () =>
      new Promise((resolve) => {
        answerDinner = () =>
          resolve(
            json(200, {
              sample: null,
              dishes: [
                { dishId: 1, dishName: 'Cá kho', recorded: false },
                { dishId: 2, dishName: 'Rau luộc', recorded: false },
              ],
            }),
          )
      }),
  )
  api.on('POST', '/daily-meals/10/retained-samples', json(201, {}))
  render(
    <PermissionsProvider>
      <MealsPage initialDate="2026-11-08" />
    </PermissionsProvider>,
  )
  fireEvent.click(await screen.findByRole('button', { name: 'Lưu mẫu' }))
  expect(await screen.findByText('Bữa này chưa ghi lưu mẫu.')).toBeTruthy()
  fireEvent.change(screen.getByLabelText('Bữa'), { target: { value: '10' } })
  await waitFor(() => expect(answerDinner).toBeTypeOf('function'))
  answerDinner()
  const fish = await screen.findByRole('checkbox', { name: 'Đã lưu mẫu Cá kho' })
  expect(fish.getAttribute('aria-checked')).toBe('true')
  fireEvent.click(screen.getByRole('checkbox', { name: 'Đã lưu mẫu Rau luộc' }))
  fireEvent.change(await screen.findByLabelText('Lý do không lưu'), { target: { value: 'Hết hộp' } })
  fireEvent.click(screen.getByRole('button', { name: 'Ghi lưu mẫu' }))
  await waitFor(() => expect(api.calls('POST', '/daily-meals/10/retained-samples')).toHaveLength(1))
  expect(JSON.parse(api.calls('POST', '/daily-meals/10/retained-samples')[0][1].body).dishes).toEqual([
    { dishId: 1, retained: true },
    { dishId: 2, retained: false, notRetainedReason: 'Hết hộp' },
  ])
})

it('Suất ăn: người nhận tại tầng (quyền theo ca, không có ở /me/permissions) thấy phiếu và nhận được', async () => {
  permissions([])
  api.on(
    'GET',
    '/daily-meals',
    json(200, [{ dailyMealId: 9, mealId: 1, mealName: 'Bữa trưa', date: '2026-11-08', closed: true }]),
  )
  api.on(
    'GET',
    '/meal-slips',
    json(200, [
      {
        id: 7,
        group: 'FLOOR',
        floorArea: 'Tầng 1',
        meal: 'Bữa trưa',
        dishes: [],
        portionCount: 4,
        status: 'DELIVERED',
      },
    ]),
  )
  api.on('POST', '/meal-slips/7/receive', json(200, {}))
  render(
    <PermissionsProvider>
      <MealsPage role="CAREGIVER" initialDate="2026-11-08" />
    </PermissionsProvider>,
  )
  fireEvent.click(await screen.findByRole('button', { name: 'Tầng 1' }))
  fireEvent.click(await screen.findByRole('button', { name: 'Nhận phiếu' }))
  await waitFor(() => expect(api.calls('POST', '/meal-slips/7/receive')).toHaveLength(1))
})

it('Lưu mẫu: bữa không có món từ thực đơn thì bếp tự chọn món đã nấu', async () => {
  permissions([
    ['MEAL_PREPARATION', 'VIEW'],
    ['MEAL_PREPARATION', 'CREATE'],
  ])
  api.on(
    'GET',
    '/daily-meals',
    json(200, [{ dailyMealId: 9, mealId: 1, mealName: 'Bữa trưa', date: '2026-11-08', closed: true }]),
  )
  api.on('GET', '/nutrition/dishes', json(200, [{ id: 3, name: 'Cháo gà', status: 'ACTIVE' }]))
  api.on('GET', '/daily-meals/9/retained-samples', json(200, { sample: null, dishes: [] }))
  api.on('POST', '/daily-meals/9/retained-samples', json(201, {}))
  render(
    <PermissionsProvider>
      <MealsPage initialDate="2026-11-08" />
    </PermissionsProvider>,
  )
  fireEvent.click(await screen.findByRole('button', { name: 'Lưu mẫu' }))
  await screen.findByRole('option', { name: 'Cháo gà' })
  fireEvent.change(screen.getByLabelText('Thêm món đã nấu'), { target: { value: '3' } })
  fireEvent.click(screen.getByRole('button', { name: 'Ghi lưu mẫu' }))
  await waitFor(() => expect(api.calls('POST', '/daily-meals/9/retained-samples')).toHaveLength(1))
  expect(JSON.parse(api.calls('POST', '/daily-meals/9/retained-samples')[0][1].body).dishes).toEqual([
    { dishId: 3, retained: true },
  ])
})

it('Phiếu: giao ngay trên dòng; chưa lưu mẫu thì có nút sang Lưu mẫu, giữ đúng bữa', async () => {
  permissions([
    ['MEAL_COUNT_TICKET', 'VIEW'],
    ['MEAL_PREPARATION', 'VIEW'],
    ['MEAL_PREPARATION', 'UPDATE'],
  ])
  api.on(
    'GET',
    '/daily-meals',
    json(200, [
      { dailyMealId: 9, mealId: 1, mealName: 'Bữa trưa', date: '2026-11-08', closed: true },
      { dailyMealId: 10, mealId: 2, mealName: 'Bữa tối', date: '2026-11-08', closed: true },
    ]),
  )
  api.on(
    'GET',
    '/meal-slips',
    json(200, [
      { id: 3, group: 'FLOOR', floorAreaId: 5, meal: 'Bữa tối', portionCount: 4, status: 'PREPARED', dishes: [] },
    ]),
  )
  api.on(
    'POST',
    '/meal-slips/3/deliver',
    problem(409, 'CONDITION_NOT_MET', {
      unmetConditions: [{ code: 'SAMPLE_NOT_RETAINED', description: 'Bữa chưa có bản ghi lưu mẫu' }],
    }),
  )
  api.on('GET', '/daily-meals/10/retained-samples', json(200, { sample: null, dishes: [] }))
  render(
    <PermissionsProvider>
      <MealsPage initialDate="2026-11-08" />
    </PermissionsProvider>,
  )
  fireEvent.click(await screen.findByRole('button', { name: 'Phiếu bữa ăn' }))
  fireEvent.change(await screen.findByLabelText('Bữa'), { target: { value: '10' } })
  fireEvent.click(await screen.findByRole('button', { name: 'Giao phiếu, Tầng 1' }))
  fireEvent.click(await screen.findByRole('button', { name: 'Ghi lưu mẫu' }))
  expect(await screen.findByText('Bữa này chưa ghi lưu mẫu.')).toBeTruthy()
  expect(screen.getByLabelText('Bữa').value).toBe('10')
})

it('Thực đơn: chép món của ngày trước sang ngày sau rồi lưu', async () => {
  permissions([
    ['DISH_MENU', 'VIEW'],
    ['DISH_MENU', 'CREATE'],
    ['DISH_MENU', 'UPDATE'],
  ])
  const summary = { id: 2, weekStart: '2026-11-30', status: 'DRAFT', version: 1 }
  const content = { dishes: [{ date: '2026-11-30', mealId: 1, dishId: 4 }] }
  api.on('GET', '/nutrition/meals', json(200, [{ id: 1, name: 'Bữa sáng', status: 'ACTIVE' }]))
  api.on('GET', '/menus', json(200, [summary]))
  api.on('GET', '/menus/2', json(200, { ...summary, content }))
  api.on('PUT', '/menus/2', json(200, {}))
  render(
    <PermissionsProvider>
      <NutritionCatalogPage today="2026-11-25" />
    </PermissionsProvider>,
  )
  fireEvent.click(await screen.findByRole('button', { name: 'Tuần sau' }))
  fireEvent.click(await screen.findByRole('button', { name: 'Thực đơn tuần 30/11/2026' }))
  fireEvent.click(await screen.findByRole('button', { name: 'Sửa nội dung' }))
  fireEvent.click(await screen.findByRole('button', { name: 'Chép món ngày trước sang Thứ Ba, 01/12' }))
  fireEvent.click(screen.getByRole('button', { name: 'Lưu nội dung' }))
  await waitFor(() => expect(api.calls('PUT', '/menus/2')).toHaveLength(1))
  expect(JSON.parse(api.calls('PUT', '/menus/2')[0][1].body).dishes).toEqual([
    { date: '2026-11-30', mealId: 1, dishId: 4 },
    { date: '2026-12-01', mealId: 1, dishId: 4 },
  ])
})

it('Suất ăn: người nhận tại tầng không có tab Bữa trong ngày vẫn yêu cầu được suất bổ sung', async () => {
  permissions([])
  api.on(
    'GET',
    '/daily-meals',
    json(200, [{ dailyMealId: 9, mealId: 1, mealName: 'Bữa trưa', date: '2026-11-08', closed: true }]),
  )
  api.on('GET', '/floors', problem(403, 'PERMISSION_DENIED'))
  api.on(
    'GET',
    '/meal-slips',
    json(200, [
      {
        id: 3,
        group: 'FLOOR',
        floorAreaId: 5,
        floorArea: 'Tầng 1',
        meal: 'Bữa trưa',
        portionCount: 4,
        status: 'RECEIVED',
      },
    ]),
  )
  render(
    <PermissionsProvider>
      <MealsPage role="CAREGIVER" initialDate="2026-11-08" />
    </PermissionsProvider>,
  )
  await screen.findByRole('button', { name: 'Tầng 1' })
  fireEvent.click(await screen.findByRole('button', { name: 'Yêu cầu suất bổ sung…' }))
  expect(await screen.findByRole('option', { name: 'Tầng 1' })).toBeTruthy()
})
