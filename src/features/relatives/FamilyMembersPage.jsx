import { useCallback, useEffect, useState } from 'react'
import {
  getAccounts,
  getResidents,
  getResidentsById,
  getResidentsByResidentIdRelationships,
  getResidentsByResidentIdVisitPickupWishes,
  getRightChangeRequests,
} from '@/api'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from '@/components/ui/empty'
import { Input } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { DetailLayout } from '@/common/DetailLayout'
import { PageHeader } from '@/common/PageHeader'
import { PermissionDeniedState } from '@/common/PageState'
import { ProblemAlert } from '@/common/ProblemAlert'
import { ResidentAvatar } from '@/common/ResidentAvatar'
import { StatusBadge } from '@/common/StatusBadge'
import { usePermissions } from '@/common/permissions/permissions'
import { RESIDENCE_TYPES } from '@/features/admissions/admissionLabels'
import { STATUS_LABELS } from '@/features/residents/residentLabels'
import { STATUS_LABELS as ACCOUNT_STATUS_LABELS } from '@/features/accounts/accountLabels'
import { problemOf } from '@/common/problem'
import { AddRelationshipSheet } from './AddRelationshipSheet'
import { PendingQueue } from './PendingQueue'
import { RegistrationFormSheet } from './RegistrationFormSheet'
import { RelationshipDetail } from './RelationshipDetail'
import { RELATIONSHIP_LABELS, enabledRightsText, rolesOf } from './relationshipLabels'
import { CreateRightChangeRequestSheet } from './right-change-requests/CreateRightChangeRequestSheet'
import { RightChangeRequestDetail } from './right-change-requests/RightChangeRequestDetail'
import { RightChangeRequestTable } from './right-change-requests/RightChangeRequestTable'
import { VisitPickupWishes } from './right-change-requests/VisitPickupWishes'
import { PopupSide } from '@/common/popupSide'
import { describeRequest } from './right-change-requests/requestLabels'

// Hồ sơ người thân và quan hệ của một người cao tuổi (012 T013; US1, FR-001 → FR-012; Phụ lục 27 dòng "Hồ sơ, quan hệ,
// vai trò người thân": Hành chính lập, sửa; Quản lý viện xem). Chọn người cao tuổi, bảng quan hệ theo thứ tự liên hệ,
// bấm dòng mở khung chi tiết (DESIGN.md 5, 7.2). Nút theo /me/permissions; backend kiểm lại ở lệnh. Từ T017 (US3): khối
// yêu cầu thay đổi quyền (FR-013 → FR-020b) và khối mong muốn của người cao tuổi (FR-020a, dòng Phụ lục 27 "Mong muốn
// về khách thăm, người đón") dùng chung khung chi tiết.

const FUNCTION = 'FAMILY_MEMBER_PERMISSION'
const WISHES = 'VISITOR_PREFERENCE'
const pendingRequests = () =>
  getRightChangeRequests({ query: { status: 'PENDING_CONFIRMATION' } }).then(({ data }) => data)

// Dòng phụ để phân biệt người trùng tên (test luồng BF-12 2026-12-05): mã hồ sơ · năm sinh · loại lưu trú · trạng thái.
// Danh sách người cao tuổi không trả phòng nên không ghi phòng.
function pickerLine(p) {
  const year = p.personalInfo?.dateOfBirth?.slice(0, 4)
  const residence = RESIDENCE_TYPES.find(([value]) => value === p.currentResidenceType)?.[1]
  return [p.profileCode, year && `sinh ${year}`, residence, STATUS_LABELS[p.status]].filter(Boolean).join(' · ')
}

