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
