# Family Sharing — Manual Setup & Verification

This is the operator runbook for deploying the family-sharing feature. The user (family-sharing developer) performs these steps in the WeChat console and on real devices.

## One-Time Cloud Setup (do this before deploying)

1. **Create `families` collection**
   - mp.weixin.qq.com → 云开发 → 数据库 → 集合管理 → 新建集合 `families`

2. **Set permissions on 5 collections to "所有用户可读写"**
   - For each of `families`, `children`, `rules`, `records`, `timers`:
     - mp.weixin.qq.com → 云开发 → 数据库 → 权限设置 → 选「所有用户可读写」

3. **Deploy cloud functions**
   - 微信开发者工具 → 云开发 → 云函数 → 右键 `family` → 上传并部署（云端安装依赖）
   - 同样对 `login` 重新部署（因为 `index.js` 改了，现在多返回 `familyId`）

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
- [ ] Owner opens 统计 tab, sees the same historical records aggregated correctly

### Member flow
- [ ] Family member (different WeChat account, added as 体验成员) opens app, redirected to 家庭中心
- [ ] Member taps 加入家庭, enters owner's invite code, sees "加入成功"
- [ ] Member sees the SAME children and records as owner on home page
- [ ] Member taps a rule, record is created successfully (verify on owner's side via pull-down refresh)
- [ ] Member opens 统计 tab, sees same totals as owner

### Member exit
- [ ] Member taps 退出家庭, confirms
- [ ] Member is redirected back to "no family" state
- [ ] Member can no longer see owner's data on home/stats pages (queries return empty)

### Re-invite
- [ ] Owner refreshes invite code (old code should fail with "邀请码无效或已过期")
- [ ] Owner gives new code to the same member; member rejoins
- [ ] Member's previous records are still visible (history preserved per spec)

### Kick
- [ ] Owner taps 移除 next to a member
- [ ] Kicked member immediately loses access on next app open (sees "no family" state)

### Owner transfer & dissolve (sanity)
- [ ] Owner transfers ownership to a member; UI shows role swap (owner becomes 成员, target becomes 创建者)
- [ ] New owner can dissolve family; old owner sees family gone on next app open

### Expired invite code
- [ ] Manually wait 24h after generating a code (or edit `inviteCodeExpiresAt` to past timestamp in DB)
- [ ] Member tries to join with expired code → gets "邀请码已过期" toast

## Known Limitations (v1)

- Database permissions are "所有用户可读写" — a malicious user with a known familyId could theoretically forge writes. Accepted risk for co-parenting scenario where users are family members.
- Invite codes are 6 chars from a 32-char alphabet (~10^9 space) — not brute-force-resistant, but exponential backoff via WeChat's rate limiting makes this acceptable.
- `members` array uses read-then-write for removal — fine for ≤6 members, not safe at scale (out of scope for v1).
- Mini program is unpublished; testers must be added as 体验成员 to use the体验版.
