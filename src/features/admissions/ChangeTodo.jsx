import { useEffect, useState } from 'react'

import {
  getBedAllocations,
  getBeds,
  getResidentsById,
  getResidentsByIdCareLevel,
  getRoomTypes,
  getRooms,
  putResidencyChangeRequestsById,
} from '@/api'
import { ProblemAlert } from '@/common/ProblemAlert'
import { problemOf } from '@/common/problem'
import { Field, FieldDescription, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { newKey, SELECT } from './admissionLabels'
import { draftTodoOf, vietnamToday } from './changeRequestRules'
import { SectionCard } from './FormParts'

// Mức của hợp đồng ghi REGULAR, phòng của 003 ghi FREQUENT
const roomLevel = (level) => (level === 'REGULAR' ? 'FREQUENT' : level)

export function DraftTodo({ request, etag, onSaved }) {
  const todo = draftTodoOf(request)
  const [beds, setBeds] = useState(null)
  const [busy, setBusy] = useState(false)
  const [failure, setFailure] = useState(null)
  const wishedRoomTypeId = request.newValue?.preferredRoomTypeId ?? null

  useEffect(() => {
    let live = true
    if (!todo.needsBed) return
    Promise.all([
      getBeds({ query: { status: ['EMPTY'] } }),
      getRooms({ query: {} }),
      getRoomTypes({ query: {} }),
      getResidentsById({ path: { id: request.residentId } }).catch(() => null),
      request.newValue?.careLevel
        ? Promise.resolve(null)
        : getResidentsByIdCareLevel({ path: { id: request.residentId } }).catch(() => null),
    ])
      .then(([bedRes, roomRes, typeRes, resident, level]) => {
        if (!live) return
        const roomOf = Object.fromEntries((roomRes.data ?? []).map((r) => [r.id, r]))
        const typeName = Object.fromEntries((typeRes.data ?? []).map((t) => [t.id, t.name]))
        const levelAfter = roomLevel(request.newValue?.careLevel ?? level?.data?.careLevel)
        const gender = resident?.data?.personalInfo?.gender
        setBeds(
          (bedRes.data?.beds ?? []).filter((b) => {
            const room = roomOf[b.location?.roomId]
            if (!room) return false
            if (wishedRoomTypeId && room.roomTypeId !== wishedRoomTypeId) return false
            if (levelAfter && room.allowedCareLevels?.length && !room.allowedCareLevels.includes(levelAfter))
              return false
            if (gender && room.genderPolicy && room.genderPolicy !== 'UNRESTRICTED' && room.genderPolicy !== gender)
              return false
            return true
          }).map((b) => ({ id: b.id, label: b.location?.label ?? b.code, type: typeName[roomOf[b.location.roomId].roomTypeId] })),
        )
      })
      .catch((e) => {
        if (!live) return
        setBeds([])
        setFailure(problemOf(e))
      })
    // Giường đã giữ cho phụ lục chờ hiệu lực (phân bổ tương lai) không cho chọn; lọc sau, không chặn danh sách
    getBedAllocations({ query: { status: 'FUTURE' } })
      .then(({ data }) => {
        const taken = new Set((data ?? []).map((a) => a.location?.bedId))
        if (live && taken.size) setBeds((list) => list && list.filter((b) => !taken.has(b.id)))
      })
      .catch(() => {})
    return () => {
      live = false
    }
  }, [todo.needsBed, request.residentId, request.newValue?.careLevel, wishedRoomTypeId])

  if (!todo.any) return null

  async function save({ newBedId, date }) {
    setBusy(true)
    setFailure(null)
    try {
      await putResidencyChangeRequestsById({
        path: { id: request.approvalRequestId },
        headers: { ...newKey(), 'If-Match': etag },
        body: {
          contractId: request.contractId,
          changeTypes: request.changeTypes,
          newValue: { ...request.newValue, ...(newBedId ? { newBedId } : {}) },
          requestedEffectiveDate: date ?? request.requestedEffectiveDate,
          reason: request.reason,
        },
      })
      onSaved(newBedId ? 'Đã chọn giường cho yêu cầu' : 'Đã đổi ngày hiệu lực mong muốn', request.approvalRequestId)
    } catch (e) {
      setFailure(problemOf(e))
    } finally {
      setBusy(false)
    }
  }

  return (
    <SectionCard title="Việc cần làm trước khi gửi duyệt" aria-label="Việc cần làm trước khi gửi duyệt">
      {todo.needsBed && (
        <Field>
          <FieldLabel htmlFor="todo-bed" className="font-semibold text-foreground">
            Chọn giường
          </FieldLabel>
          <select
            id="todo-bed"
            className={SELECT}
            disabled={busy || beds === null}
            value=""
            onChange={(e) => e.target.value && save({ newBedId: Number(e.target.value) })}
          >
            <option value="">
              {beds === null ? 'Đang tải…' : beds.length ? 'Chọn giường đang trống' : 'Không có giường trống phù hợp'}
            </option>
            {(beds ?? []).map((b) => (
              <option key={b.id} value={b.id}>
                {b.type ? `${b.label} (${b.type})` : b.label}
              </option>
            ))}
          </select>
          <FieldDescription>
            Chỉ hiện giường trống hợp loại phòng người đại diện mong muốn, mức chăm sóc mới và giới tính của người cao tuổi.
          </FieldDescription>
        </Field>
      )}
      {todo.staleDate && (
        <Field>
          <FieldLabel htmlFor="todo-date" className="font-semibold text-foreground">
            Chọn lại ngày hiệu lực mong muốn
          </FieldLabel>
          <Input
            id="todo-date"
            type="date"
            className="h-11"
            min={vietnamToday()}
            disabled={busy}
            defaultValue=""
            onChange={(e) => e.target.value >= vietnamToday() && save({ date: e.target.value })}
          />
          <FieldDescription>Ngày mong muốn cũ đã qua nên chưa gửi duyệt được.</FieldDescription>
        </Field>
      )}
      <ProblemAlert problem={failure} />
    </SectionCard>
  )
}
