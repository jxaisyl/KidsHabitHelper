# 家庭共享与多用户协作设计

**日期**：2026-07-02
**作者**：协同设计（用户 + Claude）
**状态**：已通过设计评审，待编写实施计划

## 背景与目标

当前小程序所有数据按 `userId: openid` 隔离，每个微信用户只能看到自己创建的数据。用户希望把小程序开放给其他微信用户使用，并与共同养育者（配偶、长辈）共享孩子的全部记录数据，实现多方共同读写的"家庭协作"场景。

具体目标：

1. 任何用户都能创建家庭或加入他人家庭
2. 同一家庭的成员共同管理同一批孩子、规则、记录
3. 支持邀请、退出、转让、解散等家庭生命周期操作
4. 老用户的历史数据无缝迁移到家庭归属

## 非目标

- 不做多家庭叠加（一个 openid 最多属于 1 个家庭）
- 不做孩子级共享粒度配置（家庭内所有孩子对全体成员可见）
- 不做严格的跨 openid 写权限隔离（接受微信云开发基础权限模型的局限）
- 不做班级 / 老师场景（v1 仅覆盖共同养育者）

## 数据模型

### 新增集合 `families`

```js
{
  _id: <auto>,
  name: '我们家',                    // 家庭名，可改，上限 20 字符
  createdBy: <openid>,              // 创建者 openid
  createdAt: <ISO>,
  inviteCode: 'AB3X9K',             // 6 位大写字母+数字
  inviteCodeExpiresAt: <ISO>,       // 生成后 24 小时过期
  members: [
    { openid, nickname, role: 'owner'|'member', joinedAt: <ISO> }
  ]
}
```

### 改造现有 4 个集合

| 集合 | 新增字段 | 保留字段 | 查询条件变化 |
|---|---|---|---|
| `children` | `familyId`、`createdBy` | 原 `userId` 保留作历史审计（不再用于查询） | `where({userId: openid})` → `where({familyId})` |
| `rules` | 同上 | 同上 | 同上 |
| `records` | 同上 | 同上 | 同上 |
| `timers` | 同上 | 同上 | 同上 |

> `users`、`sync_meta` 是 Flutter 端使用的，本次不动。

### 约束

- 一个 openid **最多属于 1 个家庭**（v1 简化）
- `members.role`：创建者=`owner`，其他=`member`
- 家庭成员上限：**6 人**
- 邀请码：6 位、随机生成、24h 过期；owner 可手动重新生成（旧码失效）
- 孩子共享粒度：家庭内所有孩子对全体成员可见可写

## 家庭生命周期规则

### 退出家庭

| 角色 | 能否自由退出 | 退出后影响 |
|---|---|---|
| 普通成员 | 可以，二次确认即可 | 立即失去访问权；该成员过去创建的记录/孩子/规则**保留在家庭里**；可被 owner 再次邀请回来 |
| Owner | 不能直接退 | 必须先选一个动作（见下） |

### Owner 想离开时的三个选项

1. **转让所有权** → 指定某个成员变 owner，自己降为 member，然后再退（两步）。最干净。
2. **移除其他成员** → 把家庭里所有人都踢掉，只剩自己，然后解散家庭。
3. **直接解散家庭** → 二次确认 → 家庭文档删除，关联数据保留但所有成员失去共享入口。建议仅在家庭只有自己一人时走这条路。

### 配套能力

- Owner 可主动移除任意成员（被踢的人同样立即失去访问权，历史记录保留）
- 退出立即生效，无冷静期
- 被踢/退出的人不能查看家庭历史

### 解散家庭的细节默认

- 默认**不清空** `children`/`rules`/`records`/`timers`（数据保留以便误操作后恢复）
- 只删 `families` 文档
- 所有成员立刻失去访问权（查询时无 familyId 可匹配）
- 需要彻底清理可走单独的"清空数据"动作（v1 暂不实现）

## 页面与组件改动

### 新增页面（1 个）

**`pages/family/family` —— 家庭中心**（单页面根据状态自适应）

