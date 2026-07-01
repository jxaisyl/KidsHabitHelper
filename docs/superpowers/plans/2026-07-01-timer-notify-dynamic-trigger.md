# timer-notify 动态启停触发器 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 把 timer-notify 云函数从"每分钟固定 cron 空转"改为"运行时动态启停触发器"——有用户启动计时器才开 cron，所有计时器结束/到期处理后自关闭，无用户时空闲零调用。

**Architecture:** 云函数 `timer-notify` 扩展为双模式入口：`event.action='on'/'off'` 走 `@cloudbase/manager-node` 触发器管理路径；无 action（cron 触发）走原扫描+发送+清理+自关闭路径。关闭采用双层保险：客户端结束时调 `off`，云端扫描末尾若 `count(notified=false)===0` 也调 `off`。

**Tech Stack:** wx-server-sdk、@cloudbase/manager-node（新增）、微信小程序 `wx.cloud.callFunction`。

**Reference spec:** `docs/superpowers/specs/2026-07-01-timer-notify-dynamic-trigger-design.md`

---

## 文件结构

### 修改文件

| 文件 | 改动 |
|------|------|
| `miniprogram/cloudfunctions/timer-notify/package.json` | 加 `@cloudbase/manager-node` 依赖 |
| `miniprogram/cloudfunctions/timer-notify/config.json` | triggers 改为空数组 |
| `miniprogram/cloudfunctions/timer-notify/index.js` | 重构为双模式入口；加 `triggerOn`/`triggerOff`；原扫描逻辑搬到 `scanAndNotify`；末尾自关闭检查 |
| `miniprogram/miniprogram/pages/timer/timer.js` | `_requestSubscribe` 写完 timers 记录后调 `action:'on'` |
| `miniprogram/miniprogram/app.js` | `_clearActiveTimer` 删完 timers 记录后调 `action:'off'` |

### 不新增文件

所有改动都落在已有文件上，避免文件膨胀。

---

## Task 1: 云函数配置改动（依赖 + 触发器配置）

**Files:**
- Modify: `miniprogram/cloudfunctions/timer-notify/package.json`
- Modify: `miniprogram/cloudfunctions/timer-notify/config.json`

- [ ] **Step 1: 修改 package.json，加 `@cloudbase/manager-node` 依赖**

把 `miniprogram/cloudfunctions/timer-notify/package.json` 改为：

```json
{
  "name": "timer-notify",
  "version": "1.1.0",
  "description": "动态启停触发器；扫描 timers 集合，通过 HTTP API 发送订阅消息",
  "main": "index.js",
  "dependencies": {
    "@cloudbase/manager-node": "^3.0.0",
    "wx-server-sdk": "~2.6.3"
  }
}
```

> 实际版本号以 `npm view @cloudbase/manager-node version` 输出为准（写 plan 时为 3.x 系列）。`description` 顺手更新描述新行为。

- [ ] **Step 2: 修改 config.json，清空默认 triggers**

把 `miniprogram/cloudfunctions/timer-notify/config.json` 改为：

```json
{
  "triggers": []
}
```

> 改完后**部署时不要勾选"上传触发器"**（部署流程在 Task 5）。`triggers: []` 表示该函数初始无定时触发器，由运行时 `triggerOn` 创建。

- [ ] **Step 3: Commit**

```bash
git add miniprogram/cloudfunctions/timer-notify/package.json miniprogram/cloudfunctions/timer-notify/config.json
git commit -m "$(cat <<'EOF'
chore(timer-notify): add @cloudbase/manager-node dep, empty static triggers

- package.json: 加 @cloudbase/manager-node 用于运行时管理触发器
- config.json: triggers 改为空数组，由运行时代码按需创建/删除

Co-Authored-By: Claude Opus 4.6 <noreply@anthropic.com>
EOF
)"
```

---

## Task 2: 云函数 index.js 核心改造

**Files:**
- Modify: `miniprogram/cloudfunctions/timer-notify/index.js`