export function ResidentPicker({ onPick }) {
  const [q, setQ] = useState('')
  const [items, setItems] = useState(null)
  const [failure, setFailure] = useState(null)

  const load = useCallback(async (query) => {
    try {
      const { data } = await getResidents({ query: { q: query || undefined } })
      setItems(data.items)
      setFailure(null)
    } catch (error) {
      setItems([])
      setFailure(problemOf(error))
    }
  }, [])

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- nạp danh sách người cao tuổi khi vào màn
    load('')
  }, [load])

  return (
    <Card>
      <CardContent className="flex flex-col gap-3">
        <form
          role="search"
          className="flex gap-2"
          onSubmit={(e) => {
            e.preventDefault()
            load(q.trim())
          }}
        >
          <label htmlFor="resident-search" className="sr-only">
            Tìm người cao tuổi theo họ tên hoặc mã hồ sơ
          </label>
          <Input
            id="resident-search"
            placeholder="Tìm người cao tuổi theo họ tên hoặc mã hồ sơ"
            className="h-11"
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
          <Button type="submit" variant="outline" className="h-11">
            Tìm
          </Button>
        </form>
        <ProblemAlert problem={failure} />
        {items === null ? (
          <Skeleton className="h-11 w-full" />
        ) : (
          <ul className="flex flex-col" aria-label="Người cao tuổi">
            {items.length === 0 && (
              <li className="type-body-sm text-muted-foreground">Không có người cao tuổi khớp.</li>
            )}
            {items.map((p) => (
              <li key={p.id} className="border-t first:border-t-0">
                <button
                  type="button"
                  className="flex min-h-11 w-full items-center gap-3 rounded-md px-2 py-2 text-left hover:bg-muted"
                  onClick={() =>
                    onPick({
                      id: p.id,
                      name: p.personalInfo.fullName,
                      code: p.profileCode,
                      residenceType: p.currentResidenceType,
                    })
                  }
                >
                  <ResidentAvatar name={p.personalInfo.fullName} code={String(p.id)} />
                  <span className="flex flex-col">
                    <span className="type-label">{p.personalInfo.fullName}</span>
                    <span className="type-caption text-muted-foreground tabular-nums">{pickerLine(p)}</span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  )
}

// Tài khoản cổng của từng người thân. Danh sách tài khoản chỉ lọc theo tên đăng nhập (không theo số điện thoại hay
// người thân) nên đi các trang tài khoản người thân rồi khớp theo familyMemberId; lỗi thì để "—".
async function accountsOf(relationships) {
  const found = new Map()
  try {
    let cursor
    do {
      const { data } = await getAccounts({ query: { type: 'FAMILY_MEMBER', cursor } })
      data.items.forEach((a) => a.familyMemberId != null && found.set(a.familyMemberId, a))
      cursor = data.nextCursor ?? undefined
    } while (cursor)
  } catch {
    return {}
  }
  return Object.fromEntries(relationships.map(({ familyMember: m }) => [m.id, found.get(m.id) ?? null]))
}

function accountText(account) {
  if (account === undefined) return '—'
  if (account === null) return 'Chưa có'
  return ACCOUNT_STATUS_LABELS[account.status] ?? account.status
}

function RelationshipTable({ relationships, accounts, selectedId, onSelect }) {
  return (
    <Card className="py-0">
      <Table>
        <TableHeader>
          <TableRow className="hover:bg-transparent">
            <TableHead className="pl-4">Người thân</TableHead>
            <TableHead>Quan hệ</TableHead>
            <TableHead>Thứ tự liên hệ</TableHead>
            <TableHead>Quyền đang bật</TableHead>
            <TableHead>Được phép đón</TableHead>
            {accounts && <TableHead>Tài khoản cổng</TableHead>}
            <TableHead className="pr-4">Trạng thái</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {relationships.map((r) => (
            <TableRow key={r.id} className={selectedId === r.id ? 'bg-accent' : undefined}>
              <TableCell className="pl-4">
                <button
                  type="button"
                  className="flex min-h-11 flex-col items-start text-left"
                  aria-pressed={selectedId === r.id}
                  onClick={() => onSelect(r.id)}
                >
                  <span className="type-label">{r.familyMember.fullName}</span>
                  <span className="type-caption text-muted-foreground">{rolesOf(r)}</span>
                </button>
              </TableCell>
              <TableCell>{RELATIONSHIP_LABELS[r.relationship] ?? r.relationship}</TableCell>
              <TableCell className="tabular-nums">{r.contactOrder}</TableCell>
              <TableCell className="whitespace-normal">{enabledRightsText(r)}</TableCell>
              <TableCell>{r.rights?.PICKUP_ALLOWED?.enabled ? 'Có' : 'Không'}</TableCell>
              {accounts && <TableCell>{accountText(accounts[r.familyMember.id])}</TableCell>}
              <TableCell className="pr-4">
                <StatusBadge status={r.status === 'ACTIVE' ? 'Hiệu lực' : 'Đã kết thúc'} />
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </Card>
  )
}

// residentId: mở từ bước "Ghi người thân" của Hồ sơ tiếp nhận, chọn sẵn người cao tuổi đó (chủ dự án yêu cầu 2026-11-26);
// họ tên, mã hồ sơ tải theo mã, không đưa lên địa chỉ trang. openAdd: mở luôn khung Thêm người thân sau khi tải xong quan
// hệ (để biết đã có liên hệ chính, người đại diện chưa)
export function FamilyMembersPage({ residentId = null, openAdd = false } = {}) {
  const { can } = usePermissions()
  const [resident, setResident] = useState(null)
  const [relationships, setRelationships] = useState(null)
  const [failure, setFailure] = useState(null)
  const [requests, setRequests] = useState(null)
  const [requestFailure, setRequestFailure] = useState(null)
  const [wishes, setWishes] = useState(null)
  const [accounts, setAccounts] = useState(null)
  const [selection, setSelection] = useState(null)
  const [sheet, setSheet] = useState(null)
  const [announcement, setAnnouncement] = useState('')

  const load = useCallback(async (residentId) => {
    getRightChangeRequests({ query: { residentId } })
      .then(({ data }) => {
        setRequests(data)
        setRequestFailure(null)
      })
      .catch((error) => {
        setRequests([])
        setRequestFailure(problemOf(error))
      })
    getResidentsByResidentIdVisitPickupWishes({ path: { residentId } })
      .then(({ data }) => setWishes(data))
      .catch(() => setWishes(null))
    try {
      const { data } = await getResidentsByResidentIdRelationships({ path: { residentId } })
      setRelationships(data)
      setFailure(null)
    } catch (error) {
      setRelationships([])
      setFailure(problemOf(error))
    }
  }, [])

  useEffect(() => {
    if (residentId == null) return
    getResidentsById({ path: { id: residentId } })
      .then(({ data }) => {
        setResident({ id: data.id, name: data.personalInfo?.fullName ?? `Mã ${data.id}`, code: data.profileCode })
        return load(data.id)
      })
      .then(() => openAdd && setSheet('add'))
      .catch((error) => setFailure(problemOf(error)))
  }, [residentId, openAdd, load])

  const canViewAccounts = can('ACCOUNT_PERMISSION_PARAMETER', 'VIEW')
  useEffect(() => {
    if (!relationships || !canViewAccounts) return
    let active = true
    accountsOf(relationships).then((map) => active && setAccounts(map))
    return () => {
      active = false
    }
  }, [relationships, canViewAccounts])

  function pick(next) {
    setResident(next)
    setRelationships(null)
    setRequests(null)
    setWishes(null)
    setAccounts(null)
    setSelection(null)
    load(next.id)
  }

  function changed(message) {
    setSheet(null)
    setAnnouncement(message)
    load(resident.id)
  }

  const selectedId = selection?.kind === 'relationship' ? selection.id : null
  const selectedRequestId = selection?.kind === 'request' ? selection.id : null
  const selected = relationships?.find((r) => r.id === selectedId) ?? null
  const selectedRequest = requests?.find((q) => q.id === selectedRequestId) ?? null
  const active = (relationships ?? []).filter((r) => r.status === 'ACTIVE')
  const hasRepresentative = active.some((r) => r.representative)
  const hasPrimaryContact = active.some((r) => r.primaryContact)

  if (failure?.status === 403) {
    return <PermissionDeniedState label="Người thân và quyền" />
  }

  return (
    <DetailLayout
      popup={selectedRequest ? 'md' : 'lg'}
      open={!!selected || !!selectedRequest}
      detailKey={selection && `${selection.kind}:${selection.id}`}
      onClose={() => setSelection(null)}
      label={
        selectedRequest
          ? `Chi tiết yêu cầu ${describeRequest(selectedRequest, relationships ?? [])}`
          : selected
            ? `Chi tiết người thân ${selected.familyMember.fullName}`
            : 'Chi tiết người thân'
      }
      renderDetail={({ Title, Description }) =>
        selectedRequest ? (
          <RightChangeRequestDetail
            key={selectedRequest.id}
            request={selectedRequest}
            relationships={relationships ?? []}
            can={(operation) => can(FUNCTION, operation)}
            onChanged={changed}
            Title={Title}
            Description={Description}
          />
        ) : (
          selected && (
            <RelationshipDetail
              key={selected.id}
              relationship={selected}
              hasRepresentative={hasRepresentative}
              canUpdate={can(FUNCTION, 'UPDATE')}
              account={accounts ? accounts[selected.familyMember.id] : undefined}
              canCreateAccount={can('ACCOUNT_PERMISSION_PARAMETER', 'CREATE')}
              onChanged={changed}
              Title={Title}
              Description={Description}
            />
          )
        )
      }
    >
      <PageHeader
        title={resident ? `Người thân của ${resident.name}` : 'Người thân và quyền'}
        subtitle={
          resident
            ? `${resident.code}. Vai trò, thứ tự liên hệ và quyền theo từng người thân.`
            : 'Chọn người cao tuổi để xem hồ sơ người thân, vai trò và quyền.'
        }
      />
      <p role="status" className="sr-only">
        {announcement}
      </p>

      {!resident ? (
        <>
          <PendingQueue
            id="pending-right-change-requests"
            title="Yêu cầu thay đổi quyền đang chờ xác nhận"
            load={pendingRequests}
            describe={(q) => describeRequest(q, [])}
            onOpen={pick}
          />
          <ResidentPicker onPick={pick} />
        </>
      ) : (
        <>
          <div className="flex flex-wrap gap-3">
            {can(FUNCTION, 'CREATE') && (
              <Button className="h-11" onClick={() => setSheet('add')}>
                Thêm người thân
              </Button>
            )}
            {can(FUNCTION, 'CREATE') && hasRepresentative && (
              <Button variant="outline" className="h-11" onClick={() => setSheet('form')}>
                Ghi phiếu đăng ký
              </Button>
            )}
            {/* Mở từ Hồ sơ tiếp nhận (đã chọn sẵn) thì không đổi người cao tuổi; quay lại bằng nút Quay lại của khung */}
            {residentId == null && (
              <Button variant="ghost" className="h-11" onClick={() => setResident(null)}>
                Chọn người cao tuổi khác
              </Button>
            )}
          </div>
          <ProblemAlert problem={failure} />
          {relationships === null ? (
            <Skeleton className="h-40 w-full" />
          ) : relationships.length === 0 ? (
            <Card>
              <CardContent>
                <Empty>
                  <EmptyHeader>
                    <EmptyTitle>Chưa có người thân</EmptyTitle>
                    <EmptyDescription>
                      Thêm người thân, đặt người liên hệ chính và người đại diện trước khi Hoàn tất tiếp nhận.
                    </EmptyDescription>
                  </EmptyHeader>
                </Empty>
              </CardContent>
            </Card>
          ) : (
            <RelationshipTable
              relationships={relationships}
              accounts={accounts}
              selectedId={selectedId}
              onSelect={(id) => setSelection({ kind: 'relationship', id })}
            />
          )}
          <section aria-labelledby="right-change-requests" className="flex flex-col gap-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 id="right-change-requests" className="type-card-title">
                Yêu cầu thay đổi quyền
              </h2>
              {can(FUNCTION, 'CREATE') && (relationships ?? []).length > 0 && (
                <Button variant="outline" className="h-11" onClick={() => setSheet('request')}>
                  Lập yêu cầu
                </Button>
              )}
            </div>
            <ProblemAlert problem={requestFailure} />
            {requests === null ? (
              <Skeleton className="h-24 w-full" />
            ) : requests.length === 0 ? (
              !requestFailure && (
                <p className="type-body-sm text-muted-foreground">
                  Chưa có yêu cầu thay đổi quyền nào cho người cao tuổi này.
                </p>
              )
            ) : (
              <RightChangeRequestTable
                requests={requests}
                relationships={relationships ?? []}
                selectedId={selectedRequestId}
                onSelect={(id) => setSelection({ kind: 'request', id })}
              />
            )}
          </section>
          {wishes && can(WISHES, 'VIEW') && (
            <PopupSide.Provider value="center">
              <VisitPickupWishes
                residentId={resident.id}
                residentName={resident.name}
                wishes={wishes}
                relationships={relationships ?? []}
                canCreate={can(WISHES, 'CREATE')}
                onChanged={changed}
              />
            </PopupSide.Provider>
          )}
          {sheet === 'add' && (
            <AddRelationshipSheet
              open
              residentId={resident.id}
              residentName={resident.name}
              hasPrimaryContact={hasPrimaryContact}
              hasRepresentative={hasRepresentative}
              existingMemberIds={active.map((r) => r.familyMember.id)}
              onClose={() => setSheet(null)}
              onDone={changed}
            />
          )}
          {sheet === 'request' && (
            <CreateRightChangeRequestSheet
              open
              residentId={resident.id}
              residentName={resident.name}
              relationships={relationships ?? []}
              onClose={() => setSheet(null)}
              onDone={changed}
            />
          )}
          {sheet === 'form' && (
            <RegistrationFormSheet
              open
              residentId={resident.id}
              residentName={resident.name}
              relationships={active}
              onClose={() => setSheet(null)}
              onDone={changed}
            />
          )}
        </>
      )}
    </DetailLayout>
  )
}