| 状态 | 页面内容 |
|---|---|
| 未在家庭（老用户首启 / 新用户） | 两个大按钮：「创建家庭」、「输入邀请码加入」 |
| 已加入家庭 | 家庭名（owner 可编辑）、邀请码 + 「刷新邀请码」按钮（仅 owner 可见）、成员列表（带 role 标签）、底部操作区 |

底部操作区按 role 不同：

- **owner**：`移除成员`（每条成员旁）、`转让所有权`、`解散家庭`
- **member**：`退出家庭`

### 现有页面改动

| 文件 | 改动点 |
|---|---|
| `app.js` | `getOpenId()` 之后串一个 `getFamily()`：`families.where({members.openid: 当前openid}).limit(1)` → 缓存到 `globalData.familyId`；为空则标记 `_needFamilySetup=true` |
| `index.js` | `loadChildren` 把 `where({userId: openid})` 全换为 `where({familyId})`；aggregate 里 `match` 同步换；首启若 `_needFamilySetup=true` 则 `navigateTo` 家庭中心 |
| `detail.js` | 同上查询替换；`addRecord`、`onSubmitAddChild` 写入时多写 `familyId` + `createdBy`（删掉旧 `userId`） |
| `statistics.js` | 查询条件换 `familyId`；其余聚合逻辑不变 |
| `rule-manage.js` | 同上 |
| `timer.js` | 计时器文档写 `familyId`；查询换 |
| `settings.js` | 新增「家庭」入口跳 `pages/family`；展示家庭名+成员数；保留其它设置 |
| `app.json` | `pages` 数组加 `pages/family/family`；tabBar 不变 |

家庭入口位置：从「设置」tab 进，不占 tabBar 位。

## 云函数设计

### 新增 `cloudfunctions/family/index.js`

统一入口，所有家庭操作走这里，服务端校验身份：

| Action | 说明 | 校验 |
|---|---|---|
| `create` | 老用户首启创建+迁移 / 新用户创建空家庭 | openid 不在任何家庭 |
| `regenerate` | owner 刷新邀请码（旧码失效） | 必须 owner |
| `join` | 输入邀请码加入 | 码匹配 + 未过期 + openid 不在任何家庭 + members.length < 6 |
| `leave` | 成员自退（仅普通成员可调；owner 不能用此 action，必须走 transfer/dissolve） | 调用者 openid = 待退成员 openid 且 role != owner |
| `kick` | owner 移除指定成员 | 必须 owner |
| `transfer` | owner 转让（本人降 member，目标升 owner） | 必须 owner，目标不能是自己 |
| `rename` | owner 改家庭名 | 必须 owner，名称长度 1-20 |
| `dissolve` | owner 解散家庭 | 必须 owner |

#### `create` 内部逻辑

1. 建家庭文档（成员含自己，role=owner，生成 inviteCode，设过期时间）
2. 如果是老用户（已有 `children/rules/records/timers` 文档且无 `familyId`），服务端循环补 `familyId` + `createdBy`（每批 100 条，循环到清空）
3. 幂等：再次调用时检查是否已存在家庭，是则只跑剩余数据补扫

### 改动 `cloudfunctions/login/index.js`

在原返回基础上多查一次 `families`，返回 `familyId`：

```js
return {
  openid,
  appid,
  unionid,
  familyId            // 新增，可能为 null
}
```

这样客户端一次 callFunction 就能拿到 openid + familyId，省一次往返。

## 用户流程

```
新用户打开 → login → familyId=null
            ↓
        家庭中心（未在家庭）
        ┌─── 创建家庭 ──→ 输入家庭名 → create action → 空家庭 → 回首页
        └─── 加入家庭 ──→ 输入邀请码 → join action → 进家庭 → 回首页

老用户首启 → login → familyId=null 但有旧数据
            ↓
        家庭中心弹引导（强制）：「为使用家庭共享，请创建家庭」
            ↓
        create action（自动带迁移）→ 回首页（数据已挂 familyId）

已加入家庭的用户 → 正常用 → 想邀请家人 → 家庭中心看邀请码 → 抄给家人
家人打开 → 走"新用户加入"流程 → 输码 → 加入
```

老用户首启**强制**走创建家庭流程：因为旧数据没 familyId 就用不了新查询条件。

## 权限与安全

### 云数据库权限设置（mp.weixin.qq.com 后台手动改）

