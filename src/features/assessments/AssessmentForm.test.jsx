import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, within } from '@testing-library/react'
import { json, mockRoutes, problem } from '@/test/fetchRoutes'
import { AssessmentSheet } from './AssessmentForm'

// Mục 12 việc để sau BF-01 (Q-468 (4), Q-469): phiếu đánh giá đầu vào bỏ "Gia đình khai" và "Loại hình lưu trú đề xuất";
// dưới ô Mức chăm sóc hiện mức gia đình chọn (mức dự kiến của lượt đăng ký) và danh sách việc của từng mức; không chọn sẵn
// mức (Q-307). Cột Dị ứng, bệnh nền, tiền sử có nút Sửa mở khung sức khỏe ban đầu.

let api

const DRAFT = {
  id: 9,
  type: 'INITIAL',
  basis: null,
  createdBy: 'Điều dưỡng Hoa',
  comment: null,
  careNote: null,
  careLevel: null,
  careNeeds: [],
  status: 'DRAFT',
  corrected: false,
  reference: {
    initialHealthRecord: { id: 1, mobility: 'Đi lại cần gậy' },
    activeHealthItems: [],
    latestVitalSigns: [],
    familyChosenCareLevel: 'REGULAR',
  },
}

const CARE_SERVICES = [
  {
    id: 1,
    type: 'CARE',
    name: 'Chăm sóc cơ bản',
    careLevelCode: 'BASIC',
    includedTasks: 'Hỗ trợ ăn uống\nNhắc uống thuốc',
  },
  { id: 2, type: 'CARE', name: 'Chăm sóc thường xuyên', careLevelCode: 'REGULAR', includedTasks: 'Hỗ trợ tắm rửa' },
]

beforeEach(() => {
  api = mockRoutes()
  api.on('GET', '/assessments/9', json(200, DRAFT, { ETag: '"1"' }))
  api.on('GET', '/catalogs/care-needs', json(200, []))
  api.on('GET', '/services', json(200, CARE_SERVICES))
})

function renderSheet(resident = { id: 5, allowedCommands: ['WRITE_INITIAL_HEALTH_RECORD'] }) {
  render(
    <AssessmentSheet
      assessmentId={9}
      residentId={5}
      residentName="Lê Thị Cúc"
      resident={resident}
      residentStatus="ADMISSION_IN_PROGRESS"
      canConfirm
      onClose={vi.fn()}
    />,
  )
}

describe('AssessmentSheet', () => {
  it('muc12_khongConGiaDinhKhai_khongConLoaiHinhDeXuat', async () => {
    renderSheet()

    await screen.findByRole('group', { name: 'Mức chăm sóc' })
    expect(screen.queryByText(/Gia đình khai/)).toBeNull()
    expect(screen.queryByText(/loại hình/i)).toBeNull()
    // Đánh giá đầu vào không có ô căn cứ nên không còn nút gập "Thêm …"
    expect(screen.queryByRole('button', { name: /^Thêm/ })).toBeNull()
  })

  it('Q_468_hienMucGiaDinhChon_khongChonSan', async () => {
    renderSheet()

    expect(await screen.findByText('Gia đình chọn: Chăm sóc thường xuyên (đăng ký)')).toBeInTheDocument()
    const levels = screen.getByRole('group', { name: 'Mức chăm sóc' })
    for (const button of within(levels).getAllByRole('button')) expect(button).toHaveAttribute('aria-pressed', 'false')
  })

  it('Q_469_danhSachViecCuaTungMuc', async () => {
    renderSheet()

    const tasks = await screen.findByRole('region', { name: 'Việc của từng mức' })
    expect(within(tasks).getByText('Hỗ trợ ăn uống')).toBeInTheDocument()
    expect(within(tasks).getByText('Nhắc uống thuốc')).toBeInTheDocument()
    expect(within(tasks).getByText('Hỗ trợ tắm rửa')).toBeInTheDocument()
  })

  it('Q_469_khongDocDuocDanhMucDichVu_boQuaDanhSachViec', async () => {
    api.on('GET', '/services', problem(403, 'PERMISSION_DENIED'))
    renderSheet()

    await screen.findByText('Gia đình chọn: Chăm sóc thường xuyên (đăng ký)')
    expect(screen.queryByRole('region', { name: 'Việc của từng mức' })).toBeNull()
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('muc12_nutSuaDiUng_moKhungSucKhoeBanDau', async () => {
    api.on('GET', '/residents/5/initial-health-record', problem(404, 'NOT_FOUND'))
    renderSheet()

    const aside = await screen.findByRole('complementary', { name: 'Thông tin tham khảo' })
    expect(within(aside).queryByText('Đã xác nhận')).toBeNull()
    fireEvent.click(within(aside).getByRole('button', { name: 'Sửa dị ứng, bệnh nền, tiền sử' }))
    expect(await screen.findByRole('heading', { name: 'Sức khỏe ban đầu của Lê Thị Cúc' })).toBeInTheDocument()
  })

  it('muc12_khongCoLenhGhiSucKhoe_khongCoNutSua', async () => {
    renderSheet({ id: 5, allowedCommands: [] })

    const aside = await screen.findByRole('complementary', { name: 'Thông tin tham khảo' })
    expect(within(aside).queryByRole('button', { name: /^Sửa/ })).toBeNull()
  })
})
