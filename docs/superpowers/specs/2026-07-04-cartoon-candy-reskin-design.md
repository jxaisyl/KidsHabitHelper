# 卡通糖果风换肤设计 — Cartoon Candy Reskin

**日期**：2026-07-04
**范围**：微信小程序（`miniprogram/`）全部 7 个页面 + 全局样式 + 自定义 TabBar
**方案**：方案 2（设计令牌 + 换肤），视觉换肤 + 4 项关键 UX 修复

---

## 1. 目标

把当前默认 Material 风格（青色 #009688、柔光阴影、文字-only TabBar）整体改造为**糖果卡通风**：贴纸描边、硬偏移阴影、倾斜徽章、语义化奖惩色，并顺手修掉探索中发现的关键 UX 问题。

**风格签名（Candy 风的灵魂，所有页面统一）：**
- 卡片：白色底 + 黄色 3rpx 描边 + 硬偏移阴影（`0 4rpx 0` 实色，无模糊）
- 徽章：倾斜 -4°，实色块，硬阴影
- 按钮：实色 + 硬阴影，按压时 `translateY(2rpx)` + 阴影减半
- 色彩语义：绿=奖励（好习惯），橙=扣减（要少做），粉=品牌/导航，红=破坏性操作，黄=点缀描边

## 2. 非目标（YAGNI）

- 不引入自定义字体（系统字体足够）
- 不抽自定义 Component（7 个页面用工具类 + 全局令牌足够，抽组件收益低）
- 不加新动画/微交互（B 方案明确不做；仅保留现有 `:active` 缩放和按钮按压位移）
- 不动业务逻辑、数据结构、云函数、API 调用
- 不改 Flutter 版本（`app/` 不再改动，仅参考）

## 3. 设计令牌 Design Tokens

所有令牌集中定义在 `app.wxss` 的 `page` 选择器下，全 App 通过 `var(--xxx)` 引用。**修改任何视觉属性只需改这一处。**

### 3.1 色彩（语义化）

| 令牌 | 值 | 用途 |
|---|---|---|
| `--primary` | `#FF6B9D` | 主色：导航栏、主按钮、品牌、默认头像 |
| `--primary-dark` | `#D6477D` | 主色硬阴影、按压态、文字描深 |
| `--reward` | `#7ED957` | 奖励：+分钟、正向规则、余额为正 |
| `--reward-dark` | `#57A83B` | 奖励硬阴影、奖励文字色 |
| `--penalty` | `#FFA63D` | 扣减：-分钟、负向规则（用橙不用红，温和） |
| `--penalty-dark` | `#D67E1E` | 扣减硬阴影、扣减文字色 |
| `--accent` | `#FFD23F` | 点缀：贴纸描边、徽章背景 |
| `--accent-dark` | `#C9A916` | 点缀硬阴影 |
| `--danger` | `#FF5C5C` | 破坏性操作：删除孩子、解散家庭（新增） |
| `--danger-dark` | `#D83838` | 危险硬阴影 |
| `--bg` | `#FFF0F4` | 页面背景（淡奶粉色） |
| `--card-bg` | `#FFFFFF` | 卡片背景 |
| `--text-primary` | `#333333` | 主要文字 |
| `--text-secondary` | `#888888` | 次要文字 |
| `--text-hint` | `#BDBDBD` | 占位/禁用 |
| `--divider` | `#FFE5EE` | 分割线（淡粉） |
| `--card-border` | `#FFD23F` | 卡片描边色（= accent） |

**说明**：每种角色色都有「标准 + dark」一对，深色版用于硬阴影、按压态、深色文字，**禁止再用半透明黑色**（`rgba(0,0,0,0.x)`）做阴影或加深。

### 3.2 圆角

| 令牌 | 值 | 用途 |
|---|---|---|
| `--r-sm` | `12rpx` | 小按钮、徽章 |
| `--r-md` | `18rpx` | 输入框、次按钮 |
| `--r-lg` | `24rpx` | 主卡片 |
| `--r-xl` | `32rpx` | 大容器、modal |
| `--r-pill` | `999rpx` | 胶囊、圆头像 |

