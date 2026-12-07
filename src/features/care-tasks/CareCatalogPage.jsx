import { useEffect, useState } from 'react'
import {
  getTaskTypes,
  postTaskTypes,
  putTaskTypesById,
  postTaskTypesByIdDeactivate,
  postTaskTypesByIdReactivate,
  getResultValues,
  postResultValues,
  putResultValuesById,
  postResultValuesByIdDeactivate,
  postResultValuesByIdReactivate,
  getNonPerformanceReasonTypes,
  postNonPerformanceReasonTypes,
  putNonPerformanceReasonTypesById,
  postNonPerformanceReasonTypesByIdDeactivate,
  postNonPerformanceReasonTypesByIdReactivate,
  getDailyRoutines,
  postDailyRoutines,
  putDailyRoutinesById,
  postDailyRoutinesByIdDeactivate,
  postDailyRoutinesByIdReactivate,
} from '@/api'
import { Button } from '@/components/ui/button'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog'
import { PageHeader } from '@/common/PageHeader'
import { SectionTabs } from '@/common/SectionTabs'
import { StatusBadge } from '@/common/StatusBadge'
import { ProblemAlert } from '@/common/ProblemAlert'
import { PermissionDeniedState } from '@/common/PageState'
import { problemOf } from '@/common/problem'
import { usePermissions } from '@/common/permissions/permissions'
import { CareField, CareCheck } from './CareField'
import { CARE_ROLES, IMPORTANCE, RESULT_TYPES, TASK_GROUPS } from './carePlanLabels'
import { CARE_LEVEL_ORDER, CARE_LEVEL_SHORT_LABELS } from '../assessments/assessmentLabels'

const CATALOGS = {
  tasks: {
    title: 'Loại công việc',
    get: getTaskTypes,
    create: postTaskTypes,
    update: putTaskTypesById,
    deactivate: postTaskTypesByIdDeactivate,
    reactivate: postTaskTypesByIdReactivate,
  },
  results: {
    title: 'Giá trị kết quả',
    get: getResultValues,
    create: postResultValues,
    update: putResultValuesById,
    deactivate: postResultValuesByIdDeactivate,
    reactivate: postResultValuesByIdReactivate,
  },
  reasons: {
    title: 'Lý do không thực hiện',
    get: getNonPerformanceReasonTypes,
    create: postNonPerformanceReasonTypes,
    update: putNonPerformanceReasonTypesById,
    deactivate: postNonPerformanceReasonTypesByIdDeactivate,
    reactivate: postNonPerformanceReasonTypesByIdReactivate,
  },
  // 005 FR-056 (Q-416): mốc chung của toàn viện hiện trên Lịch chăm sóc hằng ngày; mọi thay đổi áp dụng từ ngày hôm sau
  routines: {
    title: 'Mốc sinh hoạt cố định',
    fn: 'DAILY_ROUTINE',
    get: getDailyRoutines,
    create: postDailyRoutines,
    update: putDailyRoutinesById,
    deactivate: postDailyRoutinesByIdDeactivate,
    reactivate: postDailyRoutinesByIdReactivate,
  },
}

// Nút bật lại dùng tông xanh lá "Đã xong, ổn định" (DESIGN.md), khác tông đỏ của nút Ngừng hiệu lực
const REACTIVATE_CLASS = 'bg-success text-success-foreground hover:bg-[color-mix(in_oklch,var(--success),var(--success-foreground)_12%)]'
const isActive = (row) => (row.status ? row.status === 'ACTIVE' : row.active)
const today = () => new Date().toLocaleDateString('sv-SE')

function effectiveNote(row) {
  if (!row.effectiveFrom || row.effectiveFrom <= today()) return null
  const [y, m, d] = row.effectiveFrom.split('-')
  return `${row.active ? 'Giá trị mới' : 'Ngừng'} áp dụng từ ${d}/${m}/${y}`
}
// Q-499: mức chăm sóc được việc mặc định của mốc; rỗng là mọi mức
function levelsNote(row) {
  if (row.taskTypeId == null) return null
  const levels = row.careLevels ?? []
  return `Việc mặc định: ${
    levels.length === 0 ? 'mọi mức chăm sóc' : levels.map((level) => CARE_LEVEL_SHORT_LABELS[level]).join(', ')
  }`
}
const NUMBERS = ['windowBeforeMinutes', 'windowAfterMinutes', 'serviceId', 'upperLimit', 'estimatedMinutes']
const labelOf = (labels, value) => labels[value] ?? value ?? '—'

