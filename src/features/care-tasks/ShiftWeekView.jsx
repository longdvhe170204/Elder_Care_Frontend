import { useEffect, useMemo, useState } from 'react'
import { ChevronLeftIcon, ChevronRightIcon } from 'lucide-react'
import { getShiftsByIdAssignments, getShiftsByShiftIdCareTasks, getShiftsByShiftIdSourceData } from '@/api'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { shiftBoard } from './shiftAssignment'
import { dateOf, formatDate, nextDate, timeOf } from './shiftPlanning'
import { eachLimited, partOf, publishedShifts, weekOf } from './shiftWeek'

// Mỗi ca ba request; tải cả tuần một lượt làm cạn kết nối database của backend, các màn khác đứng theo (2026-12-16)
const SHIFTS_AT_ONCE = 2
const DAY_NAMES = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN']
// Màu theo buổi của ca, luôn kèm giờ ca bằng chữ (DESIGN.md mục 1 điều 6); cặp nền, chữ lấy từ biến đã kiểm tương phản
const TONES = {
  MORNING: 'border-(--avatar-1-foreground) bg-(--avatar-1) text-(--avatar-1-foreground)',
  AFTERNOON: 'border-info-foreground bg-info text-info-foreground',
  NIGHT: 'border-warning-foreground bg-warning text-warning-foreground',
}
const PART_LABELS = { MORNING: 'Ca sáng', AFTERNOON: 'Ca chiều', NIGHT: 'Ca đêm' }

const shiftDay = (shift) => dateOf(shift.startsAt)
const shiftTime = (shift) =>
  `${timeOf(shift.startsAt)}–${timeOf(shift.endsAt)}${dateOf(shift.startsAt) !== dateOf(shift.endsAt) ? ' (+1 ngày)' : ''}`

