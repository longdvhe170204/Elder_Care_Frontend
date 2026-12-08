// Chỉ số đo trước khi dùng thuốc (BR-M07-26): mã theo danh mục chỉ số (M06.VITAL_SIGN). Hợp đồng chỉ có một giá trị cho
// mỗi mã nên huyết áp nhập huyết áp tâm thu.
export const MEASUREMENTS = [
  { code: 'BLOOD_PRESSURE', label: 'Huyết áp tâm thu', unit: 'mmHg' },
  { code: 'HEART_RATE', label: 'Mạch', unit: 'nhịp/phút' },
  { code: 'BLOOD_GLUCOSE', label: 'Đường huyết', unit: 'mmol/L' },
  { code: 'BODY_TEMPERATURE', label: 'Nhiệt độ', unit: '°C' },
  { code: 'SPO2', label: 'SpO2', unit: '%' },
]

export const measurementLabel = (code) => MEASUREMENTS.find((m) => m.code === code)?.label ?? code
export const measurementUnit = (code) => MEASUREMENTS.find((m) => m.code === code)?.unit ?? ''
// Q-504: tên chỉ số kèm điều kiện dùng của đơn (measurementConditions), ví dụ "Nhiệt độ từ 38,5 °C"
export function measurementWithCondition(code, conditions = []) {
  const c = conditions.find((x) => x.metric === code)
  const fmt = (v) => `${String(v).replace('.', ',')} ${measurementUnit(code)}`.trim()
  if (!c || (c.minValue == null && c.maxValue == null)) return measurementLabel(code)
  if (c.minValue != null && c.maxValue != null) return `${measurementLabel(code)} ${fmt(c.minValue)} – ${fmt(c.maxValue)}`
  return c.minValue != null ? `${measurementLabel(code)} từ ${fmt(c.minValue)}` : `${measurementLabel(code)} đến ${fmt(c.maxValue)}`
}
export const isNumber = (value) => value !== undefined && value !== '' && Number.isFinite(Number(String(value).replace(',', '.')))