function CatalogTable({ kind, items, canUpdate, onEdit }) {
  return (
    <Table variant="grid" aria-label={CATALOGS[kind].title} className="min-w-[700px]">
      <TableHeader>
        <TableRow>
          {kind === 'routines' && <TableHead scope="col">Giờ</TableHead>}
          <TableHead scope="col">Tên</TableHead>
          {kind === 'tasks' && (
            <>
              <TableHead scope="col">Nhóm và kết quả</TableHead>
              <TableHead scope="col">Vai trò và mức quan trọng</TableHead>
              <TableHead scope="col">Thời lượng và chi phí</TableHead>
            </>
          )}
          {kind === 'routines' && <TableHead scope="col">Phạm vi áp dụng</TableHead>}
          {kind === 'results' && <TableHead scope="col">Loại và mã</TableHead>}
          <TableHead scope="col">Trạng thái</TableHead>
          {canUpdate && <TableHead scope="col">Thao tác</TableHead>}
        </TableRow>
      </TableHeader>
      <TableBody>
        {items.map((row) => (
          <TableRow key={row.id}>
            {kind === 'routines' && <TableCell className="align-top font-medium tabular-nums">{row.time || '—'}</TableCell>}
            <TableCell className="min-w-44 max-w-64 whitespace-normal align-top">
              <span className="type-label break-words">{row.name}</span>
              {row.fixed && <p className="type-body-sm text-muted-foreground">Lý do cố định</p>}
            </TableCell>
            {kind === 'tasks' && (
              <>
                <TableCell className="max-w-56 whitespace-normal align-top">
                  <p>{labelOf(TASK_GROUPS, row.group)}</p>
                  <p className="type-body-sm text-muted-foreground">{labelOf(RESULT_TYPES, row.resultType)}</p>
                </TableCell>
                <TableCell className="max-w-56 whitespace-normal align-top">
                  <p>{labelOf(CARE_ROLES, row.defaultRole)}</p>
                  <p className="type-body-sm text-muted-foreground">{labelOf(IMPORTANCE, row.defaultImportance)}</p>
                </TableCell>
                <TableCell className="align-top">
                  <p>{row.estimatedMinutes == null ? '—' : `${row.estimatedMinutes} phút`}</p>
                  <p className="type-body-sm text-muted-foreground">{row.billable ? 'Có tính phí' : 'Không tính phí'}</p>
                </TableCell>
              </>
            )}
            {kind === 'routines' && (
              <TableCell className="max-w-72 whitespace-normal align-top">
                {row.taskTypeId == null ? 'Chỉ hiện trên lịch chung' : levelsNote(row)}
              </TableCell>
            )}
            {kind === 'results' && (
              <TableCell className="whitespace-normal align-top">
                <p>{labelOf({ SLEEP_QUALITY: 'Chất lượng ngủ', MOOD: 'Tâm trạng', BEHAVIOR: 'Hành vi' }, row.type)}</p>
                <p className="type-body-sm text-muted-foreground">{row.code || '—'}</p>
              </TableCell>
            )}
            <TableCell className="max-w-56 whitespace-normal align-top">
              <StatusBadge status={isActive(row) ? 'Hiệu lực' : 'Ngừng hiệu lực'} />
              {effectiveNote(row) && <p className="type-body-sm text-muted-foreground">{effectiveNote(row)}</p>}
            </TableCell>
            {canUpdate && (
              <TableCell className="align-top">
                {!row.fixed && <div className="flex gap-2">
                  <Button size="lg" variant="outline" aria-label={`Sửa ${row.name}`} onClick={() => onEdit({ row })}>Sửa</Button>
                  {/* BR-M15-06: mục đã ngừng được bật lại; hai nút khác màu để không bấm nhầm */}
                  {isActive(row) ? (
                    <Button size="lg" variant="destructive" aria-label={`Ngừng ${row.name}`} onClick={() => onEdit({ row, deactivate: true })}>Ngừng hiệu lực</Button>
                  ) : (
                    <Button size="lg" className={REACTIVATE_CLASS} aria-label={`Bật lại ${row.name}`} onClick={() => onEdit({ row, reactivate: true })}>Bật lại hiệu lực</Button>
                  )}
                </div>}
              </TableCell>
            )}
          </TableRow>
        ))}
      </TableBody>
    </Table>
  )
}

