# Family Sharing Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Implement family-based data sharing so multiple WeChat users (co-parents) can co-manage children's habit records via a `families` collection, invite-code join flow, and migrated data ownership.

**Architecture:** New `family` cloud function (server-side lifecycle with jest-tested pure helpers) + new family center page + migration of 4 existing collections from `userId: openid` to `familyId` ownership. `login` cloud function extended to also return `familyId`.

**Tech Stack:** WeChat Mini Program (ES5 in pages), WeChat Cloud Functions (Node.js + wx-server-sdk ~2.6.3), Jest for cloud function helper unit tests.

**Spec:** `docs/superpowers/specs/2026-07-02-family-sharing-design.md`

---

## File Map

### Create
- `miniprogram/cloudfunctions/family/package.json` — dependencies (wx-server-sdk + jest devDep)
- `miniprogram/cloudfunctions/family/index.js` — cloud function entry, 8 actions, delegates to helpers
- `miniprogram/cloudfunctions/family/helpers.js` — pure logic (invite code, role checks, validation)
- `miniprogram/cloudfunctions/family/jest.config.js` — jest configuration
- `miniprogram/cloudfunctions/family/test/helpers.test.js` — unit tests for helpers
- `miniprogram/miniprogram/pages/family/family.js` — page logic
- `miniprogram/miniprogram/pages/family/family.wxml` — UI
- `miniprogram/miniprogram/pages/family/family.wxss` — styles
- `miniprogram/miniprogram/pages/family/family.json` — page config (navigation bar title)
- `docs/manual-setup-family-sharing.md` — operator checklist (DB permissions, deploy steps)

### Modify
- `miniprogram/cloudfunctions/login/index.js` — also query & return `familyId`
- `miniprogram/miniprogram/app.js` — set `globalData.familyId` + `_familyLoaded` flag; first-launch redirect
- `miniprogram/miniprogram/app.json` — register `pages/family/family`
- `miniprogram/miniprogram/pages/index/index.js` — `where({userId})` → `where({familyId})`; first-launch family setup redirect
- `miniprogram/miniprogram/pages/detail/detail.js` — queries + `addRecord` + `onSubmitAddChild` write `familyId`+`createdBy`
- `miniprogram/miniprogram/pages/statistics/statistics.js` — queries + aggregates use `familyId`
- `miniprogram/miniprogram/pages/rule-manage/rule-manage.js` — queries + `onSubmitForm` add writes `familyId`+`createdBy`
- `miniprogram/miniprogram/pages/timer/timer.js` — rule query + `timers.add` writes `familyId`+`createdBy`
- `miniprogram/miniprogram/pages/settings/settings.js` — add "家庭" entry + show family name/member count

---

## Task 1: Scaffold `family` Cloud Function and Test Harness

**Files:**
- Create: `miniprogram/cloudfunctions/family/package.json`
- Create: `miniprogram/cloudfunctions/family/jest.config.js`
- Create: `miniprogram/cloudfunctions/family/helpers.js` (empty stubs)
- Create: `miniprogram/cloudfunctions/family/test/helpers.test.js` (one failing sanity test)
- Create: `miniprogram/cloudfunctions/family/index.js` (entry only — `exports.main` returns `{error: 'not-implemented'}`)

- [ ] **Step 1: Create `package.json`**

```json
{
  "name": "family",
  "version": "1.0.0",
  "description": "家庭管理云函数 - 创建/加入/退出/转让/解散",
  "main": "index.js",
  "scripts": {
    "test": "jest"
  },
  "dependencies": {
    "wx-server-sdk": "~2.6.3"
  },
  "devDependencies": {
    "jest": "^29.7.0"
  }
}
```

- [ ] **Step 2: Create `jest.config.js`**

```js
module.exports = {
  testEnvironment: 'node',
  testMatch: ['**/test/**/*.test.js']
}
```

- [ ] **Step 3: Create `helpers.js` with empty stubs**

```js
// Pure logic helpers for family cloud function.
// Each function is unit-testable without wx-server-sdk.

module.exports = {
  // Filled in Task 2
}
```

- [ ] **Step 4: Create `test/helpers.test.js` with one sanity test**

```js
const helpers = require('../helpers')

describe('helpers module', () => {
  test('module loads', () => {
    expect(typeof helpers).toBe('object')
  })
})
```

- [ ] **Step 5: Create `index.js` entry stub**

```js
const cloud = require('wx-server-sdk')

cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV })

exports.main = async (event, context) => {
  return { error: 'not-implemented', message: 'family 云函数尚未实现' }
}
```

- [ ] **Step 6: Install deps and run sanity test**

Run (inside `miniprogram/cloudfunctions/family/`):
```bash
npm install
npm test
```
Expected: 1 test passes.

- [ ] **Step 7: Commit**

```bash
git add miniprogram/cloudfunctions/family/
git commit -m "feat(family): scaffold cloud function with jest test harness"
```

---

## Task 2: Implement & Test Pure Helpers (TDD)

**Files:**
- Modify: `miniprogram/cloudfunctions/family/helpers.js`
- Modify: `miniprogram/cloudfunctions/family/test/helpers.test.js`

These helpers are pure: no SDK calls, deterministic given inputs. They cover invite-code generation, validation, role checks, and family-name normalization.

- [ ] **Step 1: Write the failing tests (full test file)**

Replace `test/helpers.test.js` with:

```js
const {
  INVITE_CODE_LENGTH,
  MAX_MEMBERS,
  generateInviteCode,
  generateInviteCodeExpiry,
  isInviteValid,
  findFamilyOfOpenid,
  isOwner,
  isMember,
  memberCount,
  canJoinFamily,
  normalizeFamilyName
} = require('../helpers')

describe('generateInviteCode', () => {
  test('produces code of correct length from allowed alphabet', () => {
    const code = generateInviteCode()
    expect(code).toHaveLength(INVITE_CODE_LENGTH)
    // No confusing chars: O, 0, I, 1
    expect(code).not.toMatch(/[O01I]/)
    expect(code).toMatch(/^[A-Z2-9]+$/)
  })

  test('generates many distinct codes', () => {
    const codes = new Set()
    for (let i = 0; i < 200; i++) codes.add(generateInviteCode())
    expect(codes.size).toBeGreaterThan(180)
  })
})

describe('generateInviteCodeExpiry', () => {
  test('returns ISO 24h after the input time', () => {
    const now = new Date('2026-07-02T12:00:00Z')
    const expiry = generateInviteCodeExpiry(now)
    expect(new Date(expiry).getTime()).toBe(now.getTime() + 24 * 60 * 60 * 1000)
  })
})

describe('isInviteValid', () => {
  const now = new Date('2026-07-02T12:00:00Z')
  const validFamily = { inviteCode: 'AB3X9K', inviteCodeExpiresAt: '2026-07-03T12:00:00Z' }

  test('lowercase input is uppercased and matches', () => {
    expect(isInviteValid('ab3x9k', validFamily, now)).toBe(true)
  })
  test('rejects expired code', () => {
    const expired = { inviteCode: 'AB3X9K', inviteCodeExpiresAt: '2026-07-01T00:00:00Z' }
    expect(isInviteValid('AB3X9K', expired, now)).toBe(false)
  })
  test('rejects mismatched code', () => {
    expect(isInviteValid('WRONG1', validFamily, now)).toBe(false)
  })
  test('rejects when family is null', () => {
    expect(isInviteValid('AB3X9K', null, now)).toBe(false)
  })
  test('rejects when code is empty', () => {
    expect(isInviteValid('', validFamily, now)).toBe(false)
  })
})

describe('findFamilyOfOpenid', () => {
  const families = [
    { _id: 'f1', members: [{ openid: 'A', role: 'owner' }] },
    { _id: 'f2', members: [{ openid: 'B', role: 'owner' }] }
  ]
  test('returns the family the openid belongs to', () => {
    expect(findFamilyOfOpenid(families, 'B')._id).toBe('f2')
  })
  test('returns undefined when not in any family', () => {
    expect(findFamilyOfOpenid(families, 'C')).toBeUndefined()
  })
  test('handles empty list', () => {
    expect(findFamilyOfOpenid([], 'A')).toBeUndefined()
  })
})

describe('role checks', () => {
  const family = {
    members: [
      { openid: 'OWNER', role: 'owner' },
      { openid: 'MEMBER', role: 'member' }
    ]
  }
  test('isOwner true only for owner', () => {
    expect(isOwner(family, 'OWNER')).toBe(true)
    expect(isOwner(family, 'MEMBER')).toBe(false)
  })
  test('isMember true for any member', () => {
    expect(isMember(family, 'OWNER')).toBe(true)
    expect(isMember(family, 'MEMBER')).toBe(true)
    expect(isMember(family, 'OUTSIDER')).toBe(false)
  })
  test('memberCount returns count', () => {
    expect(memberCount(family)).toBe(2)
  })
})

describe('canJoinFamily', () => {
  const now = new Date('2026-07-02T12:00:00Z')
  const family = {
    inviteCode: 'AB3X9K',
    inviteCodeExpiresAt: '2026-07-03T12:00:00Z',
    members: [{ openid: 'OWNER', role: 'owner' }]
  }
  test('ok when code valid, not in family, under member cap', () => {
    expect(canJoinFamily('AB3X9K', family, 'NEW', [], now)).toEqual({ ok: true })
  })
  test('rejects when already in another family', () => {
    const otherFamilies = [{ _id: 'other' }]
    expect(canJoinFamily('AB3X9K', family, 'NEW', otherFamilies, now).ok).toBe(false)
  })
  test('rejects when family is full', () => {
    const fullFamily = Object.assign({}, family, {
      members: Array.from({ length: MAX_MEMBERS }, (_, i) => ({ openid: 'M' + i, role: 'member' }))
    })
    expect(canJoinFamily('AB3X9K', fullFamily, 'NEW', [], now)).toEqual({ ok: false, error: 'family-full' })
  })
  test('rejects when code invalid', () => {
    expect(canJoinFamily('WRONG1', family, 'NEW', [], now)).toEqual({ ok: false, error: 'invite-not-found' })
  })
  test('rejects when already a member', () => {
    expect(canJoinFamily('AB3X9K', family, 'OWNER', [], now).ok).toBe(false)
  })
})

describe('normalizeFamilyName', () => {
  test('trims whitespace', () => {
    expect(normalizeFamilyName('  我们家  ')).toBe('我们家')
  })
  test('truncates to 20 chars', () => {
    expect(normalizeFamilyName('a'.repeat(30))).toHaveLength(20)
  })
  test('empty for non-string', () => {
    expect(normalizeFamilyName(null)).toBe('')
    expect(normalizeFamilyName(42)).toBe('')
  })
  test('preserves emoji', () => {
    expect(normalizeFamilyName('👨‍👩‍👧家')).toBe('👨‍👩‍👧家')
  })
})
```

