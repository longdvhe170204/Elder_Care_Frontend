// Chuyển dữ liệu api-007 sang chữ hiển thị và ngược lại cho chỉ số sinh tồn (007 T018).

export const LEVEL_LABELS = {
  NORMAL: 'Bình thường',
  WARNING: 'Vượt ngưỡng',
  DANGEROUS: 'Vượt ngưỡng nguy hiểm',
  NO_THRESHOLD: 'Chưa có ngưỡng',
}

const RECORD_LABELS = {
  IMMEDIATE_ACTION: 'Xử lý ngay',
  NOT_REMEASURED: 'Chưa đo lại',
  LATE_RECORDED: 'Ghi nhận muộn',
  OFFLINE_RECORDED: 'Ghi ngoại tuyến',
}

export function recordLabels(record) {
  const labels = (record.labels ?? []).map((l) => RECORD_LABELS[l] ?? l)
  return record.confirmationStatus === 'REMEASURED' ? ['Đã đo lại', ...labels] : labels
}

// "150/95 mmHg": giá trị theo thứ tự thành phần của danh mục
export function valueText(record, indicator) {
  const values = record.values ?? {}
  const codes = indicator?.components?.map((c) => c.code) ?? Object.keys(values)
  const text = codes
    .filter((code) => values[code] !== undefined)
    .map((code) => String(values[code]).replace('.', ','))
    .join('/')
  return indicator ? `${text} ${indicator.unit}` : text
}

// Nhận dấu phẩy thập phân; mọi thành phần của chỉ số đều bắt buộc
export function parseValues(indicator, input) {
  if (!indicator) return { values: {}, errors: { indicator: 'Chọn chỉ số' } }
  const values = {}
  const errors = {}
  for (const { code, name } of indicator.components) {
    const text = (input[code] ?? '').trim().replace(',', '.')
    const number = Number(text)
    if (text === '') errors[code] = `Nhập ${name}`
    else if (!Number.isFinite(number)) errors[code] = `${name} phải là số`
    else values[code] = number
  }
  return { values, errors }
}
