import { expect, it, vi } from 'vitest'
import { fireEvent, render, screen, within } from '@testing-library/react'
import { CarePlanItemsForm } from './CarePlanItemsForm'

const types = [
  { id: 8, name: 'Loại kiểm thử', status: 'ACTIVE', group: 'OTHER', defaultImportance: 'NORMAL' },
  { id: 9, name: 'Hỗ trợ uống nước', status: 'ACTIVE', group: 'DRINKING_ASSISTANCE', defaultImportance: 'IMPORTANT' },
  { id: 10, name: 'Xoay trở', status: 'ACTIVE', group: 'MOVEMENT', defaultImportance: 'MANDATORY', defaultRole: 'CAREGIVER', resultType: 'PERFORMED' },
]
const base = {
  id: 1,
  taskTypeId: 8,
  content: 'Nội dung kiểm thử',
  frequencyType: 'TIMES_PER_DAY',
  timesPerDay: 2,
  times: ['08:00'],
  weekdays: [],
  performerRole: 'CAREGIVER',
  resultType: 'PERFORMED',
  importance: 'NORMAL',
  billable: false,
}

// Q-522: loại công việc là ô gõ để tìm (Combobox của Base UI); danh sách vẽ ở portal
async function pickType(index, text, option) {
  const input = screen.getByLabelText(`Loại công việc mục ${index}`)
  fireEvent.change(input, { target: { value: text } })
  fireEvent.click(input.parentElement.querySelector('button'))
  const found = (await screen.findAllByRole('option', { hidden: true })).find((o) => o.textContent === option)
  fireEvent.click(found)
}

function renderForm(items, save = vi.fn()) {
  render(<CarePlanItemsForm items={items} taskTypes={types} busy={false} onSave={save} />)
  return save
}

it('FR_002_mocGioDangChip_themVaBoChip_guiMangGio', () => {
  const save = renderForm([base])
  expect(screen.getByText('08:00')).toBeInTheDocument()
  fireEvent.change(screen.getByLabelText('Các mốc giờ mục 1'), { target: { value: '14:00' } })
  fireEvent.click(screen.getByRole('button', { name: 'Thêm mốc giờ mục 1' }))
  fireEvent.change(screen.getByLabelText('Các mốc giờ mục 1'), { target: { value: '20:00' } })
  fireEvent.click(screen.getByRole('button', { name: 'Thêm mốc giờ mục 1' }))
  fireEvent.click(screen.getByRole('button', { name: 'Bỏ mốc 20:00 mục 1' }))
  fireEvent.click(screen.getByRole('button', { name: 'Lưu' }))
  expect(save).toHaveBeenCalledWith([expect.objectContaining({ times: ['08:00', '14:00'] })])
})

it('D14_thieuTruongBatBuoc_baoLoiTiengVietTaiO_khongDungKiemTraCuaTrinhDuyet', () => {
  const save = renderForm([{ ...base, times: [], performerRole: '' }])
  const button = screen.getByRole('button', { name: 'Lưu' })
  expect(button.closest('form')).toHaveAttribute('novalidate')
  fireEvent.click(button)
  expect(save).not.toHaveBeenCalled()
  expect(screen.getByText('Thêm ít nhất một mốc giờ.')).toBeInTheDocument()
  expect(screen.getByText('Chọn vai trò thực hiện.')).toBeInTheDocument()

  fireEvent.change(screen.getByLabelText('Các mốc giờ mục 1'), { target: { value: '08:00' } })
  fireEvent.click(screen.getByRole('button', { name: 'Thêm mốc giờ mục 1' }))
  fireEvent.change(screen.getByLabelText('Vai trò thực hiện mục 1'), { target: { value: 'CAREGIVER' } })
  fireEvent.click(button)
  expect(save).toHaveBeenCalledWith([expect.objectContaining({ times: ['08:00'], performerRole: 'CAREGIVER' })])
})

it('Q510_boChonTanSuat_mucSoLanCu_suaMocThiChuyenTheoNgayTrongTuan', () => {
  const save = renderForm([{ ...base, timesPerDay: 5 }])
  expect(screen.queryByRole('radiogroup', { name: 'Tần suất' })).not.toBeInTheDocument()
  expect(screen.queryByText('Số lần trong ngày')).not.toBeInTheDocument()
  const days = within(screen.getByRole('group', { name: 'Ngày trong tuần mục 1' })).getAllByRole('checkbox')
  expect(days.every((d) => d.checked)).toBe(true)
  fireEvent.change(screen.getByLabelText('Các mốc giờ mục 1'), { target: { value: '14:00' } })
  fireEvent.click(screen.getByRole('button', { name: 'Thêm mốc giờ mục 1' }))
  expect(screen.getByText('Làm 2 lần mỗi ngày lúc 08:00, 14:00.')).toBeInTheDocument()
  fireEvent.click(screen.getByRole('button', { name: 'Lưu' }))
  expect(save).toHaveBeenCalledWith([
    expect.objectContaining({ frequencyType: 'DAYS_OF_WEEK', times: ['08:00', '14:00'], weekdays: [1, 2, 3, 4, 5, 6, 7] }),
  ])
})