// Lịch tuần theo người cao tuổi (chủ dự án 2026-12-09): hàng là người cao tuổi của tầng, cột là thứ Hai tới Chủ nhật, mỗi
// ô là người chăm sóc (và điều dưỡng) được phân ở từng ca của ngày đó; hàng cuối là số vị trí còn thiếu của từng ca.
// Chỉ xem; bấm một ô mở ca đó ở phần phân công.
export function ShiftWeekView({
  date,
  floorId,
  manager,
  types,
  residentName,
  staffName,
  onOpenShift,
  onChangeDate,
  revision,
  onPeople,
}) {
  const days = useMemo(() => weekOf(date), [date])
  const weekKey = days[0]
  const [state, setState] = useState({ key: null, raw: [], failures: [], waiting: 0, error: false })
  const [reload, setReload] = useState(0)
  const requestKey = `${weekKey}:${floorId}:${manager}:${revision}:${reload}`

  // Tải song song tối đa SHIFTS_AT_ONCE ca và hiện ngay ca nào xong trước (mỗi ca cần nguồn, việc, phân công; backend
  // trả nguồn và việc mất vài trăm mili giây mỗi ca nên chờ đủ cả tuần thì màn đứng vài giây). Lưu dữ liệu thô, bảng
  // tính lúc hiển thị: danh mục loại công việc tải xong sau không làm tải lại cả tuần.
  useEffect(() => {
    let current = true
    const week = weekOf(weekKey)
    publishedShifts(week[0], nextDate(week[6]), manager)
      .then((list) => {
        if (!current) return
        const mine = list.filter((s) => !floorId || (s.floorId ?? floorId) === floorId)
        setState({ key: requestKey, raw: [], failures: [], waiting: mine.length, error: false })
        const settle = (patch) =>
          current &&
          setState((old) => (old.key === requestKey ? { ...old, ...patch(old), waiting: old.waiting - 1 } : old))
        const loadShift = (s) =>
          Promise.all([
            getShiftsByShiftIdSourceData({ path: { shiftId: s.id } }),
            getShiftsByShiftIdCareTasks({ path: { shiftId: s.id } }),
            getShiftsByIdAssignments({ path: { id: s.id } }),
          ]).then(
            ([source, tasks, assignments]) =>
              settle((old) =>
                !floorId || source.data.shift.floorAreaId === floorId
                  ? {
                      raw: [
                        ...old.raw,
                        {
                          shift: { ...s, ...source.data.shift },
                          source: source.data,
                          tasks: tasks.data,
                          assignments: assignments.data,
                        },
                      ],
                    }
                  : {},
              ),
            () => settle((old) => ({ failures: [...old.failures, s] })),
          )
        return eachLimited(mine, SHIFTS_AT_ONCE, loadShift, () => current)
      })
      .catch(() => current && setState({ key: requestKey, raw: [], failures: [], waiting: 0, error: true }))
    return () => {
      current = false
    }
  }, [weekKey, floorId, manager, requestKey])

  const shifts = useMemo(
    () =>
      state.raw.map((x) => ({
        shift: x.shift,
        board: shiftBoard({ source: x.source, tasks: x.tasks, assignments: x.assignments, types }),
      })),
    [state.raw, types],
  )
  const done = state.key === requestKey && state.waiting === 0

  // Danh sách người cần lấy tên, báo cho màn khi đã tải xong cả tuần
  useEffect(() => {
    if (!done) return
    onPeople?.({
      residents: [...new Set(shifts.flatMap((x) => x.board.rows.map((r) => r.resident.residentId)))],
      staff: [
        ...new Set(
          shifts.flatMap((x) => [
            ...x.board.load.map((m) => m.staffId),
            ...x.board.rows.flatMap((r) => [r.caregiver?.staffId, r.nurse?.staffId]).filter(Boolean),
          ]),
        ),
      ],
    })
  }, [done, shifts, onPeople])

  // Đang tải danh sách ca, hoặc chưa có ca nào xong
  const loading = state.key !== requestKey || (!shifts.length && state.waiting > 0)
  const today = dateOf(new Date())
  const byDay = Object.fromEntries(days.map((d) => [d, shifts.filter((x) => shiftDay(x.shift) === d)]))
  // Mỗi giờ bắt đầu ca là một hàng con: cùng ca của các ngày nằm thẳng hàng, ngày không có ca đó để ô trống
  const slots = [...new Set([...shifts.map((x) => x.shift), ...state.failures].map((s) => timeOf(s.startsAt)))].sort()
  // Chú thích theo từng giờ ca: buổi, màu và giờ bắt đầu, kết thúc (lấy ca đầu tiên có giờ bắt đầu đó)
  const legend = slots.map((slot) => {
    const shift = [...shifts.map((x) => x.shift), ...state.failures].find((s) => timeOf(s.startsAt) === slot)
    return { slot, part: partOf(slot), shift }
  })

  // Người cao tuổi có mặt trong ít nhất một ca của tuần, xếp theo tên
  const residentIds = [...new Set(shifts.flatMap((x) => x.board.rows.map((r) => r.resident.residentId)))].sort((a, b) =>
    (residentName(a) ?? '').localeCompare(residentName(b) ?? '', 'vi'),
  )
  const cellOf = (residentId, day) =>
    byDay[day]
      .map((x) => ({ ...x, row: x.board.rows.find((r) => r.resident.residentId === residentId) }))
      .filter((x) => x.row)
  const coverage = (residentId) => {
    const cells = days.flatMap((d) => cellOf(residentId, d)).filter((x) => x.row.present)
    return [cells.filter((x) => x.row.caregiver).length, cells.length]
  }

  return (
    <section aria-labelledby="week-title" className="flex flex-col gap-3 rounded-xl border bg-card p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 id="week-title" className="type-title">
            Lịch tuần theo người cao tuổi
          </h2>
          <p className="type-body-sm text-muted-foreground tabular-nums">
            {`Thứ Hai ${formatDate(days[0])} – Chủ nhật ${formatDate(days[6])} · Bấm một ô để mở ca đó`}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="outline" className="h-11" disabled={loading} onClick={() => setReload((n) => n + 1)}>
            Tải lại lịch tuần
          </Button>
          <Button variant="outline" className="h-11" onClick={() => onChangeDate(shiftDays(days[0], -7))}>
            <ChevronLeftIcon aria-hidden="true" />
            Tuần trước
          </Button>
          <Button variant="outline" className="h-11" onClick={() => onChangeDate(shiftDays(days[0], 7))}>
            Tuần sau
            <ChevronRightIcon aria-hidden="true" />
          </Button>
        </div>
      </div>

      {/* Chủ dự án 2026-12-09: giờ của từng ca ghi chung ở chú thích, thẻ trong bảng chỉ ghi tên */}
      {!loading && legend.length > 0 && (
        <ul aria-label="Chú thích ca" className="flex flex-wrap gap-x-6 gap-y-1">
          {legend.map(({ slot, part, shift }) => (
            <li key={slot} className="flex items-center gap-2 type-label">
              <span aria-hidden="true" className={cn('size-4 rounded-sm border border-l-4', TONES[part])} />
              {PART_LABELS[part]}
              <span className="text-muted-foreground tabular-nums">{shiftTime(shift)}</span>
            </li>
          ))}
        </ul>
      )}

      {loading ? (
        <p role="status" className="text-muted-foreground">
          Đang tải lịch tuần…
        </p>
      ) : state.error ? (
        <p role="alert" className="text-destructive">
          Không tải được lịch ca của tuần. Thử lại sau ít phút.
        </p>
      ) : !shifts.length && state.failures.length ? (
        <p role="alert" className="text-muted-foreground">
          Không tải được phân công của các ca trong tuần.
        </p>
      ) : !shifts.length ? (
        <p className="text-muted-foreground">Tuần này chưa có ca đã công bố trong phạm vi được xem.</p>
      ) : (
        <>
          {!done && (
            <p role="status" className="type-body-sm text-muted-foreground tabular-nums">
              {`Đang tải thêm ${state.waiting} ca…`}
            </p>
          )}
          {done && state.failures.length > 0 && (
            <p role="note" className="rounded-lg bg-warning px-3 py-2 type-body-sm text-warning-foreground">
              {`${state.failures.length} ca không tải được; các ô tương ứng được đánh dấu, chưa thể kết luận đã đủ người.`}
            </p>
          )}
          <div
            className="max-h-[65vh] overflow-auto rounded-lg border focus-visible:outline-ring"
            role="region"
            aria-label="Lịch phân công tuần, cuộn để xem các ngày"
            tabIndex={0}
          >
            <table
              className="w-full min-w-[64rem] table-fixed border-collapse text-left"
              aria-label="Người phụ trách theo ngày trong tuần"
            >
              <caption className="sr-only">
                Mỗi hàng là một người cao tuổi. Các ca trong ngày được xếp theo giờ, kèm tên nhân viên được phân.
              </caption>
              <thead className="sticky top-0 z-20 bg-muted">
                <tr>
                  <th
                    scope="col"
                    className="sticky left-0 z-30 w-44 bg-muted px-3 py-2 type-caption font-medium text-muted-foreground md:w-52"
                  >
                    Người cao tuổi
                  </th>
                  {days.map((d, i) => (
                    <th
                      key={d}
                      scope="col"
                      aria-current={d === today ? 'date' : undefined}
                      className={cn(
                        'border-l px-3 py-2 font-medium',
                        d === today && 'bg-primary text-primary-foreground',
                      )}
                    >
                      <span
                        className={cn(
                          'block type-caption',
                          d === today ? 'text-primary-foreground' : 'text-muted-foreground',
                        )}
                      >
                        {DAY_NAMES[i]}
                      </span>
                      <span className="type-label tabular-nums">{formatDate(d).slice(0, 5)}</span>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {residentIds.map((id) => {
                  const [done, total] = coverage(id)
                  return slots.map((slot, si) => (
                    <tr key={`${id}:${slot}`} className={cn('align-top', si === 0 && 'border-t')}>
                      {si === 0 && (
                        <th
                          scope="row"
                          rowSpan={slots.length}
                          className="sticky left-0 z-10 bg-card px-3 py-2 font-normal"
                        >
                          <span className="block type-label">{residentName(id)}</span>
                          <span
                            className={cn(
                              'type-caption tabular-nums',
                              done < total ? 'text-destructive' : 'text-muted-foreground',
                            )}
                          >
                            {total ? `${done}/${total} ca có người chăm sóc` : 'Vắng cả tuần'}
                          </span>
                          {state.failures.length > 0 && (
                            <span className="block type-caption text-muted-foreground">Chưa đủ dữ liệu tuần</span>
                          )}
                        </th>
                      )}
                      {days.map((d) => {
                        const cell = cellOf(id, d).find((x) => timeOf(x.shift.startsAt) === slot)
                        const failed = state.failures.find((s) => shiftDay(s) === d && timeOf(s.startsAt) === slot)
                        return (
                          <td
                            key={d}
                            className={cn(
                              'h-px border-l px-1.5',
                              si === 0 ? 'pt-1.5' : 'pt-0.5',
                              si === slots.length - 1 ? 'pb-1.5' : 'pb-0.5',
                            )}
                          >
                            {cell ? (
                              <AssignmentChip
                                shift={cell.shift}
                                row={cell.row}
                                name={residentName(id)}
                                day={`${DAY_NAMES[days.indexOf(d)]} ${formatDate(d)}`}
                                staffName={staffName}
                                onOpen={() => onOpenShift(d, cell.shift)}
                              />
                            ) : (
                              failed && <UnavailableShift shift={failed} />
                            )}
                          </td>
                        )
                      })}
                    </tr>
                  ))
                })}
                {slots.map((slot, si) => (
                  <tr key={`missing:${slot}`} className={cn('align-top', si === 0 && 'border-t')}>
                    {si === 0 && (
                      <th
                        scope="row"
                        rowSpan={slots.length}
                        className="sticky left-0 z-10 bg-card px-3 py-2 type-label text-destructive"
                      >
                        Còn thiếu
                      </th>
                    )}
                    {days.map((d) => {
                      const x = byDay[d].find((s) => timeOf(s.shift.startsAt) === slot && s.board.missing.length > 0)
                      const failed = state.failures.find((s) => shiftDay(s) === d && timeOf(s.startsAt) === slot)
                      return (
                        <td
                          key={d}
                          className={cn(
                            'h-px border-l px-1.5',
                            si === 0 ? 'pt-1.5' : 'pt-0.5',
                            si === slots.length - 1 ? 'pb-1.5' : 'pb-0.5',
                          )}
                        >
                          {x ? (
                            <button
                              type="button"
                              onClick={() => onOpenShift(d, x.shift)}
                              className="h-full min-h-11 w-full rounded-lg border border-dashed border-destructive px-2 py-1 text-center type-caption text-destructive hover:bg-destructive/10 focus-visible:outline-ring"
                            >
                              {`Ca ${slot} thiếu ${x.board.missing.length}`}
                            </button>
                          ) : (
                            failed && <UnavailableShift shift={failed} />
                          )}
                        </td>
                      )
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </section>
  )
}

function shiftDays(date, n) {
  const d = new Date(`${date}T00:00:00Z`)
  d.setUTCDate(d.getUTCDate() + n)
  return d.toISOString().slice(0, 10)
}

function AssignmentChip({ shift, row, name, day, staffName, onOpen }) {
  const time = shiftTime(shift)
  if (!row.present)
    return (
      <span className="flex h-full min-h-11 flex-col justify-center rounded-lg bg-muted px-2 py-1 type-caption text-muted-foreground">
        <span className="sr-only">{`${day}, ca ${time}:`}</span>
        <span>Vắng</span>
      </span>
    )
  const nurseMissing = row.work.needsNurse && !row.nurse
  const lines = [
    row.caregiver ? staffName(row.caregiver.staffId) : 'Chưa có người chăm sóc',
    row.nurse ? `Điều dưỡng: ${staffName(row.nurse.staffId)}` : nurseMissing ? 'Thiếu điều dưỡng' : null,
  ].filter(Boolean)
  // Ô còn thiếu người (chăm sóc hoặc điều dưỡng): chỉ viền đứt màu đỏ, không ghi chữ "thiếu" (chủ dự án 2026-12-09);
  // nhãn của nút vẫn đọc rõ vị trí còn thiếu
  const missing = !row.caregiver || nurseMissing
  const names = [row.caregiver, row.nurse].filter(Boolean).map((a) => staffName(a.staffId))
  return (
    <button
      type="button"
      onClick={onOpen}
      aria-label={`${day}, ca ${time}, ${name}: ${lines.join(', ')}. Mở ca`}
      className={cn(
        'flex h-full min-h-11 w-full flex-col rounded-lg px-2 py-1 text-left hover:brightness-95 focus-visible:outline-ring',
        missing
          ? 'border border-dashed border-destructive bg-card text-destructive'
          : cn('border border-l-4', TONES[partOf(timeOf(shift.startsAt))]),
      )}
    >
      {/* Chủ dự án 2026-12-09: hai người một ca thì chỉ ghi hai tên, vạch ngăn ở giữa; vai trò đọc qua nhãn của nút */}
      {names.map((n, i) => (
        <span
          key={i}
          className={cn('type-label leading-snug break-words', i > 0 && 'mt-1 border-t border-current/40 pt-1')}
        >
          {n}
        </span>
      ))}
    </button>
  )
}

function UnavailableShift({ shift }) {
  return (
    <span className="flex h-full min-h-11 flex-col justify-center rounded-lg border border-dashed px-2 py-1 type-caption text-muted-foreground">
      <span className="sr-only">{`Ca ${shiftTime(shift)}:`}</span>
      <span>Không tải được phân công</span>
    </span>
  )
}
