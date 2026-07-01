# timer-notify 云函数动态启停触发器设计

> 创建日期：2026-07-01
> 状态：待实现

---

## 1. 概述

当前 `timer-notify` 云函数的定时触发器固定为每分钟扫描一次 `timers` 集合（`config.json` cron `0 * * * * * *`），无论是否有用户在用计时器都持续运行，每天约 1440 次调用，>99% 是空转。

本方案通过 `@cloudbase/manager-node` 在运行时动态创建/删除触发器，实现"有人用计时器才开 cron，没人用就关"，把空转调用降到接近 0，且用户精度体验完全不变。

**适用端：** 仅微信小程序（Flutter 端不受影响）。

---

## 2. 关键设计决策

| 决策点 | 选择 | 理由 |
|--------|------|------|
| 触发器管理方式 | 云函数内调用 `@cloudbase/manager-node` | 微信云开发原生支持，无需腾讯云密钥 |
| 关闭策略 | **双层保险**：客户端结束时调 `off` + 云函数扫描末尾自关闭 | 兼顾及时性与并发安全 |
| 触发器开启时机 | 客户端写完 `timers` 记录后立即调 `on` | 乐观启用，`createFunctionTriggers` 幂等 |
| cron 频率 | 保持每分钟 `0 * * * * * *` | 用户体验不变，仅去掉空转 |
| 触发器名 | 固定 `timerTick` | 与现 `config.json` 一致，便于幂等管理 |
| 默认 `config.json` | `triggers: []`（空数组） | 部署后云端默认无触发器，完全由运行时控制 |

---

## 3. 关键技术事实（已验证）

