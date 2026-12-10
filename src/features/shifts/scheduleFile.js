// Tải file Excel của lịch tháng (file mẫu import, xuất lịch Q-513) về máy với tên theo tháng
export async function saveScheduleFile(request, schedule) {
  const { data } = await request({ path: { id: schedule.id }, responseType: 'blob' })
  const url = URL.createObjectURL(data)
  const link = document.createElement('a')
  link.href = url
  link.download = `lich-ca-${schedule.month}.xlsx`
  link.click()
  URL.revokeObjectURL(url)
}
