import { useCallback, useEffect, useState } from 'react'
import { getMe, request } from '@/api'
import { Button } from '@/components/ui/button'
import { Field, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { problemOf } from '@/common/problem'
import { CaseDialog } from '@/features/incidents/CasePage'

// Quản lý nút khẩn cấp cố định (BF-06). Chỉ Quản lý viện thấy nút mở; backend kiểm lại vai trò.
export function FixedButtonsEntry() {
  const [manager, setManager] = useState(false)
  const [open, setOpen] = useState(false)

  useEffect(() => {
    let live = true
    getMe().then(
      ({ data }) => live && setManager(data?.roles?.includes('AC-01') === true),
      () => {},
    )
    return () => {
      live = false
    }
  }, [])

  if (!manager) return null
  return (
    <>
      <Button variant="outline" className="h-11" onClick={() => setOpen(true)}>
        Nút khẩn cấp
      </Button>
      {open && <FixedButtonsDialog onClose={() => setOpen(false)} />}
    </>
  )
}

function FixedButtonsDialog({ onClose }) {
  const [data, setData] = useState(null)
  const [floor, setFloor] = useState('')
  const [room, setRoom] = useState('')
  const [label, setLabel] = useState('')
  const [added, setAdded] = useState(null)
  // Nút đang đổi phòng (id) và phòng đang chọn ('' là không ở trong phòng)
  const [editing, setEditing] = useState(null)
  const [editRoom, setEditRoom] = useState('')
  const [problem, setProblem] = useState(null)
  const [busy, setBusy] = useState(false)

  const load = useCallback(
    () =>
      request('GET', '/alert-buttons').then(
        ({ data }) => setData(data),
        (error) => setProblem(problemOf(error)),
      ),
    [],
  )

  useEffect(() => {
    load()
  }, [load])

  async function run(action) {
    setBusy(true)
    setProblem(null)
    try {
      await action()
      await load()
    } catch (error) {
      setProblem(problemOf(error))
    } finally {
      setBusy(false)
    }
  }

  const rooms = data?.floors.find((f) => String(f.id) === floor)?.rooms ?? []
  const roomName = (button) =>
    button.roomId == null
      ? null
      : (data?.floors.flatMap((f) => f.rooms ?? []).find((x) => x.id === button.roomId)?.name ?? 'Phòng')

  const startEdit = (button) => {
    setEditing(button.id)
    setEditRoom(button.roomId == null ? '' : String(button.roomId))
  }

  const saveRoom = (button) =>
    run(async () => {
      await request('PUT', '/alert-buttons/{id}/room', {
        path: { id: button.id },
        // Chọn phòng thì để máy chủ tự ghi vị trí theo tên phòng; bỏ phòng thì giữ vị trí cũ
        body: editRoom ? { roomId: Number(editRoom) } : { locationLabel: button.locationLabel },
      })
      setEditing(null)
    })

  const add = (event) => {
    event.preventDefault()
    run(async () => {
      const { data } = await request('POST', '/alert-buttons', {
        body: {
          floorAreaId: Number(floor),
          ...(room ? { roomId: Number(room) } : {}),
          ...(label.trim() ? { locationLabel: label.trim() } : {}),
        },
      })
      const picked = rooms.find((x) => String(x.id) === room)
      setAdded({ ...data, label: label.trim() || (picked ? picked.name : '') })
      setLabel('')
      setRoom('')
    })
  }

  return (
    <CaseDialog
      title="Nút khẩn cấp cố định"
      description="Nút gắn ở một chỗ trong viện. Bấm nút thì nhân viên tầng đó nhận cảnh báo Khẩn cấp."
      problem={problem}
      onClose={onClose}
    >
      {data && data.buttons.length === 0 && <p className="text-muted-foreground">Chưa có nút nào.</p>}
      <ul className="flex flex-col gap-2">
        {data?.buttons.map((button) => (
          <li key={button.id} className="flex flex-col gap-3 rounded-md border p-3">
            <div className="flex items-center justify-between gap-3">
              <div>
                <p className="font-medium">{button.locationLabel}</p>
                <p className="type-body-sm text-muted-foreground">
                  {roomName(button) ? `${roomName(button)} · ` : ''}
                  {button.floorName} · Nút số {button.id} · {button.active ? 'Đang bật' : 'Đã tắt'}
                </p>
              </div>
              <div className="flex gap-2">
                <Button variant="outline" disabled={busy} onClick={() => startEdit(button)}>
                  Đổi phòng
                </Button>
                <Button
                  variant="outline"
                  disabled={busy}
                  onClick={() =>
                    run(() =>
                      request('PUT', '/alert-buttons/{id}', {
                        path: { id: button.id },
                        body: { active: !button.active },
                      }),
                    )
                  }
                >
                  {button.active ? 'Tắt' : 'Bật'}
                </Button>
              </div>
            </div>
            {editing === button.id && (
              <div className="flex flex-col gap-2 border-t pt-3">
                <label htmlFor={`edit-room-${button.id}`} className="type-body-sm font-medium">
                  Phòng đặt nút số {button.id}
                </label>
                <select
                  id={`edit-room-${button.id}`}
                  className="h-11 rounded-md border bg-background px-3"
                  value={editRoom}
                  onChange={(e) => setEditRoom(e.target.value)}
                >
                  <option value="">Không ở trong phòng (hành lang, nhà vệ sinh chung...)</option>
                  {(data?.floors.find((f) => f.id === button.floorAreaId)?.rooms ?? []).map((x) => (
                    <option key={x.id} value={x.id}>
                      {x.name}
                    </option>
                  ))}
                </select>
                <p className="type-body-sm text-muted-foreground">
                  Đổi phòng không cần nạp lại khóa cho thiết bị. Khóa nút giữ nguyên.
                </p>
                <div className="flex gap-2">
                  <Button disabled={busy} onClick={() => saveRoom(button)}>
                    Lưu phòng
                  </Button>
                  <Button variant="ghost" disabled={busy} onClick={() => setEditing(null)}>
                    Thôi
                  </Button>
                </div>
              </div>
            )}
          </li>
        ))}
      </ul>

      {added && (
        <div role="status" className="rounded-md border p-3">
          <p>
            Đã thêm nút số {added.id} ({added.label}). Chép khóa này vào thiết bị ngay, đóng hộp là không xem lại được:
          </p>
          <p className="mt-2 font-mono break-all select-all">{added.key}</p>
        </div>
      )}

      <form className="flex flex-col gap-3" onSubmit={add}>
        <Field>
          <FieldLabel htmlFor="button-floor">Tầng</FieldLabel>
          <select
            id="button-floor"
            className="h-11 rounded-md border bg-background px-3"
            value={floor}
            onChange={(e) => {
              setFloor(e.target.value)
              setRoom('')
            }}
          >
            <option value="">Chọn tầng</option>
            {data?.floors.map((f) => (
              <option key={f.id} value={f.id}>
                {f.name}
              </option>
            ))}
          </select>
        </Field>
        <Field>
          <FieldLabel htmlFor="button-room">Phòng đặt nút</FieldLabel>
          <select
            id="button-room"
            className="h-11 rounded-md border bg-background px-3"
            value={room}
            disabled={!floor}
            onChange={(e) => setRoom(e.target.value)}
          >
            <option value="">Không ở trong phòng (hành lang, nhà vệ sinh chung...)</option>
            {rooms.map((x) => (
              <option key={x.id} value={x.id}>
                {x.name}
              </option>
            ))}
          </select>
          <p className="type-body-sm text-muted-foreground">
            Chọn phòng thì khi có người bấm, nhân viên chọn được ngay các cụ đang ở phòng đó.
          </p>
        </Field>
        <Field>
          <FieldLabel htmlFor="button-label">{room ? 'Ghi chú vị trí (không bắt buộc)' : 'Vị trí đặt nút'}</FieldLabel>
          <Input
            id="button-label"
            className="h-11"
            maxLength={200}
            placeholder={room ? 'Để trống thì lấy tên phòng và tầng' : 'Ví dụ: Hành lang, Nhà vệ sinh chung'}
            value={label}
            onChange={(e) => setLabel(e.target.value)}
          />
        </Field>
        <div className="flex justify-end gap-2">
          <Button type="button" variant="outline" className="h-11" onClick={onClose}>
            Đóng
          </Button>
          <Button type="submit" className="h-11" disabled={busy || !floor || (!room && !label.trim())}>
            Thêm nút
          </Button>
        </div>
      </form>
    </CaseDialog>
  )
}