- [ ] **Step 2: Run tests to verify they fail**

Run:
```bash
cd miniprogram/cloudfunctions/family && npm test
```
Expected: FAIL — `generateInviteCode is not a function` (helpers not yet exported).

- [ ] **Step 3: Implement `helpers.js`**

Replace `helpers.js` with:

```js
// Pure logic helpers for family cloud function.
// All functions are deterministic and free of wx-server-sdk dependencies.

const crypto = require('crypto')

// Excluded: O, 0, I, 1 to avoid confusion when read aloud / typed
const INVITE_CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
const INVITE_CODE_LENGTH = 6
const INVITE_CODE_TTL_MS = 24 * 60 * 60 * 1000
const MAX_MEMBERS = 6
const FAMILY_NAME_MAX_LEN = 20

function generateInviteCode() {
  const bytes = crypto.randomBytes(INVITE_CODE_LENGTH)
  let code = ''
  for (let i = 0; i < INVITE_CODE_LENGTH; i++) {
    code += INVITE_CODE_CHARS[bytes[i] % INVITE_CODE_CHARS.length]
  }
  return code
}

function generateInviteCodeExpiry(now) {
  return new Date(now.getTime() + INVITE_CODE_TTL_MS).toISOString()
}

function isInviteValid(code, family, now) {
  if (!code || !family || !family.inviteCode || !family.inviteCodeExpiresAt) return false
  if (family.inviteCode !== code.toUpperCase()) return false
  return new Date(family.inviteCodeExpiresAt).getTime() > now.getTime()
}

function findFamilyOfOpenid(families, openid) {
  if (!Array.isArray(families)) return undefined
  return families.find(function (f) {
    return f && Array.isArray(f.members) && f.members.some(function (m) {
      return m.openid === openid
    })
  })
}

function isOwner(family, openid) {
  if (!family || !Array.isArray(family.members)) return false
  return family.members.some(function (m) {
    return m.openid === openid && m.role === 'owner'
  })
}

function isMember(family, openid) {
  if (!family || !Array.isArray(family.members)) return false
  return family.members.some(function (m) {
    return m.openid === openid
  })
}

function memberCount(family) {
  if (!family || !Array.isArray(family.members)) return 0
  return family.members.length
}

function canJoinFamily(code, family, requestingOpenid, allFamiliesOfOpenid, now) {
  if (!isInviteValid(code, family, now)) {
    return { ok: false, error: 'invite-not-found' }
  }
  if (Array.isArray(allFamiliesOfOpenid) && allFamiliesOfOpenid.length > 0) {
    return { ok: false, error: 'already-in-family' }
  }
  if (memberCount(family) >= MAX_MEMBERS) {
    return { ok: false, error: 'family-full' }
  }
  if (isMember(family, requestingOpenid)) {
    return { ok: false, error: 'already-in-family' }
  }
  return { ok: true }
}

function normalizeFamilyName(name) {
  if (typeof name !== 'string') return ''
  return name.trim().slice(0, FAMILY_NAME_MAX_LEN)
}

module.exports = {
  INVITE_CODE_CHARS,
  INVITE_CODE_LENGTH,
  INVITE_CODE_TTL_MS,
  MAX_MEMBERS,
  FAMILY_NAME_MAX_LEN,
  generateInviteCode,
  generateInviteCodeExpiry,
  isInviteValid,
  findFamilyOfOpenid,
  isOwner,
  isMember,
  memberCount,
  canJoinFamily,
  normalizeFamilyName
}
```

- [ ] **Step 4: Run tests to verify they pass**

Run:
```bash
cd miniprogram/cloudfunctions/family && npm test
```
Expected: PASS (all tests across both `describe` blocks).

- [ ] **Step 5: Commit**

```bash
git add miniprogram/cloudfunctions/family/helpers.js miniprogram/cloudfunctions/family/test/helpers.test.js
git commit -m "feat(family): pure helpers for invite code, roles, and validation"
```

---

## Task 3: Implement `family/index.js` — All 8 Actions

**Files:**
- Modify: `miniprogram/cloudfunctions/family/index.js`

No SDK-level unit tests (mocking wx-server-sdk is out of scope). The action handlers are kept thin by delegating to the tested pure helpers in `helpers.js`. Integration is covered by Task 13's real-machine checklist.

- [ ] **Step 1: Replace `index.js` with the full implementation**