- [ ] **Step 1: 顶部加依赖与常量**

把文件第 1-5 行：

```javascript
const cloud = require('wx-server-sdk')
const https = require('https')
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV })
const db = cloud.database()
const _ = db.command
```

替换为：

```javascript
const CloudBase = require('@cloudbase/manager-node')
const cloud = require('wx-server-sdk')
const https = require('https')
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV })
const db = cloud.database()
const _ = db.command

// ===== 触发器管理常量 =====
const TRIGGER_NAME = 'timerTick'
const TRIGGER_CRON = '0 * * * * * *'  // 每分钟第 0 秒触发
const FUNCTION_NAME = 'timer-notify'
```

- [ ] **Step 2: 改造 exports.main 为双模式入口**

把原 `exports.main`（第 76-145 行整段）替换为路由入口。原函数体整体搬到下一步的 `scanAndNotify` 里：

```javascript
exports.main = async (event, context) => {
  // 客户端调用：管理触发器
  if (event.action === 'on') return await triggerOn()
  if (event.action === 'off') return await triggerOff()
  // cron 触发：扫描并发送订阅消息
  return await scanAndNotify()
}
```

- [ ] **Step 3: 新增 triggerOn / triggerOff 函数**

在 `exports.main` 之后、`scanAndNotify` 之前插入：

```javascript
// ===== 触发器管理 =====
async function triggerOn() {
  const tcb = new CloudBase({ envId: cloud.getWXContext().ENV })
  // 幂等：先删后建。删除不存在的 trigger 会抛错，用 try-catch 吞掉
  try {
    await tcb.functions.deleteFunctionTrigger(FUNCTION_NAME, TRIGGER_NAME)
  } catch (e) {
    console.warn('triggerOn: 删除旧 trigger 失败（可能不存在），继续创建:', String(e))
  }
  const res = await tcb.functions.createFunctionTriggers(FUNCTION_NAME, [
    { name: TRIGGER_NAME, type: 'timer', config: TRIGGER_CRON }
  ])
  console.log('triggerOn: 已创建触发器', TRIGGER_NAME)
  return { action: 'on', result: res }
}

async function triggerOff() {
  const tcb = new CloudBase({ envId: cloud.getWXContext().ENV })
  try {
    await tcb.functions.deleteFunctionTrigger(FUNCTION_NAME, TRIGGER_NAME)
    console.log('triggerOff: 已删除触发器', TRIGGER_NAME)
  } catch (e) {
    // trigger 已不存在不算错误（多次 off / 自关闭重复调用）
    console.warn('triggerOff: 删除失败（可能已不存在）:', String(e))
  }
  return { action: 'off', ok: true }
}
```

- [ ] **Step 4: 新增 scanAndNotify，把原 exports.main 内容搬进去，并末尾追加自关闭检查**

紧接 `triggerOff` 之后插入 `scanAndNotify`。这是原 `exports.main` 的完整逻辑（保留所有现有错误处理），只在末尾追加自关闭检查：

