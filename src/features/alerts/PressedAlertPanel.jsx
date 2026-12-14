import { useEffect, useState } from 'react'
import { postAlertsByIdMarkArrived, request } from '@/api'
import { Button } from '@/components/ui/button'
import { ProblemAlert } from '@/common/ProblemAlert'
import { problemOf } from '@/common/problem'
import { AlertLocation } from './AlertLocation'
import { isFixedButton, isOpen } from './alertView'
import { ResidentSearch } from './AssistRequest'
import { Call115Panel } from './Call115Panel'

// Khối chi tiết của cảnh báo Khẩn cấp (007 T102; FR-026 (d), (e), FR-047f → FR-047k): nguồn (nút SOS, nút hỗ trợ),
// người bấm, loại sự việc, nơi đã chọn, vị trí; nút "Đã tới nơi" và "Gọi 115" theo `allowedCommands` của cảnh báo
// (api-007 `Alert`). Màn cảnh báo thật (T031 phần web) truyền `alert` vào; màn hiện còn là bản mẫu nên chưa nối.

const ORIGIN = { SOS: 'Nút SOS của người cao tuổi', ASSIST_BUTTON: 'Nút hỗ trợ khẩn cấp của nhân viên' }
const EVENT = {
  CARDIAC_ARREST_OR_FAINTING: 'Ngừng tim, ngất',
  FALL: 'Ngã',
  AGITATION_OR_VIOLENCE: 'Kích động, bạo lực',
  OTHER: 'Khác',
}
const PLACE = {
  ROOM: 'Phòng',
  RESTROOM: 'Nhà vệ sinh',
  CORRIDOR: 'Hành lang',
  COMMON_ROOM: 'Phòng sinh hoạt chung',
  YARD: 'Sân',
  OTHER: 'Nơi khác',
}
const timeFormat = new Intl.DateTimeFormat('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh', hour: '2-digit', minute: '2-digit', hour12: false })

// Cảnh báo nút bấm chưa rõ là ai: người tới nơi chọn cụ ngay khi đang xử lý, để khung 115 có tên và dị ứng
function AttachResident({ alertId, onAttached }) {
  const [open, setOpen] = useState(false)
  const [picked, setPicked] = useState(null)
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState(null)
  const [roomResidents, setRoomResidents] = useState([])

  // Nút đặt trong một phòng: gợi ý sẵn các cụ đang ở phòng đó, chọn một lần bấm, khỏi gõ tìm
  useEffect(() => {
    if (!open) return undefined
    let alive = true
    request('GET', '/alerts/{id}/room-residents', { path: { id: alertId } }).then(
      ({ data }) => alive && setRoomResidents(Array.isArray(data) ? data : []),
      () => alive && setRoomResidents([]),
    )
    return () => {
      alive = false
    }
  }, [open, alertId])

  async function attach() {
    setBusy(true)
    setProblem(null)
    try {
      // Gọi trực tiếp: chưa sinh lại src/api (gen:api còn kéo theo thay đổi của phần khác)
      await request('POST', '/alerts/{id}/resident', { path: { id: alertId }, body: { residentId: picked.id } })
      await onAttached?.()
    } catch (error) {
      setProblem(problemOf(error))
    } finally {
      setBusy(false)
    }
  }

  if (!open) {
    return (
      <Button variant="outline" className="h-11 self-start" onClick={() => setOpen(true)}>
        Chọn người cao tuổi
      </Button>
    )
  }
  return (
    <section aria-label="Chọn người cao tuổi" className="flex flex-col gap-2">
      {roomResidents.length > 0 && !picked && (
        <div role="group" aria-label="Các cụ ở phòng đặt nút" className="flex flex-col gap-2">
          <p className="type-caption text-muted-foreground">Các cụ ở phòng đặt nút ({roomResidents[0].roomName})</p>
          <div className="flex flex-wrap gap-2">
            {roomResidents.map((resident) => (
              <Button
                key={resident.id}
                type="button"
                variant={picked?.id === resident.id ? 'default' : 'outline'}
                className="h-11"
                aria-pressed={picked?.id === resident.id}
                onClick={() => setPicked(resident)}
              >
                {resident.fullName}
              </Button>
            ))}
          </div>
        </div>
      )}
      <ResidentSearch id="alert-attach-resident" picked={picked} onPick={setPicked} />
      <p className="type-caption text-muted-foreground">Gắn rồi thì không đổi được người khác.</p>
      <div className="flex gap-2">
        <Button className="h-11" onClick={attach} disabled={busy || !picked}>
          Gắn vào cảnh báo
        </Button>
        <Button variant="ghost" className="h-11" onClick={() => setOpen(false)}>
          Thôi
        </Button>
      </div>
      <ProblemAlert problem={problem} />
    </section>
  )
}