```js
const cloud = require('wx-server-sdk')
const {
  generateInviteCode,
  generateInviteCodeExpiry,
  isInviteValid,
  isOwner,
  isMember,
  memberCount,
  canJoinFamily,
  normalizeFamilyName,
  findFamilyOfOpenid,
  MAX_MEMBERS
} = require('./helpers')

cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV })
const db = cloud.database()
const _ = db.command

const LEGACY_COLLECTIONS = ['children', 'rules', 'records', 'timers']

const errorMessages = {
  'invite-not-found': '邀请码无效或已过期',
  'invite-expired': '邀请码已过期，请向家人重新索取',
  'already-in-family': '你已在一个家庭中，请先退出',
  'family-full': '家庭成员已满（上限 ' + MAX_MEMBERS + ' 人）',
  'not-owner': '仅家庭创建者可执行此操作',
  'not-in-family': '你不在任何家庭中',
  'cannot-kick-self': '不能移除自己',
  'cannot-transfer-self': '不能转让给自己',
  'not-member': '该成员不在家庭中',
  'not-found': '家庭不存在',
  'invalid-name': '家庭名无效',
  'missing-target': '缺少目标成员',
  'migration-failed': '数据迁移未完成，请重试',
  'invalid-action': '未知操作',
  'internal-error': '服务器错误'
}

exports.main = async (event, context) => {
  const wxContext = cloud.getWXContext()
  const openid = wxContext.OPENID
  const action = event.action

  const handlers = {
    create: create,
    regenerate: regenerate,
    join: join,
    leave: leave,
    kick: kick,
    transfer: transfer,
    rename: rename,
    dissolve: dissolve
  }

  const handler = handlers[action]
  if (!handler) {
    return { error: 'invalid-action', message: errorMessages['invalid-action'] + ': ' + action }
  }

  try {
    return await handler({ event: event, openid: openid })
  } catch (err) {
    console.error('family action error:', action, err)
    return { error: 'internal-error', message: errorMessages['internal-error'] + ': ' + (err.message || String(err)) }
  }
}

async function findFamiliesByOpenid(openid) {
  const { data } = await db.collection('families')
    .where({ 'members.openid': openid })
    .get()
  return data
}

async function getFamilyById(familyId) {
  if (!familyId) return null
  try {
    const res = await db.collection('families').doc(familyId).get()
    return res.data
  } catch (e) {
    return null
  }
}

async function removeMemberFromFamily(familyId, openid) {
  // Read-then-write: acceptable for families of <= 6 members
  const res = await db.collection('families').doc(familyId).get()
  const family = res.data
  const newMembers = (family.members || []).filter(function (m) {
    return m.openid !== openid
  })
  await db.collection('families').doc(familyId).update({
    data: { members: newMembers }
  })
}

async function migrateLegacyData(openid, familyId) {
  const result = {}
  for (let i = 0; i < LEGACY_COLLECTIONS.length; i++) {
    const col = LEGACY_COLLECTIONS[i]
    let total = 0
    // where().update() processes up to 100 docs per call (server-side)
    while (true) {
      const updateRes = await db.collection(col)
        .where({ userId: openid, familyId: _.exists(false) })
        .update({ data: { familyId: familyId, createdBy: openid } })
      const updated = (updateRes.stats && updateRes.stats.updated) || 0
      total += updated
      if (updated === 0) break
    }
    result[col] = total
  }
  return result
}

async function create({ event, openid }) {
  const existingFamilies = await findFamiliesByOpenid(openid)
  if (existingFamilies.length > 0) {
    return { error: 'already-in-family', message: errorMessages['already-in-family'] }
  }

  const name = normalizeFamilyName(event.name) || '我们家'
  const nickname = normalizeFamilyName(event.nickname) || ''
  const now = new Date()
  const inviteCode = generateInviteCode()
  const inviteCodeExpiresAt = generateInviteCodeExpiry(now)

  const addResult = await db.collection('families').add({
    data: {
      name: name,
      createdBy: openid,
      createdAt: now.toISOString(),
      inviteCode: inviteCode,
      inviteCodeExpiresAt: inviteCodeExpiresAt,
      members: [
        { openid: openid, nickname: nickname, role: 'owner', joinedAt: now.toISOString() }
      ]
    }
  })
  const familyId = addResult._id

  let migration = {}
  try {
    migration = await migrateLegacyData(openid, familyId)
  } catch (err) {
    console.error('migration failed:', err)
    return { error: 'migration-failed', message: errorMessages['migration-failed'], familyId: familyId }
  }

  return { ok: true, familyId: familyId, migrated: migration }
}

async function regenerate({ event, openid }) {
  const family = await getFamilyById(event.familyId)
  if (!family) return { error: 'not-found', message: errorMessages['not-found'] }
  if (!isOwner(family, openid)) return { error: 'not-owner', message: errorMessages['not-owner'] }

  const now = new Date()
  await db.collection('families').doc(family._id).update({
    data: {
      inviteCode: generateInviteCode(),
      inviteCodeExpiresAt: generateInviteCodeExpiry(now)
    }
  })
  return { ok: true }
}

async function join({ event, openid }) {
  const rawCode = (event.code || '').toString().toUpperCase()
  if (!rawCode) {
    return { error: 'invite-not-found', message: errorMessages['invite-not-found'] }
  }

  // Find family by invite code
  const { data } = await db.collection('families')
    .where({ inviteCode: rawCode })
    .limit(1)
    .get()
  const family = data[0]
  const now = new Date()

  // Differentiate expired from not-found for better UX
  if (!family) {
    return { error: 'invite-not-found', message: errorMessages['invite-not-found'] }
  }
  if (family.inviteCodeExpiresAt && new Date(family.inviteCodeExpiresAt).getTime() <= now.getTime()) {
    return { error: 'invite-expired', message: errorMessages['invite-expired'] }
  }

  const existingFamilies = await findFamiliesByOpenid(openid)
  const check = canJoinFamily(rawCode, family, openid, existingFamilies, now)
  if (!check.ok) {
    return { error: check.error, message: errorMessages[check.error] || '加入失败' }
  }

  const nickname = normalizeFamilyName(event.nickname) || ''
  await db.collection('families').doc(family._id).update({
    data: {
      members: _.push({
        each: [{ openid: openid, nickname: nickname, role: 'member', joinedAt: now.toISOString() }]
      })
    }
  })
  return { ok: true, familyId: family._id }
}

async function leave({ openid }) {
  const families = await findFamiliesByOpenid(openid)
  if (families.length === 0) {
    return { error: 'not-in-family', message: errorMessages['not-in-family'] }
  }
  const family = families[0]
  if (isOwner(family, openid)) {
    return { error: 'not-owner', message: '创建者不能直接退出，请先转让或解散' }
  }
  await removeMemberFromFamily(family._id, openid)
  return { ok: true }
}

async function kick({ event, openid }) {
  const targetOpenid = event.targetOpenid
  if (!targetOpenid) return { error: 'missing-target', message: errorMessages['missing-target'] }

  const family = await getFamilyById(event.familyId)
  if (!family) return { error: 'not-found', message: errorMessages['not-found'] }
  if (!isOwner(family, openid)) return { error: 'not-owner', message: errorMessages['not-owner'] }
  if (targetOpenid === openid) return { error: 'cannot-kick-self', message: errorMessages['cannot-kick-self'] }
  if (!isMember(family, targetOpenid)) return { error: 'not-member', message: errorMessages['not-member'] }

  await removeMemberFromFamily(family._id, targetOpenid)
  return { ok: true }
}

async function transfer({ event, openid }) {
  const targetOpenid = event.targetOpenid
  if (!targetOpenid) return { error: 'missing-target', message: errorMessages['missing-target'] }
  if (targetOpenid === openid) return { error: 'cannot-transfer-self', message: errorMessages['cannot-transfer-self'] }

  const family = await getFamilyById(event.familyId)
  if (!family) return { error: 'not-found', message: errorMessages['not-found'] }
  if (!isOwner(family, openid)) return { error: 'not-owner', message: errorMessages['not-owner'] }
  if (!isMember(family, targetOpenid)) return { error: 'not-member', message: errorMessages['not-member'] }

  const newMembers = family.members.map(function (m) {
    if (m.openid === openid) return Object.assign({}, m, { role: 'member' })
    if (m.openid === targetOpenid) return Object.assign({}, m, { role: 'owner' })
    return m
  })
  await db.collection('families').doc(family._id).update({
    data: {
      members: newMembers,
      createdBy: targetOpenid
    }
  })
  return { ok: true }
}

async function rename({ event, openid }) {
  const name = normalizeFamilyName(event.name)
  if (!name) return { error: 'invalid-name', message: errorMessages['invalid-name'] }

  const family = await getFamilyById(event.familyId)
  if (!family) return { error: 'not-found', message: errorMessages['not-found'] }
  if (!isOwner(family, openid)) return { error: 'not-owner', message: errorMessages['not-owner'] }

  await db.collection('families').doc(family._id).update({
    data: { name: name }
  })
  return { ok: true }
}

async function dissolve({ event, openid }) {
  const family = await getFamilyById(event.familyId)
  if (!family) return { error: 'not-found', message: errorMessages['not-found'] }
  if (!isOwner(family, openid)) return { error: 'not-owner', message: errorMessages['not-owner'] }

  await db.collection('families').doc(family._id).remove()
  // Per spec: do NOT delete children/rules/records/timers (keep for recovery).
  return { ok: true }
}
```

- [ ] **Step 2: Re-run helper tests (regression sanity)**

