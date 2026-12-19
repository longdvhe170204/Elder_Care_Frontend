import { useEffect, useState } from 'react'
import { Search, Check, BookOpen, Users } from 'lucide-react'
import { getAccounts, getAccountsByIdPermissions, postAccountsByIdDelegations } from '@/api'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { ProblemAlert } from '@/common/ProblemAlert'
import { problemOf } from '@/common/problem'
import { roleNames, profileLabel } from '@/features/accounts/accountLabels'

const roles = ['AC-02', 'AC-04']
const options = [
  {
    code: 'CARE_CREATE',
    fn: 'CARE_TASK_CATALOG',
    op: 'CREATE',
    label: 'Thêm mục vào danh mục chăm sóc',
    note: 'Loại công việc, giá trị kết quả và lý do không thực hiện.',
  },
  {
    code: 'CARE_UPDATE',
    fn: 'CARE_TASK_CATALOG',
    op: 'UPDATE',
    label: 'Chỉnh sửa danh mục chăm sóc',
    note: 'Bao gồm ngừng sử dụng và kích hoạt lại.',
  },
  { code: 'ACTIVITY_MANAGE', fn: 'ACTIVITY_CATALOG', op: 'CREATE', label: 'Quản lý loại hoạt động và nhóm sở thích' },
]

function normalize(value) {
  return value.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replaceAll('đ', 'd').trim()
}

function staffRoles(person) {
  return roleNames(person.roles.filter((code) => roles.includes(code)))
}

async function directory() {
  const people = []
  let cursor
  do {
    const { data } = await getAccounts({ query: { type: 'STAFF', status: 'ACTIVE', cursor } })
    people.push(
      ...data.items.filter(
        (a) =>
          a.type === 'STAFF' &&
          a.status === 'ACTIVE' &&
          !a.roles.includes('AC-01') &&
          a.roles.some((code) => roles.includes(code)),
      ),
    )
    cursor = data.nextCursor
  } while (cursor)
  return people.sort((a, b) => profileLabel(a).localeCompare(profileLabel(b), 'vi'))
}

export function Delegations() {
  const [people, setPeople] = useState(null)
  const [query, setQuery] = useState('')
  const [role, setRole] = useState('')
  const [id, setId] = useState(null)
  const [failed, setFailed] = useState(false)
  const [retry, setRetry] = useState(0)
  const [locked, setLocked] = useState(false)
  useEffect(() => {
    let active = true
    directory()
      .then((items) => {
        if (active) setPeople(items)
      })
      .catch(() => {
        if (active) setFailed(true)
      })
    return () => {
      active = false
    }
  }, [retry])

  const matches = people?.filter(
    (a) => (!role || a.roles.includes(role)) && normalize(profileLabel(a)).includes(normalize(query)),
  )
  const person = matches?.find((a) => a.id === id) ?? matches?.[0]
  return (
    <div className="grid items-start gap-5 lg:grid-cols-[minmax(17rem,21rem)_minmax(0,1fr)]">
      <section className="space-y-4 rounded-2xl border bg-card p-4">
        <h2 className="type-card-title flex items-center gap-2">
          <Users size={19} aria-hidden />
          Nhân viên
        </h2>
        <div className="relative">
          <Search size={17} aria-hidden className="absolute top-3.5 left-3 text-muted-foreground" />
          <Input
            type="search"
            className="h-11 pl-10"
            aria-label="Tìm theo tên nhân viên"
            placeholder="Tìm theo tên nhân viên"
            disabled={locked}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>
        <select
          className="h-11 w-full rounded-lg border border-input bg-card px-3"
          aria-label="Vai trò"
          disabled={locked}
          value={role}
          onChange={(e) => setRole(e.target.value)}
        >
          <option value="">Tất cả vai trò</option>
          {roles.map((code) => (
            <option key={code} value={code}>
              {roleNames([code])}
            </option>
          ))}
        </select>
        <div className="max-h-52 space-y-1 overflow-y-auto lg:max-h-[52vh]">
          {failed ? (
            <Button
              variant="outline"
              onClick={() => {
                setFailed(false)
                setRetry(retry + 1)
              }}
            >
              Thử tải lại danh sách
            </Button>
          ) : !people ? (
            <p role="status">Đang tải nhân viên…</p>
          ) : !matches.length ? (
            <p role="status">Không tìm thấy nhân viên phù hợp.</p>
          ) : (
            matches.map((a) => (
              <button
                key={a.id}
                aria-pressed={person.id === a.id}
                disabled={locked}
                onClick={() => setId(a.id)}
                className="flex w-full cursor-pointer items-center justify-between gap-2 rounded-xl px-3 py-3 text-left hover:bg-accent focus-visible:outline-2 focus-visible:-outline-offset-2 disabled:cursor-default aria-pressed:bg-primary aria-pressed:text-primary-foreground"
              >
                <span className="min-w-0 wrap-anywhere">
                  <strong className="block">{profileLabel(a)}</strong>
                  <span className="type-body-sm">
                    {staffRoles(a)} · {a.username || a.id}
                  </span>
                </span>
                {person.id === a.id && <Check size={18} aria-hidden className="shrink-0" />}
              </button>
            ))
          )}
        </div>
      </section>
      {person && <Editor key={person.id} person={person} lock={setLocked} />}
    </div>
  )
}

