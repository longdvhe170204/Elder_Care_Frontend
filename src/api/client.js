// File sinh bởi frontend/scripts/gen-api.mjs từ hợp đồng; không sửa tay.

const BASE_URL = '/api/v1'

// Lỗi theo RFC 9457: problem có errorCode, unmetConditions, currentValue (research R-03)
export class ApiError extends Error {
  constructor(status, problem) {
    super(problem?.title || `HTTP ${status}`)
    this.status = status
    this.problem = problem
  }
}

// Khung phiên của web (002 T047b) nghe mọi phản hồi để đếm giờ không thao tác như máy chủ: yêu cầu tự làm mới gửi
// X-Background-Refresh không đếm lại; 401 SESSION_EXPIRED là phiên đã hết
const listeners = new Set()
export function onResponse(listener) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

// Giờ máy chủ: độ lệch lấy từ header Date của phản hồi gần nhất, để thời gian đã chờ không theo đồng hồ máy (NFR-DEF-018)
let serverOffset = 0
export const serverNow = () => Date.now() + serverOffset

// params: { path, query, body, headers, responseType } — path thay {tên} trong đường dẫn
export async function request(method, template, params = {}) {
  const { path = {}, query, body, headers = {}, responseType } = params
  const multipart = typeof FormData !== 'undefined' && body instanceof FormData
  let url = BASE_URL + template.replace(/\{(\w+)\}/g, (_, name) => {
    if (path[name] === undefined) throw new Error(`Thiếu tham số đường dẫn ${name}`)
    return encodeURIComponent(path[name])
  })
  if (query) {
    const search = new URLSearchParams()
    for (const [key, value] of Object.entries(query)) {
      if (value === undefined || value === null) continue
      for (const item of Array.isArray(value) ? value : [value]) search.append(key, item)
    }
    const text = search.toString()
    if (text) url += `?${text}`
  }
  const response = await fetch(url, {
    method,
    credentials: 'include',
    headers: {
      Accept: responseType === 'blob' ? '*/*' : 'application/json',
      ...(body !== undefined && !multipart && { 'Content-Type': 'application/json' }),
      // 002 research A-02: lệnh ghi qua cookie phiên phải kèm header này (chặn CSRF)
      ...(!['GET', 'HEAD'].includes(method) && { 'X-Requested-From': 'web' }),
      ...headers,
    },
    body: body === undefined ? undefined : multipart ? body : JSON.stringify(body),
  })
  const sentAt = Date.parse(response.headers.get('Date') ?? '')
  if (!Number.isNaN(sentAt)) serverOffset = sentAt - Date.now()
  const type = response.headers.get('Content-Type') || ''
  const data = type.includes('json') ? await response.json() : response.ok && responseType === 'blob' ? await response.blob() : null
  const background = headers['X-Background-Refresh'] === 'true'
  listeners.forEach((listener) => listener({ method, status: response.status, errorCode: data?.errorCode, background }))
  if (!response.ok) throw new ApiError(response.status, data)
  return { data, etag: response.headers.get('ETag'), status: response.status }
}