```javascript
// ===== 原扫描发送逻辑（由 cron 触发） =====
async function scanAndNotify() {
  const now = new Date()
  const expireBefore = new Date(now.getTime() - 25 * 3600 * 1000)
  console.log('scanAndNotify 触发, 当前时间:', now.toISOString())

  try {
    // 1. 拿 access_token
    const token = await getAccessToken()
    console.log('access_token 获取成功, 长度:', token.length)

    // 2. 扫描到期未通知的 timer
    const { data: due } = await db.collection('timers')
      .where({
        fireAt: _.lte(now.toISOString()),
        notified: false
      })
      .limit(100)
      .get()
    console.log('扫描到到期未通知 timer 数量:', due.length)

    // 3. 逐条发送订阅消息（HTTP API）
    let sentCount = 0
    let failCount = 0
    for (const t of due) {
      try {
        var sendUrl = 'https://api.weixin.qq.com/cgi-bin/message/subscribe/send?access_token=' + token
        var sendBody = {
          touser: t.userId,
          template_id: TEMPLATE_ID,
          page: 'pages/timer/timer?childId=' + t.childId,
          miniprogram_state: 'developer',
          lang: 'zh_CN',
          data: {
            thing1: { value: String(t.childName).slice(0, 20) },
            thing2: { value: String(t.ruleName).slice(0, 20) },
            time3: { value: formatTime(t.fireAt) }
          }
        }
        var sendRes = await httpJson('POST', sendUrl, sendBody)
        if (sendRes.errcode === 0) {
          sentCount++
          await db.collection('timers').doc(t._id).update({ data: { notified: true } })
        } else {
          failCount++
          console.error('send failed for timer', t._id, 'errcode:', sendRes.errcode, 'errmsg:', sendRes.errmsg)
          if ([43101, 40037, 41030, 47003, 40013, 200013].indexOf(sendRes.errcode) >= 0) {
            await db.collection('timers').doc(t._id).update({ data: { notified: true } })
          }
        }
      } catch (err) {
        failCount++
        console.error('send exception for timer', t._id, err)
      }
    }
    console.log('发送完成: 成功', sentCount, '失败', failCount)

    // 4. 清理超过 25 小时的记录
    const { stats: rmStats } = await db.collection('timers')
      .where({ createdAt: _.lt(expireBefore.toISOString()) })
      .remove()
    console.log('清理过期记录:', rmStats.removed)

    // 5. 【自关闭检查】若无任何未通知记录，则删除触发器（双层保险的云端侧）
    const { total: pendingCount } = await db.collection('timers')
      .where({ notified: false })
      .count()
    if (pendingCount === 0) {
      console.log('自关闭检查: 无未通知记录，关闭触发器')
      try { await triggerOff() } catch (e) { console.warn('自关闭失败:', String(e)) }
    } else {
      console.log('自关闭检查: 仍有', pendingCount, '条未通知记录，保留触发器')
    }

    return { sent: sentCount, failed: failCount, scanned: due.length, pending: pendingCount }
  } catch (err) {
    console.error('scanAndNotify error:', err)
    return { error: 'internal-error', message: String(err) }
  }
}
```

> 注意：`getAccessToken`、`httpJson`、`formatTime`、`APPID`/`SECRET`/`TEMPLATE_ID` 这些顶部已有的工具函数和常量**完全不动**，它们被 `scanAndNotify` 复用。

- [ ] **Step 5: 本地静态检查（语法 + require 解析）**

Run（在 `miniprogram/cloudfunctions/timer-notify/` 目录）:

```bash
node -c index.js
```

Expected: 无输出（语法 OK）。若报错则修复语法。

> 注：不能 `node index.js` 实跑，因为 `wx-server-sdk` 在本地未安装。语法检查 `-c` 只校验语法树。

- [ ] **Step 6: Commit**

```bash
git add miniprogram/cloudfunctions/timer-notify/index.js
git commit -m "$(cat <<'EOF'
feat(timer-notify): dynamic trigger on/off + self-shutdown on idle

- 入口路由: action='on'/'off' 管理触发器，无 action 走扫描
- triggerOn/triggerOff: 通过 @cloudbase/manager-node 动态创建/删除
- scanAndNotify: 末尾追加自关闭检查（无 notified=false 记录则关）
- 双层保险: 客户端结束 + 云端自检，避免误关与漏关

Co-Authored-By: Claude Opus 4.6 <noreply@anthropic.com>
EOF
)"
```

---

## Task 3: 小程序端启动计时器时调用 action:'on'

**Files:**
- Modify: `miniprogram/miniprogram/pages/timer/timer.js:128-148`

- [ ] **Step 1: 在 _requestSubscribe 内，db.collection('timers').add 之后追加 callFunction**

定位 `miniprogram/miniprogram/pages/timer/timer.js` 的 `_requestSubscribe` 函数。把：

