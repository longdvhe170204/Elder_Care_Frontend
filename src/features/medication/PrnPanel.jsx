import { useCallback, useState } from 'react'
import { Clock } from 'lucide-react'
import { Card, CardContent, CardHeader } from '@/components/ui/card'
import { AllergyNote } from '@/common/CareNotes'
import { ProblemAlert } from '@/common/ProblemAlert'
import { ResidentAvatar } from '@/common/ResidentAvatar'
import { problemOf } from '@/common/problem'
import { cn } from '@/lib/utils'
import { DoseTags } from './DoseTags'
import { PrnActionSheets, PrnStatusSection } from './PrnActions'
import { loadPrnOrders, recordEffectiveness, recordPrn } from './prnApi'
import { ResidentPicker } from './ResidentPicker'

// Thuốc khi cần (spec 006 User Story 6; FR-024, FR-025): không có lịch, ghi từng lần kèm lý do. Đơn, lịch sử và thời
// điểm sớm nhất được dùng đọc từ api-006; chặn khi chưa đủ khoảng cách tối thiểu hoặc đã đủ số lần trong 24 giờ trượt
// do backend tính, không có thao tác vượt chặn.

export function PrnPanel({ canRecord, now, onSaved }) {
  const [resident, setResident] = useState(null)
  const [orders, setOrders] = useState(null)
  const [problem, setProblem] = useState(null)
  const [recording, setRecording] = useState(null)
  const [effecting, setEffecting] = useState(null)

  const load = useCallback(async (id) => {
    try {
      setOrders(await loadPrnOrders(id))
      setProblem(null)
    } catch (error) {
      setOrders([])
      setProblem(problemOf(error))
    }
  }, [])

  function pick(r) {
    setResident(r)
    setOrders(null)
    setProblem(null)
    load(r.id)
  }

  async function save(order, entry) {
    await recordPrn(order, entry)
    setRecording(null)
    onSaved(`Đã lưu lần dùng ${order.drug} lúc ${entry.time}.`)
    await load(resident.id)
  }

  async function saveEffect(order, use, text, key) {
    await recordEffectiveness(order, use.id, text, key)
    setEffecting(null)
    onSaved(`Đã ghi hiệu quả lần dùng ${order.drug} lúc ${use.time}.`)
    await load(resident.id)
  }

  return (
    <div className="flex flex-col gap-6 lg:flex-row lg:items-start">
      {/* Cột trái: Danh sách tối đa 8 người cao tuổi có phân trang */}
      <div className="w-full lg:w-80 lg:shrink-0">
        <div className="flex flex-col gap-3 rounded-2xl border border-slate-200/90 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between px-0.5">
            <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
              Danh sách người cao tuổi
            </h3>
          </div>
          <ResidentPicker onPick={pick} selectedId={resident?.id} />
        </div>
      </div>

      {/* Cột phải: Banner cụ đang chọn, thông báo cảnh báo và danh sách thẻ đơn thuốc PRN */}
      <div className="flex min-w-0 flex-1 flex-col gap-5">
        <ProblemAlert problem={problem} />

        {/* Banner lâm sàng tóm tắt của người cao tuổi đang chọn */}
        {resident && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200/90 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center gap-3">
              <ResidentAvatar
                name={resident.personalInfo?.fullName ?? ''}
                code={String(resident.id)}
                className="size-11 text-sm font-bold shadow-xs"
              />
              <div className="flex flex-col gap-0.5">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-base font-bold text-slate-900 dark:text-slate-100">
                    {resident.personalInfo?.fullName ?? resident.name}
                  </span>
                  <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-600 tabular-nums dark:bg-slate-800 dark:text-slate-300">
                    {resident.profileCode}
                  </span>
                </div>
                <span className="text-xs text-slate-500">
                  Chỉ định dùng thuốc khi cần (PRN) theo triệu chứng lâm sàng
                </span>
              </div>
            </div>

            {orders && (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 border border-emerald-200 px-3 py-1.5 text-xs font-bold text-emerald-800 dark:bg-emerald-950/40 dark:border-emerald-800 dark:text-emerald-200 shadow-xs">
                <Clock className="size-3.5 text-emerald-600" />
                <span className="tabular-nums">{orders.length}</span> đơn thuốc khi cần
              </span>
            )}
          </div>
        )}

        {/* Trạng thái chưa chọn người cao tuổi */}
        {!resident && (
          <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-slate-200 bg-white/50 p-12 text-center dark:border-slate-800 dark:bg-slate-900/50">
            <div className="rounded-full bg-slate-100 p-3.5 dark:bg-slate-800">
              <Clock className="size-6 text-slate-400" />
            </div>
            <h4 className="mt-3 text-sm font-bold text-slate-800 dark:text-slate-200">
              Chưa chọn người cao tuổi
            </h4>
            <p className="mt-1 max-w-sm text-xs text-slate-500">
              Chọn người cao tuổi từ danh sách bên trái để xem đơn thuốc khi cần (PRN) và ghi nhận lần dùng.
            </p>
          </div>
        )}

        {resident && !orders && !problem && (
          <div className="rounded-2xl border border-slate-200/80 bg-white p-8 text-center text-xs text-slate-500 shadow-xs dark:border-slate-800 dark:bg-slate-900">
            Đang tải đơn thuốc khi cần…
          </div>
        )}

        {resident && orders?.length === 0 && !problem && (
          <div className="rounded-2xl border border-dashed border-slate-200 bg-white/60 p-8 text-center text-xs text-slate-500 shadow-xs dark:border-slate-800 dark:bg-slate-900">
            Người cao tuổi này chưa có đơn thuốc khi cần đang hiệu lực.
          </div>
        )}

        {/* Lưới danh sách đơn thuốc khi cần */}
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {(orders ?? []).map((o) => {
            const r = o.resident
            return (
              <Card
                key={o.id}
                className="flex flex-col gap-3.5 rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md dark:border-slate-800 dark:bg-slate-900"
              >
                <CardHeader className="flex flex-row items-center gap-3 border-b border-slate-100 p-0 pb-3 dark:border-slate-800">
                  <ResidentAvatar name={r.name} code={r.code} initials={r.initials} className="size-9 text-xs font-bold shadow-xs" />
                  <div className="flex min-w-0 flex-1 flex-col">
                    <span className="truncate text-sm font-bold text-slate-900 dark:text-slate-100">{r.name}</span>
                    <span className="text-xs text-slate-500">{o.dose}, {o.route}</span>
                  </div>
                  <DoseTags dose={o} />
                </CardHeader>
                <CardContent className="flex flex-1 flex-col gap-3.5 p-0 pt-1">
                  <AllergyNote allergies={r.allergies} />

                  <div className="flex flex-col gap-1.5">
                    <div className="flex items-start justify-between gap-2">
                      <h4 className="text-base font-bold text-slate-900 tracking-tight dark:text-slate-100">
                        {o.drug}
                      </h4>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="inline-flex items-center rounded-md bg-amber-50 px-2 py-0.5 text-[11px] font-bold text-amber-800 border border-amber-200 dark:bg-amber-950/40 dark:text-amber-200 dark:border-amber-800">
                          Khi cần (PRN)
                        </span>
                        {o.maxPer24h != null && (
                          <span
                            className={cn(
                              'inline-flex items-center rounded-md px-2 py-0.5 text-[11px] font-bold border tabular-nums',
                              o.usesIn24h >= o.maxPer24h
                                ? 'bg-rose-50 text-rose-800 border-rose-200 dark:bg-rose-950/40 dark:text-rose-200 dark:border-rose-800'
                                : o.usesIn24h === o.maxPer24h - 1
                                  ? 'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/40 dark:text-amber-200 dark:border-amber-800'
                                  : 'bg-slate-50 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700',
                            )}
                          >
                            Đã dùng {o.usesIn24h}/{o.maxPer24h} lần
                          </span>
                        )}
                      </div>
                    </div>
                    {o.indication && (
                      <div className="inline-flex items-center gap-1.5 rounded-xl bg-sky-50 border border-sky-100 px-3 py-1.5 text-xs font-semibold text-sky-900 dark:bg-sky-950/40 dark:border-sky-900 dark:text-sky-200 w-fit">
                        Chỉ định: {o.indication}
                      </div>
                    )}
                  </div>

                  <PrnStatusSection
                    order={o}
                    canRecord={canRecord}
                    onRecord={setRecording}
                    onRecordEffect={(order, use) => setEffecting({ order, use })}
                  />
                </CardContent>
              </Card>
            )
          })}
        </div>
      </div>

      <PrnActionSheets
        recording={recording}
        effecting={effecting}
        now={now}
        onCloseRecord={() => setRecording(null)}
        onCloseEffect={() => setEffecting(null)}
        onSaveRecord={save}
        onSaveEffect={saveEffect}
      />
    </div>
  )
}