Run:
```bash
cd miniprogram/cloudfunctions/family && npm test
```
Expected: PASS (index.js doesn't affect helper tests; this is just a sanity check that no syntax error broke the module graph).

- [ ] **Step 3: Commit**

```bash
git add miniprogram/cloudfunctions/family/index.js
git commit -m "feat(family): implement create/join/leave/kick/transfer/rename/dissolve actions"
```

---

## Task 4: Update `login` Cloud Function to Return `familyId`

**Files:**
- Modify: `miniprogram/cloudfunctions/login/index.js:30-36`

- [ ] **Step 1: Update the small-program branch of `login/index.js`**

Find this block (the small-program branch at the end of `exports.main`):

```js
  // 小程序端 callFunction — 返回 openid
  const wxContext = cloud.getWXContext()
  return {
    openid: wxContext.OPENID,
    appid: wxContext.APPID,
    unionid: wxContext.UNIONID
  }
```

Replace with:

```js
  // 小程序端 callFunction — 返回 openid + familyId（若有）
  const wxContext = cloud.getWXContext()
  let familyId = null
  try {
    const { data } = await db.collection('families')
      .where({ 'members.openid': wxContext.OPENID })
      .limit(1)
      .get()
    if (data.length > 0) familyId = data[0]._id
  } catch (e) {
    // families collection might not exist yet for first-time users
    console.warn('query families failed:', e)
  }
  return {
    openid: wxContext.OPENID,
    appid: wxContext.APPID,
    unionid: wxContext.UNIONID,
    familyId: familyId
  }
```

- [ ] **Step 2: Commit**

```bash
git add miniprogram/cloudfunctions/login/index.js
git commit -m "feat(login): return familyId so client can bootstrap in one round trip"
```

---

## Task 5: Update `app.js` — Track `familyId` and First-Launch Redirect

**Files:**
- Modify: `miniprogram/miniprogram/app.js`

- [ ] **Step 1: Replace `getOpenId` with a version that also sets `familyId` and a loaded flag**

In `app.js`, find:

```js
  getOpenId: function () {
    var that = this
    wx.cloud.callFunction({
      name: 'login',
      data: {}
    }).then(function (res) {
      that.globalData.openid = res.result.openid
    }).catch(function (err) {
      console.error('获取 openid 失败', err)
    })
  },
```

Replace with:

```js
  getOpenId: function () {
    var that = this
    wx.cloud.callFunction({
      name: 'login',
      data: {}
    }).then(function (res) {
      var result = res.result || {}
      that.globalData.openid = result.openid
      that.globalData.familyId = result.familyId || null
      that.globalData._bootstrapLoaded = true
    }).catch(function (err) {
      console.error('获取 openid 失败', err)
    })
  },

  // Pages call this to wait for openid + familyId before querying.
  // Usage: app.ready().then(function() { ... })
  ready: function () {
    var that = this
    if (that.globalData._bootstrapLoaded) return Promise.resolve()
    return new Promise(function (resolve) {
      var elapsed = 0
      var timer = setInterval(function () {
        if (that.globalData._bootstrapLoaded) {
          clearInterval(timer)
          resolve()
        } else if (elapsed >= 5000) {
          // Give up after 5s — pages will handle null openid themselves
          clearInterval(timer)
          resolve()
        }
        elapsed += 200
      }, 200)
    })
  },
```

- [ ] **Step 2: Update `globalData`**

Find:

```js
  globalData: {
    openid: null
  }
```

Replace with:

```js
  globalData: {
    openid: null,
    familyId: null,
    _bootstrapLoaded: false
  }
```

- [ ] **Step 3: Commit**

```bash
git add miniprogram/miniprogram/app.js
git commit -m "feat(app): bootstrap familyId alongside openid with ready() helper"
```

---

## Task 6: Create Family Center Page

**Files:**
- Create: `miniprogram/miniprogram/pages/family/family.js`
- Create: `miniprogram/miniprogram/pages/family/family.wxml`
- Create: `miniprogram/miniprogram/pages/family/family.wxss`
- Create: `miniprogram/miniprogram/pages/family/family.json`

This is the user-facing hub: handles "no family" (create/join) and "in family" (invite/regenerate/leave/kick/transfer/rename/dissolve) states in a single adaptive page.

- [ ] **Step 1: Create `family.json`**

```json
{
  "navigationBarTitleText": "家庭",
  "enablePullDownRefresh": true
}
```

- [ ] **Step 2: Create `family.js`**

```js
var app = getApp()
var db = wx.cloud.database()

Page({
  data: {
    state: 'loading',          // 'loading' | 'no-family' | 'in-family'
    family: null,
    inviteCode: '',
    members: [],
    transferCandidates: [],
    currentOpenid: '',
    isOwner: false,
    showCreateModal: false,
    showJoinModal: false,
    showRenameModal: false,
    showTransferModal: false,
    newFamilyName: '',
    inviteCodeInput: '',
    renameInput: '',
    transferTargetOpenid: '',
    submitting: false
  },

  onLoad: function () {
    this.setData({ currentOpenid: app.globalData.openid || '' })
  },

  onShow: function () {
    this.loadFamily()
  },

  onPullDownRefresh: function () {
    var that = this
    that.loadFamily().then(function () {
      wx.stopPullDownRefresh()
    })
  },

  loadFamily: function () {
    var that = this
    that.setData({ state: 'loading' })

    return app.ready().then(function () {
      var openid = app.globalData.openid
      var familyId = app.globalData.familyId
      that.setData({ currentOpenid: openid || '' })

      if (!familyId) {
        that.setData({
          state: 'no-family',
          family: null,
          members: [],
          isOwner: false,
          inviteCode: ''
        })
        return
      }

      return db.collection('families').doc(familyId).get().then(function (res) {
        var family = res.data
        var isOwner = that._computeIsOwner(family, openid)
        var transferCandidates = (family.members || []).filter(function (m) {
          return m.openid !== openid
        })
        that.setData({
          state: 'in-family',
          family: family,
          inviteCode: family.inviteCode || '',
          members: family.members || [],
          transferCandidates: transferCandidates,
          isOwner: isOwner
        })
      })
    }).catch(function (err) {
      console.error('loadFamily failed', err)
      that.setData({ state: 'no-family' })
      wx.showToast({ title: '加载失败', icon: 'none' })
    })
  },

  _computeIsOwner: function (family, openid) {
    if (!family || !family.members) return false
    return family.members.some(function (m) {
      return m.openid === openid && m.role === 'owner'
    })
  },

  // ── create ──
  onTapCreate: function () {
    this.setData({ showCreateModal: true, newFamilyName: '' })
  },
  onFamilyNameInput: function (e) {
    this.setData({ newFamilyName: e.detail.value })
  },
  onConfirmCreate: function () {
    var that = this
    if (that.data.submitting) return
    var name = (that.data.newFamilyName || '').trim()
    if (!name) {
      wx.showToast({ title: '请输入家庭名', icon: 'none' })
      return
    }
    that.setData({ submitting: true })
    wx.cloud.callFunction({
      name: 'family',
      data: { action: 'create', name: name }
    }).then(function (res) {
      var result = res.result || {}
      if (result.error) {
        wx.showToast({ title: result.message || '创建失败', icon: 'none' })
        that.setData({ submitting: false })
        return
      }
      app.globalData.familyId = result.familyId
      wx.showToast({ title: '创建成功', icon: 'success' })
      that.setData({ showCreateModal: false, submitting: false })
      that.loadFamily()
    }).catch(function (err) {
      console.error('create failed', err)
      wx.showToast({ title: '创建失败', icon: 'none' })
      that.setData({ submitting: false })
    })
  },
  onCancelCreate: function () {
    this.setData({ showCreateModal: false })
  },

  // ── join ──
  onTapJoin: function () {
    this.setData({ showJoinModal: true, inviteCodeInput: '' })
  },
  onInviteInput: function (e) {
    var v = (e.detail.value || '').toUpperCase().slice(0, 6)
    this.setData({ inviteCodeInput: v })
  },
  onConfirmJoin: function () {
    var that = this
    if (that.data.submitting) return
    var code = (that.data.inviteCodeInput || '').trim()
    if (code.length !== 6) {
      wx.showToast({ title: '请输入 6 位邀请码', icon: 'none' })
      return
    }
    that.setData({ submitting: true })
    wx.cloud.callFunction({
      name: 'family',
      data: { action: 'join', code: code }
    }).then(function (res) {
      var result = res.result || {}
      if (result.error) {
        wx.showToast({ title: result.message || '加入失败', icon: 'none' })
        that.setData({ submitting: false })
        return
      }
      app.globalData.familyId = result.familyId
      wx.showToast({ title: '加入成功', icon: 'success' })
      that.setData({ showJoinModal: false, submitting: false })
      that.loadFamily()
    }).catch(function (err) {
      console.error('join failed', err)
      wx.showToast({ title: '加入失败', icon: 'none' })
      that.setData({ submitting: false })
    })
  },
  onCancelJoin: function () {
    this.setData({ showJoinModal: false })
  },

  // ── regenerate invite code ──
  onRegenerateCode: function () {
    var that = this
    wx.showModal({
      title: '刷新邀请码',
      content: '旧邀请码将立即失效，确定刷新？',
      success: function (res) {
        if (!res.confirm) return
        wx.cloud.callFunction({
          name: 'family',
          data: { action: 'regenerate', familyId: that.data.family._id }
        }).then(function (r) {
          var result = r.result || {}
          if (result.error) {
            wx.showToast({ title: result.message || '刷新失败', icon: 'none' })
            return
          }
          wx.showToast({ title: '已刷新', icon: 'success' })
          that.loadFamily()
        }).catch(function () {
          wx.showToast({ title: '刷新失败', icon: 'none' })
        })
      }
    })
  },

  // ── copy invite code ──
  onCopyInvite: function () {
    wx.setClipboardData({
      data: this.data.inviteCode,
      success: function () {
        wx.showToast({ title: '已复制', icon: 'success' })
      }
    })
  },

  // ── member self-leave ──
  onLeave: function () {
    var that = this
    wx.showModal({
      title: '退出家庭',
      content: '退出后你将无法查看此家庭的数据。你创建的历史记录会保留在家庭里。确认退出？',
      confirmColor: '#F44336',
      success: function (res) {
        if (!res.confirm) return
        wx.cloud.callFunction({
          name: 'family',
          data: { action: 'leave' }
        }).then(function (r) {
          var result = r.result || {}
          if (result.error) {
            wx.showToast({ title: result.message || '退出失败', icon: 'none' })
            return
          }
          app.globalData.familyId = null
          wx.showToast({ title: '已退出', icon: 'success' })
          that.loadFamily()
        }).catch(function () {
          wx.showToast({ title: '退出失败', icon: 'none' })
        })
      }
    })
  },

  // ── owner kicks member ──
  onKick: function (e) {
    var that = this
    var targetOpenid = e.currentTarget.dataset.openid
    var targetName = e.currentTarget.dataset.nickname || '该成员'
    wx.showModal({
      title: '移除成员',
      content: '确定把 ' + targetName + ' 移出家庭？对方将立即失去访问权。',
      confirmColor: '#F44336',
      success: function (res) {
        if (!res.confirm) return
        wx.cloud.callFunction({
          name: 'family',
          data: {
            action: 'kick',
            familyId: that.data.family._id,
            targetOpenid: targetOpenid
          }
        }).then(function (r) {
          var result = r.result || {}
          if (result.error) {
            wx.showToast({ title: result.message || '移除失败', icon: 'none' })
            return
          }
          wx.showToast({ title: '已移除', icon: 'success' })
          that.loadFamily()
        }).catch(function () {
          wx.showToast({ title: '移除失败', icon: 'none' })
        })
      }
    })
  },

  // ── rename family ──
  onTapRename: function () {
    this.setData({
      showRenameModal: true,
      renameInput: (this.data.family && this.data.family.name) || ''
    })
  },
  onRenameInput: function (e) {
    this.setData({ renameInput: e.detail.value })
  },
  onConfirmRename: function () {
    var that = this
    var name = (that.data.renameInput || '').trim()
    if (!name) {
      wx.showToast({ title: '请输入家庭名', icon: 'none' })
      return
    }
    wx.cloud.callFunction({
      name: 'family',
      data: { action: 'rename', familyId: that.data.family._id, name: name }
    }).then(function (r) {
      var result = r.result || {}
      if (result.error) {
        wx.showToast({ title: result.message || '修改失败', icon: 'none' })
        return
      }
      wx.showToast({ title: '已修改', icon: 'success' })
      that.setData({ showRenameModal: false })
      that.loadFamily()
    }).catch(function () {
      wx.showToast({ title: '修改失败', icon: 'none' })
    })
  },
  onCancelRename: function () {
    this.setData({ showRenameModal: false })
  },

  // ── transfer ownership ──
  onTapTransfer: function () {
    this.setData({ showTransferModal: true, transferTargetOpenid: '' })
  },
  onTransferPick: function (e) {
    var idx = e.detail.value
    var candidate = this.data.transferCandidates[idx]
    if (candidate) {
      this.setData({ transferTargetOpenid: candidate.openid })
    }
  },
  onConfirmTransfer: function () {
    var that = this
    var target = that.data.transferTargetOpenid
    if (!target) {
      wx.showToast({ title: '请选择新创建者', icon: 'none' })
      return
    }
    wx.showModal({
      title: '转让所有权',
      content: '转让后你将变为普通成员，确定？',
      success: function (res) {
        if (!res.confirm) return
        wx.cloud.callFunction({
          name: 'family',
          data: {
            action: 'transfer',
            familyId: that.data.family._id,
            targetOpenid: target
          }
        }).then(function (r) {
          var result = r.result || {}
          if (result.error) {
            wx.showToast({ title: result.message || '转让失败', icon: 'none' })
            return
          }
          wx.showToast({ title: '已转让', icon: 'success' })
          that.setData({ showTransferModal: false })
          that.loadFamily()
        }).catch(function () {
          wx.showToast({ title: '转让失败', icon: 'none' })
        })
      }
    })
  },
  onCancelTransfer: function () {
    this.setData({ showTransferModal: false })
  },

  // ── dissolve family ──
  onDissolve: function () {
    var that = this
    var names = (that.data.members || [])
      .map(function (m) { return m.nickname || '未命名' })
      .join('、')
    wx.showModal({
      title: '解散家庭',
      content: '解散后所有成员失去访问权（数据保留以便恢复）。成员：' + names + '。确定解散？',
      confirmColor: '#F44336',
      success: function (res) {
        if (!res.confirm) return
        wx.cloud.callFunction({
          name: 'family',
          data: { action: 'dissolve', familyId: that.data.family._id }
        }).then(function (r) {
          var result = r.result || {}
          if (result.error) {
            wx.showToast({ title: result.message || '解散失败', icon: 'none' })
            return
          }
          app.globalData.familyId = null
          wx.showToast({ title: '已解散', icon: 'success' })
          that.loadFamily()
        }).catch(function () {
          wx.showToast({ title: '解散失败', icon: 'none' })
        })
      }
    })
  }
})
```

- [ ] **Step 3: Create `family.wxml`**

```xml
<view class="container">
  <block wx:if="{{state === 'loading'}}">
    <view class="loading">加载中…</view>
  </block>

  <block wx:elif="{{state === 'no-family'}}">
    <view class="empty-state">
      <view class="empty-icon">👨‍👩‍👧</view>
      <view class="empty-title">你还没有家庭</view>
      <view class="empty-desc">创建一个家庭，或输入家人给你的邀请码</view>
      <button class="primary-btn" bindtap="onTapCreate">创建家庭</button>
      <button class="secondary-btn" bindtap="onTapJoin">输入邀请码加入</button>
    </view>
  </block>

  <block wx:elif="{{state === 'in-family'}}">
    <view class="section">
      <view class="section-title">家庭信息</view>
      <view class="row">
        <text class="label">家庭名</text>
        <text class="value">{{family.name}}</text>
        <text wx:if="{{isOwner}}" class="link" bindtap="onTapRename">修改</text>
      </view>
      <view class="row">
        <text class="label">我的身份</text>
        <text class="value">{{isOwner ? '创建者' : '成员'}}</text>
      </view>
    </view>

    <view wx:if="{{isOwner}}" class="section">
      <view class="section-title">邀请码</view>
      <view class="invite-row">
        <text class="invite-code">{{inviteCode}}</text>
        <text class="link" bindtap="onCopyInvite">复制</text>
        <text class="link" bindtap="onRegenerateCode">刷新</text>
      </view>
      <view class="hint">把邀请码发给家人，对方在小程序里输入即可加入。24 小时内有效。</view>
    </view>

    <view class="section">
      <view class="section-title">成员（{{members.length}}/6）</view>
      <view wx:for="{{members}}" wx:key="openid" class="member-row">
        <text class="member-name">{{item.nickname || '未命名成员'}}</text>
        <text class="member-role">{{item.role === 'owner' ? '创建者' : '成员'}}</text>
        <text wx:if="{{isOwner && item.role !== 'owner'}}"
              class="link danger"
              bindtap="onKick"
              data-openid="{{item.openid}}"
              data-nickname="{{item.nickname}}">移除</text>
      </view>
    </view>

    <view class="section actions">
      <button wx:if="{{isOwner}}" class="action-btn" bindtap="onTapTransfer">转让所有权</button>
      <button wx:if="{{isOwner}}" class="action-btn danger" bindtap="onDissolve">解散家庭</button>
      <button wx:if="{{!isOwner}}" class="action-btn danger" bindtap="onLeave">退出家庭</button>
    </view>
  </block>

  <!-- create modal -->
  <view wx:if="{{showCreateModal}}" class="modal-mask">
    <view class="modal">
      <view class="modal-title">创建家庭</view>
      <input class="modal-input" placeholder="家庭名（如：我们家）"
             value="{{newFamilyName}}" bindinput="onFamilyNameInput" maxlength="20" />
      <view class="modal-actions">
        <button bindtap="onCancelCreate">取消</button>
        <button type="primary" bindtap="onConfirmCreate" loading="{{submitting}}">确定</button>
      </view>
    </view>
  </view>

  <!-- join modal -->
  <view wx:if="{{showJoinModal}}" class="modal-mask">
    <view class="modal">
      <view class="modal-title">加入家庭</view>
      <input class="modal-input" placeholder="6 位邀请码"
             value="{{inviteCodeInput}}" bindinput="onInviteInput" maxlength="6" />
      <view class="modal-actions">
        <button bindtap="onCancelJoin">取消</button>
        <button type="primary" bindtap="onConfirmJoin" loading="{{submitting}}">加入</button>
      </view>
    </view>
  </view>

  <!-- rename modal -->
  <view wx:if="{{showRenameModal}}" class="modal-mask">
    <view class="modal">
      <view class="modal-title">修改家庭名</view>
      <input class="modal-input" placeholder="家庭名"
             value="{{renameInput}}" bindinput="onRenameInput" maxlength="20" />
      <view class="modal-actions">
        <button bindtap="onCancelRename">取消</button>
        <button type="primary" bindtap="onConfirmRename">确定</button>
      </view>
    </view>
  </view>

  <!-- transfer modal -->
  <view wx:if="{{showTransferModal}}" class="modal-mask">
    <view class="modal">
      <view class="modal-title">转让所有权</view>
      <picker bindchange="onTransferPick" range="{{transferCandidates}}" range-key="nickname">
        <view class="picker">
          {{transferTargetOpenid ? '已选择成员' : '点击选择新创建者'}}
        </view>
      </picker>
      <view class="modal-actions">
        <button bindtap="onCancelTransfer">取消</button>
        <button type="primary" bindtap="onConfirmTransfer">转让</button>
      </view>
    </view>
  </view>
</view>
```

- [ ] **Step 4: Create `family.wxss`**

```css
.container {
  padding: 24rpx;
  background: #F6F6F6;
  min-height: 100vh;
}

.loading {
  text-align: center;
  padding: 80rpx 0;
  color: #999;
}

.empty-state {
  text-align: center;
  padding: 120rpx 40rpx;
}
.empty-icon { font-size: 96rpx; margin-bottom: 24rpx; }
.empty-title { font-size: 36rpx; color: #333; margin-bottom: 12rpx; }
.empty-desc { font-size: 26rpx; color: #999; margin-bottom: 60rpx; }
.primary-btn {
  background: #009688; color: #fff;
  margin-bottom: 24rpx;
  border-radius: 8rpx;
}
.secondary-btn {
  background: #fff; color: #009688;
  border: 2rpx solid #009688;
  border-radius: 8rpx;
}

.section {
  background: #fff;
  border-radius: 12rpx;
  padding: 24rpx;
  margin-bottom: 24rpx;
}
.section-title {
  font-size: 26rpx;
  color: #999;
  margin-bottom: 16rpx;
}
.row {
  display: flex;
  align-items: center;
  padding: 16rpx 0;
  border-bottom: 1rpx solid #F0F0F0;
}
.row:last-child { border-bottom: 0; }
.row .label { width: 160rpx; color: #666; font-size: 28rpx; }
.row .value { flex: 1; color: #333; font-size: 28rpx; }
.link { color: #009688; font-size: 26rpx; padding: 0 12rpx; }
.link.danger { color: #F44336; }

.invite-row {
  display: flex;
  align-items: center;
  padding: 16rpx 0;
}
.invite-code {
  flex: 1;
  font-size: 40rpx;
  font-weight: bold;
  letter-spacing: 8rpx;
  color: #009688;
}
.hint { font-size: 24rpx; color: #999; margin-top: 12rpx; }

.member-row {
  display: flex;
  align-items: center;
  padding: 16rpx 0;
  border-bottom: 1rpx solid #F0F0F0;
}
.member-row:last-child { border-bottom: 0; }
.member-name { flex: 1; color: #333; font-size: 28rpx; }
.member-role { color: #999; font-size: 24rpx; margin-right: 16rpx; }

.actions { padding: 24rpx; }
.action-btn {
  margin-bottom: 16rpx;
  border-radius: 8rpx;
}
.action-btn.danger { color: #F44336; }

.modal-mask {
  position: fixed; left: 0; top: 0; right: 0; bottom: 0;
  background: rgba(0,0,0,0.5);
  display: flex; align-items: center; justify-content: center;
  z-index: 100;
}
.modal {
  background: #fff;
  border-radius: 12rpx;
  padding: 32rpx;
  width: 80%;
}
.modal-title { font-size: 32rpx; font-weight: bold; margin-bottom: 24rpx; }
.modal-input {
  border: 2rpx solid #E0E0E0;
  border-radius: 8rpx;
  padding: 16rpx;
  margin-bottom: 24rpx;
}
.picker {
  border: 2rpx solid #E0E0E0;
  border-radius: 8rpx;
  padding: 16rpx;
  color: #666;
  margin-bottom: 24rpx;
}
.modal-actions { display: flex; gap: 16rpx; }
.modal-actions button { flex: 1; border-radius: 8rpx; }
```

- [ ] **Step 5: Register the page in `app.json`**

In `miniprogram/miniprogram/app.json`, find the `pages` array and append `"pages/family/family"`:

```json
"pages": [
  "pages/index/index",
  "pages/detail/detail",
  "pages/timer/timer",
  "pages/rule-manage/rule-manage",
  "pages/statistics/statistics",
  "pages/settings/settings",
  "pages/family/family"
],
```

- [ ] **Step 6: Commit**

```bash
git add miniprogram/miniprogram/pages/family/ miniprogram/miniprogram/app.json
git commit -m "feat(family): add family center page with create/join/manage flows"
```

---

## Task 7: Migrate `index.js` to Query by `familyId`

**Files:**
- Modify: `miniprogram/miniprogram/pages/index/index.js`

- [ ] **Step 1: Replace `loadChildren` with family-aware version + first-launch redirect**

Find `loadChildren` (currently lines ~27-102). Replace the entire function with:

```js
  loadChildren: function () {
    var that = this
    var openid = app.globalData.openid

    if (!app.globalData._bootstrapLoaded) {
      // Wait for login cloud function to set openid + familyId
      if (!that._retryCount) that._retryCount = 0
      that._retryCount++
      if (that._retryCount > 10) {
        that.setData({ loading: false, isEmpty: true })
        wx.showToast({ title: '请检查网络连接', icon: 'none' })
        return Promise.resolve()
      }
      setTimeout(function () { that.loadChildren() }, 500)
      return Promise.resolve()
    }

    // No family yet → force user to family center
    if (!app.globalData.familyId) {
      that.setData({ loading: false, isEmpty: true })
      wx.redirectTo({ url: '/pages/family/family' })
      return Promise.resolve()
    }

    var familyId = app.globalData.familyId

    if (that.data.children.length === 0) {
      that.setData({ loading: true })
    }

    return db.collection('children')
      .where({ familyId: familyId })
      .orderBy('createdAt', 'asc')
      .get()
      .then(function (childrenRes) {
        var children = childrenRes.data

        var $ = db.command.aggregate
        return db.collection('records').aggregate()
          .match({ familyId: familyId })
          .group({
            _id: '$childId',
            balance: $.sum('$minutesChange')
          })
          .end()
          .then(function (aggRes) {
            var balanceMap = {}
            var list = (aggRes && aggRes.list) || []
            list.forEach(function (item) {
              balanceMap[item._id] = item.balance || 0
            })

            children.forEach(function (c) {
              c.balance = balanceMap[c._id] || 0
            })

            var isFirstLaunch = !app.globalData._indexLoaded
            app.globalData._indexLoaded = true

            if (isFirstLaunch && children.length > 0) {
              var lastId = wx.getStorageSync('lastChildId')
              var target = lastId && children.find(function (c) { return c._id === lastId })
              if (!target) target = children[0]
              wx.navigateTo({
                url: '/pages/detail/detail?childId=' + target._id
              })
            }

            that.setData({
              children: children,
              loading: false,
              isEmpty: children.length === 0
            })
          })
      })
      .catch(function (err) {
        console.error('加载孩子列表失败', err)
        that.setData({ loading: false })
        wx.showToast({ title: '加载失败', icon: 'none' })
      })
  },
```

- [ ] **Step 2: Update `deleteChild` to query by `familyId`**

Find `deleteChild` (currently lines ~141-170). Replace `where({ userId: openid, childId: childId })` with `where({ familyId: app.globalData.familyId, childId: childId })`. The full updated function:

```js
  deleteChild: function (childId) {
    var that = this
    var familyId = app.globalData.familyId

    function deleteAllRecords() {
      return db.collection('records')
        .where({ familyId: familyId, childId: childId })
        .limit(20)
        .remove()
        .then(function (res) {
          var removed = (res.stats && res.stats.removed) || 0
          if (removed === 0) return Promise.resolve()
          return deleteAllRecords()
        })
    }

    deleteAllRecords()
      .then(function () {
        return db.collection('children').doc(childId).remove()
      })
      .then(function () {
        wx.showToast({ title: '已删除', icon: 'success' })
        that.loadChildren()
      })
      .catch(function (err) {
        console.error('删除失败', err)
        wx.showToast({ title: '删除失败', icon: 'none' })
      })
  }
```

- [ ] **Step 3: Commit**

```bash
git add miniprogram/miniprogram/pages/index/index.js
git commit -m "feat(index): query children and records by familyId, redirect to family page when no family"
```

---

## Task 8: Migrate `detail.js` — Queries and Writes

**Files:**
- Modify: `miniprogram/miniprogram/pages/detail/detail.js`

- [ ] **Step 1: Update `loadChildData` queries**

Find `loadChildData` (currently lines ~49-99). Replace with:

```js
  loadChildData: function () {
    var that = this
    var familyId = app.globalData.familyId
    if (!familyId) {
      wx.redirectTo({ url: '/pages/family/family' })
      return
    }
    that.setData({ loading: true })

    var childPromise = db.collection('children').doc(that.data.childId).get()
    var rulesPromise = db.collection('rules')
      .where({ familyId: familyId })
      .orderBy('minutesChange', 'desc')
      .get()

    var todayStart = that.data.today + 'T00:00:00.000Z'
    var todayEnd = that.data.today + 'T23:59:59.999Z'
    var recordsPromise = db.collection('records')
      .where({
        familyId: familyId,
        childId: that.data.childId,
        createdAt: db.command.gte(todayStart).and(db.command.lte(todayEnd))
      })
      .orderBy('createdAt', 'desc')
      .get()

    Promise.all([childPromise, rulesPromise, recordsPromise])
      .then(function (results) {
        var child = results[0].data
        var rules = results[1].data
        var todayRecords = results[2].data

        var todayTotal = 0
        var ruleMap = {}
        rules.forEach(function (r) { ruleMap[r._id] = r })
        todayRecords.forEach(function (r) {
          todayTotal += r.minutesChange || 0
          r.ruleName = r.ruleId && ruleMap[r.ruleId] ? ruleMap[r.ruleId].name : '自定义'
          r.ruleIcon = r.ruleId && ruleMap[r.ruleId] ? ruleMap[r.ruleId].icon : '📝'
        })

        that.setData({
          child: child,
          rules: rules,
          todayRecords: todayRecords,
          todayTotal: todayTotal,
          loading: false
        })
      })
      .catch(function (err) {
        console.error('加载详情失败', err)
        that.setData({ loading: false })
        wx.showToast({ title: '加载失败', icon: 'none' })
      })
  },
```

- [ ] **Step 2: Update `onSubmitAddChild` to write `familyId` + `createdBy`**

Find the `db.collection('children').add({` block (currently lines ~120-128). Replace its `data:` with:

```js
    var familyId = app.globalData.familyId
    db.collection('children').add({
      data: {
        familyId: familyId,
        createdBy: openid,
        name: name,
        avatar: that.data.newChildAvatar || '👦',
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
      }
    })
```

(The surrounding `.then(...)` / `.catch(...)` remain unchanged. Also add `var familyId = app.globalData.familyId` right before the `db.collection` call if not yet present.)

- [ ] **Step 3: Update `addRecord` to write `familyId` + `createdBy`**

Find `addRecord` (currently lines ~146-169). Replace with:

```js
  addRecord: function (ruleId, minutesChange) {
    var that = this
    var openid = app.globalData.openid
    var familyId = app.globalData.familyId

    db.collection('records').add({
      data: {
        familyId: familyId,
        createdBy: openid,
        childId: that.data.childId,
        ruleId: ruleId,
        minutesChange: minutesChange,
        note: '',
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
      }
    })
    .then(function () {
      wx.showToast({ title: '记录成功', icon: 'success' })
      that.loadChildData()
    })
    .catch(function (err) {
      console.error('记录失败', err)
      wx.showToast({ title: '记录失败', icon: 'none' })
    })
  },
```

- [ ] **Step 4: Commit**

```bash
git add miniprogram/miniprogram/pages/detail/detail.js
git commit -m "feat(detail): query and write by familyId; drop legacy userId field"
```

---

## Task 9: Migrate `statistics.js` — Queries and Aggregates

**Files:**
- Modify: `miniprogram/miniprogram/pages/statistics/statistics.js`

- [ ] **Step 1: Update `loadChildren` to use `familyId`**

Find `loadChildren` (currently lines ~36-63). Replace the `db.collection('children').where({ userId: openid })` query line with:

```js
    db.collection('children')
      .where({ familyId: app.globalData.familyId })
      .orderBy('createdAt', 'asc')
      .get()
```

(The rest of the function — setting `selectedChildId`, calling `loadStatistics` — remains unchanged.)

- [ ] **Step 2: Update `loadStatistics` match expression**

Find `loadStatistics` (currently lines ~96-202). Replace the `var matchExpr = {...}` block with:

```js
    var familyId = app.globalData.familyId
    var matchExpr = {
      familyId: familyId,
      childId: that.data.selectedChildId,
      createdAt: _.gte(startISO).and(_.lte(endISO))
    }
```

Then in the same function, find `var rulesPromise = db.collection('rules').where({ userId: openid }).get()` and change it to:

```js
    var rulesPromise = db.collection('rules')
      .where({ familyId: familyId })
      .get()
```

Also remove the now-unused `var openid = app.globalData.openid` line if it no longer has any references in the function (re-check `loadStatistics` body; if no `openid` use remains, delete the variable declaration).

- [ ] **Step 3: Commit**

```bash
git add miniprogram/miniprogram/pages/statistics/statistics.js
git commit -m "feat(statistics): query children/rules/records by familyId"
```

---

## Task 10: Migrate `rule-manage.js` — Queries and Writes

**Files:**
- Modify: `miniprogram/miniprogram/pages/rule-manage/rule-manage.js`

- [ ] **Step 1: Update `loadRules` retry and query**

Find `loadRules` (currently lines ~28-59). Replace the early openid-retry block and `db.collection('rules').where(...)` call:

```js
  loadRules: function () {
    var that = this

    if (!app.globalData._bootstrapLoaded) {
      setTimeout(function () { that.loadRules() }, 500)
      return
    }

    var familyId = app.globalData.familyId
    if (!familyId) {
      wx.redirectTo({ url: '/pages/family/family' })
      return
    }

    that.setData({ loading: true })
    db.collection('rules')
      .where({ familyId: familyId })
      .orderBy('minutesChange', 'desc')
      .get()
      .then(function (res) {
        that.setData({ rules: res.data, loading: false })
        if (that._pendingOptions) {
          if (that._pendingOptions.action === 'add') {
            that.onShowAddForm()
          } else if (that._pendingOptions.edit) {
            var rule = res.data.filter(function (r) { return r._id === that._pendingOptions.edit })[0]
            if (rule) that.enterEditMode(rule)
          }
          that._pendingOptions = null
        }
      })
      .catch(function (err) {
        console.error('加载规则失败', err)
        that.setData({ loading: false })
      })
  },
```

- [ ] **Step 2: Update `onSubmitForm` add branch to write `familyId` + `createdBy`**

Find the `else { db.collection('rules').add({...}) }` branch in `onSubmitForm` (currently lines ~144-164). Replace its `data:` block with:

```js
      db.collection('rules').add({
        data: {
          familyId: app.globalData.familyId,
          createdBy: app.globalData.openid,
          name: name,
          minutesChange: minutes,
          icon: that.data.formIcon || '✅',
          updatedAt: new Date().toISOString()
        }
      })
```

Also find `var openid = app.globalData.openid` at the top of `onSubmitForm` (line ~109). If `openid` is no longer referenced in the function after this change, remove it.

- [ ] **Step 3: Commit**

```bash
git add miniprogram/miniprogram/pages/rule-manage/rule-manage.js
git commit -m "feat(rule-manage): query and write rules by familyId"
```

---

## Task 11: Migrate `timer.js` — Rule Query and Timer Write

**Files:**
- Modify: `miniprogram/miniprogram/pages/timer/timer.js`

- [ ] **Step 1: Update `loadChildAndRules` to query rules by `familyId`**

Find `loadChildAndRules` (currently lines ~49-62). Replace with:

```js
  loadChildAndRules: function (childId) {
    var that = this
    var familyId = app.globalData.familyId
    var db = wx.cloud.database()
    var childP = db.collection('children').doc(childId).get()
    var rulesP = db.collection('rules')
      .where({ familyId: familyId })
      .orderBy('minutesChange', 'desc')
      .get()
    Promise.all([childP, rulesP]).then(function (res) {
      that.setData({ child: res[0].data, rules: res[1].data })
      that._loaded = true
    }).catch(function (err) {
      console.error('加载失败', err)
      wx.showToast({ title: '加载失败', icon: 'none' })
    })
  },
```

- [ ] **Step 2: Update `timers` collection add in `_requestSubscribe`**

Find the `db.collection('timers').add({...})` block in `_requestSubscribe` (currently lines ~129-144). Replace its `data:` with:

```js
          db.collection('timers').add({
            data: {
              familyId: app.globalData.familyId,
              createdBy: app.globalData.openid,
              childId: saved.childId,
              childName: saved.childName,
              ruleId: saved.ruleId,
              ruleName: saved.ruleName,
              ruleIcon: saved.ruleIcon,
              minutesChange: saved.minutesChange,
              startAt: saved.startAt,
              duration: saved.duration,
              fireAt: fireAt,
              notified: false,
              createdAt: new Date().toISOString()
            }
          }).catch(function (e) { console.warn('写 timers 失败', e) })
```

(The surrounding `wx.cloud.callFunction({name: 'timer-notify', ...})` for trigger on remains unchanged.)

- [ ] **Step 3: Commit**

```bash
git add miniprogram/miniprogram/pages/timer/timer.js
git commit -m "feat(timer): query rules and write timer docs by familyId"
```

---

## Task 12: Update `settings.js` — Add Family Entry

**Files:**
- Modify: `miniprogram/miniprogram/pages/settings/settings.js`

- [ ] **Step 1: Add `familyName` and `familyMemberCount` to data**

Find the `data: {...}` block (currently lines ~5-12). Update to:

```js
  data: {
    version: '1.0.0',
    openid: '',
    familyName: '',
    familyMemberCount: 0,
    childCount: 0,
    ruleCount: 0,
    recordCount: 0,
    syncing: false
  },
```

- [ ] **Step 2: Update `loadStats` to query by `familyId` and load family info**

Find `loadStats` (currently lines ~22-38). Replace with:

```js
  loadStats: function () {
    var that = this
    var openid = app.globalData.openid
    var familyId = app.globalData.familyId
    if (!openid || !familyId) return

    var familyPromise = db.collection('families').doc(familyId).get()
    var statsPromises = Promise.all([
      db.collection('children').where({ familyId: familyId }).count(),
      db.collection('rules').where({ familyId: familyId }).count(),
      db.collection('records').where({ familyId: familyId }).count()
    ])

    familyPromise.then(function (res) {
      var family = res.data
      that.setData({
        familyName: family.name || '',
        familyMemberCount: (family.members || []).length
      })
    }).catch(function () {})

    statsPromises.then(function (results) {
      that.setData({
        childCount: results[0].total,
        ruleCount: results[1].total,
        recordCount: results[2].total
      })
    }).catch(function () {})
  },

  // 跳转到家庭管理
  onGoFamily: function () {
    wx.navigateTo({
      url: '/pages/family/family'
    })
  },
```

- [ ] **Step 3: Commit**

```bash
git add miniprogram/miniprogram/pages/settings/settings.js
git commit -m "feat(settings): add family entry with name/member count"
```

---

## Task 13: Update `settings.wxml` — Wire Family Entry UI

**Files:**
- Modify: `miniprogram/miniprogram/pages/settings/settings.wxml`

> Note: we read this file first to know the existing structure before editing.

- [ ] **Step 1: Read the current `settings.wxml`**

Run a Read tool call on `D:\KidsHabitHelper\miniprogram\miniprogram\pages\settings\settings.wxml` to see the existing layout. Then proceed to Step 2.

- [ ] **Step 2: Add a family entry cell**

Add this block near the top of the settings list (e.g., immediately after the page container opens, before any existing cells):

```xml
<view class="section">
  <view class="cell" bindtap="onGoFamily">
    <text class="cell-label">家庭</text>
    <view class="cell-value">
      <text wx:if="{{familyName}}">{{familyName}} · {{familyMemberCount}}人</text>
      <text wx:else class="muted">未加入家庭</text>
      <text class="arrow">›</text>
    </view>
  </view>
</view>
```

If the existing `settings.wxml` already uses different class names (e.g., `item` instead of `cell`), match the existing conventions instead of introducing new ones.

- [ ] **Step 3: Commit**

```bash
git add miniprogram/miniprogram/pages/settings/settings.wxml
git commit -m "feat(settings): show family entry cell with name and member count"
```

---

## Task 14: Manual Setup and Real-Machine Verification Doc

**Files:**
- Create: `docs/manual-setup-family-sharing.md`

This is the operator runbook (the user does these steps in WeChat's console and on real devices).

- [ ] **Step 1: Create the doc**

```markdown
# Family Sharing — Manual Setup & Verification

## One-Time Cloud Setup (do this before deploying)

1. **Create `families` collection**
   - mp.weixin.qq.com → 云开发 → 数据库 → 集合管理 → 新建集合 `families`

2. **Set permissions on 5 collections to "所有用户可读写"**
   - For each of `families`, `children`, `rules`, `records`, `timers`:
     - mp.weixin.qq.com → 云开发 → 数据库 → 权限设置 → 选「所有用户可读写」

3. **Deploy cloud functions**
   - 微信开发者工具 → 云开发 → 云函数 → 右键 `family` → 上传并部署（云端安装依赖）
   - 同样对 `login` 重新部署（因为 `index.js` 改了）

## Deploy Mini Program

4. **微信开发者工具** → 上传 → 设为体验版
5. **添加家人为体验成员**
   - mp.weixin.qq.com → 管理 → 成员管理 → 体验成员 → 添加家人微信号

## Real-Machine Verification Checklist

### Owner flow
- [ ] Owner opens app, is auto-redirected to 家庭中心 (because no family yet)
- [ ] Owner taps 创建家庭, enters name, sees "创建成功"
- [ ] Owner sees invite code in the page (6 uppercase chars)
- [ ] Owner verifies existing children/rules/records now visible on home page (migration succeeded)

### Member flow
- [ ] Family member (different WeChat account) opens app, redirected to 家庭中心
- [ ] Member taps 加入家庭, enters owner's invite code, sees "加入成功"
- [ ] Member sees the SAME children and records as owner
- [ ] Member taps a rule, record is created successfully
- [ ] Owner pulls down to refresh on home page, sees the member's new record

### Member exit
- [ ] Member taps 退出家庭, confirms
- [ ] Member is redirected back to "no family" state
- [ ] Member can no longer see owner's data on home/stats pages

### Re-invite
- [ ] Owner refreshes invite code (old code should fail)
- [ ] Owner gives new code to the same member; member rejoins
- [ ] Member's previous records are still visible (history preserved)

### Kick
- [ ] Owner taps 移除 next to a member
- [ ] Kicked member immediately loses access on next app open

### Owner transfer & dissolve (sanity)
- [ ] Owner transfers ownership to a member; UI shows role swap
- [ ] New owner can dissolve family; old owner sees family gone

### Expired invite code
- [ ] Manually wait 24h after generating a code (or edit `inviteCodeExpiresAt` to past in DB)
- [ ] Member tries to join with expired code → gets "邀请码已过期" toast

## Known Limitations (v1)

- Database permissions are "所有用户可读写" — a malicious user with a known familyId could theoretically forge writes. Accepted risk for co-parenting scenario.
- Invite codes are 6 chars from a 32-char alphabet (~10^9 space) — not brute-force-resistant but exponential backoff via WeChat's rate limiting makes this acceptable.
- `members` array uses read-then-write for removal — fine for ≤6 members, not safe at scale (out of scope).
```

- [ ] **Step 2: Commit**

```bash
git add docs/manual-setup-family-sharing.md
git commit -m "docs(family): operator setup runbook and real-machine verification checklist"
```

---

## Spec Coverage Self-Check

| Spec Section | Covered By |
|---|---|
| `families` collection schema | Task 3 (`create` action writes the schema) |
| 4 collections add `familyId`+`createdBy` | Tasks 3 (migration), 8/10/11 (writes) |
| Queries change from userId to familyId | Tasks 7/8/9/10/11/12 |
| 6-member cap | `helpers.MAX_MEMBERS` + `canJoinFamily` (Task 2) + `join` (Task 3) |
| Invite code 24h expiry | `generateInviteCodeExpiry` + `isInviteValid` (Task 2) + `join` action (Task 3) |
| Owner can't leave directly | `leave` action blocks owner (Task 3); UI hides leave button for owner (Task 6) |
| Transfer ownership | `transfer` action (Task 3) + UI (Task 6) |
| Dissolve family | `dissolve` action (Task 3) + UI (Task 6) |
| Records stay after leave | `removeMemberFromFamily` only removes from members array (Task 3) |
| Kicked user loses access | Removed from members; client `login` returns null familyId (Task 4) |
| Login returns familyId | Task 4 |
| First-launch forced setup | Task 5 (bootstrap flag) + Tasks 7/10 redirect |
| Legacy data migration | `migrateLegacyData` in Task 3 |
| DB permissions "所有用户可读写" | Task 14 step 2 |
| Cloud function tests | Task 2 (helpers jest tests) |
| Real-machine scenarios | Task 14 verification checklist |

All spec sections covered. No gaps.