- `@cloudbase/manager-node` 的 `tcb.functions.createFunctionTriggers(functionName, triggersArray)` 和 `deleteFunctionTrigger(functionName, triggerName)` 可在云函数内动态管理触发器
- 初始化只需 `new CloudBase({ envId: cloud.getWXContext().ENV })`，**不需要腾讯云 SecretId/SecretKey**——云函数自身的 CloudBase 角色已带权限
- 参考实现：[微信开放社区「不用开发工具，云开发动态激活关闭触发器」](https://developers.weixin.qq.com/community/develop/article/doc/00066e2bd70f8015f95f3e19459c13)

---

## 4. 改动清单

### 4.1 云函数 `cloudfunctions/timer-notify/index.js`（扩展为双模式）

入口处识别 `event.action`，分流到触发器管理路径或原扫描发送路径：

```javascript
const CloudBase = require('@cloudbase/manager-node')
const cloud = require('wx-server-sdk')
// ... 原有依赖保留

const TRIGGER_NAME = 'timerTick'
const TRIGGER_CRON = '0 * * * * * *'

exports.main = async (event, context) => {
  // 客户端调用：控制触发器
  if (event.action === 'on') return await triggerOn()
  if (event.action === 'off') return await triggerOff()
  // cron 触发：原扫描发送逻辑
  return await scanAndNotify()
}

async function triggerOn() {
  const tcb = new CloudBase({ envId: cloud.getWXContext().ENV })
  // 幂等：若已存在同名 trigger，先删后建（用 try-catch 容错）
  try { await tcb.functions.deleteFunctionTrigger('timer-notify', TRIGGER_NAME) } catch (e) { /* 忽略：可能不存在 */ }
  return await tcb.functions.createFunctionTriggers('timer-notify', [
    { name: TRIGGER_NAME, type: 'timer', config: TRIGGER_CRON }
  ])
}

async function triggerOff() {
  const tcb = new CloudBase({ envId: cloud.getWXContext().ENV })
  try { await tcb.functions.deleteFunctionTrigger('timer-notify', TRIGGER_NAME) } catch (e) { /* 忽略：可能已不存在 */ }
  return { ok: true }
}

async function scanAndNotify() {
  // ... 原 exports.main 的全部扫描、发送、清理逻辑搬进来 ...

  // 【新增】自关闭检查（双层保险的云端侧）
  // 清理完过期记录后，再查一次：若已无 notified=false 的记录，则关闭触发器
  const { total } = await db.collection('timers').where({ notified: false }).count()
  if (total === 0) {
    try { await triggerOff() } catch (e) { console.warn('自关闭触发器失败', e) }
  }
  return { sent: sentCount, failed: failCount, scanned: due.length }
}
```

### 4.2 云函数 `cloudfunctions/timer-notify/package.json`

新增依赖：

```json
{
  "dependencies": {
    "@cloudbase/manager-node": "^3.0.0",
    "wx-server-sdk": "~2.6.3"
  }
}
```

> 版本号在实现时按 npm 上最新稳定版填写。

### 4.3 云函数 `cloudfunctions/timer-notify/config.json`

改为空触发器数组（首次部署后云端默认无触发器）：

```json
{
  "triggers": []
}
```

### 4.4 小程序 `miniprogram/pages/timer/timer.js`（_requestSubscribe 内）

在 `db.collection('timers').add({...})` 调用语句之后（仍在 `if (res[TEMPLATE_ID] === 'accept')` 块内），追加开启触发器的 callFunction。不要影响 `wx.navigateBack()`（它在 `if/else` 外层、与 add 并行执行）：

```javascript
if (res[TEMPLATE_ID] === 'accept') {
  var db = wx.cloud.database()
  db.collection('timers').add({
    data: { /* 原字段不变 */ }
  }).catch(function (e) { console.warn('写 timers 失败', e) })

  // 【新增】启用云函数触发器（乐观启用，幂等，不阻塞返回）
  wx.cloud.callFunction({
    name: 'timer-notify',
    data: { action: 'on' }
  }).catch(function (e) { console.warn('启用触发器失败', e) })
} else {
  console.warn('用户拒绝订阅消息授权')
}
wx.navigateBack()
```

### 4.5 小程序 `miniprogram/app.js`（_clearActiveTimer 内）

删除 `timers` 记录后，调用关闭触发器（位置：`app.js:133` `.remove().catch(...)` 之后）：

```javascript
// 通知云函数：本端计时器已结束，可考虑关闭触发器
wx.cloud.callFunction({
  name: 'timer-notify',
  data: { action: 'off' }
}).catch(function (e) { console.warn('关闭触发器失败', e) })
```

**安全护栏**：客户端 `off` 调用本身有风险——若多用户并发（A 结束时调 off 可能关掉 B 还在跑的 trigger）。护栏由云函数 `scanAndNotify` 末尾的自检提供：每次扫描后若仍有 `notified=false` 记录则不关。但客户端 `off` 调用本身**没有 active 检查**，这是有意为之——靠云端自关闭兜底。

**更稳妥的替代**（如双层保险仍出现误关）：将客户端 `off` 改为"软信号"，云函数收到后先查 `notified=false` 记录数再决定是否真关。本 spec 选择信任客户端 `off` + 云端兜底自关闭的简单方案，若真机测试发现误关再升级。

---

## 5. 数据流

### 5.1 启动计时器

```
用户点"开始"
  → timer.js 写本地 activeTimer
  → wx.requestSubscribeMessage 授权
  → 写 timers 云集合（notified=false）
  → wx.cloud.callFunction({ action: 'on' })   ← 新增
  → triggerOn() 创建 timerTick 触发器
  → 此后每分钟 cron 触发 scanAndNotify()
```

### 5.2 计时器到期

```
cron tick
  → scanAndNotify()
  → 扫描 fireAt<=now && notified=false 的记录
  → 逐条发订阅消息 + 标记 notified=true
  → 清理 25h 前的老记录
  → 【自关闭检查】count(notified=false) === 0 ? triggerOff() : 继续
```

### 5.3 用户确认/取消

```
app.js _onTimerFire 弹窗
  → 用户点确认/取消 → _clearActiveTimer
  → 删 timers 记录
  → wx.cloud.callFunction({ action: 'off' })   ← 新增
  → triggerOff() 删除 timerTick 触发器
```

### 5.4 空闲态

无任何用户启动计时器时：
- 云端无触发器 → **0 次调用/分钟**
- 极端情况：用户卸载小程序留下 notified=false 记录 → 25 小时清理机制兜底，最多多跑 25 小时

---

## 6. 风险与缓解

| 风险 | 严重度 | 缓解 |
|------|--------|------|
| `@cloudbase/manager-node` 包体大（数 MB），冷启动变慢 | 低 | 单次延迟几百 ms 量级，cron 路径不受影响（cron 频率本就是分钟级） |
| `createFunctionTriggers` 不幂等，重复调用报错 | 中 | `triggerOn` 内先 `deleteFunctionTrigger` 再 `createFunctionTriggers`，删除用 try-catch |
| 多用户并发：A 的 `off` 误关 B 的 `on` | 中 | 云函数扫描末尾自关闭检查提供兜底；B 启动时会再调 `on` |
| 客户端崩溃/卸载导致 trigger 永远不关 | 中 | 25 小时清理机制 + 云端自关闭检查 |
| CloudBase 角色权限不足，无法管理触发器 | 中 | 部署后在云开发控制台确认；首次 on/off 调用观察日志验证 |
| `cloud.getWXContext().ENV` 在 action 路径下可能不可用 | 低 | 客户端 callFunction 携带的 ENV 默认可用；若不可用改用 `cloud.DYNAMIC_CURRENT_ENV` |

---

## 7. 验证计划

部署后真机测试以下场景：

1. **首次启用**：启动一个 1 分钟计时器 → 看云函数日志应有 `triggerOn` 调用 + 后续 cron tick 日志
2. **到期通知**：等满 1 分钟 → 应收到订阅消息
3. **正常结束关闭**：用户确认打卡 → 看云函数日志应有 `triggerOff` 调用 + 此后无 cron tick
4. **自关闭兜底**：模拟客户端 off 失败（如改 callFunction 抛错），等计时器到期 + 扫描完成 → 看云函数日志应在扫描末尾调 `triggerOff`
5. **空闲零调用**：关闭后查看云开发控制台云函数调用次数统计，确认无每分钟调用
6. **多用户并发**（可选）：两个设备同时启动/结束，验证 trigger 不会被误关

---

## 8. 不做的事（YAGNI）

- **不改 cron 频率**：保持每分钟，用户精度体验不变
- **不删 `config.json`**：保留为 `{"triggers": []}` 占位，便于将来需要时恢复静态触发器
- **不加 Redis/状态锁**：依赖现有数据库 + 自关闭检查即可
- **不重构原扫描逻辑**：原 `exports.main` 的扫描/发送/清理代码原样搬到 `scanAndNotify` 内，只追加自关闭检查
