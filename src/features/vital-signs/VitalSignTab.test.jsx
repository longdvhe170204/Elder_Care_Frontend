import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { json, mockRoutes, problem } from '@/test/fetchRoutes'
import { PermissionsProvider } from '@/common/permissions/permissions'
import { VitalSignTab } from './VitalSignTab'

// 007 T018, US1 (FR-010 → FR-016): ghi chỉ số ngoài lịch, đo lại và xem lịch sử trong popup hồ sơ người cao tuổi.

let api

beforeEach(() => {
  api = mockRoutes()
})

afterEach(() => {
  vi.unstubAllGlobals()
})

const CATALOG = [
  {
    id: 1,
    code: 'BLOOD_PRESSURE',
    name: 'Huyết áp',
    unit: 'mmHg',
    active: true,
    components: [
      { code: 'SYSTOLIC', name: 'Tâm thu', decimalPlaces: 0 },
      { code: 'DIASTOLIC', name: 'Tâm trương', decimalPlaces: 0 },
    ],
  },
  {
    id: 2,
    code: 'TEMPERATURE',
    name: 'Nhiệt độ',
    unit: '°C',
    active: true,
    components: [{ code: 'VALUE', name: 'Giá trị', decimalPlaces: 1 }],
  },
]

const record = (overrides = {}) => ({
  id: 10,
  indicatorId: 1,
  values: { SYSTOLIC: 150, DIASTOLIC: 95 },
  measuredAt: '2026-12-12T01:30:00Z',
  measuredBy: 'Trần Thu Hà',
  level: 'WARNING',
  confirmationStatus: 'CONFIRMED',
  labels: [],
  ...overrides,
})

function open({ permissions = ['VIEW', 'CREATE'], history = [record()], canRecordStatus = true } = {}) {
  api.on(
    'GET',
    '/me/permissions',
    json(
      200,
      permissions.map((operation) => ({ function: 'VITAL_SIGN', operation })),
    ),
  )
  api.on('GET', '/vital-sign-catalog', json(200, CATALOG))
  api.on('GET', '/residents/7/vital-signs', () => json(200, history))
  return render(
    <PermissionsProvider>
      <VitalSignTab residentId={7} open={canRecordStatus} />
    </PermissionsProvider>,
  )
}

const bodyOf = (path) => JSON.parse(api.calls('POST', path)[0][1].body)

async function fillForm(indicator, values) {
  fireEvent.click(await screen.findByRole('button', { name: 'Ghi chỉ số' }))
  fireEvent.change(screen.getByLabelText('Chỉ số'), { target: { value: String(indicator) } })
  for (const [label, value] of Object.entries(values)) {
    fireEvent.change(screen.getByLabelText(label), { target: { value } })
  }
  fireEvent.click(screen.getByRole('button', { name: 'Lưu chỉ số' }))
}

