import { useCallback, useEffect, useState } from 'react'
import { Stethoscope } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { getResidentsById } from '@/api/api001'
import {
  getPrnAdministrationsAwaitingDoctorConfirmation,
  postPrescriptionsByIdPrnAdministrationsByPrnIdDoctorConfirmation,
} from '@/api/api006'
import { formatDateTime } from '@/common/dateTime'
import { ProblemAlert } from '@/common/ProblemAlert'
import { problemOf } from '@/common/problem'
import { measurementLabel, measurementUnit } from './measurements'

// Q-512: lần dùng thuốc khi cần Bác sĩ đã đồng ý (tại chỗ hoặc qua điện thoại) mà chưa xác nhận lại. Bác sĩ xác nhận
// "phù hợp hướng dẫn của gia đình, không thấy chống chỉ định" bằng một lần bấm; không phải kê đơn.

const REASON = {
  ORDER_REQUIRES: 'Đơn yêu cầu Bác sĩ đồng ý',
  CONDITION_NOT_MET: 'Chỉ số không đạt điều kiện dùng',
  BOTH: 'Đơn yêu cầu và chỉ số không đạt điều kiện',
}

export function PrnDoctorQueue({ onSaved }) {
  const [items, setItems] = useState(null)
  const [names, setNames] = useState({})
  const [problem, setProblem] = useState(null)
  const [busy, setBusy] = useState(null)

  // Tải danh sách và họ tên người cao tuổi; lỗi thì trả problem để màn hiện
  async function fetchQueue() {
    try {
      const { data } = await getPrnAdministrationsAwaitingDoctorConfirmation({})
      const list = data ?? []
      const ids = [...new Set(list.map((a) => a.residentId))]
      const profiles = await Promise.allSettled(ids.map((id) => getResidentsById({ path: { id } })))
      const byId = Object.fromEntries(
        ids.map((id, i) => [id, profiles[i].status === 'fulfilled' ? profiles[i].value.data?.personalInfo?.fullName : null]),
      )
      return { list, byId, error: null }
    } catch (error) {
      return { list: [], byId: {}, error: problemOf(error) }
    }
  }

  const apply = useCallback(({ list, byId, error }) => {
    setItems(list)
    setNames(byId)
    if (error) setProblem(error)
  }, [])

  useEffect(() => {
    let live = true
    fetchQueue().then((r) => live && apply(r))
    return () => {
      live = false
    }
  }, [apply])

  async function confirm(a) {
    setBusy(a.id)
    setProblem(null)
    try {
      await postPrescriptionsByIdPrnAdministrationsByPrnIdDoctorConfirmation({
        path: { id: a.prescriptionId, prnId: a.id },
        headers: { 'Idempotency-Key': crypto.randomUUID() },
        body: {},
      })
      onSaved?.('Đã xác nhận lần dùng thuốc khi cần.')
      apply(await fetchQueue())
    } catch (error) {
      setProblem(problemOf(error))
    } finally {
      setBusy(null)
    }
  }

  if (!items || (items.length === 0 && !problem)) return null
  return (
    <section
      aria-label="Lần dùng thuốc khi cần chờ Bác sĩ xác nhận"
      className="flex flex-col gap-3 rounded-2xl border border-amber-200 bg-amber-50/60 p-4 dark:border-amber-900/50 dark:bg-amber-950/30"
    >
      <h3 className="flex items-center gap-2 text-sm font-bold text-amber-950 dark:text-amber-100">
        <Stethoscope className="size-4" aria-hidden="true" />
        Chờ Bác sĩ xác nhận ({items.length})
      </h3>
      <ProblemAlert problem={problem} />
      <ul className="flex flex-col divide-y divide-amber-200/70 dark:divide-amber-900/40">
        {items.map((a) => (
          <li key={a.id} className="flex flex-wrap items-center justify-between gap-3 py-2 text-xs">
            <div className="flex min-w-0 flex-col gap-0.5">
              <span className="font-semibold text-slate-900 dark:text-slate-100">
                {names[a.residentId] ?? `Người cao tuổi #${a.residentId}`} · {formatDateTime(a.administeredAt)}
              </span>
              <span className="text-slate-700 dark:text-slate-300">
                Lý do: {a.reason}
                {(a.measurements ?? []).length > 0 &&
                  ` · ${a.measurements.map((m) => `${measurementLabel(m.code)} ${m.value}${measurementUnit(m.code) ? ` ${measurementUnit(m.code)}` : ''}`).join(', ')}`}
              </span>
              <span className="text-[11px] text-muted-foreground">
                {REASON[a.doctorAgreementReason] ?? 'Bác sĩ đã đồng ý'} · Ghi bởi {a.administeredBy ?? 'chưa có'}
              </span>
            </div>
            <Button size="sm" className="h-8 rounded-xl text-xs" disabled={busy === a.id} onClick={() => confirm(a)}>
              Xác nhận phù hợp hướng dẫn
            </Button>
          </li>
        ))}
      </ul>
    </section>
  )
}