```javascript
if (res[TEMPLATE_ID] === 'accept') {
  var db = wx.cloud.database()
  db.collection('timers').add({
    data: {
      userId: app.globalData.openid,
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
} else {
  console.warn('用户拒绝订阅消息授权')
}
```

替换为（在 `db.collection('timers').add(...)` 调用语句之后追加 callFunction，仍在 `if (accept)` 块内）：

```javascript
if (res[TEMPLATE_ID] === 'accept') {
  var db = wx.cloud.database()
  db.collection('timers').add({
    data: {
      userId: app.globalData.openid,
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

  // 启用云函数触发器（乐观启用，幂等，不阻塞返回）
  wx.cloud.callFunction({
    name: 'timer-notify',
    data: { action: 'on' }
  }).catch(function (e) { console.warn('启用触发器失败', e) })
} else {
  console.warn('用户拒绝订阅消息授权')
}
```

- [ ] **Step 2: Commit**

```bash
git add miniprogram/miniprogram/pages/timer/timer.js
git commit -m "$(cat <<'EOF'
feat(timer): enable timer-notify trigger on countdown start

启动计时器写完 timers 记录后调 action:'on'，让云函数立即创建
cron 触发器开始扫描。callFunction 异步执行，不阻塞 navigateBack。

Co-Authored-By: Claude Opus 4.6 <noreply@anthropic.com>
EOF
)"
```

---

## Task 4: 小程序端结束/取消计时器时调用 action:'off'

**Files:**
- Modify: `miniprogram/miniprogram/app.js:125-137`

- [ ] **Step 1: 在 _clearActiveTimer 内，db.collection('timers').remove 之后追加 callFunction**

定位 `miniprogram/miniprogram/app.js` 的 `_clearActiveTimer` 函数。把：

```javascript
_clearActiveTimer: function (saved) {
  saved = saved || wx.getStorageSync('activeTimer')
  if (saved && saved.ruleId) {
    var db = wx.cloud.database()
    db.collection('timers').where({
      userId: this.globalData.openid,
      ruleId: saved.ruleId,
      startAt: saved.startAt
    }).remove().catch(function () {})
  }
  wx.removeStorageSync('activeTimer')
  this._timerFiring = false
},
```

替换为（在 `.remove().catch(...)` 之后、`wx.removeStorageSync('activeTimer')` 之前追加 callFunction）：

```javascript
_clearActiveTimer: function (saved) {
  saved = saved || wx.getStorageSync('activeTimer')
  if (saved && saved.ruleId) {
    var db = wx.cloud.database()
    db.collection('timers').where({
      userId: this.globalData.openid,
      ruleId: saved.ruleId,
      startAt: saved.startAt
    }).remove().catch(function () {})

    // 通知云函数：本端计时器已结束（云函数会做最终决定，自关闭检查兜底）
    wx.cloud.callFunction({
      name: 'timer-notify',
      data: { action: 'off' }
    }).catch(function (e) { console.warn('关闭触发器失败', e) })
  }
  wx.removeStorageSync('activeTimer')
  this._timerFiring = false
},
```

> 注意：`callFunction` 放在 `if (saved && saved.ruleId)` 块内——只有真的有计时器在跑时才需要通知云端关 trigger。

- [ ] **Step 2: Commit**

```bash
git add miniprogram/miniprogram/app.js
git commit -m "$(cat <<'EOF'
feat(app): notify timer-notify to disable trigger on timer end

_clearActiveTimer 删完 timers 记录后调 action:'off'。即使误关
（多用户并发），云端扫描末尾的自关闭检查也会兜底——只要还有
notified=false 记录，下次启动时会再调 on。

Co-Authored-By: Claude Opus 4.6 <noreply@anthropic.com>
EOF
)"
```

---

## Task 5: 部署 + 真机验证

**Files:**
- 无文件改动（仅部署和验证）

> 重要：这个 Task 不写代码，但**必须执行**。前面 4 个 Task 完成后，云端代码还没生效——必须先部署，再按场景验证。

