import { useEffect, useRef, useState } from 'react'
import {
  getBedAllocationsSuitableBeds,
  getContracts,
  getFloors,
  getRoomTypes,
  getRooms,
  postBedAllocations,
} from '@/api'
import { ChevronDown } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { ChoiceTray } from '@/common/ChoiceTray'
import { Pager } from '@/common/Pager'
import { usePaged } from '@/common/usePaged'
import { DateField } from '@/common/DateField'
import { TimeField } from '@/common/TimeField'
import { ProblemAlert } from '@/common/ProblemAlert'
import { BED_ALLOCATION_REASONS } from '@/common/quickChoices'
import { problemOf } from '@/common/problem'
import { formatDate, formatDateTime } from '@/common/dateTime'
import { displayDate, isoDate } from '@/common/dateText'
import { cn } from '@/lib/utils'
import { careLevels } from './bedCatalog'

// T028: người dùng tự chọn giường; đổi thời điểm hoặc tải lại luôn bỏ lựa chọn cũ. Audit BF-01 2026-11-26 (chủ dự án duyệt
// bản phác): giường gom theo khu – tầng, mỗi phòng một dòng (tên, loại phòng), giường chọn được là chip tách rời; không xếp
// hạng, không chọn sẵn (Q-307). Không hiện người cùng phòng (chủ dự án chọn 2026-11-26; backend chưa điền `roommates`).
// Người Đang tiếp nhận bắt buộc ghi ngày, giờ vào (chủ dự án chọn 2026-11-26, FR-023 đặt trước giường cho ngày vào).
// defaultDate (yyyy-MM-dd): ngày vào của hợp đồng vừa lập, điền sẵn ô ngày (chủ dự án xác nhận không vi phạm Q-307).
// formId: form nằm trong khung riêng (BedAllocationSheet), nút gửi ở chân khung; onStateChange({ dirty, busy }) cho khung.
// Mục 9 việc để sau BF-01 (chủ dự án duyệt bản phác 2026-11-30): (a) dòng "Theo hợp đồng: <loại phòng> · bắt đầu <ngày>",
// (c) ô tìm phòng, giường, (d) nhóm khu – tầng gập được kèm "n giường trống", (e) giường chưa sẵn sàng là chip nét đứt,
// (f) chân dính "Đã chọn: …" kèm Lý do phân bổ. Vẫn không chọn sẵn giường (Q-307).
// Q-480 (chủ dự án chốt 2026-11-30): mỗi tầng một mức chăm sóc; tầng, phòng, giường lọc theo mức của người cao tuổi (mức
// hiện hành từ đánh giá đầu vào, chưa có thì mức của hợp đồng); người phân bổ không đổi được mức. Chỉ khi không biết mức
// mới cho chọn. Tầng chưa gắn mức thì giường theo mức được phép của phòng; không giường nào ở tầng có mức thì bỏ bước này.

const TIME_PATTERN = /^([01]?\d|2[0-3]):([0-5]\d)$/

const CHIP =
  'inline-flex h-9 cursor-pointer items-center rounded-lg border border-input bg-background px-3 type-body-sm ' +
  'has-checked:border-primary has-checked:bg-primary has-checked:text-primary-foreground ' +
  'has-focus-visible:ring-3 has-focus-visible:ring-ring/50 has-disabled:cursor-default has-disabled:opacity-60'

const SMALL_CHIP = CHIP.replace('h-9', 'h-8').replace('px-3', 'px-2.5')
// Giường chưa sẵn sàng (đang dọn, còn người tới giờ): viền nét đứt
const LATER_CHIP = CHIP.replace('border border-input', 'border border-dashed border-input')