function CatalogForm({ kind, row, deactivate, reactivate, onSaved, onReload }) {
  const toggle = deactivate || reactivate
  const [values, setValues] = useState(() => ({
    name: '',
    group: '',
    professional: false,
    resultType: '',
    defaultRole: '',
    defaultImportance: '',
    billable: false,
    type: '',
    code: '',
    ruleGroup: '',
    ...row,
    taskTypeId: row?.taskTypeId == null ? '' : String(row.taskTypeId),
    careLevels: row?.careLevels?.length ? row.careLevels : CARE_LEVEL_ORDER,
    certificates: (row?.certificates ?? []).join(', '),
  }))
  // Q-475: mốc có loại công việc thành mục mặc định của kế hoạch chăm sóc đầu tiên
  const [taskTypes, setTaskTypes] = useState(null)
  useEffect(() => {
    if (kind !== 'routines' || toggle) return undefined
    let cancelled = false
    getTaskTypes()
      .then(({ data }) => {
        if (!cancelled) setTaskTypes(data.filter((type) => type.status === 'ACTIVE' && type.group !== 'MEDICATION'))
      })
      .catch(() => {
        if (!cancelled) setTaskTypes([])
      })
    return () => {
      cancelled = true
    }
  }, [kind, toggle])
  const [reason, setReason] = useState('')
  const [error, setError] = useState(null)
  const [reasonError, setReasonError] = useState(false)
  const [levelsError, setLevelsError] = useState(false)
  const [busy, setBusy] = useState(false)
  const set = (name, value) => setValues((old) => ({ ...old, [name]: value }))
  const field = (name, label, options, type = 'text', required = false) => (
    <CareField
      key={name}
      label={label}
      value={values[name]}
      onChange={(value) => set(name, value)}
      options={options}
      type={type}
      required={required}
    />
  )
  async function submit(event) {
    event.preventDefault()
    if (toggle && kind !== 'routines' && !reason.trim()) {
      setReasonError(true)
      return
    }
    if (!toggle && kind === 'routines' && values.taskTypeId && values.careLevels.length === 0) {
      setLevelsError(true)
      return
    }
    let body =
      kind === 'routines'
        ? {
            name: values.name,
            time: values.time,
            taskTypeId: values.taskTypeId ? Number(values.taskTypeId) : null,
            ...(values.taskTypeId && {
              careLevels: CARE_LEVEL_ORDER.filter((level) => values.careLevels.includes(level)),
            }),
          }
        : kind === 'reasons'
        ? { name: values.name }
        : kind === 'results'
          ? { type: values.type, code: values.code, name: values.name, ruleGroup: values.ruleGroup || null }
          : {
              name: values.name,
              group: values.group,
              professional: values.professional,
              resultType: values.resultType,
              defaultRole: values.defaultRole,
              defaultImportance: values.defaultImportance,
              billable: values.billable,
              certificates: values.certificates
                .split(',')
                .map((v) => v.trim())
                .filter(Boolean),
              vitalSignType: values.vitalSignType || null,
              ...Object.fromEntries(
                NUMBERS.map((key) => [key, values[key] === '' || values[key] == null ? null : Number(values[key])]),
              ),
            }
    if (toggle) body = kind === 'routines' ? undefined : { reason: reason.trim() }
    setBusy(true)
    setError(null)
    try {
      const operation = deactivate
        ? CATALOGS[kind].deactivate
        : reactivate
          ? CATALOGS[kind].reactivate
          : row
            ? CATALOGS[kind].update
            : CATALOGS[kind].create
      await operation({
        path: row ? { id: row.id } : undefined,
        body,
        headers: {
          'Idempotency-Key': crypto.randomUUID(),
          ...(row && (!toggle || kind === 'routines') && { 'If-Match': `"${row.version}"` }),
        },
      })
      onSaved()
    } catch (failure) {
      setError(problemOf(failure))
    } finally {
      setBusy(false)
    }
  }
  return (
    <form onSubmit={submit} className="flex flex-col gap-4">
      <ProblemAlert problem={error}>
        {error?.status === 412 && (
          <>
            <p>{error.currentValue?.name}</p>
            <Button type="button" variant="outline" size="lg" onClick={onReload}>
              Tải lại danh mục
            </Button>
          </>
        )}
      </ProblemAlert>
      {deactivate && kind === 'routines' ? (
        <p>Ngừng mốc {row.name}: từ ngày mai mốc không còn hiện trên lịch chăm sóc hằng ngày.</p>
      ) : reactivate && kind === 'routines' ? (
        <p>Bật lại mốc {row.name}: từ ngày mai mốc hiện lại trên lịch chăm sóc hằng ngày.</p>
      ) : toggle ? (
        <>
          <CareField label="Lý do" value={reason} onChange={setReason} type="textarea" maxLength={2000} />
          <p className="type-body-sm text-muted-foreground">
            {deactivate ? 'Ngừng hiệu lực' : 'Bật lại hiệu lực'}: {row.name}
          </p>
          {reasonError && (
            <p role="alert" className="text-destructive">
              Nhập lý do trước khi thực hiện.
            </p>
          )}
        </>
      ) : (
        <>
          <CareField
            label="Tên"
            value={values.name}
            onChange={(value) => set('name', value)}
            required
            maxLength={200}
          />
          {kind === 'tasks' && (
            <div className="grid gap-4 sm:grid-cols-2">
              {field('group', 'Nhóm công việc', TASK_GROUPS, 'text', true)}
              {field('resultType', 'Kết quả cần ghi', RESULT_TYPES, 'text', true)}
              {field('defaultRole', 'Vai trò mặc định', CARE_ROLES, 'text', true)}
              {field('defaultImportance', 'Mức quan trọng mặc định', IMPORTANCE, 'text', true)}
              <CareCheck
                label="Công việc chuyên môn"
                checked={values.professional}
                onChange={(value) => set('professional', value)}
              />
              <CareCheck label="Có tính phí" checked={values.billable} onChange={(value) => set('billable', value)} />
              {field('windowBeforeMinutes', 'Khung trước (phút)', null, 'number')}
              {field('windowAfterMinutes', 'Khung sau (phút)', null, 'number')}
              {/* Q-478: cộng ở màn Phân công chăm sóc trong ca để so tải nhân viên */}
              {field('estimatedMinutes', 'Thời lượng dự kiến (phút)', null, 'number')}
              {field('serviceId', 'Mã dịch vụ', null, 'number')}
              {field('upperLimit', 'Giới hạn trên', null, 'number')}
              {field('vitalSignType', 'Loại chỉ số')}
              {field('certificates', 'Mã chứng chỉ, cách nhau bằng dấu phẩy')}
            </div>
          )}
          {kind === 'routines' && (
            <>
              {field('time', 'Giờ (HH:mm)', null, 'time', true)}
              {field(
                'taskTypeId',
                'Loại công việc (không bắt buộc)',
                Object.fromEntries((taskTypes ?? []).map((type) => [String(type.id), type.name])),
              )}
              <p className="type-body-sm text-muted-foreground">
                Để trống thì mốc chỉ hiện trên lịch. Có loại công việc thì mốc là việc mặc định hằng ngày của người cao tuổi ở
                các mức chăm sóc được chọn dưới đây, và được điền sẵn vào kế hoạch chăm sóc đầu tiên của họ.
              </p>
              {values.taskTypeId && (
                <fieldset className="flex flex-col gap-2 rounded-lg border bg-muted/50 p-4">
                  <legend className="type-label">Áp dụng cho mức chăm sóc</legend>
                  <div className="flex flex-wrap gap-x-6">
                    {CARE_LEVEL_ORDER.map((level) => (
                      <CareCheck
                        key={level}
                        label={CARE_LEVEL_SHORT_LABELS[level]}
                        checked={values.careLevels.includes(level)}
                        onChange={(checked) => {
                          setLevelsError(false)
                          set(
                            'careLevels',
                            checked
                              ? [...values.careLevels, level]
                              : values.careLevels.filter((value) => value !== level),
                          )
                        }}
                      />
                    ))}
                  </div>
                  {levelsError && (
                    <p role="alert" className="text-destructive">
                      Chọn ít nhất một mức chăm sóc.
                    </p>
                  )}
                </fieldset>
              )}
              <p className="type-body-sm text-muted-foreground">Thay đổi áp dụng từ ngày mai; lịch hôm nay giữ giá trị cũ.</p>
            </>
          )}
          {kind === 'results' && (
            <>
              {field(
                'type',
                'Loại kết quả',
                { SLEEP_QUALITY: 'Chất lượng ngủ', MOOD: 'Tâm trạng', BEHAVIOR: 'Hành vi' },
                'text',
                true,
              )}
              {field('code', 'Mã giá trị', null, 'text', true)}
              {field('ruleGroup', 'Nhóm quy tắc', { INSOMNIA: 'Mất ngủ', NEGATIVE: 'Tiêu cực' })}
            </>
          )}
        </>
      )}
      <Button
        size="lg"
        variant={deactivate ? 'destructive' : 'default'}
        className={reactivate ? REACTIVATE_CLASS : undefined}
        disabled={busy || error?.status === 412}
        type="submit"
      >
        {busy ? 'Đang lưu…' : deactivate ? 'Xác nhận ngừng' : reactivate ? 'Xác nhận bật lại' : 'Lưu danh mục'}
      </Button>
    </form>
  )
}