### 3.3 阴影（糖果风核心）

| 令牌 | 值 | 用途 |
|---|---|---|
| `--shadow-sticker` | `0 4rpx 0 var(--accent-dark)` | 卡片贴纸阴影（黄色实色） |
| `--shadow-btn-primary` | `0 4rpx 0 var(--primary-dark)` | 主按钮阴影 |
| `--shadow-btn-reward` | `0 3rpx 0 var(--reward-dark)` | 奖励按钮/徽章阴影 |
| `--shadow-btn-penalty` | `0 3rpx 0 var(--penalty-dark)` | 扣减按钮/徽章阴影 |
| `--shadow-btn-danger` | `0 4rpx 0 var(--danger-dark)` | 危险按钮阴影 |
| `--shadow-soft` | `0 6rpx 16rpx rgba(255,107,157,0.12)` | 浮动元素柔阴影（仅限必要场景） |

**关键约定**：卡片和按钮**一律用硬偏移阴影**（实色、无模糊），不用默认的柔光阴影。这是贴纸感、糖果感的来源。

### 3.4 描边

| 令牌 | 值 | 用途 |
|---|---|---|
| `--bw-card` | `3rpx` | 卡片描边粗细 |
| `--bw-btn` | `3rpx` | 按钮描边粗细 |

### 3.5 排版

沿用系统字体栈。字号约定（rpx）：

- 标题：36rpx bold 800
- 副标题：30rpx bold 700
- 正文：28rpx
- 辅助：24rpx
- 小字：22rpx

字重普遍加粗到 700-800，配合贴纸风的视觉重量。

## 4. 核心组件样式

新增工具类（定义在 `app.wxss`，各页面引用）：

### 4.1 `.candy-card`
白底 + 黄色 `--bw-card` 描边 + `--r-lg` 圆角 + `--shadow-sticker`。padding 默认 `24rpx 30rpx`，margin-bottom `20rpx`。

### 4.2 按钮
- `.candy-btn-primary`：`--primary` 底 + 白字 + `--r-md` + `--shadow-btn-primary`；`:active` 时 `translateY(2rpx)` 且阴影减为 `0 2rpx 0`
- `.candy-btn-secondary`：白底 + `--primary` 文字 + `--bw-btn` 的 `--primary` 描边 + 无阴影
- `.candy-btn-danger`：`--danger` 底 + 白字 + `--shadow-btn-danger`
- `.candy-btn-cancel`：白底 + `--danger` 文字 + `--danger` 描边（用于取消/退出按钮）

### 4.3 徽章 `.candy-badge-*`
- `.candy-badge-reward`：`--reward` 底 + 白字 + `rotate(-4deg)` + `--shadow-btn-reward`
- `.candy-badge-penalty`：`--penalty` 底 + 白字 + `rotate(-4deg)` + `--shadow-btn-penalty`
- `.candy-badge-accent`：`--accent` 底 + 深棕字 + `rotate(-4deg)` + `--shadow-sticker`

### 4.4 规则按钮 `.candy-rule-chip-*`
- `.candy-rule-chip-reward`：`#EBF8E2` 底 + `--reward` 描边 `--bw-btn` + `--shadow-btn-reward`；图标在上、名称居中、`+分钟` 用 `--reward-dark`
- `.candy-rule-chip-penalty`：`#FFEFDD` 底 + `--penalty` 描边 + `--shadow-btn-penalty`；`-分钟` 用 `--penalty-dark`
- `:active`：`translateY(2rpx)` 阴影减半

### 4.5 头像 `.candy-avatar-*`
- 圆形 50% + 白色 3rpx 内描边 + 硬阴影 `0 4rpx 0 <深色版>`
- 变体按余额选色：`.candy-avatar-primary`（粉，默认）/ `.candy-avatar-reward`（绿，余额正）/ `.candy-avatar-penalty`（橙，余额负）

### 4.6 空状态 `.candy-empty`
淡粉 `#FFF8FA` 底 + `--primary` 淡色 3rpx 虚线描边 + `--r-lg` 圆角；居中的彩色背景圆（80rpx，`#FFE0EA`）内放大 emoji；下方粗体标题 + 次要文字说明 + 主按钮 CTA。