| 集合 | 权限 |
|---|---|
| `families` | 所有用户可读写 |
| `children` / `rules` / `records` / `timers` | 所有用户可读写（保持现有；改 familyId 后家庭成员需跨 openid 读） |

> 微信云开发基础权限不支持 "doc.familyId 的成员才可读" 这种细粒度规则。v1 接受这个宽松设置，靠客户端逻辑 + 云函数服务端校验保证正确性。未来若需更严格，可改为所有写操作走云函数。

### 服务端校验（在 `family` 云函数里强制做）

所有 action 入口都先 `cloud.getWXContext().OPENID` 拿真实身份（不可伪造），然后按 action 校验（见上表）。

### 已知风险（v1 接受）

客户端直写 `records` / `children` 等理论上有"伪造 familyId 写入别人家庭"的可能 —— 但需要写者知道目标 familyId 且故意作恶，对共同养育场景（用户是熟人）可接受。

## 边缘情况

| 场景 | 处理 |
|---|---|
| Owner 把自己踢出去 | 按钮灰掉，不允许 |
| Owner 转让给自己 | 不允许（转让目标下拉过滤掉自己） |
| 解散家庭时还有其他成员 | 二次确认弹窗列出成员名，仍确认则解散 |
| 同一邀请码两人同时 join | 服务端顺序处理；第二个若碰到 members.length>=6 则报"家庭已满" |
| 邀请码大小写 | 入库统一大写；用户输入时 `.toUpperCase()` 容错 |
| 已加入家庭的人再输邀请码 | UI 直接显示"你已在家庭中"，禁用加入按钮 |
| 迁移中断网 | `create` 幂等：再次进入先查"是否已存在家庭"，是则只跑剩余数据补扫 |
| 用户已加入家庭 → 退了 → 又被邀请回来 | 记录还在；成员列表里出现第二次（joinedAt 不同） |
| 家庭名带 emoji / 长度 | 允许 emoji；长度上限 20 字符（前端 + 云函数双重校验） |

## 错误处理

所有云函数 action 统一返回 `{ok: true}` 或 `{error: 'code', message: '中文提示'}`：

| error code | 提示 |
|---|---|
| `invite-expired` | 邀请码已过期，请向家人重新索取 |
| `invite-not-found` | 邀请码无效 |
| `already-in-family` | 你已在一个家庭中，请先退出 |
| `family-full` | 家庭成员已满（上限 6 人） |
| `not-owner` | 仅家庭创建者可执行此操作 |
| `migration-failed` | 数据迁移未完成，请重试 |

前端按 `error` 字段显示对应 Toast，所有按钮在等待云函数响应期间禁用 + loading，避免重复点击。

## 测试计划

### 云函数 `family` 单测

位置：`miniprogram/cloudfunctions/family/test/`，用 jest

- `create`：老用户带数据 → 验证 familyId 补到 children/rules/records/timers 全部 doc，且幂等
- `join`：码错误 / 过期 / 已在家庭 / 家庭满 → 各分支
- `leave`：成员自退；owner 先 transfer 再 leave
- `transfer`：转让后 members 数组里 role 字段正确互换
- `dissolve`：families 文档删除，关联数据保留

### 真机联调（核心场景）

1. 用户 A 创建家庭（带历史数据）→ 看到邀请码 → 全部历史挂上 familyId
2. 用户 B（体验成员）打开小程序 → 输码加入 → 看到同一批孩子和记录
3. A 端打卡 → B 端下拉刷新看到新记录
4. B 退出家庭 → 立即看不到 A 的数据，提示创建/加入家庭
5. A 重新生成邀请码 → B 再次加入 → 历史记录恢复可见
6. A 把 B 踢出 → B 立即失访

### 手动验证

mp.weixin.qq.com 后台调整云数据库 5 个集合权限（`families`/`children`/`rules`/`records`/`timers`）后，分别验证跨 openid 读写是否生效。

## 实施依赖

- 需要在 mp.weixin.qq.com 后台为 `families` 集合创建（首次部署云函数时）
- 需要在云开发后台调整 5 个集合的权限为"所有用户可读写"
- 体验阶段需把测试家人加为"体验成员"才能用未发布的小程序
