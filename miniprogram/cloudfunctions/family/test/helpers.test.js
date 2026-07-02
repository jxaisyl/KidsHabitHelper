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