### 4.7 自定义 TabBar（`custom-tab-bar/`）
- 顶部 `--bw-card` 的 `--card-border` 淡黄描边分隔
- 选中项：`#FFE0EA`（淡粉）pill 背景 + `--r-pill` + `--shadow-soft`；emoji 图标放大 24px；文字 `--primary` 800
- 未选中：emoji 22px `opacity: 0.6`；文字 `--text-secondary`
- 三个 tab：🏠 首页 / 📊 统计 / ⚙️ 设置

## 5. 各文件改动清单

### 5.1 全局基础

**`app.json`**
- `window.navigationBarBackgroundColor`: `#FF6B9D`
- `window.backgroundColor`: `#FFF0F4`
- `tabBar.custom`: `true`
- `tabBar.list` 保留（作为 tab 列表声明，自定义组件覆盖渲染）；`selectedColor` → `#FF6B9D`

**`app.wxss`**
- `page` 选择器内写入第 3 章全部令牌
- 替换背景色为 `var(--bg)`
- 更新 `.card`：保留类名兼容，改用 `var(--card-bg)` + `--r-lg` + 黄色描边 + `--shadow-sticker`
- 更新 `.btn-primary/.btn-secondary/.btn-danger` 使用新令牌
- 新增 `.candy-*` 全部工具类（第 4 章）
- 保留旧工具类（`.flex-row` `.mt-20` 等）不动
- `.empty-state` 升级为 `.candy-empty` 样式

**`app.js`** — 不动

### 5.2 新增：自定义 TabBar

新建目录 `miniprogram/custom-tab-bar/`：
- `index.json`：`{ "component": true }`
- `index.js`：组件逻辑，监听 tab 切换、`wx.switchTab` 跳转、选中态 data
- `index.wxml`：3 个 tab 项，选中项加 `.tab-active` 类
- `index.wxss`：第 4.7 章样式

### 5.3 各页面

| 页面 | 改动要点 |
|---|---|
| `index/` | 孩子卡片加 `.candy-card`；头像按余额正/负/零选色；余额数字用倾斜徽章；空状态用 `.candy-empty` + 添加孩子 CTA；添加按钮用 `.candy-btn-primary` |
| `detail/` | 资料卡 `.candy-card`；头像按余额变色；规则按钮全用 `.candy-rule-chip-*`；今日汇总卡；记录项左侧加 4rpx 色条（绿/橙）标识奖惩；计时入口卡换 `--primary` 渐变 + 贴纸阴影；进行中卡用 `--penalty` 渐变；空记录用 `.candy-empty` 紧凑版 |
| `statistics/` | 时间范围按钮 `.candy-btn-*`（选中=primary 实色）；汇总卡片 `.candy-card`；折线图轴线/文字色换粉系；记录项同 detail 页色条样式 |
| `timer/` | **UX#3 核心**：全部 `#009688` 硬编码替换为 `var(--primary)`、`#e0f2f1` → `var(--card-bg)`、`#F44336` → `var(--danger)`；时间选择器数字色 `var(--primary)`；倒计时数字；进度条 `var(--primary)`；规则行选中态 `--reward` 淡底；开始按钮 `.candy-btn-primary` |
| `rule-manage/` | 规则列表项 `.candy-card`；编辑/删除小按钮用 `.candy-btn-secondary` / danger；图标选择器选中态用 `--accent` 描边 + `#FFF8E8` 底；正负号选择器选中态用 `--reward` / `--penalty`；表单输入框 `--r-md` + `--divider` 描边；空状态 `.candy-empty` |
| `settings/` | 统计三卡片 `.candy-card`，数字用 `--primary`；设置项图标加 60rpx 彩色圆背景（每个 emoji 配不同色：👪 粉、👦 绿、📋 黄、🗑️ 橙、ℹ️ 蓝）；分区标题加左侧 6rpx 粉色短竖线；版本号徽章 |
| `family/` | **UX#2 核心**：`.section` → 全局 `.card`（或 `.candy-card`）；所有硬编码 `#009688/#F44336/#333/#999/#F0F0F0` 替换为令牌；圆角统一 `--r-lg`；间距用 `--r-lg` 倍数；按钮全部 `.candy-btn-*`；邀请码用 `.candy-badge-accent` 放大版；modal 圆角 `--r-xl` + `--shadow-soft`；输入框/picker 统一 `--r-md`；空状态 `.candy-empty` |

