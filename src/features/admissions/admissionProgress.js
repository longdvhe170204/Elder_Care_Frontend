import { formatDateTime } from '@/common/dateTime'

// Tiến độ của màn Hồ sơ tiếp nhận (chủ dự án chọn phương án B "Việc tiếp theo", 2026-11-21; DESIGN.md 5.3). Chỉ tính từ
// dữ liệu màn đã tải: danh sách điều kiện, cảnh báo của lệnh Hoàn tất tiếp nhận (api-004 FR-004, FR-004a), ý kiến vào ở,
// lệnh được phép của hồ sơ và khóa quyền. Không tự làm bước nào thay người (Q-306, Q-307).
//
// state: done (Xong), todo (bước là điều kiện, Chưa xong), optional (không bắt buộc, Chưa làm), after (sau tiếp nhận),
// closed (lượt đã đóng, không còn kiểm; lượt Đã tiếp nhận thì bước là điều kiện ghi Xong). fromWarnings: bước xét theo
// cảnh báo của lệnh Hoàn tất tiếp nhận; lượt đã đóng không tải cảnh báo, nên lượt Đã tiếp nhận đọc từ hồ sơ (recorded,
// undefined khi không đọc được), lượt Đã hủy ghi "Không còn kiểm".
// mine(ctx): vai trò đang đăng nhập làm được bước này; who: ai làm, ghi "Chờ <who>" ở dòng bước.
// view (danh sách bước một cột, chủ dự án duyệt 2026-11-26, DESIGN.md 5.3): done, mine (bước chưa xong của vai trò đang
// đăng nhập), wait (bước chưa xong của vai trò khác), missing (lượt đã đóng, bước chưa ghi mà vai trò không làm được: không
// còn ai chờ), after, closed. required: bước là điều kiện Hoàn tất tiếp nhận (dấu *).
// doLabel: tên nút nói rõ việc của bước.
// track(ctx, lot): bước theo bản ghi của module khác (đối chiếu thuốc, khai báo cư trú, kế hoạch chăm sóc); undefined trong
// ctx là không đọc được (403, lỗi), null là chưa có bản ghi. Trả { state: done | pending | closed, detail, urgent,
// closedLabel }, { hidden } để ẩn bước, hoặc null để xét như bước thường. detail: dòng phụ dưới tên bước; urgent: quá hạn
// (chữ đỏ, DESIGN.md mục 1 điều 4).

const DONE_CONDITION = ['MET', 'MET_BY_EXCEPTION', 'AUTOMATIC', 'NOT_APPLICABLE']
const UNREADABLE = { state: 'closed', closedLabel: 'Không có quyền xem' }
const latest = (list) => [...list].sort((a, b) => b.id - a.id)[0] ?? null
const dueText = (iso) => (iso ? ` · hạn ${formatDateTime(iso)}` : '')

// Phiếu đối chiếu "tiếp nhận" (BF-01 bước 12) mới nhất chưa hủy; undefined khi không đọc được
export function pickAdmissionReconciliation(list) {
  if (list === undefined) return undefined
  return latest(list.filter((r) => r.reason === 'ADMISSION' && r.status !== 'CANCELLED'))
}

// Khai báo hiện hành (bỏ bản Được thay thế, Đã hủy, Đã khai báo xóa)
export function pickRegistration(list) {
  if (list === undefined) return undefined
  return latest(list.filter((r) => !['SUPERSEDED', 'CANCELLED', 'DEREGISTERED'].includes(r.status)))
}

// Kế hoạch đang dùng (Hiệu lực, Chờ hiệu lực) trước; không có thì bản đang soạn mới nhất
export function pickCarePlan(list) {
  if (list === undefined) return undefined
  const live = list.filter((p) => ['EFFECTIVE', 'PENDING_EFFECT'].includes(p.status))
  return latest(live.length ? live : list.filter((p) => ['DRAFT', 'PENDING_APPROVAL'].includes(p.status)))
}
const hasCommand = (ctx, ...commands) => commands.some((c) => ctx.residentCommands.includes(c))
const hasWarning = (ctx, ...codes) => codes.some((code) => ctx.warnings.some((w) => w.code === code))
// Mỗi phiếu nguyện vọng đã có phiếu hoặc có bản Nháp chờ kiểm chứng
const bothWishesDrafted = (ctx) =>
  (!hasWarning(ctx, 'MISSING_END_OF_LIFE_WISH') || hasWarning(ctx, 'UNVERIFIED_END_OF_LIFE_WISH_DRAFT')) &&
  (!hasWarning(ctx, 'MISSING_TREATMENT_WISH') || hasWarning(ctx, 'UNVERIFIED_TREATMENT_WISH_DRAFT'))

