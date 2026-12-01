import { useEffect, useRef, useState } from 'react'
import {
  getDayCareAttendances,
  getPickupExceptions,
  getResidents,
  getResidentsByResidentIdPickupList,
  postDayCareAttendancesCheckIn,
  postDayCareAttendancesByIdCheckOut,
  postDayCareAttendanceRecordsByIdCorrect,
} from '@/api'
import { Button } from '@/components/ui/button'
import { PageHeader } from '@/common/PageHeader'
import { PermissionDeniedState } from '@/common/PageState'
import { ProblemAlert } from '@/common/ProblemAlert'
import { StatusBadge } from '@/common/StatusBadge'
import { todayIso } from '@/common/dateText'
import { formatDateTime } from '@/common/dateTime'
import { problemOf } from '@/common/problem'
import { usePermissions } from '@/common/permissions/permissions'
import { RecordPickupSheet } from '@/features/relatives/pickups/RecordPickupSheet'
import { CareField } from './CareField'
import { CheckoutSheet, CorrectionSheet } from './DayCareAttendanceSheets'
import { DAY_CARE_PICKUP_TYPES, isoAt } from './dayCareAttendanceTimes'
const STATUS = {
  NOT_ARRIVED: 'Chưa đến',
  PRESENT: 'Có mặt',
  LEFT: 'Đã về',
  REPORTED_ABSENT: 'Vắng có báo',
  UNREPORTED_ABSENT: 'Vắng không báo',
  HOLIDAY_CANCELLED: 'Đã hủy do ngày nghỉ',
}
// Trạng thái còn điểm danh đến được (FR-013); "Vắng có báo" bị backend chặn
const CAN_ARRIVE = new Set(['NOT_ARRIVED', 'UNREPORTED_ABSENT', 'HOLIDAY_CANCELLED'])
const nameOf = (p) => p.personalInfo?.fullName || `Người cao tuổi · mã ${p.id}`

// Mọi trang hồ sơ, chỉ giữ người có hợp đồng bán trú hiện hành (api-001 currentResidenceType)
async function loadDayCareResidents() {
  const all = []
  let cursor
  do {
    const { data } = await getResidents(cursor ? { query: { cursor } } : undefined)
    all.push(...data.items)
    cursor = data.nextCursor
  } while (cursor)
  return all.filter((p) => p.currentResidenceType === 'DAY_CARE')
}