export function PressedAlertPanel({ alert, onChanged, onAttached = onChanged, dial }) {
  const commands = alert.allowedCommands ?? []
  const [arriveKey] = useState(() => crypto.randomUUID())
  // Giờ tới nơi lấy từ máy chủ (alert.arrivedAt sau khi tải lại), không lấy giờ máy người dùng
  const [justArrived, setJustArrived] = useState(false)
  const arrivedAt = alert.arrivedAt ?? null
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState(null)

  async function markArrived() {
    setBusy(true)
    setProblem(null)
    try {
      await postAlertsByIdMarkArrived({ path: { id: alert.id }, headers: { 'Idempotency-Key': arriveKey } })
      setJustArrived(true)
      onChanged?.()
    } catch (error) {
      setProblem(problemOf(error))
    } finally {
      setBusy(false)
    }
  }

  const helpers = alert.helpers ?? []
  const isSos = alert.origin === 'SOS'
  // SOS của cụ: chỉ một dòng nơi cụ báo (giường của cụ đã có ở tiêu đề); nút hỗ trợ của nhân viên giữ nơi và tầng
  const sosPlace = alert.chosenPlace
    ? `${alert.chosenPlace === 'OTHER' ? 'chỗ khác' : PLACE[alert.chosenPlace]}${alert.placeNote ? ` · ${alert.placeNote}` : ''}`
    : 'Cụ chưa báo đang ở đâu'
  const facts = [
    ['Nguồn', isFixedButton(alert) ? 'Nút bấm tại chỗ' : ORIGIN[alert.origin]],
    ['Người bấm', alert.pressedBy && (alert.senderOffShift ? `${alert.pressedBy} (ngoài ca)` : alert.pressedBy)],
    ['Loại sự việc', EVENT[alert.eventType]],
    isSos ? ['Cụ đang ở', sosPlace] : ['Nơi đã chọn', PLACE[alert.chosenPlace]],
    ['Ghi rõ nơi', isSos ? null : alert.placeNote],
    ['Tầng', isSos ? null : (alert.floorName ?? 'Khu vực chung')],
    ['Đang đến giúp', helpers.length > 0 ? helpers.join(', ') : null],
  ].filter(([, value]) => value)
  const messages = alert.senderMessages ?? []

  return (
    <section aria-label="Cảnh báo khẩn cấp" className="flex flex-col gap-4">
      {facts.length > 0 && (
        <dl className="grid gap-3 sm:grid-cols-2">
          {facts.map(([label, value]) => (
            <div key={label} className="flex flex-col">
              <dt className="type-caption text-muted-foreground">{label}</dt>
              <dd className="type-body-sm">{value}</dd>
            </div>
          ))}
        </dl>
      )}
      {alert.origin === 'ASSIST_BUTTON' && alert.residentId == null && isOpen(alert) && (
        <AttachResident alertId={alert.id} onAttached={onAttached} />
      )}
      {messages.length > 0 && (
        <section aria-label="Người gửi nhắn" className="flex flex-col gap-2 border-t pt-3">
          <h3 className="type-caption text-muted-foreground">Người gửi nhắn</h3>
          <ol className="flex flex-col gap-2 border-l-2 pl-3 type-body-sm">
            {messages.map((m) => (
              <li key={`${m.at}:${m.text}`}>
                <span className="text-muted-foreground tabular-nums">{timeFormat.format(new Date(m.at))}</span> {m.text}
              </li>
            ))}
          </ol>
        </section>
      )}
      {(alert.origin === 'SOS' || (alert.origin === 'ASSIST_BUTTON' && !isFixedButton(alert))) && (
        <AlertLocation location={alert.latestLocation} />
      )}
      {arrivedAt || justArrived ? (
        <p className="type-body-sm tabular-nums">
          {arrivedAt ? `Đã tới nơi lúc ${timeFormat.format(new Date(arrivedAt))}.` : 'Đã ghi tới nơi.'}
        </p>
      ) : (
        commands.includes('mark-arrived') && (
          <Button className="h-11 self-start" onClick={markArrived} disabled={busy}>
            Đã tới nơi
          </Button>
        )
      )}
      <ProblemAlert problem={problem} />
      {commands.includes('call-115') && (
        <Call115Panel
          key={alert.residentId ?? 'none'}
          subject="alerts"
          id={alert.id}
          dial={dial}
          reportedPlace={isSos && alert.chosenPlace ? sosPlace : null}
        />
      )}
    </section>
  )
}