function Editor({ person, lock }) {
  const [snapshot, setSnapshot] = useState(null)
  const [changes, setChanges] = useState({})
  const [reason, setReason] = useState('')
  const [error, setError] = useState(null)
  const [saving, setSaving] = useState(false)
  const [saved, setSaved] = useState(false)
  const [retry, setRetry] = useState(0)
  const dirty = Object.keys(changes).length > 0
  useEffect(() => {
    let active = true
    getAccountsByIdPermissions({ path: { id: person.id } })
      .then((result) => {
        if (active) setSnapshot(result)
      })
      .catch((e) => {
        if (active) setError(problemOf(e))
      })
    return () => {
      active = false
    }
  }, [person.id, retry])

  function initial(item) {
    return snapshot.data.additionalGrants.some((g) => g.function === item.fn && g.operation === item.op)
  }
  function enabled(item) {
    return changes[item.code] ?? initial(item)
  }
  function toggle(item) {
    const next = { ...changes }
    if (item.code in next) delete next[item.code]
    else next[item.code] = !initial(item)
    setChanges(next)
    lock(Object.keys(next).length > 0)
    setSaved(false)
    setError(null)
  }
  function reset() {
    setChanges({})
    setReason('')
    setError(null)
    lock(false)
  }
  async function save(event) {
    event.preventDefault()
    if (!dirty || saving || !reason.trim()) return
    setSaving(true)
    try {
      const result = await postAccountsByIdDelegations({
        path: { id: person.id },
        headers: { 'If-Match': snapshot.etag },
        body: { reason: reason.trim(), grants: options.filter(enabled).map((item) => item.code) },
      })
      setSnapshot(result)
      reset()
      setSaved(true)
    } catch (e) {
      setError(problemOf(e))
    } finally {
      setSaving(false)
    }
  }
  return (
    <form onSubmit={save} className="min-w-0 rounded-2xl border bg-card p-5 md:p-6">
      <h2 className="type-card-title wrap-anywhere">{profileLabel(person)}</h2>
      <p className="mt-1 text-muted-foreground">
        {staffRoles(person)} · {person.username || person.id}
      </p>
      {snapshot ? (
        <>
          <h3 className="mt-6 flex items-center gap-2 border-y bg-muted/50 px-3 py-3 font-semibold">
            <BookOpen size={18} aria-hidden />
            Danh mục toàn viện
          </h3>
          {options.map((item) => (
            <button
              type="button"
              role="switch"
              aria-checked={enabled(item)}
              aria-label={item.label}
              key={item.code}
              disabled={saving}
              onClick={() => toggle(item)}
              className="flex min-h-16 w-full cursor-pointer items-center justify-between gap-4 border-b px-3 py-4 text-left hover:bg-muted/50 focus-visible:outline-2"
            >
              <span>
                {item.label}
                {item.note && <span className="type-body-sm mt-1 block text-muted-foreground">{item.note}</span>}
              </span>
              <span
                aria-hidden
                className={
                  'flex h-6 w-11 shrink-0 items-center rounded-full p-0.5 ' +
                  (enabled(item) ? 'bg-primary' : 'bg-muted-foreground')
                }
              >
                <span
                  className={
                    'size-5 rounded-full bg-primary-foreground motion-safe:transition-transform ' +
                    (enabled(item) ? 'translate-x-5' : '')
                  }
                />
              </span>
            </button>
          ))}
          {dirty && (
            <label className="mt-5 block space-y-2">
              Lý do
              <Input
                className="h-11"
                value={reason}
                maxLength={2000}
                required
                disabled={saving}
                onChange={(e) => setReason(e.target.value)}
                placeholder="Nhập lý do thay đổi quyền"
              />
            </label>
          )}
          <div className="mt-5 flex flex-wrap items-center justify-end gap-3">
            {saved && (
              <span role="status" className="mr-auto">
                Đã lưu thay đổi.
              </span>
            )}
            {dirty && (
              <span className="type-body-sm mr-auto text-muted-foreground">
                Lưu hoặc hủy trước khi chọn người khác.
              </span>
            )}
            <Button type="button" variant="outline" className="h-11" disabled={!dirty || saving} onClick={reset}>
              Hủy
            </Button>
            <Button type="submit" className="h-11" disabled={!dirty || !reason.trim() || saving}>
              {saving ? 'Đang lưu…' : 'Lưu thay đổi'}
            </Button>
          </div>
        </>
      ) : (
        !error && (
          <p role="status" className="mt-6">
            Đang tải quyền…
          </p>
        )
      )}
      {error && (
        <div className="mt-4 space-y-2">
          <ProblemAlert problem={error} />
          <Button
            type="button"
            variant="outline"
            onClick={() => {
              reset()
              setSnapshot(null)
              setRetry(retry + 1)
            }}
          >
            Tải lại quyền
          </Button>
        </div>
      )}
    </form>
  )
}