### 5.4 不动的文件
- `utils/util.js` `utils/timer.js` — 纯逻辑
- `cloudfunctions/**` — 云函数
- `app.js` — 全局逻辑

## 6. UX 修复追踪

| # | 问题 | 修复位置 | 验证 |
|---|---|---|---|
| 1 | TabBar 无图标 | 新建 `custom-tab-bar/` + `app.json` 改 `custom: true` | 3 个 tab 都显示 emoji 图标，选中态有粉色 pill |
| 2 | Family 页风格不统一 | `family/` 重写用全局令牌和 `.card` 类 | 与首页/settings 放一起看，圆角/间距/色号一致 |
| 3 | Timer 页硬编码颜色 | `timer/` 全部 `#009688` 等替换为 `var(--*)` | `grep -n '#[0-9A-Fa-f]\{6\}' timer.wxss` 应只剩注释 |
| 4 | 空状态简陋 | 所有页面的 `.empty-state` 升级为 `.candy-empty` | 无孩子/无规则/无记录三种场景都有彩色背景圆 + CTA |

## 7. 验证清单

真机/开发者工具验收要点：
- [ ] 导航栏背景为粉色 `#FF6B9D`，文字白色清晰
- [ ] 首页孩子卡片有黄色描边和实色硬阴影，徽章倾斜
- [ ] 头像颜色随余额正负变化（绿/橙/粉）
- [ ] 详情页规则按钮：绿色=奖励，橙色=扣减，点击有按压位移
- [ ] 详情页记录列表每条左侧有绿/橙色条
- [ ] 计时页所有青色元素都改为粉色，无残留 `#009688`
- [ ] 设置页每个设置项 emoji 有彩色圆形背景
- [ ] 家庭页与首页风格视觉一致（圆角、间距、配色）
- [ ] TabBar 选中项有粉色 pill 背景、emoji 放大
- [ ] 所有空状态有彩色背景圆 + 说明 + CTA
- [ ] 破坏性操作（删除孩子、解散家庭）按钮为红色 danger
- [ ] 修改 `--primary` 一处，全 App 主色同步变化（令牌验证）

## 8. 实施顺序建议

1. **先做基础**：`app.wxss` 令牌 + `.candy-*` 工具类 + `app.json` 配置
2. **再做 TabBar**：新建 `custom-tab-bar/`，验证 tab 切换正常
3. **逐页改造**（从简到难）：`settings` → `index` → `rule-manage` → `statistics` → `detail` → `timer` → `family`
4. **每改完一页真机自测**，确认无样式崩塌再改下一页
5. **最后总扫一遍**：grep 检查残留硬编码色号，跑一遍验证清单

## 9. 风险与缓解

| 风险 | 缓解 |
|---|---|
| 自定义 TabBar 在某些基础库版本有兼容问题 | 设置 `"tabBar.custom"` 后保留 `list` 声明作为兜底；最低基础库要求 2.x（项目当前已要求 2.2.3+ 云能力） |
| CSS 变量在老版本微信不支持 | CSS 变量自基础库 2.7.0 起支持，当前用户群应都满足；如需兼容更老可加 `fallback` 值 |
| 旧 `.card` 类被全局修改后影响未排查到的页面 | 实施前先 `grep -rn 'class="card' miniprogram/` 列出所有用到的位置，逐一验证 |
| 黄色描边 + 硬阴影在小屏过重 | 令牌统一管控，如真机看过重可调 `--bw-card` 为 `2rpx` 或阴影偏移为 `3rpx` |

---

**下一步**：本设计经用户确认后，由 writing-plans skill 生成分步实施计划。