// action: resident (hồ sơ người cao tuổi, mở sẵn phần `part` nếu có), opinion, bed, contract, hoặc màn sở hữu ở `page`
export const PHASES = [
  {
    title: 'Hồ sơ và đăng ký',
    short: 'Hồ sơ',
    steps: [
      { key: 'profile', label: 'Hồ sơ người cao tuổi và lượt đăng ký', action: 'resident', done: () => true },
      {
        key: 'opinion',
        label: 'Ý kiến của người cao tuổi về việc vào ở',
        action: 'opinion',
        done: (ctx) => !!ctx.opinion,
        doLabel: 'Ghi ý kiến',
        // Lệnh ghi ý kiến kiểm quyền Tạo hợp đồng, đặt cọc (AdmissionOpinionService.record)
        mine: (ctx) => ctx.can('ADMISSION_CONTRACT_DEPOSIT', 'CREATE'),
        who: 'Hành chính',
      },
      {
        key: 'contacts',
        label: 'Người thân: liên hệ chính, người đại diện',
        condition: 'ADM_F_CONTACTS',
        page: ['family-members', 'Mở Người thân và quyền', 'resident', { openAdd: true }],
        doLabel: 'Ghi người thân',
        mine: (ctx) => ctx.can('FAMILY_MEMBER_PERMISSION', 'CREATE'),
        who: 'Hành chính',
      },
      {
        key: 'consent',
        label: 'Bản đồng ý chia sẻ dữ liệu',
        action: 'resident',
        part: 'consent',
        fromWarnings: true,
        recorded: (r) => r.consent,
        done: (ctx) => !hasWarning(ctx, 'MISSING_CONSENT'),
        doLabel: 'Ghi bản đồng ý',
        mine: (ctx) => hasCommand(ctx, 'RECORD_CONSENT'),
        who: 'Hành chính',
      },
    ],
  },
  {
    title: 'Sức khỏe và đánh giá',
    short: 'Sức khỏe',
    steps: [
      {
        key: 'health',
        label: 'Hồ sơ sức khỏe ban đầu',
        action: 'resident',
        part: 'health',
        fromWarnings: true,
        recorded: (r) => r.healthConfirmed,
        done: (ctx) => !hasWarning(ctx, 'UNCONFIRMED_HEALTH_RECORD'),
        doLabel: 'Ghi sức khỏe ban đầu',
        // Đã có bản Nháp thì bước chỉ còn chờ Bác sĩ xác nhận (chủ dự án duyệt 2026-11-26)
        mine: (ctx) =>
          ctx.healthDraft
            ? hasCommand(ctx, 'CONFIRM_INITIAL_HEALTH_RECORD')
            : hasCommand(ctx, 'WRITE_INITIAL_HEALTH_RECORD', 'CONFIRM_INITIAL_HEALTH_RECORD', 'RECORD_HEALTH_ITEM'),
        who: (ctx) => (ctx.healthDraft ? 'Bác sĩ' : 'Hành chính, Bác sĩ'),
      },
      {
        // BF-01 bước 12 (Q-411, Q-461): người có thuốc và người không mang thuốc đều cần phiếu "tiếp nhận" được xác nhận;
        // không chặn Hoàn tất tiếp nhận, chưa xác nhận thì hạn đối chiếu tính từ lúc hoàn tất (Q-57, BR-M07-09)
        key: 'reconciliation',
        label: 'Đối chiếu thuốc',
        page: ['medication', 'Mở đối chiếu thuốc', 'resident'],
        params: { mode: 'reconciliation' },
        track: (ctx, lot) => {
          const r = ctx.reconciliation
          if (lot.closed && !lot.admitted) return { state: 'closed' }
          if (r === undefined) return UNREADABLE
          if (!r) return { state: 'pending' }
          if (r.status === 'CONFIRMED')
            return { state: 'done', detail: r.items?.length ? `${r.items.length} thuốc` : 'Không dùng thuốc' }
          const base = r.status === 'PENDING_CONFIRMATION' ? 'Chờ xác nhận' : 'Đang lập'
          return { state: 'pending', detail: base + dueText(r.deadlineAt), urgent: !!r.overdue }
        },
        mine: (ctx) =>
          !!ctx.can?.(
            'MEDICATION_RECONCILIATION',
            ctx.reconciliation?.status === 'PENDING_CONFIRMATION' ? 'CONFIRM' : 'CREATE',
          ),
        who: (ctx) => (ctx.reconciliation?.status === 'PENDING_CONFIRMATION' ? 'Bác sĩ' : 'Bác sĩ, Điều dưỡng'),
      },
      {
        key: 'wishes',
        label: 'Nguyện vọng cuối đời, nguyện vọng khi điều trị',
        action: 'resident',
        part: 'wishes',
        fromWarnings: true,
        recorded: (r) => (r.endOfLifeWish === undefined || r.treatmentWish === undefined ? undefined : r.endOfLifeWish && r.treatmentWish),
        doLabel: 'Ghi nguyện vọng',
        done: (ctx) =>
          !hasWarning(
            ctx,
            'MISSING_END_OF_LIFE_WISH',
            'MISSING_TREATMENT_WISH',
            'UNVERIFIED_END_OF_LIFE_WISH_DRAFT',
            'UNVERIFIED_TREATMENT_WISH_DRAFT',
          ),
        // Đủ hai phiếu (Nháp hoặc đã có) thì chỉ còn chờ Bác sĩ, Điều dưỡng kiểm chứng (chủ dự án duyệt 2026-11-26)
        mine: (ctx) =>
          bothWishesDrafted(ctx)
            ? hasCommand(ctx, 'RECORD_END_OF_LIFE_WISH', 'RECORD_TREATMENT_WISH')
            : hasCommand(
                ctx,
                'RECORD_END_OF_LIFE_WISH',
                'RECORD_TREATMENT_WISH',
                'DRAFT_END_OF_LIFE_WISH',
                'DRAFT_TREATMENT_WISH',
              ),
        who: 'Bác sĩ, Điều dưỡng',
      },
      {
        key: 'assessment',
        label: 'Đánh giá đầu vào và mức chăm sóc',
        condition: 'ADM_A_ASSESSMENT',
        action: 'resident',
        part: 'assessment',
        doLabel: 'Đánh giá đầu vào',
        mine: (ctx) => hasCommand(ctx, 'CREATE_ASSESSMENT', 'CONFIRM_ASSESSMENT'),
        who: 'Bác sĩ',
      },
    ],
  },
  {
    title: 'Giường, hợp đồng, đặt cọc',
    short: 'Giường, hợp đồng',
    steps: [
      {
        key: 'bed',
        label: 'Phân bổ giường',
        condition: 'ADM_D_BED',
        action: 'bed',
        doLabel: 'Chọn giường',
        mine: (ctx) => ctx.can('BED_ALLOCATION', 'CREATE'),
        who: 'Hành chính, Trưởng tầng',
      },
      {
        key: 'contract',
        label: 'Hợp đồng',
        condition: 'ADM_B_CONTRACT',
        extra: 'ADM_E_CONTRACT_LEVEL',
        action: 'contract',
        note: 'Cần hợp đồng Hiệu lực, ghi đúng mức đã đánh giá',
        mine: (ctx) => ctx.can('ADMISSION_CONTRACT_DEPOSIT', ctx.hasContract ? 'UPDATE' : 'CREATE'),
        who: 'Hành chính',
      },
      {
        key: 'deposit',
        label: 'Đặt cọc',
        condition: 'ADM_C_DEPOSIT',
        // Kế toán ghi thu trong popup tại chỗ, chỉ sổ cọc (audit 2026-11-27, thay việc mở màn Số dư của audit 2026-11-18)
        action: 'deposit',
        doLabel: 'Ghi thu tiền cọc',
        mine: (ctx) => ctx.can('BALANCE_LEDGER', 'CREATE'),
        who: 'Kế toán',
      },
    ],
  },
  // Nhóm "Hoàn tất tiếp nhận" bỏ ngày 2026-11-18 theo yêu cầu chủ dự án: trùng cột Điều kiện Hoàn tất tiếp nhận
  {
    title: 'Sau tiếp nhận',
    short: 'Sau tiếp nhận',
    steps: [
      {
        // BF-01 bước 15a: chỉ nội trú; Hành chính khai báo trong hạn CFG-M02-12
        key: 'registration',
        label: 'Khai báo cư trú',
        after: true,
        page: ['residence-registrations', 'Mở Khai báo cư trú'],
        track: (ctx, lot) => {
          if (!lot.admitted) return null
          if (ctx.residenceType === 'DAY_CARE') return { hidden: true }
          const r = ctx.registration
          if (r === undefined) return UNREADABLE
          if (!r) return { state: 'pending' }
          if (r.status === 'CONFIRMED') return { state: 'done' }
          return {
            state: 'pending',
            detail: 'Cần khai báo' + dueText(r.dueAt),
            urgent: !!r.dueAt && new Date(r.dueAt) < ctx.now,
          }
        },
        mine: (ctx) => !!ctx.can?.('RESIDENCE_REGISTRATION', 'CREATE'),
        who: 'Hành chính',
      },
      {
        // BF-01 bước 16: Bác sĩ lập rồi gửi duyệt (V002_96); không có nhu cầu chăm sóc thì theo lịch chung (Q-457)
        key: 'care-plan',
        label: 'Kế hoạch chăm sóc',
        after: true,
        page: ['care-plans', 'Mở Kế hoạch chăm sóc', 'resident'],
        track: (ctx, lot) => {
          if (!lot.admitted) return null
          const plan = ctx.carePlan
          if (plan === undefined) return UNREADABLE
          if (plan && ['EFFECTIVE', 'PENDING_EFFECT'].includes(plan.status)) return { state: 'done' }
          if (!plan && ctx.careNeeds?.length === 0) return { state: 'closed', closedLabel: 'Không cần kế hoạch riêng' }
          if (!plan) return { state: 'pending' }
          return { state: 'pending', detail: plan.status === 'PENDING_APPROVAL' ? 'Chờ duyệt' : 'Nháp' }
        },
        mine: (ctx) => !!ctx.can?.('CARE_PLAN', ctx.carePlan?.status === 'PENDING_APPROVAL' ? 'APPROVE' : 'CREATE'),
        who: 'Bác sĩ',
      },
    ],
  },
]

