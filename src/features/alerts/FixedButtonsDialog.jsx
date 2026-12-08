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
  const [label, setLabel] = useState('')
  const [added, setAdded] = useState(null)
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

  const add = (event) => {
    event.preventDefault()
    run(async () => {
      const { data } = await request('POST', '/alert-buttons', {
        body: { floorAreaId: Number(floor), locationLabel: label.trim() },
      })
      setAdded({ ...data, label: label.trim() })
      setLabel('')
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
          <li key={button.id} className="flex items-center justify-between gap-3 rounded-md border p-3">
            <div>
              <p className="font-medium">{button.locationLabel}</p>
              <p className="type-body-sm text-muted-foreground">
                {button.floorName} · Nút số {button.id} · {button.active ? 'Đang bật' : 'Đã tắt'}
              </p>
            </div>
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
            onChange={(e) => setFloor(e.target.value)}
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
          <FieldLabel htmlFor="button-label">Vị trí đặt nút</FieldLabel>
          <Input
            id="button-label"
            className="h-11"
            maxLength={200}
            placeholder="Ví dụ: Nhà vệ sinh, Phòng 201"
            value={label}
            onChange={(e) => setLabel(e.target.value)}
          />
        </Field>
        <div className="flex justify-end gap-2">
          <Button type="button" variant="outline" className="h-11" onClick={onClose}>
            Đóng
          </Button>
          <Button type="submit" className="h-11" disabled={busy || !floor || !label.trim()}>
            Thêm nút
          </Button>
        </div>
      </form>
    </CaseDialog>
  )
}
