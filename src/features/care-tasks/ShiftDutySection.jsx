import { useState } from 'react'
import { Trash2Icon } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { CARE_ROLE_LABELS } from './shiftAssignment'
import { plannedAtOf, shiftTimeOptions, timeOf } from './shiftPlanning'

const control = 'h-11 w-full rounded-lg border border-input bg-popover px-3 focus-visible:outline-ring'

// Trực và hoạt động chung (Q-478): phân công của ca theo khung giờ ở tầng hoặc một phòng chung (008, đối tượng FLOOR,
// ROOM). Đổi người, bỏ, thêm giờ trực qua onChange, onRemove, onAdd của màn.
export function ShiftDutySection({ shift, duties, places, members, staffName, canEdit, busy, onChange, onRemove, onAdd }) {
  const { options } = shiftTimeOptions(shift)
  const ends = [...options.slice(1), timeOf(shift.endsAt)]
  const [draft, setDraft] = useState({ from: options[0] ?? '', to: ends[0] ?? '', place: '', staffId: '' })
  const placeKey = (d) => `${d.targetType}:${d.targetId}`
  const placeName = (d) => places.find((p) => p.key === placeKey(d))?.name ?? 'Khu chung'
  const valid =
    draft.place &&
    draft.staffId &&
    draft.from &&
    draft.to &&
    new Date(plannedAtOf(shift, draft.from)) < new Date(plannedAtOf(shift, draft.to))
  return (
    <section aria-labelledby="shift-duties" className="flex flex-col gap-3 rounded-xl border bg-card p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="shift-duties" className="type-title">
          Trực và hoạt động chung
        </h2>
        <span className="type-caption text-success-foreground">{duties.length} giờ trực đã có người</span>
      </div>
      {duties.length ? (
        <ul className="flex flex-col divide-y">
          {duties.map((d) => (
            <li key={d.id} className="grid items-center gap-3 py-2 sm:grid-cols-[7rem_1fr_minmax(12rem,16rem)_auto]">
              <span className="type-label tabular-nums">
                {timeOf(d.startsAt)}–{timeOf(d.endsAt)}
              </span>
              <span className="flex flex-col">
                <span className="type-body-sm">Trực chung</span>
                <span className="type-caption text-muted-foreground">{placeName(d)}</span>
              </span>
              <select
                aria-label={`Người trực ${timeOf(d.startsAt)}–${timeOf(d.endsAt)}`}
                value={String(d.staffId)}
                disabled={!canEdit || busy || d.status === 'ENDED'}
                onChange={(e) => onChange(d, Number(e.target.value))}
                className={control}
              >
                {members.map((m) => (
                  <option key={m.staffId} value={m.staffId}>
                    {staffName(m.staffId)}
                  </option>
                ))}
              </select>
              {canEdit && d.status !== 'ENDED' && (
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label={`Bỏ giờ trực ${timeOf(d.startsAt)}–${timeOf(d.endsAt)}`}
                  disabled={busy}
                  onClick={() => onRemove(d)}
                >
                  <Trash2Icon aria-hidden="true" />
                </Button>
              )}
            </li>
          ))}
        </ul>
      ) : (
        <p className="type-body-sm text-muted-foreground">Chưa có giờ trực chung trong ca.</p>
      )}
      {canEdit && (
        <form
          aria-label="Thêm giờ trực chung"
          className="grid items-end gap-2 border-t pt-3 sm:grid-cols-2 lg:grid-cols-[6rem_6rem_1fr_1fr_auto]"
          onSubmit={(e) => {
            e.preventDefault()
            const place = places.find((p) => p.key === draft.place)
            const member = members.find((m) => String(m.staffId) === draft.staffId)
            onAdd({
              staffId: member.staffId,
              role: member.role,
              targetType: place.targetType,
              targetId: place.targetId,
              startsAt: new Date(plannedAtOf(shift, draft.from)).toISOString(),
              endsAt: new Date(plannedAtOf(shift, draft.to)).toISOString(),
            })
          }}
        >
          <select aria-label="Từ giờ" value={draft.from} onChange={(e) => setDraft({ ...draft, from: e.target.value })} className={control}>
            {options.map((t) => (
              <option key={t}>{t}</option>
            ))}
          </select>
          <select aria-label="Đến giờ" value={draft.to} onChange={(e) => setDraft({ ...draft, to: e.target.value })} className={control}>
            {ends.map((t) => (
              <option key={t}>{t}</option>
            ))}
          </select>
          <select aria-label="Nơi trực" value={draft.place} onChange={(e) => setDraft({ ...draft, place: e.target.value })} className={control}>
            <option value="">Chọn nơi trực</option>
            {places.map((p) => (
              <option key={p.key} value={p.key}>
                {p.name}
              </option>
            ))}
          </select>
          <select
            aria-label="Người trực"
            value={draft.staffId}
            onChange={(e) => setDraft({ ...draft, staffId: e.target.value })}
            className={control}
          >
            <option value="">Chọn người trực</option>
            {members.map((m) => (
              <option key={m.staffId} value={m.staffId}>
                {staffName(m.staffId)} · {CARE_ROLE_LABELS[m.role]}
              </option>
            ))}
          </select>
          <Button type="submit" variant="outline" className="h-11" disabled={!valid || busy}>
            Thêm giờ trực
          </Button>
        </form>
      )}
    </section>
  )
}