it('Q510_mucMoi_chonSan7Ngay_khongCoTinhPhi_billableTheoLoai', async () => {
  const save = renderForm([])
  fireEvent.click(screen.getByRole('button', { name: 'Thêm mục công việc' }))
  expect(screen.queryByLabelText('Có tính phí')).not.toBeInTheDocument()
  await pickType(1, 'xoay', 'Xoay trở')
  fireEvent.change(screen.getByLabelText('Nội dung mục 1'), { target: { value: 'Xoay trở' } })
  fireEvent.change(screen.getByLabelText('Các mốc giờ mục 1'), { target: { value: '09:00' } })
  fireEvent.click(screen.getByRole('button', { name: 'Thêm mốc giờ mục 1' }))
  fireEvent.click(screen.getByLabelText('Chủ nhật'))
  expect(screen.getByText('Làm Thứ 2, Thứ 3, Thứ 4, Thứ 5, Thứ 6, Thứ 7 lúc 09:00.')).toBeInTheDocument()
  fireEvent.click(screen.getByRole('button', { name: 'Lưu' }))
  expect(save).toHaveBeenCalledWith([
    expect.objectContaining({ frequencyType: 'DAYS_OF_WEEK', weekdays: [1, 2, 3, 4, 5, 6], times: ['09:00'], billable: false }),
  ])
})

it('Q447_boKhungTruocSau_hienKhungTheoLoai', () => {
  renderForm([{ ...base, windowBeforeMinutes: 30, windowAfterMinutes: 60 }])
  expect(screen.queryByLabelText('Khung trước mục 1 (phút)')).not.toBeInTheDocument()
  expect(screen.queryByLabelText('Khung sau mục 1 (phút)')).not.toBeInTheDocument()
  expect(screen.getByText('Được làm từ 30 phút trước đến 60 phút sau giờ hẹn.')).toBeInTheDocument()
})

it('Q447_tanSuatCu_mocNGio_giuNguyenNeuKhongDoi', () => {
  const save = renderForm([
    { ...base, frequencyType: 'EVERY_N_HOURS', intervalHours: 2, startsAt: '06:00:00', times: [], timesPerDay: null },
  ])
  expect(screen.getByText('Tần suất cũ: Mỗi 2 giờ, bắt đầu 06:00. Sửa mốc giờ hoặc ngày thì mục chuyển sang lịch theo ngày trong tuần.')).toBeInTheDocument()
  fireEvent.click(screen.getByRole('button', { name: 'Lưu' }))
  expect(save).toHaveBeenCalledWith([
    expect.objectContaining({ frequencyType: 'EVERY_N_HOURS', intervalHours: 2, startsAt: '06:00:00' }),
  ])
})

it('Q447_khongChonMucQuanTrong_layTheoLoaiCongViec', async () => {
  const save = renderForm([base])
  expect(screen.queryByRole('radiogroup', { name: 'Mức quan trọng' })).not.toBeInTheDocument()
  await pickType(1, 'xoay', 'Xoay trở')
  expect(screen.getByText('Bắt buộc')).toBeInTheDocument()
  expect(screen.getByText('Mức quan trọng theo loại công việc')).toBeInTheDocument()
  fireEvent.click(screen.getByRole('button', { name: 'Lưu' }))
  expect(save).toHaveBeenCalledWith([expect.objectContaining({ taskTypeId: 10, importance: 'MANDATORY' })])
})

it('Figma_nhieuMuc_chiMoMucDangSua_mucKhacThuGon', () => {
  renderForm([base, { ...base, id: 2, taskTypeId: 9, content: 'Mời uống 200 ml', importance: 'IMPORTANT' }])
  expect(screen.getByText('2 mục')).toBeInTheDocument()
  expect(screen.getByLabelText('Loại công việc mục 1')).toBeInTheDocument()
  expect(screen.queryByLabelText('Loại công việc mục 2')).not.toBeInTheDocument()
  const collapsed = screen.getByRole('button', { name: /Mục 2 · Hỗ trợ uống nước/ })
  expect(collapsed).toHaveAttribute('aria-expanded', 'false')
  fireEvent.click(collapsed)
  expect(screen.getByLabelText('Loại công việc mục 2')).toBeInTheDocument()
  expect(screen.getByLabelText('Mục tiêu nước mục 2 (ml/ngày)')).toBeInTheDocument()
})

it('Figma_mucTieuNuocChiHienVoiLoaiHoTroUongNuoc', () => {
  renderForm([base])
  expect(screen.queryByLabelText('Mục tiêu nước mục 1 (ml/ngày)')).not.toBeInTheDocument()
})

