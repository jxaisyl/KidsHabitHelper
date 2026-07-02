const cloud = require('wx-server-sdk')
const {
  generateInviteCode,
  generateInviteCodeExpiry,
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
    updateNickname: updateNickname,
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

  // Idempotent recovery: spec says "再次调用时检查是否已存在家庭，是则只跑剩余数据补扫"。
  // If the user already has a family (e.g. previous create succeeded but migration
  // partially failed), retry the remaining migration instead of erroring out.
  if (existingFamilies.length > 0) {
    const existing = existingFamilies[0]
    try {
      const migration = await migrateLegacyData(openid, existing._id)
      return { ok: true, familyId: existing._id, migrated: migration, recovered: true }
    } catch (err) {
      console.error('recovery migration failed:', err)
      return { error: 'migration-failed', message: errorMessages['migration-failed'], familyId: existing._id }
    }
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

async function updateNickname({ event, openid }) {
  const nickname = normalizeFamilyName(event.nickname)
  if (!nickname) return { error: 'invalid-name', message: '请输入称呼' }

  const families = await findFamiliesByOpenid(openid)
  if (families.length === 0) {
    return { error: 'not-in-family', message: errorMessages['not-in-family'] }
  }
  const family = families[0]

  // Read-then-write: consistent with transfer/removeMember, acceptable for <=6 members
  let found = false
  const newMembers = (family.members || []).map(function (m) {
    if (m.openid === openid) {
      found = true
      return Object.assign({}, m, { nickname: nickname })
    }
    return m
  })
  if (!found) return { error: 'not-member', message: errorMessages['not-member'] }

  await db.collection('families').doc(family._id).update({
    data: { members: newMembers }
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