// Dòng chưa đạt của (a), (d), (f) mang mã của module sở hữu (INITIAL_ASSESSMENT_…, mã của 003, DBR_02), chỉ dòng đạt mang
// mã cố định; nên bước tìm theo mã, không thấy thì theo module của dòng (AdmissionConditionService, FR-004).
const CONDITION_MODULE = { ADM_A_ASSESSMENT: 'M01', ADM_D_BED: 'M03', ADM_F_CONTACTS: 'M10' }

// Có bản Nháp nguyện vọng cuối đời chờ kiểm chứng thì không hiện thêm cảnh báo "chưa có nguyện vọng cuối đời" (hai câu
// cùng nói phiếu chưa có hiệu lực, đọc như mâu thuẫn)
export function visibleWarnings(warnings = []) {
  const hasDraft = warnings.some((w) => w.code === 'UNVERIFIED_END_OF_LIFE_WISH_DRAFT')
  return hasDraft ? warnings.filter((w) => w.code !== 'MISSING_END_OF_LIFE_WISH') : warnings
}

export function conditionFinder(lines) {
  return (code) =>
    lines.find((c) => c.code === code) ??
    lines.find((c) => c.status === 'NOT_MET' && CONDITION_MODULE[code] && c.module === CONDITION_MODULE[code])
}