it('Figma_loiOMucDangThuGon_moMucDoDeThayLoi', () => {
  const save = renderForm([base, { ...base, id: 2, content: '' }])
  fireEvent.click(screen.getByRole('button', { name: 'Lưu' }))
  expect(save).not.toHaveBeenCalled()
  expect(screen.getByText('Nhập nội dung.')).toBeInTheDocument()
})

it('Q447_mocGioTuBackendCoGiay_hienVaGuiDangHHmm', () => {
  const save = renderForm([{ ...base, times: ['09:00:00', '17:00:00'] }])
  expect(screen.getByText('09:00')).toBeInTheDocument()
  expect(screen.queryByText('09:00:00')).not.toBeInTheDocument()
  fireEvent.change(screen.getByLabelText('Các mốc giờ mục 1'), { target: { value: '09:00' } })
  fireEvent.click(screen.getByRole('button', { name: 'Thêm mốc giờ mục 1' }))
  fireEvent.click(screen.getByRole('button', { name: 'Lưu' }))
  expect(save).toHaveBeenCalledWith([expect.objectContaining({ times: ['09:00', '17:00'] })])
})

it('Q447_mucCuCoMucKhacLoai_dongBoTheoMucCuaLoaiCongViec', () => {
  // Mục cũ đã chọn Thường trước khi bỏ ô chọn; loại "Xoay trở" trong danh mục là Bắt buộc
  const save = renderForm([{ ...base, taskTypeId: 10, importance: 'NORMAL' }])
  expect(screen.getByText('Bắt buộc')).toBeInTheDocument()
  expect(screen.queryByText('Thường')).not.toBeInTheDocument()
  fireEvent.click(screen.getByRole('button', { name: 'Lưu' }))
  expect(save).toHaveBeenCalledWith([expect.objectContaining({ taskTypeId: 10, importance: 'MANDATORY' })])
})

it('BF_01_buoc16_mocGioTuMayChuDangGiay_hienGioPhut', () => {
  render(
    <CarePlanItemsForm
      items={[
        {
          id: 1,
          taskTypeId: 8,
          content: 'Nội dung kiểm thử',
          frequencyType: 'TIMES_PER_DAY',
          timesPerDay: 2,
          times: ['08:00:00', '15:00:00'],
          weekdays: [],
          performerRole: 'CAREGIVER',
          resultType: 'PERFORMED',
          importance: 'NORMAL',
          billable: false,
        },
      ]}
      taskTypes={[{ id: 8, name: 'Loại kiểm thử', status: 'ACTIVE', group: 'OTHER' }]}
      busy={false}
      onSave={vi.fn()}
    />,
  )
  expect(screen.getByRole('button', { name: 'Bỏ mốc 08:00 mục 1' })).toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Bỏ mốc 15:00 mục 1' })).toBeInTheDocument()
})

it('Q_449_vaiTroThucHien_chiNhanVienChamSocVaDieuDuong', () => {
  render(
    <CarePlanItemsForm
      items={[]}
      taskTypes={[{ id: 8, name: 'Loại kiểm thử', status: 'ACTIVE', group: 'OTHER', defaultRole: 'DOCTOR' }]}
      busy={false}
      onSave={vi.fn()}
    />,
  )
  fireEvent.click(screen.getByRole('button', { name: 'Thêm mục công việc' }))
  fireEvent.change(screen.getByLabelText('Loại công việc mục 1'), { target: { value: '8' } })
  const role = screen.getByLabelText('Vai trò thực hiện mục 1')
  expect([...role.querySelectorAll('option')].map((o) => o.value).filter(Boolean)).toEqual(['CAREGIVER', 'NURSING_STAFF'])
  expect(role).toHaveValue('')
})

it('Q522_goDeTimLoaiCongViec_viecKhacXepCuoi_vaGoiYGhiNoiDung', async () => {
  const save = renderForm([])
  fireEvent.click(screen.getByRole('button', { name: 'Thêm mục công việc' }))
  const input = screen.getByLabelText('Loại công việc mục 1')
  fireEvent.click(input.parentElement.querySelector('button'))
  const names = (await screen.findAllByRole('option', { hidden: true })).map((o) => o.textContent)
  expect(names.at(-1)).toBe('Loại kiểm thử')
  fireEvent.click(input.parentElement.querySelector('button'))
  await pickType(1, 'loai', 'Loại kiểm thử')
  expect(screen.getByText('Ghi rõ việc cần làm ở Nội dung và chọn vai trò thực hiện.')).toBeInTheDocument()
  fireEvent.change(input, { target: { value: 'khong co' } })
  fireEvent.click(input.parentElement.querySelector('button'))
  expect(await screen.findByText('Không có loại phù hợp. Chọn “Việc khác” rồi ghi rõ ở Nội dung.')).toBeInTheDocument()
  expect(save).not.toHaveBeenCalled()
})