// Tìm theo tên phòng, tên giường, nhãn vị trí; không phân biệt hoa thường, dấu
const fold = (text) =>
  (text ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase()
const matches = (bed, query) =>
  !query.trim() ||
  [bed.location.room, bed.location.bed, bed.location.label].some((t) => fold(t).includes(fold(query.trim())))

// Phòng nam, phòng nữ (003 FR-018 (c)): danh sách chỉ gồm phòng hợp giới tính, ghi chính sách để người dùng thấy
const GENDER_POLICY = { MALE: 'Phòng nam', FEMALE: 'Phòng nữ', UNRESTRICTED: 'Không giới hạn giới tính' }

// Chip lọc gọn: bỏ chữ "Phòng" đầu tên loại phòng (Phòng đôi → Đôi)
const shortType = (name) => {
  const short = (name ?? 'Chưa rõ').replace(/^phòng\s+/i, '')
  return short.charAt(0).toUpperCase() + short.slice(1)
}

// Hồ sơ (001), hợp đồng (004) dùng REGULAR, cơ cấu phòng (003) dùng FREQUENT cho Chăm sóc thường xuyên
const toRoomLevel = (code) => (code === 'REGULAR' ? 'FREQUENT' : (code ?? null))

function readiness(bed) {
  if (bed.earliestStartAt) return `từ ${formatDateTime(bed.earliestStartAt)}`
  if (bed.futureAllocationFrom) return `trống tới ${formatDateTime(bed.futureAllocationFrom)}`
  return null
}

// Giữ thứ tự backend (khu, tầng, phòng): [{ key, title, rooms: [{ key, id, name, beds }] }]. Location của api-003 không bắt
// buộc roomId: giường thiếu roomId đứng một dòng riêng theo bedId, không gộp nhầm với phòng khác
function groupBeds(beds) {
  const groups = []
  for (const bed of beds) {
    const { area, floor, room, roomId, bedId } = bed.location
    const key = `${area}|${floor}`
    let group = groups.at(-1)
    if (group?.key !== key) {
      group = { key, title: [area, floor].filter(Boolean).join(' – '), rooms: [] }
      groups.push(group)
    }
    const roomKey = roomId != null ? `room-${roomId}` : `bed-${bedId}`
    let entry = group.rooms.at(-1)
    if (entry?.key !== roomKey) {
      entry = { key: roomKey, id: roomId, name: room ?? bed.location.label, beds: [] }
      group.rooms.push(entry)
    }
    entry.beds.push(bed)
  }
  return groups
}

function Required() {
  return (
    <span className="ml-0.5 text-destructive" aria-hidden="true">
      *
    </span>
  )
}

export function BedAllocationForm({ resident, defaultDate, onSaved, formId, onStateChange, onOpenWaitingList }) {
  const inSheet = !!formId
  const admitting = resident.status === 'ADMISSION_IN_PROGRESS'
  const [bedId, setBedId] = useState('')
  const [reason, setReason] = useState('')
  const [dateText, setDateText] = useState(displayDate(defaultDate))
  const [timeText, setTimeText] = useState('')
  const [attempted, setAttempted] = useState(false)
  const [options, setOptions] = useState({ loading: true, beds: [] })
  const [error, setError] = useState(null)
  const [busy, setBusy] = useState(false)
  const pending = useRef(false)
  const command = useRef(null)
  const date = isoDate(dateText)
  const time = TIME_PATTERN.exec(timeText.trim())
  const dateError = dateText.trim()
    ? !date && 'Nhập ngày có thật, dạng DD/MM/YYYY'
    : admitting && attempted && 'Nhập ngày vào'
  const timeError = timeText.trim() ? !time && 'Nhập giờ dạng 24 giờ, HH:MM' : admitting && attempted && 'Nhập giờ vào'
  const startAt = date && time ? `${date}T${time[1].padStart(2, '0')}:${time[2]}:00+07:00` : undefined
  const dirty = !!bedId || !!reason.trim() || dateText !== displayDate(defaultDate) || !!timeText.trim()
  useEffect(() => {
    onStateChange?.({ dirty, busy })
  }, [dirty, busy, onStateChange])
  useEffect(() => {
    let current = true
    getBedAllocationsSuitableBeds({ query: { residentId: resident.id, startAt } })
      .then(({ data }) => current && setOptions({ loading: false, beds: data }))
      .catch((cause) => {
        if (current) {
          setOptions({ loading: false, beds: [] })
          setError(problemOf(cause))
        }
      })
    return () => {
      current = false
    }
  }, [resident.id, startAt])
  // 4b (chủ dự án chọn 2026-11-21): loại phòng của hợp đồng (Hiệu lực, rồi Nháp) được bật sẵn ở chip lọc; đây chỉ là
  // bộ lọc, không chọn sẵn giường. Backend không chặn theo loại phòng (003 FR-018), nên người dùng chọn "Tất cả" được.
  const [roomTypeOf, setRoomTypeOf] = useState({})
  const [contractType, setContractType] = useState(null)
  // (a) hợp đồng đang dùng để chọn loại phòng, mức: { typeName, careLevel, startDate }
  const [contractInfo, setContractInfo] = useState(null)
  // Q-480: mức của hợp đồng, dùng khi chưa có mức hiện hành từ đánh giá đầu vào
  const [contractLevel, setContractLevel] = useState(null)
  const [pickedType, setPickedType] = useState(null)
  const [query, setQuery] = useState('')
  const [collapsed, setCollapsed] = useState([])
  const typeFilter = pickedType ?? contractType ?? 'all'
  useEffect(() => {
    let current = true
    Promise.all([getRooms({ query: {} }), getRoomTypes({ query: {} })])
      .then(([rooms, types]) => {
        if (!current) return
        const typeById = Object.fromEntries(types.data.map((t) => [t.id, t]))
        setRoomTypeOf(
          Object.fromEntries(
            rooms.data.map((r) => [
              r.id,
              {
                id: r.roomTypeId,
                name: typeById[r.roomTypeId]?.name,
                beds: typeById[r.roomTypeId]?.standardBeds,
                gender: r.genderPolicy,
                levels: r.allowedCareLevels ?? [],
              },
            ]),
          ),
        )
        return getContracts({
          query: { residentId: resident.id, status: ['ACTIVE', 'DRAFT'] },
        }).then((contracts) => {
          const order = ['ACTIVE', 'DRAFT']
          const contract = contracts.data
            .filter((c) => order.includes(c.status) && (c.roomTypeId || c.careLevel))
            .sort((a, b) => order.indexOf(a.status) - order.indexOf(b.status))[0]
          if (current && contract) {
            if (contract.roomTypeId) setContractType(String(contract.roomTypeId))
            const level = toRoomLevel(contract.careLevel)
            if (level) setContractLevel(level)
            setContractInfo({
              typeName: contract.roomTypeId && (typeById[contract.roomTypeId]?.name ?? 'chưa rõ loại phòng'),
              careLevel: careLevels.find((item) => item.code === level)?.label,
              startDate: contract.startDate,
            })
          }
        })
      })
      .catch(() => {})
    return () => {
      current = false
    }
  }, [resident.id])
  // Q-480: mức của tầng; tải riêng để lỗi tải tầng không làm mất bộ lọc loại phòng
  const [floorLevelOf, setFloorLevelOf] = useState({})
  const [pickedLevel, setPickedLevel] = useState(null)
  // Q-480 (chủ dự án 2026-11-30): phân bổ làm sau đánh giá đầu vào, trước hợp đồng (Q-478); mức là mức hiện hành từ đánh
  // giá (màn tiếp nhận truyền currentCareLevel), người phân bổ không đổi được. Màn khác không truyền thì suy từ giường phù
  // hợp: backend chỉ trả giường hợp mức đã kiểm (hiện hành, hợp đồng, rồi mức dự kiến; BR-M03-01), nên giường ở tầng có
  // mức cùng một mức là mức đó; không suy được thì mức của hợp đồng. Chỉ khi không biết mức mới cho chọn.
  const residentLevel = toRoomLevel(resident.currentCareLevel)
  useEffect(() => {
    let current = true
    getFloors({ query: {} })
      .then(({ data }) => current && setFloorLevelOf(Object.fromEntries(data.map((f) => [f.id, f.careLevel]))))
      .catch(() => {})
    return () => {
      current = false
    }
  }, [])
  const levelsOf = (bed) => {
    const level = floorLevelOf[bed.location.floorId]
    return level ? [level] : (roomTypeOf[bed.location.roomId]?.levels ?? [])
  }
  const byLevel = options.beds.some((bed) => floorLevelOf[bed.location.floorId])
  const suitableLevels = [...new Set(options.beds.map((bed) => floorLevelOf[bed.location.floorId]).filter(Boolean))]
  const fixedLevel = residentLevel ?? (suitableLevels.length === 1 ? suitableLevels[0] : contractLevel)
  const fixedSource = residentLevel
    ? 'theo đánh giá đầu vào'
    : suitableLevels.length !== 1 && contractLevel
      ? 'theo hợp đồng'
      : null
  const level = fixedLevel ?? pickedLevel
  const levelBeds = !byLevel ? options.beds : level ? options.beds.filter((bed) => levelsOf(bed).includes(level)) : []
  const typeOf = (bed) => roomTypeOf[bed.location.roomId]
  const types = [
    ...new Map(
      levelBeds
        .map(typeOf)
        .filter((t) => t?.id != null)
        .map((t) => [String(t.id), t]),
    ),
  ]
    .sort(([, a], [, b]) => (a.beds ?? 99) - (b.beds ?? 99) || (a.name ?? '').localeCompare(b.name ?? '', 'vi'))
    .map(([id, t]) => [id, shortType(t.name), t.name])
  const beds = (
    typeFilter === 'all' ? levelBeds : levelBeds.filter((bed) => String(typeOf(bed)?.id) === typeFilter)
  ).filter((bed) => matches(bed, query))
  const groups = groupBeds(beds).map((g) => ({ ...g, free: g.rooms.reduce((sum, r) => sum + r.beds.length, 0) }))
  // Trong popup mỗi trang bốn phòng để không phải cuộn; nhóm đang gập chiếm một dòng. Giường đã chọn giữ qua các trang
  const paged = usePaged(
    groups.flatMap((group) =>
      collapsed.includes(group.key) ? [{ group, room: null }] : group.rooms.map((room) => ({ group, room })),
    ),
    inSheet ? 4 : Number.MAX_SAFE_INTEGER,
  )
  const shownGroups = []
  for (const { group, room } of paged.items) {
    let last = shownGroups.at(-1)
    if (last?.key !== group.key) {
      last = { ...group, rooms: [] }
      shownGroups.push(last)
    }
    if (room) last.rooms.push(room)
  }
  const chosen = options.beds.find((bed) => String(bed.location.bedId) === bedId)
  function changeWhen(setter) {
    return (value) => {
      setter(value)
      setBedId('')
      setError(null)
    }
  }
  async function submit(event) {
    event.preventDefault()
    setAttempted(true)
    if (pending.current || options.loading || !bedId || !reason.trim()) return
    if (dateText.trim() || timeText.trim() || admitting) {
      if (!startAt) return
    }
    const body = { residentId: resident.id, bedId: Number(bedId), reason: reason.trim(), ...(startAt && { startAt }) }
    const signature = JSON.stringify(body)
    if (command.current?.signature !== signature) command.current = { signature, key: crypto.randomUUID() }
    pending.current = true
    setBusy(true)
    setError(null)
    try {
      const result = await postBedAllocations({ body, headers: { 'Idempotency-Key': command.current.key } })
      onSaved(result.data)
    } catch (cause) {
      setError(problemOf(cause))
      if (cause.status && cause.status < 500) command.current = null
    } finally {
      pending.current = false
      setBusy(false)
    }
  }
  const chip = (value, label, checked, onChange, ariaLabel, className = CHIP) => (
    <label key={value} className={className}>
      <input
        type="radio"
        className="sr-only"
        checked={checked}
        disabled={busy}
        aria-label={ariaLabel}
        onChange={onChange}
      />
      {label}
    </label>
  )
  const fields = (
    <>
      {!inSheet && (
        <h2 className="type-title-sm">
          Phân bổ cho {resident.fullName} {resident.profileCode && `(${resident.profileCode})`}
        </h2>
      )}
      {admitting && (
        <div className="grid grid-cols-[minmax(0,1fr)_8rem] gap-x-3 gap-y-2">
          <label htmlFor="bed-allocation-date" className="type-label">
            Ngày vào dự kiến
            <Required />
          </label>
          <label htmlFor="bed-allocation-time" className="type-label">
            Giờ
            <Required />
          </label>
          <DateField
            id="bed-allocation-date"
            value={dateText}
            disabled={busy}
            invalid={!!dateError}
            aria-required="true"
            onChange={changeWhen(setDateText)}
          />
          <TimeField
            id="bed-allocation-time"
            value={timeText}
            disabled={busy}
            invalid={!!timeError}
            aria-required="true"
            onChange={changeWhen(setTimeText)}
          />
          {(dateError || timeError) && (
            <p className="type-body-sm col-span-2 text-destructive" role="alert">
              {dateError || timeError}
            </p>
          )}
        </div>
      )}
      {fixedLevel && (
        <p className="type-body-sm">
          <span className="type-label">Mức chăm sóc: </span>
          {careLevels.find((item) => item.code === fixedLevel)?.label ?? fixedLevel}
          {fixedSource && <span className="text-muted-foreground">{` (${fixedSource})`}</span>}
        </p>
      )}
      {contractInfo && (
        <p className="type-body-sm text-muted-foreground">
          {[
            `Theo hợp đồng: ${[contractInfo.typeName, contractInfo.careLevel].filter(Boolean).join(', ')}`,
            contractInfo.startDate && `bắt đầu ${formatDate(contractInfo.startDate)}`,
          ]
            .filter(Boolean)
            .join(' · ')}
        </p>
      )}
      {byLevel && !fixedLevel && (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
          <span id="bed-allocation-level" className="type-label">
            Mức chăm sóc
            <Required />
          </span>
          <div role="radiogroup" aria-labelledby="bed-allocation-level" className="flex flex-wrap gap-1.5">
            {careLevels.map((item) => {
              const count = options.beds.filter((bed) => levelsOf(bed).includes(item.code)).length
              return chip(
                item.code,
                `${item.label} · ${count}`,
                level === item.code,
                () => {
                  setPickedLevel(item.code)
                  setPickedType(null)
                  setBedId('')
                },
                `${item.label}, ${count} giường phù hợp`,
                SMALL_CHIP,
              )
            })}
          </div>
        </div>
      )}
      {types.length > 1 && (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
          <span id="bed-allocation-type" className="type-label">
            Loại phòng
          </span>
          <div role="radiogroup" aria-labelledby="bed-allocation-type" className="flex flex-wrap gap-1.5">
            {[['all', 'Tất cả', 'Tất cả loại phòng'], ...types].map(([value, label, fullName]) =>
              chip(
                value,
                label,
                typeFilter === value,
                () => {
                  setPickedType(value)
                  setBedId('')
                },
                fullName,
                SMALL_CHIP,
              ),
            )}
          </div>
        </div>
      )}
      <Input
        type="search"
        aria-label="Tìm phòng, giường"
        placeholder="Tìm phòng, giường"
        className="h-10 sm:max-w-xs"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
      />
    </>
  )
  const bedList = (
    <fieldset className="flex flex-col">
      <legend className="type-label mb-2">
        Giường
        <Required />
      </legend>
      {options.loading && (
        <p className="type-body-sm text-muted-foreground" aria-busy="true">
          Đang tải giường phù hợp…
        </p>
      )}
      {!options.loading && byLevel && !level && (
        <p className="type-body-sm text-muted-foreground">Chọn mức chăm sóc để xem tầng, phòng, giường.</p>
      )}
      {!options.loading && !error && !beds.length && (!byLevel || level) && (
        <div className="flex flex-col items-start gap-1 type-body-sm">
          <p>Chưa có giường phù hợp tại thời điểm này.</p>
          {onOpenWaitingList && (
            <Button type="button" variant="link" className="h-auto p-0" onClick={onOpenWaitingList}>
              Mở Danh sách chờ
            </Button>
          )}
        </div>
      )}
      {shownGroups.map((group) => {
        const isCollapsed = collapsed.includes(group.key)
        const free = group.free
        return (
          <div key={group.key} className="flex flex-col border-t pt-4 first-of-type:border-0 first-of-type:pt-0">
            <button
              type="button"
              aria-expanded={!isCollapsed}
              onClick={() =>
                setCollapsed((list) => (isCollapsed ? list.filter((k) => k !== group.key) : [...list, group.key]))
              }
              className="flex min-h-10 items-center gap-2 text-left outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
            >
              <span className="type-label text-muted-foreground">{group.title}</span>
              <span className="type-caption text-muted-foreground">{`· ${free} giường trống`}</span>
              <ChevronDown
                aria-hidden="true"
                className={cn('ml-auto size-4 text-muted-foreground transition-transform', isCollapsed && '-rotate-90')}
              />
            </button>
            {!isCollapsed && (
              <ul className="flex flex-col">
                {group.rooms.map((room) => (
                  <li
                    key={room.key}
                    className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-x-4 gap-y-2 border-b py-3 last:border-0"
                  >
                    <span className="flex min-w-0 flex-col">
                      <span className="type-body font-medium">{room.name}</span>
                      <span className="type-caption text-muted-foreground">
                        {[roomTypeOf[room.id]?.name ?? 'Chưa rõ loại phòng', GENDER_POLICY[roomTypeOf[room.id]?.gender]]
                          .filter(Boolean)
                          .join(' · ')}
                      </span>
                    </span>
                    <span className="flex flex-wrap justify-end gap-2">
                      {room.beds.map((bed) => {
                        const id = String(bed.location.bedId)
                        const when = readiness(bed)
                        const short = bed.location.bed ?? bed.location.label
                        return chip(
                          id,
                          when ? `${short} · ${when}` : short,
                          bedId === id,
                          () => setBedId(id),
                          when ? `${bed.location.label}, ${when}` : bed.location.label,
                          when ? LATER_CHIP : CHIP,
                        )
                      })}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )
      })}
      {attempted && !options.loading && beds.length > 0 && !bedId && (
        <p className="type-body-sm mt-2 text-destructive" role="alert">
          Chọn một giường
        </p>
      )}
      {inSheet && <Pager {...paged} label="Trang phòng" />}
    </fieldset>
  )
  const chosenAndReason = (
    <>
      {/* (f) Giường đã chọn và lý do phân bổ luôn thấy: trong popup nằm ở cột trái, ngoài popup là chân dính */}
      <section
        aria-label="Giường đã chọn"
        className={cn(
          'flex flex-col gap-3 border-t',
          inSheet ? 'pt-3' : 'sticky bottom-0 -mx-6 -mb-6 bg-popover px-6 py-4',
        )}
      >
        <p className={cn('type-body-sm', chosen ? 'font-medium' : 'text-muted-foreground')}>
          {chosen ? `Đã chọn: ${chosen.location.label}` : 'Chưa chọn giường'}
        </p>
        <ChoiceTray
          id="bed-allocation-reason"
          label="Lý do phân bổ"
          required
          invalid={attempted && !reason.trim()}
          options={BED_ALLOCATION_REASONS}
          value={reason}
          onChange={setReason}
        />
      </section>
    </>
  )
  return (
    <form
      id={formId}
      onSubmit={submit}
      noValidate
      aria-busy={busy || undefined}
      aria-label="Chọn giường phân bổ"
      className={
        inSheet
          ? 'grid items-start gap-x-6 gap-y-4 lg:grid-cols-[1fr_1.3fr]'
          : 'flex flex-col gap-5 rounded-xl border bg-card p-4'
      }
    >
      {inSheet ? (
        <>
          <div className="flex min-w-0 flex-col gap-3">
            {fields}
            {error && <ProblemAlert problem={error} />}
            {chosenAndReason}
          </div>
          <div className="min-w-0">{bedList}</div>
        </>
      ) : (
        <>
          {fields}
          {bedList}
          {error && <ProblemAlert problem={error} />}
          {chosenAndReason}
        </>
      )}
      {!inSheet && (
        <Button type="submit" className="h-11 self-start" disabled={busy || options.loading}>
          {busy ? 'Đang lưu…' : 'Xác nhận phân bổ'}
        </Button>
      )}
    </form>
  )
}