- [ ] **Step 1: 安装云函数新依赖**

在 `miniprogram/cloudfunctions/timer-notify/` 目录本地装包（用于右键上传时把依赖一起打包）：

```bash
cd miniprogram/cloudfunctions/timer-notify
npm install
cd ../../../..
```

Expected: `node_modules/` 出现 `@cloudbase/manager-node`。如果本地无 npm 环境也可跳过——微信开发者工具右键"上传并部署：云端安装依赖"会自动装。

- [ ] **Step 2: 通过微信开发者工具部署云函数**

在微信开发者工具中：
1. 右键 `cloudfunctions/timer-notify` 文件夹
2. 选择 **"上传并部署：云端安装依赖（不上传 node_modules）"**
3. 等待部署完成（控制台会显示"上传成功"）

> ⚠️ **不要**选"上传触发器"——我们的 `config.json` 是空 `triggers: []`，目的是部署后云端无任何静态触发器，全部由运行时代码管理。

- [ ] **Step 3: 上传小程序代码到开发版**

在微信开发者工具点击"上传" → 填写版本号（如 `1.1.0-dynamic-trigger`）→ 确认。

- [ ] **Step 4: 真机验证场景 1 - 启动计时器 → 触发器被创建**

在手机微信里打开开发版小程序：
1. 进入孩子详情页 → 点"计时器" → 选规则 → 设置 1 分钟 → 点"开始"
2. 进入微信开发者工具云开发控制台 → 云函数 → timer-notify → 日志
3. 应看到日志：
   - `triggerOn: 已创建触发器 timerTick`
   - 1 分钟后开始有 `scanAndNotify 触发` 日志（每分钟一次）

Expected: 触发器从无到有，cron 开始 tick。

- [ ] **Step 5: 真机验证场景 2 - 到期收到订阅消息**

继续场景 1：
1. 把小程序切到后台（退到聊天列表或锁屏）
2. 等满 1 分钟（fireAt 时刻）
3. 应收到服务通知（订阅消息）
4. 点通知打开小程序 → 应弹出"计时结束！"对话框

Expected: 收到订阅消息，提示音 + 弹框正常。

- [ ] **Step 6: 真机验证场景 3 - 用户确认后触发器被删除**

继续场景 2：
1. 在弹框上点"确认打卡"
2. 回到云开发控制台 → timer-notify 日志
3. 应看到：
   - `triggerOff: 已删除触发器 timerTick`（由 app.js 的 action:'off' 触发）
4. 此后**不应再有** `scanAndNotify 触发` 日志

Expected: trigger 被关闭，cron 停止 tick。

- [ ] **Step 7: 真机验证场景 4 - 自关闭兜底**

模拟客户端 `off` 失败（用于验证云端自关闭）：
1. 临时改 `miniprogram/app.js`，把 `wx.cloud.callFunction({ name: 'timer-notify', data: { action: 'off' } })` 注释掉
2. 重新上传小程序代码
3. 启动一个 1 分钟计时器 → 等到期 → 确认打卡
4. 此时客户端没调 off，但下一次 cron tick（最多 1 分钟内）会跑 `scanAndNotify`
5. 由于 `notified=false` 记录已被云函数标记为 `notified=true`，且 `timers` 记录刚被客户端删除，`pendingCount` 应为 0
6. 日志应显示：`自关闭检查: 无未通知记录，关闭触发器` → `triggerOff: 已删除触发器`
7. 验证通过后，**恢复** `app.js` 的注释代码，重新上传

Expected: 即使客户端不调 off，云端也能自关闭。

- [ ] **Step 8: 真机验证场景 5 - 空闲零调用**

继续场景 6 之后：
1. 进入云开发控制台 → 云函数 → 函数管理 → 看"调用次数"图表
2. 选最近 1 小时
3. 应看到：触发器关闭后调用次数归零（或仅有极少量来自客户端 on/off 的调用）