describe('VitalSignTab', () => {
  it('US1_lichSu_hienGiaTriKemDonViMucVaNguoiDo', async () => {
    open()
    const row = (await screen.findByText('150/95 mmHg')).closest('tr')
    expect(within(row).getByText('Huyết áp')).toBeInTheDocument()
    expect(within(row).getByText('12/12/2026 08:30')).toBeInTheDocument()
    expect(within(row).getByText('Vượt ngưỡng')).toBeInTheDocument()
    expect(within(row).getByText('Trần Thu Hà')).toBeInTheDocument()
  })

  it('US1_ghiChiSo_guiGiaTriTheoThanhPhanRoiNapLaiLichSu', async () => {
    api.on('POST', '/residents/7/vital-signs', json(201, record({ id: 11, level: 'NORMAL' })))
    open()
    await fillForm(2, { 'Giá trị (°C)': '36,8' })
    await screen.findByText(/Đã lưu chỉ số/)
    expect(bodyOf('/residents/7/vital-signs')).toEqual({
      indicatorId: 2,
      values: { VALUE: 36.8 },
      immediateAction: false,
    })
    await waitFor(() => expect(api.calls('GET', '/residents/7/vital-signs')).toHaveLength(2))
  })

  it('US1_thieuGiaTri_baoTaiOVaKhongGui', async () => {
    open()
    await fillForm(1, { 'Tâm thu (mmHg)': '150' })
    expect(await screen.findByText('Nhập Tâm trương')).toBeInTheDocument()
    expect(api.calls('POST', '/residents/7/vital-signs')).toHaveLength(0)
  })

  it('FR_011_ngoaiKhoangVatLy_hienLoiCuaHeThong', async () => {
    api.on(
      'POST',
      '/residents/7/vital-signs',
      problem(422, 'OUT_OF_PHYSICAL_RANGE', { detail: 'Giá trị ngoài khoảng 30–45' }),
    )
    open()
    await fillForm(2, { 'Giá trị (°C)': '60' })
    expect(await screen.findByText('Giá trị ngoài khoảng 30–45')).toBeInTheDocument()
  })

  it('FR_015_giaTriNguyHiem_yeuCauDoLai', async () => {
    api.on(
      'POST',
      '/residents/7/vital-signs',
      json(201, record({ id: 12, level: 'DANGEROUS', confirmationStatus: 'AWAITING_REMEASUREMENT' })),
    )
    api.on('POST', '/vital-sign-records/12/remeasure', json(201, record({ id: 13, level: 'NORMAL' })))
    open()
    await fillForm(1, { 'Tâm thu (mmHg)': '210', 'Tâm trương (mmHg)': '120' })
    expect(await screen.findByText(/Cần đo lại Huyết áp/)).toBeInTheDocument()
    fireEvent.change(screen.getByLabelText('Tâm thu (mmHg)'), { target: { value: '140' } })
    fireEvent.change(screen.getByLabelText('Tâm trương (mmHg)'), { target: { value: '90' } })
    fireEvent.click(screen.getByRole('button', { name: 'Lưu kết quả đo lại' }))
    await screen.findByText(/Đã lưu chỉ số/)
    expect(bodyOf('/vital-sign-records/12/remeasure')).toEqual({ values: { SYSTOLIC: 140, DIASTOLIC: 90 } })
  })

  it('FR_080_chiCoQuyenXem_khongCoNutGhi', async () => {
    open({ permissions: ['VIEW'] })
    await screen.findByText('150/95 mmHg')
    expect(screen.queryByRole('button', { name: 'Ghi chỉ số' })).not.toBeInTheDocument()
  })

  it('hoSoDaKetThuc_khongCoNutGhi', async () => {
    open({ canRecordStatus: false })
    await screen.findByText('150/95 mmHg')
    expect(screen.queryByRole('button', { name: 'Ghi chỉ số' })).not.toBeInTheDocument()
  })

  it('FR_016_banChoDoLaiTrongLichSu_coNutDoLai', async () => {
    api.on('POST', '/vital-sign-records/12/remeasure', json(201, record({ id: 13, level: 'NORMAL' })))
    open({ history: [record({ id: 12, level: 'DANGEROUS', confirmationStatus: 'AWAITING_REMEASUREMENT' })] })
    fireEvent.click(await screen.findByRole('button', { name: /^Đo lại Huyết áp/ }))
    fireEvent.change(screen.getByLabelText('Tâm thu (mmHg)'), { target: { value: '140' } })
    fireEvent.change(screen.getByLabelText('Tâm trương (mmHg)'), { target: { value: '90' } })
    fireEvent.click(screen.getByRole('button', { name: 'Lưu kết quả đo lại' }))
    await screen.findByText(/Đã lưu chỉ số/)
    expect(bodyOf('/vital-sign-records/12/remeasure')).toEqual({ values: { SYSTOLIC: 140, DIASTOLIC: 90 } })
  })
})