export function CareCatalogPage() {
  const { can } = usePermissions()
  const [kind, setKind] = useState('tasks')
  const [items, setItems] = useState([])
  const [loading, setLoading] = useState(true)
  const [failure, setFailure] = useState(null)
  const [reload, setReload] = useState(0)
  const [editing, setEditing] = useState(null)
  // Mục đã ngừng không xoá được (luật 1.5) nên mặc định ẩn cho gọn; bật ô này để xem và bật lại (BR-M15-06)
  const [showInactive, setShowInactive] = useState(false)
  const inactiveCount = items.filter((row) => !isActive(row)).length
  const visible = showInactive ? items : items.filter(isActive)
  useEffect(() => {
    let cancelled = false
    CATALOGS[kind]
      .get()
      .then(({ data }) => {
        if (!cancelled) {
          setItems(data)
          setFailure(null)
          setLoading(false)
        }
      })
      .catch((error) => {
        if (!cancelled) {
          setFailure(problemOf(error))
          setLoading(false)
        }
      })
    return () => {
      cancelled = true
    }
  }, [kind, reload])
  function refresh() {
    setEditing(null)
    setLoading(true)
    setReload((value) => value + 1)
  }
  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="Danh mục chăm sóc" subtitle="Loại công việc, giá trị kết quả, lý do không thực hiện và mốc sinh hoạt cố định" />
      <SectionTabs
        label="Loại danh mục"
        semantics="pressed"
        value={kind}
        onChange={(key) => {
          setLoading(true)
          setKind(key)
        }}
        tabs={Object.entries(CATALOGS).map(([key, value]) => [key, value.title])}
      />
      {failure?.status === 403 ? (
        <PermissionDeniedState label="danh mục chăm sóc" />
      ) : (
        <section className="flex min-w-0 flex-col gap-4 rounded-xl border bg-card p-4 sm:p-5" aria-busy={loading}>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="type-title">{CATALOGS[kind].title}</h2>
              {kind === 'routines' && <p className="type-body-sm mt-1 text-muted-foreground">Phân biệt mốc lịch chung và việc mặc định theo mức chăm sóc.</p>}
            </div>
            {can(CATALOGS[kind].fn ?? 'CARE_TASK_CATALOG', 'CREATE') && (
              <Button size="lg" onClick={() => setEditing({ row: null })}>Thêm danh mục</Button>
            )}
          </div>
          <ProblemAlert problem={failure} />
          {!loading && inactiveCount > 0 && (
            <CareCheck label={`Hiện cả mục đã ngừng (${inactiveCount})`} checked={showInactive} onChange={setShowInactive} />
          )}
          {loading ? (
            <p role="status">Đang tải danh mục…</p>
          ) : items.length === 0 ? (
            <p>Chưa có mục danh mục.</p>
          ) : visible.length === 0 ? (
            <p>{`Không có mục đang hiệu lực. Đánh dấu "Hiện cả mục đã ngừng" để xem ${inactiveCount} mục đã ngừng.`}</p>
          ) : (
            <CatalogTable kind={kind} items={visible} canUpdate={can(CATALOGS[kind].fn ?? 'CARE_TASK_CATALOG', 'UPDATE')} onEdit={setEditing} />
          )}
        </section>
      )}
      <Dialog open={editing !== null} onOpenChange={(open) => !open && setEditing(null)}>
        <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-2xl [&_[data-slot=dialog-close]]:size-11">
          <DialogHeader className="pr-12">
            <DialogTitle>
              {editing?.deactivate
                ? 'Ngừng hiệu lực'
                : editing?.reactivate
                  ? 'Bật lại hiệu lực'
                  : editing?.row
                    ? 'Sửa danh mục'
                    : 'Thêm danh mục'}
            </DialogTitle>
            <DialogDescription>{CATALOGS[kind].title}</DialogDescription>
          </DialogHeader>
          {editing && (
            <CatalogForm
              key={`${kind}-${editing.row?.id ?? 'new'}-${editing.deactivate ?? false}-${editing.reactivate ?? false}`}
              kind={kind}
              {...editing}
              onSaved={refresh}
              onReload={refresh}
            />
          )}
        </DialogContent>
      </Dialog>
    </div>
  )
}
