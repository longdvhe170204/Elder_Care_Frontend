import { useState } from 'react'
import {
  getStaffById,
  postStaff,
  putStaffById,
  postStaffByIdTerminateEmployment,
  postStaffByIdRehire,
  postStaffByIdChangeDepartment,
} from '@/api'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Field, FieldDescription, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { ProblemDialog } from '@/common/ProblemDialog'
import { problemOf } from '@/common/problem'
import { TemporaryPasswordNotice } from '@/features/accounts/TemporaryPasswordNotice'
import { Choice } from './ShiftForm'
import { DateTimeField } from '@/common/DateTimeField'
import {
  OTHER,
  OTHER_POSITIONS,
  SYSTEM_POSITIONS,
  isManagerPosition,
  positionOption,
  useSmsChannel,
  usesSystem,
} from './staffPositions'
// Q-528: lịch ca tầng chỉ nhận Điều dưỡng, Nhân viên chăm sóc có tầng làm việc là tầng đó
const FLOOR_POSITIONS = ['điều dưỡng', 'nhân viên chăm sóc']

export function StaffProfileForm({ person, etag, departments, floors = [], onCreated, onDone }) {
  const [value, setValue] = useState(person ?? { fullName: '', position: '' }),
    [match, setMatch] = useState(etag),
    [failure, setFailure] = useState(null),
    [busy, setBusy] = useState(false),
    [account, setAccount] = useState(null),
    // Q-474: ô chọn chức danh; "Khác" mở ô gõ tay cho chức danh ngoài danh sách
    [option, setOption] = useState(positionOption(person?.position)),
    [sendSms, setSendSms] = useState(true),
    [createAccount, setCreateAccount] = useState(true)
  // Tầng đã ngừng không chọn mới được (máy chủ cũng từ chối); hồ sơ đang gắn tầng đó thì vẫn hiện để biết mà đổi
  const floorChoices = floors.filter((f) => f.status !== 'INACTIVE' || f.id === person?.workFloorId)
  const change = (key, next) => setValue((v) => ({ ...v, [key]: next }))
  const smsAvailable = useSmsChannel()
  // Q-473: thêm mới với chức danh dùng hệ thống thì tạo luôn được tài khoản; tên đăng nhập, mật khẩu tạm do hệ thống
  // sinh (Q-493: số điện thoại trong hồ sơ, không có số thì nv-<id>)
  const withAccount = !person && usesSystem(value.position)
  const creating = withAccount && createAccount
  const smsRequested = creating && smsAvailable && sendSms
  function choosePosition(next) {
    setOption(next)
    change('position', next === OTHER ? '' : next)
  }
  async function reload() {
    setBusy(true)
    try {
      const r = await getStaffById({ path: { id: person.id } })
      setValue(r.data)
      setOption(positionOption(r.data.position))
      setMatch(r.etag)
      setFailure(null)
    } catch (e) {
      setFailure(problemOf(e))
    } finally {
      setBusy(false)
    }
  }
  async function save(e) {
    e.preventDefault()
    setBusy(true)
    try {
      const body = Object.fromEntries(
        ['fullName', 'position', 'specialty', 'startDate', 'phoneNumber', 'email', 'departmentId', 'workFloorId'].map(
          (k) => [k, value[k] || undefined],
        ),
      )
      if (creating) body.createAccount = true
      if (!person) body.sendSms = smsRequested
      const headers = { 'Idempotency-Key': crypto.randomUUID(), ...(person && { 'If-Match': match }) }
      const { data } = await (person ? putStaffById : postStaff)({ path: { id: person?.id }, headers, body })
      if (data?.account) {
        setAccount({ ...data.account, smsRequested })
        // Khung còn mở để xem mật khẩu tạm và có thể đóng bằng nút X: báo màn đọc lại danh sách ngay
        onCreated?.()
      } else onDone()
    } catch (error) {
      setFailure(problemOf(error))
    } finally {
      setBusy(false)
    }
  }
  if (account)
    return (
      <div className="flex flex-col gap-4">
        <p role="status">
          {/* Q-462: trùng số với tài khoản người thân thì hồ sơ gắn vào tài khoản đó, không có mật khẩu tạm */}
          {account.temporaryPassword
            ? `Đã tạo hồ sơ ${value.fullName} và tài khoản. Tên đăng nhập: ${account.username}.`
            : `Đã tạo hồ sơ ${value.fullName} và gắn vào tài khoản ${account.username} có sẵn của người này; người dùng đăng nhập bằng mật khẩu đang dùng.`}
        </p>
        {account.temporaryPassword && <TemporaryPasswordNotice password={account.temporaryPassword} />}
        {account.temporaryPassword &&
          account.smsRequested &&
          (account.smsSent ? (
            <p role="status">Đã gửi tên đăng nhập và mật khẩu tạm qua tin nhắn tới {value.phoneNumber}.</p>
          ) : (
            <p role="status" className="text-attention">
              Chưa gửi được tin nhắn; giao trực tiếp mật khẩu tạm cho nhân viên.
            </p>
          ))}
        <Button onClick={onDone}>Xong</Button>
      </div>
    )
  const field = (key, label, type, required) => (
    <Field key={key}>
      <FieldLabel htmlFor={`staff-${key}`}>{label}</FieldLabel>
      <Input
        id={`staff-${key}`}
        type={type}
        required={required}
        maxLength={key === 'fullName' || key === 'position' ? 200 : 255}
        value={value[key] ?? ''}
        onChange={(e) => change(key, e.target.value)}
      />
    </Field>
  )
  return (
    <form onSubmit={save} className="flex flex-col gap-4">
      {person && <h3 className="type-title">Sửa hồ sơ</h3>}
      <ProblemDialog problem={failure} />
      {failure?.status === 412 && (
        <Button type="button" onClick={reload} disabled={busy}>
          Tải lại hồ sơ
        </Button>
      )}
      {field('fullName', 'Họ tên', 'text', true)}
      <Choice
        label="Chức danh"
        id="staff-position"
        required
        value={option}
        onChange={(e) => choosePosition(e.target.value)}
      >
        <option value="">Chọn chức danh</option>
        <optgroup label="Dùng hệ thống, có tài khoản">
          {SYSTEM_POSITIONS.map((p) => (
            <option key={p} value={p}>
              {p}
            </option>
          ))}
        </optgroup>
        {person && (
          <optgroup label="Chỉ có hồ sơ">
            {OTHER_POSITIONS.map((p) => (
              <option key={p} value={p}>
                {p}
              </option>
            ))}
            <option value={OTHER}>Khác (nhập tay)</option>
          </optgroup>
        )}
      </Choice>
      {option === OTHER && field('position', 'Chức danh khác', 'text', true)}
      {field('specialty', 'Chuyên môn', 'text')}
      {field('startDate', 'Ngày bắt đầu làm việc', 'date')}
      {field('phoneNumber', 'Số điện thoại', 'tel')}
      {field('email', 'Email', 'email')}
      {floorChoices.length > 0 &&
        (FLOOR_POSITIONS.includes((value.position ?? '').trim().toLowerCase()) || value.workFloorId) && (
          <Choice
            label="Tầng làm việc"
            id="staff-work-floor"
            value={value.workFloorId ?? ''}
            onChange={(e) => change('workFloorId', e.target.value ? Number(e.target.value) : null)}
          >
            <option value="">Chưa có tầng</option>
            {floorChoices.map((f) => (
              <option key={f.id} value={f.id}>
                {f.status === 'INACTIVE' ? `${f.name}, đã ngừng` : f.name}
              </option>
            ))}
          </Choice>
        )}
      {!person && (
        <Choice
          label="Bộ phận"
          id="staff-department"
          required={creating && !isManagerPosition(value.position)}
          value={value.departmentId ?? ''}
          onChange={(e) => change('departmentId', e.target.value ? Number(e.target.value) : null)}
        >
          <option value="">Chưa có bộ phận</option>
          {departments
            .filter((d) => d.active)
            .map((d) => (
              <option key={d.id} value={d.id}>
                {d.name}
              </option>
            ))}
        </Choice>
      )}
      {withAccount && (
        <Field orientation="horizontal">
          <Checkbox
            id="staff-create-account"
            checked={createAccount}
            onCheckedChange={(checked) => setCreateAccount(checked === true)}
          />
          <FieldLabel htmlFor="staff-create-account">Tạo tài khoản</FieldLabel>
          <FieldDescription>
            Vai trò theo chức danh{isManagerPosition(value.position) ? '' : ', cần chọn bộ phận'}. Tên đăng nhập là số
            điện thoại; hệ thống tự tạo mật khẩu tạm.
          </FieldDescription>
        </Field>
      )}
      {creating && smsAvailable && (
        <Field orientation="horizontal">
          <Checkbox id="staff-send-sms" checked={sendSms} onCheckedChange={(checked) => setSendSms(checked === true)} />
          <FieldLabel htmlFor="staff-send-sms">Gửi tài khoản qua tin nhắn</FieldLabel>
          {!value.phoneNumber && <FieldDescription>Hồ sơ chưa có số điện thoại nên chưa gửi được.</FieldDescription>}
        </Field>
      )}
      <Button type="submit" disabled={busy || failure?.status === 412}>
        {busy ? 'Đang lưu…' : creating ? 'Lưu hồ sơ và tạo tài khoản' : 'Lưu hồ sơ'}
      </Button>
    </form>
  )
}
export function StaffCommandForm({ kind, person, staff, departments, onDone }) {
  const [reason, setReason] = useState(''),
    [at, setAt] = useState(''),
    [department, setDepartment] = useState(''),
    [replacement, setReplacement] = useState(''),
    [failure, setFailure] = useState(null),
    [busy, setBusy] = useState(false)
  const titles = { terminate: 'Cho nghỉ việc', rehire: 'Nhận lại làm việc', department: 'Đổi bộ phận' }
  async function submit(e) {
    e.preventDefault()
    setBusy(true)
    try {
      const body = {
        reason,
        ...(kind === 'terminate' && { effectiveAt: `${at}:00+07:00` }),
        ...(kind === 'department' && { departmentId: Number(department) }),
        ...(replacement && { replacementStaffId: Number(replacement) }),
      }
      const action =
        kind === 'terminate'
          ? postStaffByIdTerminateEmployment
          : kind === 'rehire'
            ? postStaffByIdRehire
            : postStaffByIdChangeDepartment
      await action({ path: { id: person.id }, body, headers: { 'Idempotency-Key': crypto.randomUUID() } })
      onDone()
    } catch (error) {
      setFailure(problemOf(error))
    } finally {
      setBusy(false)
    }
  }
  return (
    <form onSubmit={submit} className="flex flex-col gap-4">
      <h3 className="type-title">{titles[kind]}</h3>
      <ProblemDialog problem={failure} />
      {kind === 'terminate' && (
        <>
          <p className="text-muted-foreground">
            Tại mốc hiệu lực: khóa tài khoản, rút khỏi ca và kết thúc phân công. Chọn thời điểm từ hiện tại trở đi theo
            giờ Việt Nam.
          </p>
          <Field>
            <FieldLabel htmlFor="employment-at">Hiệu lực từ</FieldLabel>
            <DateTimeField id="employment-at" required value={at} onChange={(e) => setAt(e.target.value)} />
          </Field>
        </>
      )}
      {kind === 'rehire' && <p>Tài khoản và phân công cũ không tự khôi phục.</p>}
      {kind === 'department' && (
        <Choice
          label="Bộ phận mới"
          id="next-department"
          required
          value={department}
          onChange={(e) => setDepartment(e.target.value)}
        >
          <option value="">Chọn bộ phận</option>
          {departments
            .filter((d) => d.active && d.id !== person.departmentId)
            .map((d) => (
              <option key={d.id} value={d.id}>
                {d.name}
              </option>
            ))}
        </Choice>
      )}
      {kind !== 'rehire' && (
        <Choice
          label="Người thay Phụ trách bộ phận"
          id="replacement-staff"
          value={replacement}
          onChange={(e) => setReplacement(e.target.value)}
        >
          <option value="">Chọn nếu đang phụ trách bộ phận</option>
          {staff
            .filter(
              (s) =>
                s.id !== person.id && s.status === 'WORKING' && s.departmentId === person.departmentId && s.accountId,
            )
            .map((s) => (
              <option key={s.id} value={s.id}>
                {s.fullName}
              </option>
            ))}
        </Choice>
      )}
      <Field>
        <FieldLabel htmlFor="staff-command-reason">Lý do</FieldLabel>
        <Textarea
          id="staff-command-reason"
          required
          maxLength={2000}
          value={reason}
          onChange={(e) => setReason(e.target.value)}
        />
      </Field>
      <Button disabled={busy} type="submit">
        {busy
          ? 'Đang lưu…'
          : kind === 'terminate'
            ? 'Xác nhận cho nghỉ việc'
            : kind === 'rehire'
              ? 'Xác nhận nhận lại'
              : 'Xác nhận đổi bộ phận'}
      </Button>
    </form>
  )
}