export function DayCareAttendancePage({ initialDate = todayIso() }) {
  const { status, can } = usePermissions(),
    view = can('DAY_CARE_ATTENDANCE', 'VIEW'),
    write = can('DAY_CARE_ATTENDANCE', 'CREATE')
  const [date, setDate] = useState(initialDate),
    [rows, setRows] = useState([]),
    [people, setPeople] = useState([])
  const [resident, setResident] = useState(''),
    [arrivalAt, setArrivalAt] = useState('')
  const [problem, setProblem] = useState(null),
    [sheetProblem, setSheetProblem] = useState(null),
    [message, setMessage] = useState(''),
    [busy, setBusy] = useState(false),
    [loading, setLoading] = useState(false)
  // { kind: 'checkout' | 'pickup' | 'correct', row, direction?, pickupList?, exceptions? }
  const [sheet, setSheet] = useState(null)
  const attempts = useRef(new Map())
  useEffect(() => {
    if (status !== 'ready' || !view) return
    let current = true
    loadDayCareResidents()
      .then((list) => {
        if (current) setPeople(list)
      })
      .catch((e) => {
        if (current) setProblem(problemOf(e))
      })
    return () => {
      current = false
    }
  }, [status, view])
  useEffect(() => {
    if (status !== 'ready' || !view || !date) return
    let current = true
    Promise.resolve().then(() => {
      if (current) {
        setLoading(true)
        setRows([])
      }
    })
    getDayCareAttendances({ query: { date } })
      .then(({ data }) => {
        if (current) {
          setRows(data)
          setProblem(null)
        }
      })
      .catch((e) => {
        if (current) {
          setRows([])
          setProblem(problemOf(e))
        }
      })
      .finally(() => {
        if (current) setLoading(false)
      })
    return () => {
      current = false
    }
  }, [status, view, date])
  async function refresh() {
    if (date) {
      const { data } = await getDayCareAttendances({ query: { date } })
      setRows(data)
    }
  }
  // inSheet: lỗi hiện trong sheet đang mở, thành công thì đóng sheet
  async function command(signature, send, success, inSheet = false) {
    if (busy) return
    setBusy(true)
    setProblem(null)
    setSheetProblem(null)
    setMessage('')
    if (!attempts.current.has(signature)) attempts.current.set(signature, crypto.randomUUID())
    try {
      await send({ 'Idempotency-Key': attempts.current.get(signature) })
      attempts.current.delete(signature)
      setMessage(success)
      if (inSheet) setSheet(null)
      await refresh()
    } catch (e) {
      if (inSheet) setSheetProblem(problemOf(e))
      else setProblem(problemOf(e))
    } finally {
      setBusy(false)
    }
  }
  function arrive(residentId, at) {
    const body = { residentId: Number(residentId), at: isoAt(at) }
    command(
      JSON.stringify(['arrive', body]),
      (headers) => postDayCareAttendancesCheckIn({ body, headers }),
      'Đã điểm danh đến.',
    )
  }
  function open(next) {
    setSheetProblem(null)
    setSheet(next)
  }
  // Ghi đón mới cần danh sách được phép đón và ngoại lệ Hiệu lực như màn Quy trình đón
  async function openPickup(row) {
    const [pickupList, exceptions] = await Promise.all([
      getResidentsByResidentIdPickupList({ path: { residentId: row.residentId } })
        .then(({ data }) => data)
        .catch(() => []),
      getPickupExceptions({ query: { residentId: row.residentId } })
        .then(({ data }) => data.filter((e) => e.status === 'EFFECTIVE'))
        .catch(() => []),
    ])
    open({ kind: 'pickup', row, pickupList, exceptions })
  }
  async function pickupRecorded(row, record) {
    if (record?.type === 'INSTITUTE_RETURN') {
      setSheet(null)
      setMessage('Đã ghi bàn giao "Viện đưa về"; điểm danh về được ghi cùng lệnh.')
      try {
        await refresh()
      } catch (e) {
        setProblem(problemOf(e))
      }
      return
    }
    open({ kind: 'checkout', row })
  }
  const personName = (row) => {
    const p = people.find((x) => x.id === row.residentId)
    return p ? nameOf(p) : `Người cao tuổi · mã ${row.residentId}`
  }
  const present = new Set(rows.filter((r) => !CAN_ARRIVE.has(r.status)).map((r) => r.residentId))
  const arrivable = people.filter((p) => !present.has(p.id))
  const isToday = date === todayIso()
  if (status === 'ready' && !view) return <PermissionDeniedState label="Điểm danh bán trú" />
  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="Điểm danh bán trú" subtitle="Đối chiếu hiện diện, ghi đến và về bằng lệnh trực tuyến." />
      <div className="max-w-sm">
        <CareField label="Ngày xem trạng thái" type="date" value={date} onChange={setDate} disabled={busy} />
      </div>
      <ProblemAlert problem={problem} />
      {message && (
        <p role="status" className="rounded-xl border bg-card p-4">
          {message}
        </p>
      )}
      {loading && <p role="status">Đang tải trạng thái có mặt…</p>}
      {write && (
        <form
          className="grid gap-4 rounded-2xl border bg-card p-5 md:grid-cols-2"
          onSubmit={(e) => {
            e.preventDefault()
            if (arrivalAt && new Date(isoAt(arrivalAt)).getTime() > Date.now()) {
              setProblem({
                title: 'Chưa điểm danh được',
                detail: 'Giờ đến thực tế không được sau thời điểm hiện tại.',
                unmetConditions: [],
              })
              return
            }
            arrive(resident, arrivalAt)
          }}
        >
          <h2 className="type-title md:col-span-2">Điểm danh đến</h2>
          <p className="type-body-sm text-muted-foreground md:col-span-2">
            Người có lịch đến hôm nay điểm danh ngay trên thẻ bên dưới; chọn ở đây cho buổi phát sinh ngoài lịch.
          </p>
          <CareField
            label="Người cao tuổi đến"
            options={Object.fromEntries(arrivable.map((p) => [p.id, nameOf(p)]))}
            value={resident}
            onChange={setResident}
            required
            disabled={busy}
          />
          <CareField
            label="Giờ đến thực tế (để trống dùng lúc lệnh)"
            type="datetime-local"
            value={arrivalAt}
            onChange={setArrivalAt}
            disabled={busy}
          />
          <div className="md:col-span-2">
            <Button type="submit" disabled={busy || !resident}>
              Điểm danh đến
            </Button>
          </div>
        </form>
      )}
      {!date && <p>Chọn ngày để xem trạng thái có mặt.</p>}
      {date && !loading && !problem && !rows.length && <p>Chưa có trạng thái có mặt trong ngày đã chọn.</p>}
      <div className="grid gap-4 xl:grid-cols-2">
        {rows.map((row) => {
          const name = personName(row)
          return (
            <article key={row.id} className="flex min-w-0 flex-col gap-3 rounded-xl border bg-card p-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <h2 className="type-title">{name}</h2>
                <StatusBadge status={STATUS[row.status]} />
              </div>
              {row.adHocSession && <p>Buổi phát sinh</p>}
              {row.lateAbsenceReported && <p>Báo vắng muộn đã được lưu kèm.</p>}
              <dl className="grid grid-cols-2 gap-2">
                <dt>Dự kiến đến</dt>
                <dd>{row.expectedArrival || 'Chưa có'}</dd>
                <dt>Dự kiến về hiện hành</dt>
                <dd>{row.currentExpectedReturn || 'Chưa có'}</dd>
                <dt>Đã đến</dt>
                <dd>{row.arrivedAt ? formatDateTime(row.arrivedAt) : 'Chưa điểm danh'}</dd>
                <dt>Đã về</dt>
                <dd>{row.leftAt ? formatDateTime(row.leftAt) : 'Chưa điểm danh'}</dd>
              </dl>
              {write && (
                <div className="flex flex-wrap gap-3 border-t pt-4">
                  {isToday && CAN_ARRIVE.has(row.status) && (
                    <Button
                      disabled={busy}
                      aria-label={`Điểm danh đến cho ${name}`}
                      onClick={() => arrive(row.residentId)}
                    >
                      Điểm danh đến
                    </Button>
                  )}
                  {row.status === 'PRESENT' && (
                    <Button
                      disabled={busy}
                      aria-label={`Điểm danh về cho ${name}`}
                      onClick={() => open({ kind: 'checkout', row })}
                    >
                      Điểm danh về
                    </Button>
                  )}
                  {row.arrivalRecordId && (
                    <Button
                      variant="outline"
                      disabled={busy}
                      aria-label={`Đính chính giờ đến của ${name}`}
                      onClick={() => open({ kind: 'correct', row, direction: 'ARRIVE' })}
                    >
                      Đính chính giờ đến
                    </Button>
                  )}
                  {row.departureRecordId && (
                    <Button
                      variant="outline"
                      disabled={busy}
                      aria-label={`Đính chính giờ về của ${name}`}
                      onClick={() => open({ kind: 'correct', row, direction: 'LEAVE' })}
                    >
                      Đính chính giờ về
                    </Button>
                  )}
                </div>
              )}
            </article>
          )
        })}
      </div>
      {sheet?.kind === 'checkout' && (
        <CheckoutSheet
          row={sheet.row}
          residentName={personName(sheet.row)}
          busy={busy}
          problem={sheetProblem}
          onClose={() => setSheet(null)}
          onRecordPickup={() => openPickup(sheet.row)}
          onSubmit={(body) =>
            command(
              JSON.stringify(['leave', sheet.row.id, body]),
              (headers) => postDayCareAttendancesByIdCheckOut({ path: { id: sheet.row.id }, body, headers }),
              'Đã điểm danh về; các công việc chưa đến hạn liên quan đã được xử lý.',
              true,
            )
          }
        />
      )}
      {sheet?.kind === 'pickup' && (
        <RecordPickupSheet
          residentId={sheet.row.residentId}
          residentName={personName(sheet.row)}
          pickupList={sheet.pickupList}
          exceptions={sheet.exceptions}
          types={DAY_CARE_PICKUP_TYPES}
          onClose={() => open({ kind: 'checkout', row: sheet.row })}
          onDone={(_, record) => pickupRecorded(sheet.row, record)}
        />
      )}
      {sheet?.kind === 'correct' && (
        <CorrectionSheet
          residentName={personName(sheet.row)}
          direction={sheet.direction}
          current={sheet.direction === 'ARRIVE' ? sheet.row.arrivedAt : sheet.row.leftAt}
          busy={busy}
          problem={sheetProblem}
          onClose={() => setSheet(null)}
          onSubmit={(body) => {
            const id = sheet.direction === 'ARRIVE' ? sheet.row.arrivalRecordId : sheet.row.departureRecordId
            command(
              JSON.stringify(['correct', id, body]),
              (headers) => postDayCareAttendanceRecordsByIdCorrect({ path: { id }, body, headers }),
              'Đã gửi đính chính; kết quả áp dụng theo quyền và phê duyệt.',
              true,
            )
          }}
        />
      )}
    </div>
  )
}
