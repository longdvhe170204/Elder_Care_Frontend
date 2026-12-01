import { afterEach, expect, it, vi } from 'vitest'
import * as client from '@/api'
import { json, mockRoutes } from '@/test/fetchRoutes'

afterEach(() => vi.unstubAllGlobals())

it('Q477_clientLuuKeHoachGuiIdempotencyKey', async () => {
  expect(client.putResidentsByResidentIdCarePlan).toBeTypeOf('function')
  const routes = mockRoutes()
  routes.on('PUT', '/residents/7/care-plan', json(200, { id: 9 }))
  await client.putResidentsByResidentIdCarePlan({
    path: { residentId: 7 },
    body: { basePlanId: 3, items: [] },
    headers: { 'Idempotency-Key': 'care-test' },
  })
  const [, options] = routes.calls('PUT', '/residents/7/care-plan')[0]
  expect(options.headers['Idempotency-Key']).toBe('care-test')
  expect(JSON.parse(options.body)).toEqual({ basePlanId: 3, items: [] })
})

it('T017_chiCongBoClientCacOperation005DaDichVaDuyet', () => {
  for (const name of [
    'getResidentsByResidentIdCarePlans',
    'putResidentsByResidentIdCarePlan',
    'getResidentsByResidentIdCarePlanTemplate',
    'getCarePlansById',
    'getCarePlansCompare',
    'putCarePlansByIdRiskAgreements',
    'getTaskTypes',
    'putTaskTypesById',
    'getResultValues',
    'getNonPerformanceReasonTypes',
  ]) {
    expect(client[name], name).toBeTypeOf('function')
  }
  expect(client.getThoiKhoaBieu).toBeUndefined()
  // Q-447: bỏ Thu hồi duyệt
  expect(client.postCarePlansByIdWithdrawApproval).toBeUndefined()
  // Q-477: bỏ bản Nháp
  for (const name of ['postResidentsByResidentIdCarePlans', 'putCarePlansByIdItems', 'postCarePlansByIdIssue', 'postCarePlansByIdCancel'])
    expect(client[name], name).toBeUndefined()
})