Expected: 无任何用户使用计时器时，云函数调用次数 ≈ 0。

- [ ] **Step 9: 真机验证场景 6 - 客户端崩溃兜底**

模拟客户端崩溃（验证 25h 清理机制）：
1. 启动一个 1 分钟计时器
2. 启动后立刻**强杀**小程序（上滑卡片关闭）
3. 等 1 分钟到期 → 由于订阅消息已授权，仍应收到通知（云函数扫描到了）
4. 不点通知，不打开小程序
5. 等下一次 cron tick（最多 1 分钟）→ 云函数扫描完发现该 timer 已 notified=true，且无其他 notified=false 记录 → 自关闭

Expected: 客户端崩溃也能正常通知 + 自关闭。极端漏关场景（永久 notified=false）由 25h 清理兜底，本步骤不强制验证。

- [ ] **Step 10: 真机验证场景 7 - 重新启动可以再次开启**

继续场景 9 后：
1. 再次进入小程序 → 启动一个新计时器
2. 云函数日志应再次出现 `triggerOn: 已创建触发器`
3. 说明 trigger 可以反复创建/删除，不会卡死

Expected: 系统可重复使用，无状态污染。

- [ ] **Step 11: 回归 - 验证 timers 记录在 25h 后被清理**

> 本步骤不要求当场验证，仅记录预期行为：第 2 天检查 timers 集合，应无 25 小时前的记录。

无操作。仅作为知识记录。

- [ ] **Step 12: 全部验证通过后 Commit 验证记录**

如果前面 Step 7 改了 `app.js`（注释再恢复），确保工作区干净：

```bash
git status
```

Expected: `nothing to commit, working tree clean`。

如果发现改动（比如忘记恢复注释），修复后再 commit。

---

## 验证矩阵

| 场景 | 客户端 on | 客户端 off | 云端自关闭 | 期望结果 |
|------|----------|-----------|-----------|---------|
| 启动计时器 | ✅ 调用 | — | — | trigger 创建 |
| 到期处理 | — | — | 扫描 + 发送 | 收到订阅消息 |
| 用户确认打卡 | — | ✅ 调用 | — | trigger 删除 |
| 客户端 off 失败 | — | ❌ 未调用 | ✅ 兜底 | trigger 仍被删除 |
| 客户端崩溃 | — | ❌ 未调用 | ✅ 兜底 | trigger 仍被删除 |
| 多用户并发 | A 启动 on | A 结束 off | B 还在跑 | B 的 on 重新开 trigger |
| 长期空闲 | — | — | 25h 清理 + 自关闭 | 0 调用 |

---

## Self-Review

**1. Spec 覆盖：**
- §4.1 云函数 index.js 双模式 + triggerOn/triggerOff + scanAndNotify + 自关闭 → Task 2 Step 2-4 ✅
- §4.2 package.json 加依赖 → Task 1 Step 1 ✅
- §4.3 config.json 空 triggers → Task 1 Step 2 ✅
- §4.4 timer.js action:'on' → Task 3 Step 1 ✅
- §4.5 app.js action:'off' → Task 4 Step 1 ✅
- §6 风险缓解（幂等性、try-catch、自关闭兜底）→ Task 2 Step 3-4 ✅
- §7 验证计划 6 场景 → Task 5 Step 4-10 ✅（全部映射）

**2. Placeholder 扫描：**
- 无 TBD/TODO/后来实现
- 版本号 `^3.0.0` 标注了"以 npm 实际为准"
- Task 5 Step 11（25h 清理）明确标注"不要求当场验证"

**3. 类型/命名一致性：**
- `TRIGGER_NAME='timerTick'` 在 spec 与 plan 一致
- `FUNCTION_NAME='timer-notify'` 一致
- `event.action` 值 `'on'`/`'off'` 在云函数、timer.js、app.js 三处一致
- `triggerOn`/`triggerOff`/`scanAndNotify` 命名一致

无未定义的函数引用。
