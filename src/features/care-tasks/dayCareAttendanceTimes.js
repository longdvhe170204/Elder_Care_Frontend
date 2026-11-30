// Loại đón dùng cho điểm danh về bán trú (FR-013, Q-125). "Viện đưa về" ghi điểm danh về ngay trong lệnh ghi đón
// (Q-295) nên không chọn ở đây mà ghi từ nút "Ghi đón mới".
export const CHECKOUT_PICKUP_TYPES = ['DAY_CARE_DEPARTURE', 'SELF_RETURN']
export const DAY_CARE_PICKUP_TYPES = [...CHECKOUT_PICKUP_TYPES, 'INSTITUTE_RETURN']

const ZONE = 'Asia/Ho_Chi_Minh'
export const isoAt = (v) => (v ? `${v}:00+07:00` : undefined)
// Thời điểm theo giờ Việt Nam cho ô datetime-local
export const localInput = (instant) =>
  new Date(instant).toLocaleString('sv-SE', { timeZone: ZONE }).replace(' ', 'T').slice(0, 16)
export const inFuture = (v, now) => v && new Date(isoAt(v)).getTime() > now.getTime()