export function admissionProgress({
  conditions,
  opinion,
  residentCommands = [],
  hasContract = false,
  can,
  canComplete,
  closed,
  // Lượt Đã tiếp nhận: Hoàn tất tiếp nhận chỉ làm được khi mọi điều kiện đạt
  admitted = false,
  healthDraft = false,
  // Mã điều kiện web biết đã đạt dù backend chưa tính (ADM_C_DEPOSIT khi hợp đồng còn Chờ ký mà đã thu đủ cọc)
  metConditions = [],
  // Lượt Đã tiếp nhận: bản đồng ý, sức khỏe ban đầu, nguyện vọng đọc từ hồ sơ (consent, healthConfirmed, endOfLifeWish,
  // treatmentWish; undefined khi không đọc được)
  records = {},
  // Bản ghi của bước theo module khác (track): undefined là không đọc được, null là chưa có
  reconciliation,
  registration,
  carePlan,
  careNeeds,
  residenceType,
  now = new Date(),
}) {
  const lines = conditions?.conditions ?? []
  const conditionOf = conditionFinder(lines)
  const ctx = {
    opinion,
    residentCommands,
    hasContract,
    can,
    healthDraft,
    warnings: conditions?.warnings ?? [],
    reconciliation,
    registration,
    carePlan,
    careNeeds,
    residenceType,
    now,
  }
  const tracked = {}
  for (const step of PHASES.flatMap((p) => p.steps)) if (step.track) tracked[step.key] = step.track(ctx, { closed, admitted })

  function stateOf(step) {
    const track = tracked[step.key]
    if (track) return track.state === 'pending' ? (closed && !admitted ? 'closed' : 'optional') : track.state
    if (step.after) return 'after'
    if (step.condition) {
      if (closed) return admitted ? 'done' : 'closed'
      const line = conditionOf(step.condition)
      const extra = step.extra && conditionOf(step.extra)
      const met = (code, l) => metConditions.includes(code) || (l && DONE_CONDITION.includes(l.status))
      const done = met(step.condition, line) && (!step.extra || met(step.extra, extra))
      return done ? 'done' : 'todo'
    }
    if (closed && step.fromWarnings) {
      const recorded = admitted ? step.recorded(records) : undefined
      return recorded === undefined ? 'closed' : recorded ? 'done' : 'optional'
    }
    if (step.done(ctx)) return 'done'
    return closed ? 'closed' : 'optional'
  }

  // Bước có câu hướng dẫn chung (Hợp đồng) mà điều kiện chưa đạt có tên do backend trả thì hiện đúng lý do đó (ví dụ chưa tới
  // ngày bắt đầu hợp đồng, Q-22), để người dùng biết vì sao bước chưa xong
  function noteOf(step, state) {
    if (!step.note || state !== 'todo') return step.note
    const reasons = [step.condition, step.extra]
      .filter(Boolean)
      .map((code) => conditionOf(code))
      .filter((l) => l && l.status === 'NOT_MET' && l.name)
      .map((l) => l.name)
    return reasons.length > 0 ? reasons.join('; ') : step.note
  }

  const steps = {}
  const phases = PHASES.map((phase) => {
    const rows = phase.steps
      .filter((step) => !tracked[step.key]?.hidden)
      .map((step) => {
        const state = stateOf(step)
        const isMine = !!step.mine?.(ctx)
        const pending = state === 'todo' || state === 'optional'
        const view = pending ? (isMine ? 'mine' : closed ? 'missing' : 'wait') : state
        const who = typeof step.who === 'function' ? step.who(ctx) : step.who
        const { detail, urgent, closedLabel } = tracked[step.key] ?? {}
        const required = !!step.condition
        const row = { ...step, note: noteOf(step, state), who, state, isMine, view, required, detail, closedLabel }
        row.urgent = !!urgent
        steps[step.key] = row
        return row
      })
    return {
      title: phase.title,
      short: phase.short,
      steps: rows,
      done: rows.filter((r) => r.state === 'done').length,
      // Bước "Không còn kiểm" của lượt đã đóng không tính vào tổng
      total: rows.filter((r) => r.state !== 'closed').length,
    }
  })

  const ordered = phases.flatMap((p) => p.steps)
  const open = (state) => ordered.filter((s) => s.state === state)
  let next = null
  if (!closed) {
    next = open('todo').find((s) => s.isMine) ?? open('optional').find((s) => s.isMine) ?? null
    if (!next && canComplete && open('todo').length === 0) next = { key: 'complete', label: 'Hoàn tất tiếp nhận' }
  }
  const waiting = closed ? [] : [...open('todo'), ...open('optional')].filter((s) => !s.isMine && s.who)

  // Số đếm của bộ lọc: Việc của bạn, Bắt buộc chưa xong (bước là điều kiện chưa xong), Chờ người khác, Tất cả
  const counts = {
    mine: ordered.filter((s) => s.view === 'mine').length,
    required: open('todo').length,
    wait: ordered.filter((s) => s.view === 'wait').length,
    all: ordered.length,
  }
  const requiredSteps = ordered.filter((s) => s.required)

  // total: số bước của thanh tiến độ đầu màn, như tổng giai đoạn (bỏ bước "Không còn kiểm")
  const total = phases.reduce((sum, p) => sum + p.total, 0)

  return { steps, phases, next, waiting, counts, requiredSteps, done: open('done').length, total, conditionOf }
}
