# Cartoon Candy Reskin Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Restyle the entire WeChat mini-program (`miniprogram/miniprogram/`) from default Material teal to a cartoon "candy" theme (strawberry-milk palette + sticker borders + hard-offset shadows), plus four UX fixes (custom tabBar icons, family-page consistency, timer hardcoded colors, empty-state upgrade).

**Architecture:** Define all visual tokens as CSS variables in `app.wxss` `page` selector. Add `.candy-*` utility classes alongside existing `.card`/`.btn-*` (which get rewritten to use tokens). Each page then swaps hardcoded color values and class names to the new system. Replace native tabBar with a `custom-tab-bar/` component for full cartoon styling control.

**Tech Stack:** WeChat Mini Program (WXML/WXSS/JS), CSS custom properties (`var(--xxx)`), custom Component for tabBar.

**Test note:** Mini-program WXSS has no unit-test framework. Each task uses **manual visual verification checkpoints** in WeChat DevTools instead of failing-then-passing tests. Grep-based checks are used where the property is grep-able (hardcoded color hex codes). All verification instructions assume the DevTools simulator auto-recompiles on file save.

**Reference spec:** `docs/superpowers/specs/2026-07-04-cartoon-candy-reskin-design.md`

**All paths below are relative to project root `D:\KidsHabitHelper\`.** The mini-program source lives under `miniprogram/miniprogram/`.

---

## File Structure

**Created:**
- `miniprogram/miniprogram/custom-tab-bar/index.js` — Component logic: tab list, selected index, switchTab
- `miniprogram/miniprogram/custom-tab-bar/index.wxml` — TabBar layout (3 tabs with emoji icons)
- `miniprogram/miniprogram/custom-tab-bar/index.wxss` — Cartoon TabBar styles
- `miniprogram/miniprogram/custom-tab-bar/index.json` — Component declaration

**Modified (style tokens + utilities):**
- `miniprogram/miniprogram/app.wxss` — All design tokens + `.candy-*` utility classes + updated `.card`/`.btn-*`
- `miniprogram/miniprogram/app.json` — Nav bar / background / tabBar config

**Modified (per-page restyle):**
- `miniprogram/miniprogram/pages/index/{index.wxss, index.wxml}` — Home page
- `miniprogram/miniprogram/pages/detail/{detail.wxss, detail.wxml}` — Child detail
- `miniprogram/miniprogram/pages/statistics/{statistics.wxss, statistics.wxml, statistics.js}` — Stats + chart colors
- `miniprogram/miniprogram/pages/timer/{timer.wxss, timer.wxml}` — Timer (UX fix #3)
- `miniprogram/miniprogram/pages/rule-manage/{rule-manage.wxss, rule-manage.wxml}` — Rules
- `miniprogram/miniprogram/pages/settings/{settings.wxss, settings.wxml}` — Settings
- `miniprogram/miniprogram/pages/family/{family.wxss, family.wxml}` — Family (UX fix #2)

**Modified (JS hardcoded-color sweep, Task 12):**
- `miniprogram/miniprogram/pages/index/index.js` — `wx.showModal` confirmColor
- `miniprogram/miniprogram/pages/detail/detail.js` — same
- `miniprogram/miniprogram/pages/rule-manage/rule-manage.js` — same
- `miniprogram/miniprogram/pages/family/family.js` — same (3 occurrences)

**Untouched:** `app.js`, `utils/*`, `cloudfunctions/**`.

---

## Task 1: Write Design Tokens to app.wxss

**Files:**
- Modify: `miniprogram/miniprogram/app.wxss` (lines 4-29, the `page` selector block)

**Goal:** Replace the existing token definitions with the full candy-palette token system from spec §3.

- [ ] **Step 1: Replace the `page` selector block**

Open `miniprogram/miniprogram/app.wxss`. Replace the entire `page { ... }` block (currently lines 4-29) with:

```css
page {
  /* === Brand & semantic colors === */
  --primary: #FF6B9D;
  --primary-dark: #D6477D;

  --reward: #7ED957;
  --reward-dark: #57A83B;

  --penalty: #FFA63D;
  --penalty-dark: #D67E1E;

  --accent: #FFD23F;
  --accent-dark: #C9A916;

  --danger: #FF5C5C;
  --danger-dark: #D83838;

  /* === Neutrals === */
  --bg: #FFF0F4;
  --card-bg: #FFFFFF;
  --text-primary: #333333;
  --text-secondary: #888888;
  --text-hint: #BDBDBD;
  --divider: #FFE5EE;
  --card-border: #FFD23F;

  /* === Radii === */
  --r-sm: 12rpx;
  --r-md: 18rpx;
  --r-lg: 24rpx;
  --r-xl: 32rpx;
  --r-pill: 999rpx;

  /* === Shadows (hard-offset sticker style) === */
  --shadow-sticker: 0 4rpx 0 var(--accent-dark);
  --shadow-btn-primary: 0 4rpx 0 var(--primary-dark);
  --shadow-btn-reward: 0 3rpx 0 var(--reward-dark);
  --shadow-btn-penalty: 0 3rpx 0 var(--penalty-dark);
  --shadow-btn-danger: 0 4rpx 0 var(--danger-dark);
  --shadow-soft: 0 6rpx 16rpx rgba(255, 107, 157, 0.12);

  /* === Borders === */
  --bw-card: 3rpx;
  --bw-btn: 3rpx;

  background-color: var(--bg);
  color: var(--text-primary);
  font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif;
  font-size: 28rpx;
  line-height: 1.6;
  box-sizing: border-box;
}
```

- [ ] **Step 2: Verify DevTools compiles without error**

Open WeChat DevTools → project should auto-recompile. Check the simulator console — no CSS warnings. The page background should now be very pale pink.

- [ ] **Step 3: Commit**

```bash
cd D:/KidsHabitHelper
git add miniprogram/miniprogram/app.wxss
git commit -m "feat(ui): add candy design tokens to app.wxss"
```

---

## Task 2: Update Base Utilities + Add candy-* Classes in app.wxss

**Files:**
- Modify: `miniprogram/miniprogram/app.wxss` (everything below the `page` block)

**Goal:** Rewrite `.card`, `.btn-primary/secondary/danger`, `.empty-state` to use new tokens. Add all `.candy-*` utility classes.

- [ ] **Step 1: Replace the `.container` and `.card` blocks**

Find the `.container { ... }` and `.card { ... }` blocks (currently around lines 32-45). Replace with:

```css
/* 通用容器 */
.container {
  padding: 20rpx 30rpx;
  min-height: 100vh;
  box-sizing: border-box;
}

/* 卡片样式（糖果贴纸风） */
.card {
  background-color: var(--card-bg);
  border: var(--bw-card) solid var(--card-border);
  border-radius: var(--r-lg);
  padding: 24rpx 30rpx;
  margin-bottom: 20rpx;
  box-shadow: var(--shadow-sticker);
}

/* 新版糖果卡片别名（语义清晰，旧 .card 保留兼容） */
.candy-card {
  background-color: var(--card-bg);
  border: var(--bw-card) solid var(--card-border);
  border-radius: var(--r-lg);
  padding: 24rpx 30rpx;
  margin-bottom: 20rpx;
  box-shadow: var(--shadow-sticker);
}
```

- [ ] **Step 2: Replace the button blocks**

Find `.btn-primary`, `.btn-primary:active`, `.btn-secondary`, `.btn-danger` (currently around lines 47-83). Replace with:

```css
/* 主按钮（粉色贴纸） */
.btn-primary,
.candy-btn-primary {
  background-color: var(--primary);
  color: #FFFFFF;
  border: none;
  border-radius: var(--r-md);
  padding: 20rpx 40rpx;
  font-size: 30rpx;
  font-weight: 800;
  text-align: center;
  box-shadow: var(--shadow-btn-primary);
  transition: transform 0.08s, box-shadow 0.08s;
}

.btn-primary:active,
.candy-btn-primary:active {
  background-color: var(--primary-dark);
  transform: translateY(2rpx);
  box-shadow: 0 2rpx 0 var(--primary-dark);
}

/* 次按钮（描边） */
.btn-secondary,
.candy-btn-secondary {
  background-color: var(--card-bg);
  color: var(--primary);
  border: var(--bw-btn) solid var(--primary);
  border-radius: var(--r-md);
  padding: 18rpx 38rpx;
  font-size: 30rpx;
  font-weight: 700;
  text-align: center;
}

/* 危险按钮（破坏性操作） */
.btn-danger,
.candy-btn-danger {
  background-color: var(--danger);
  color: #FFFFFF;
  border: none;
  border-radius: var(--r-md);
  padding: 20rpx 40rpx;
  font-size: 30rpx;
  font-weight: 800;
  text-align: center;
  box-shadow: var(--shadow-btn-danger);
}

.btn-danger:active,
.candy-btn-danger:active {
  background-color: var(--danger-dark);
  transform: translateY(2rpx);
  box-shadow: 0 2rpx 0 var(--danger-dark);
}

/* 取消按钮（描边 danger） */
.candy-btn-cancel {
  background-color: var(--card-bg);
  color: var(--danger);
  border: var(--bw-btn) solid var(--danger);
  border-radius: var(--r-md);
  padding: 18rpx 38rpx;
  font-size: 30rpx;
  font-weight: 700;
  text-align: center;
}
```

- [ ] **Step 3: Replace text helper colors**

Find `.text-primary`, `.text-danger`, `.text-success`, `.text-warning` (currently around lines 85-99). Replace with:

```css
.text-primary { color: var(--primary); }
.text-danger { color: var(--danger); }
.text-success { color: var(--reward-dark); }
.text-warning { color: var(--penalty-dark); }
.text-secondary { color: var(--text-secondary); }
.text-center { text-align: center; }
.text-bold { font-weight: bold; }
```

- [ ] **Step 4: Replace `.empty-state` and add `.candy-*` component classes**

Find the existing `.empty-state` block (currently around lines 153-171). Replace it and append all the new candy component classes at the end of the file:

```css
/* 空状态（糖果风） */
.empty-state,
.candy-empty {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  padding: 60rpx 40rpx;
  background-color: #FFF8FA;
  border: 3rpx dashed #FFC2DC;
  border-radius: var(--r-lg);
  margin: 20rpx 0;
}

.empty-state .empty-icon,
.candy-empty-circle {
  width: 80rpx;
  height: 80rpx;
  border-radius: 50%;
  background-color: #FFE0EA;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 40rpx;
  margin-bottom: 16rpx;
}

.empty-state .empty-text,
.candy-empty-text {
  font-size: 26rpx;
  color: var(--text-secondary);
  text-align: center;
  margin-top: 4rpx;
}

.candy-empty-title {
  font-size: 30rpx;
  font-weight: 800;
  color: var(--text-primary);
  margin-top: 8rpx;
}

/* === 积分徽章（倾斜贴纸） === */
.candy-badge {
  display: inline-block;
  padding: 7rpx 16rpx;
  border-radius: 14rpx;
  font-weight: 800;
  font-size: 26rpx;
  transform: rotate(-4deg);
  color: #FFFFFF;
}

.candy-badge-reward {
  background-color: var(--reward);
  box-shadow: var(--shadow-btn-reward);
}

.candy-badge-penalty {
  background-color: var(--penalty);
  box-shadow: var(--shadow-btn-penalty);
}

.candy-badge-accent {
  background-color: var(--accent);
  color: #5A4500;
  box-shadow: var(--shadow-sticker);
}

/* === 规则按钮（详情页快速打卡） === */
.candy-rule-chip {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  padding: 20rpx 28rpx;
  border-radius: var(--r-md);
  border-width: var(--bw-btn);
  border-style: solid;
  min-width: 140rpx;
  transition: transform 0.08s, box-shadow 0.08s;
}

.candy-rule-chip:active {
  transform: translateY(2rpx);
}

.candy-rule-chip-reward {
  background-color: #EBF8E2;
  border-color: var(--reward);
  box-shadow: var(--shadow-btn-reward);
}

.candy-rule-chip-penalty {
  background-color: #FFEFDD;
  border-color: var(--penalty);
  box-shadow: var(--shadow-btn-penalty);
}

.candy-rule-chip-icon {
  font-size: 36rpx;
}

.candy-rule-chip-name {
  font-size: 26rpx;
  font-weight: 800;
  color: var(--text-primary);
  margin-top: 4rpx;
}

.candy-rule-chip-minutes {
  font-size: 24rpx;
  font-weight: 800;
  margin-top: 4rpx;
}

.candy-rule-chip-reward .candy-rule-chip-minutes { color: var(--reward-dark); }
.candy-rule-chip-penalty .candy-rule-chip-minutes { color: var(--penalty-dark); }

/* === 头像（贴纸圆） === */
.candy-avatar {
  width: 80rpx;
  height: 80rpx;
  border-radius: 50%;
  display: flex;
  align-items: center;
  justify-content: center;
  border: 3rpx solid #FFFFFF;
  font-size: 36rpx;
  font-weight: bold;
  color: #FFFFFF;
}

.candy-avatar-primary {
  background-color: var(--primary);
  box-shadow: 0 4rpx 0 var(--primary-dark);
}

.candy-avatar-reward {
  background-color: var(--reward);
  box-shadow: 0 4rpx 0 var(--reward-dark);
}

.candy-avatar-penalty {
  background-color: var(--penalty);
  box-shadow: 0 4rpx 0 var(--penalty-dark);
}
```

- [ ] **Step 5: Verify in DevTools**

Save → simulator recompiles. Open any page — cards should now show thin yellow borders with a hard yellow shadow. No console errors.

- [ ] **Step 6: Commit**

```bash
cd D:/KidsHabitHelper
git add miniprogram/miniprogram/app.wxss
git commit -m "feat(ui): rewrite base utilities and add candy-* classes"
```

---

## Task 3: Update app.json Theme + Enable Custom TabBar

**Files:**
- Modify: `miniprogram/miniprogram/app.json`

**Goal:** Switch nav bar to pink, bg to pale pink, and enable custom tabBar.

- [ ] **Step 1: Update `window` and `tabBar` config**

Open `miniprogram/miniprogram/app.json`. Replace the `window` block (currently lines 11-17) with:

```json
  "window": {
    "backgroundColor": "#FFF0F4",
    "backgroundTextStyle": "light",
    "navigationBarBackgroundColor": "#FF6B9D",
    "navigationBarTitleText": "习惯养成助手",
    "navigationBarTextStyle": "white"
  },
```

Replace the `tabBar` block (currently lines 18-37) — add `"custom": true` and update `selectedColor`:

```json
  "tabBar": {
    "custom": true,
    "color": "#888888",
    "selectedColor": "#FF6B9D",
    "backgroundColor": "#ffffff",
    "borderStyle": "black",
    "list": [
      {
        "pagePath": "pages/index/index",
        "text": "首页"
      },
      {
        "pagePath": "pages/statistics/statistics",
        "text": "统计"
      },
      {
        "pagePath": "pages/settings/settings",
        "text": "设置"
      }
    ]
  },
```

**Note:** `"custom": true` tells WeChat to render the tabBar from `custom-tab-bar/` component (created in Task 4). The `list` array is still required for tab declaration. Until Task 4 is done, the tab bar area will appear blank — that's expected.

- [ ] **Step 2: Verify in DevTools**

Save → recompile. Nav bar should turn pink. Tab bar area may be blank until Task 4 (the component doesn't exist yet). No JSON syntax errors in console.

- [ ] **Step 3: Commit**

```bash
cd D:/KidsHabitHelper
git add miniprogram/miniprogram/app.json
git commit -m "feat(ui): pink nav bar and enable custom tabBar"
```

---

## Task 4: Create Custom TabBar Component (UX Fix #1)

**Files:**
- Create: `miniprogram/miniprogram/custom-tab-bar/index.json`
- Create: `miniprogram/miniprogram/custom-tab-bar/index.js`
- Create: `miniprogram/miniprogram/custom-tab-bar/index.wxml`
- Create: `miniprogram/miniprogram/custom-tab-bar/index.wxss`

**Goal:** Build the custom tabBar with emoji icons + pink pill selected state.

- [ ] **Step 1: Create `index.json`**

```json
{
  "component": true
}
```

- [ ] **Step 2: Create `index.js`**

```js
Component({
  data: {
    selected: 0,
    list: [
      { pagePath: '/pages/index/index', text: '首页', icon: '🏠' },
      { pagePath: '/pages/statistics/statistics', text: '统计', icon: '📊' },
      { pagePath: '/pages/settings/settings', text: '设置', icon: '⚙️' }
    ]
  },
  methods: {
    switchTab: function (e) {
      var data = e.currentTarget.dataset
      var url = data.path
      wx.switchTab({ url: url })
      this.setData({ selected: data.index })
    }
  }
})
```

- [ ] **Step 3: Create `index.wxml`**

```xml
<view class="tab-bar">
  <view
    wx:for="{{list}}"
    wx:key="pagePath"
    class="tab-item {{selected === index ? 'tab-active' : ''}}"
    data-path="{{item.pagePath}}"
    data-index="{{index}}"
    bindtap="switchTab"
  >
    <view class="tab-icon">{{item.icon}}</view>
    <view class="tab-text">{{item.text}}</view>
  </view>
</view>
```

- [ ] **Step 4: Create `index.wxss`**

```css
.tab-bar {
  position: fixed;
  bottom: 0;
  left: 0;
  right: 0;
  height: 110rpx;
  background-color: #FFFFFF;
  border-top: 3rpx solid #FFE45E;
  display: flex;
  padding-bottom: env(safe-area-inset-bottom);
  z-index: 999;
}

.tab-item {
  flex: 1;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  padding: 10rpx 18rpx;
  margin: 8rpx;
  border-radius: 999rpx;
  transition: background-color 0.15s;
}

.tab-icon {
  font-size: 44rpx;
  line-height: 1;
  opacity: 0.55;
}

.tab-text {
  font-size: 22rpx;
  color: #888888;
  margin-top: 4rpx;
}

.tab-active {
  background-color: #FFE0EA;
  box-shadow: 0 3rpx 0 #FFC2DC;
}

.tab-active .tab-icon {
  font-size: 48rpx;
  opacity: 1;
}

.tab-active .tab-text {
  color: #FF6B9D;
  font-weight: 800;
}
```

- [ ] **Step 5: Handle each page's `onShow` to set the selected index**

Each tabbed page must update the tabBar selected index when shown. Open `miniprogram/miniprogram/pages/index/index.js`. In the `onShow` function (around line 17), add at the top:

```js
  onShow: function () {
    if (typeof this.getTabBar === 'function' && this.getTabBar()) {
      this.getTabBar().setData({ selected: 0 })
    }
    this.loadChildren()
  },
```

Open `miniprogram/miniprogram/pages/statistics/statistics.js`. This page has no `onShow` yet — add one right after the `onLoad` block (which ends around line 34 with `},`). Insert this new function:

```js
  onShow: function () {
    if (typeof this.getTabBar === 'function' && this.getTabBar()) {
      this.getTabBar().setData({ selected: 1 })
    }
  },
```

Open `miniprogram/miniprogram/pages/settings/settings.js`. It has `onShow` at line 20. Replace the existing:

```js
  onShow: function () {
    this.loadStats()
  },
```

with:

```js
  onShow: function () {
    if (typeof this.getTabBar === 'function' && this.getTabBar()) {
      this.getTabBar().setData({ selected: 2 })
    }
    this.loadStats()
  },
```

- [ ] **Step 6: Verify in DevTools**

Save all → recompile. Tab bar should appear at the bottom with 3 emoji icons. Tap each — should navigate between pages, and the selected one should show a pink pill background with a slightly larger icon. No console errors.

- [ ] **Step 7: Commit**

```bash
cd D:/KidsHabitHelper
git add miniprogram/miniprogram/custom-tab-bar/ miniprogram/miniprogram/pages/index/index.js miniprogram/miniprogram/pages/statistics/statistics.js miniprogram/miniprogram/pages/settings/settings.js
git commit -m "feat(ui): custom cartoon tabBar with emoji icons (UX fix #1)"
```

---

## Task 5: Restyle Settings Page

**Files:**
- Modify: `miniprogram/miniprogram/pages/settings/settings.wxss` (full rewrite)
- Modify: `miniprogram/miniprogram/pages/settings/settings.wxml` (class additions for icon backgrounds + section title bar)

**Goal:** Apply candy styling to stat cards, setting-item icons (colored circles), and section headers (pink left bar).

- [ ] **Step 1: Rewrite `settings.wxss`**

Replace the entire file content with:

```css
/* 数据统计 */
.stats-row {
  gap: 16rpx;
}

.stat-card {
  display: flex;
  flex-direction: column;
  align-items: center;
  padding: 28rpx 10rpx;
}

.stat-num {
  font-size: 40rpx;
  font-weight: 800;
}

.stat-label {
  font-size: 24rpx;
  color: var(--text-secondary);
  margin-top: 8rpx;
}

/* 分区标题（左侧粉色短竖线） */
.section-title {
  display: flex;
  align-items: center;
  padding: 0 10rpx;
}

.section-title::before {
  content: '';
  display: inline-block;
  width: 8rpx;
  height: 28rpx;
  background-color: var(--primary);
  border-radius: 4rpx;
  margin-right: 12rpx;
}

.section-text {
  font-size: 30rpx;
  font-weight: 800;
  color: var(--text-primary);
}

/* 设置项 */
.setting-item {
  padding: 26rpx 0;
  font-size: 30rpx;
  color: var(--text-primary);
}

.setting-item + .setting-item {
  border-top: 2rpx solid var(--divider);
}

/* 设置项图标（彩色圆背景） */
.setting-icon {
  width: 64rpx;
  height: 64rpx;
  border-radius: 50%;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 32rpx;
  margin-right: 18rpx;
  background-color: #FFE0EA;
}

.setting-icon.icon-green { background-color: #E8F8E2; }
.setting-icon.icon-yellow { background-color: #FFF8E8; }
.setting-icon.icon-orange { background-color: #FFEFDD; }
.setting-icon.icon-blue { background-color: #E3F2FD; }
```

- [ ] **Step 2: Update `settings.wxml` to add icon color classes**

Open `miniprogram/miniprogram/pages/settings/settings.wxml`. Change each `<text class="setting-icon">` to specify a color variant. The four occurrences (around lines 9, 43, 49, 63, 69) should be:

- Line 9 (👪 family): `<text class="setting-icon">👪</text>` → `<text class="setting-icon">👪</text>` (default pink — keep as-is)
- Line 43 (👦 add child): `<text class="setting-icon">👦</text>` → `<text class="setting-icon icon-green">👦</text>`
- Line 50 (📋 manage rules): `<text class="setting-icon">📋</text>` → `<text class="setting-icon icon-yellow">📋</text>`
- Line 63 (🗑️ clear cache): `<text class="setting-icon">🗑️</text>` → `<text class="setting-icon icon-orange">🗑️</text>`
- Line 70 (ℹ️ about): `<text class="setting-icon">ℹ️</text>` → `<text class="setting-icon icon-blue">ℹ️</text>`

- [ ] **Step 3: Verify in DevTools**

Save → recompile → navigate to Settings tab. Confirm:
- Section titles ("家庭"/"数据概览"/"快捷操作"/"其他") have a pink vertical bar on the left
- Stat cards (孩子/规则/记录) have yellow borders + hard yellow shadow
- Each setting-item emoji sits in a colored circle (family=pink, add=green, rules=yellow, cache=orange, about=blue)
- Setting items separated by light pink divider line

- [ ] **Step 4: Commit**

```bash
cd D:/KidsHabitHelper
git add miniprogram/miniprogram/pages/settings/
git commit -m "feat(ui): candy-style settings page with colored icon circles"
```

---

## Task 6: Restyle Index (Home) Page

**Files:**
- Modify: `miniprogram/miniprogram/pages/index/index.wxss` (full rewrite)
- Modify: `miniprogram/miniprogram/pages/index/index.wxml` (class additions for avatar/badge variants + empty-state structure)

**Goal:** Child cards become sticker cards with balance-driven avatar/badge colors; empty state upgraded.

- [ ] **Step 1: Rewrite `index.wxss`**

Replace the entire file content with:

```css
/* pages/index/index.wxss */

.header {
  padding: 20rpx 0 30rpx;
}

.header-top {
  margin-bottom: 10rpx;
}

.title-text {
  font-size: 40rpx;
  font-weight: 800;
  color: var(--text-primary);
}

.header-date {
  font-size: 24rpx;
}

/* 孩子卡片 */
.child-card {
  transition: transform 0.12s;
}

.child-card:active {
  transform: scale(0.98);
}

.child-header {
  padding: 4rpx 0;
}

.child-info {
  flex: 1;
}

.child-avatar {
  width: 80rpx;
  height: 80rpx;
  border-radius: 50%;
  background-color: var(--primary);
  display: flex;
  align-items: center;
  justify-content: center;
  border: 3rpx solid #FFFFFF;
  box-shadow: 0 4rpx 0 var(--primary-dark);
  margin-right: 20rpx;
}

.child-avatar.avatar-positive {
  background-color: var(--reward);
  box-shadow: 0 4rpx 0 var(--reward-dark);
}

.child-avatar.avatar-negative {
  background-color: var(--penalty);
  box-shadow: 0 4rpx 0 var(--penalty-dark);
}

.avatar-text {
  font-size: 36rpx;
  color: #FFFFFF;
  font-weight: 800;
}

.child-name-wrap {
  display: flex;
  flex-direction: column;
}

.child-name {
  font-size: 32rpx;
  font-weight: 800;
  color: var(--text-primary);
}

.child-age {
  font-size: 24rpx;
  margin-top: 4rpx;
}

.child-balance {
  display: flex;
  flex-direction: column;
  align-items: flex-end;
}

.balance-label {
  font-size: 22rpx;
  color: var(--text-secondary);
  margin-bottom: 6rpx;
}

.balance-badge {
  display: inline-block;
  padding: 6rpx 14rpx;
  border-radius: 14rpx;
  font-size: 28rpx;
  font-weight: 800;
  color: #FFFFFF;
  transform: rotate(-4deg);
}

.balance-badge.badge-positive {
  background-color: var(--reward);
  box-shadow: 0 3rpx 0 var(--reward-dark);
}

.balance-badge.badge-negative {
  background-color: var(--penalty);
  box-shadow: 0 3rpx 0 var(--penalty-dark);
}

/* 添加按钮 */
.add-btn-wrap {
  position: fixed;
  bottom: 180rpx;
  left: 0;
  right: 0;
  padding: 0 60rpx;
  z-index: 10;
}

.add-btn {
  width: 100%;
}

/* 加载 */
.loading-wrap {
  padding-top: 100rpx;
}
```

- [ ] **Step 2: Update `index.wxml` to use avatar/badge variants**

Open `miniprogram/miniprogram/pages/index/index.wxml`. In the child card (around lines 24-37), replace the avatar and balance markup.

Find (around line 25):
```xml
<view class="child-avatar flex-center">
  <text class="avatar-text">{{item.avatar || item.name[0]}}</text>
</view>
```
Replace with:
```xml
<view class="child-avatar {{item.balance > 0 ? 'avatar-positive' : item.balance < 0 ? 'avatar-negative' : ''}}">
  <text class="avatar-text">{{item.avatar || item.name[0]}}</text>
</view>
```

Find (around lines 33-36):
```xml
<text class="balance-label">余额</text>
<text class="balance-value {{item.balance >= 0 ? 'text-success' : 'text-danger'}}">
  {{item.balance >= 0 ? '+' : ''}}{{item.balance}} 分钟
</text>
```
Replace with:
```xml
<text class="balance-label">余额</text>
<text class="balance-badge {{item.balance >= 0 ? 'badge-positive' : 'badge-negative'}}">
  {{item.balance >= 0 ? '+' : ''}}{{item.balance}}
</text>
```

Find the empty state (around lines 48-52):
```xml
<view class="empty-state" wx:if="{{isEmpty && !loading}}">
  <text class="empty-icon">👦👧</text>
  <text class="empty-text">还没有添加孩子</text>
  <text class="empty-text">点击下方按钮添加第一个孩子吧</text>
</view>
```
Replace with:
```xml
<view class="empty-state" wx:if="{{isEmpty && !loading}}">
  <view class="candy-empty-circle">👦👧</view>
  <text class="candy-empty-title">还没有添加孩子</text>
  <text class="candy-empty-text">添加后就能记录每天的奖励和扣减</text>
</view>
```

- [ ] **Step 3: Verify in DevTools**

Save → recompile → Home tab. Confirm:
- Child card has yellow border + hard yellow shadow
- Avatar is pink (zero balance) / green (positive) / orange (negative) — tap a child, add a record, come back to see color change
- Balance shown as a tilted badge (green for ≥0, orange for <0)
- "+ 添加孩子" button is pink with a dark-pink hard shadow, presses down on tap
- Empty state (delete all children to test) shows dashed pink border, pink circle with emoji, title + subtitle

- [ ] **Step 4: Commit**

```bash
cd D:/KidsHabitHelper
git add miniprogram/miniprogram/pages/index/
git commit -m "feat(ui): candy-style home page with balance-driven avatar/badge colors"
```

---

## Task 7: Restyle Rule-Manage Page

**Files:**
- Modify: `miniprogram/miniprogram/pages/rule-manage/rule-manage.wxss` (full rewrite)

**Goal:** Candy-style rule list items, icon picker, sign selector, form inputs.

- [ ] **Step 1: Rewrite `rule-manage.wxss`**

Replace the entire file content with:

```css
.form-title {
  font-size: 34rpx;
  font-weight: 800;
  color: var(--text-primary);
  margin-bottom: 30rpx;
}

.rule-item {
  padding: 22rpx 26rpx;
}

.rule-info {
  display: flex;
  flex-direction: column;
}

.rule-icon-text {
  font-size: 30rpx;
  color: var(--text-primary);
  font-weight: 700;
}

.rule-value {
  font-size: 28rpx;
  font-weight: 800;
  margin-top: 6rpx;
}

.rule-actions {
  gap: 16rpx;
}

.action-btn {
  padding: 10rpx 24rpx;
  border-radius: var(--r-md);
  font-size: 24rpx;
  font-weight: 700;
  border-width: var(--bw-btn);
  border-style: solid;
}

.edit-btn {
  background-color: #FFF8E8;
  color: var(--primary-dark);
  border-color: var(--accent);
}

.delete-btn {
  background-color: #FFEFDD;
  color: var(--danger);
  border-color: var(--danger);
}

/* 图标选择器 */
.icon-picker {
  display: flex;
  flex-wrap: wrap;
  gap: 16rpx;
}

.icon-option {
  width: 80rpx;
  height: 80rpx;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: var(--r-md);
  border: var(--bw-btn) solid var(--divider);
  font-size: 36rpx;
  background-color: var(--card-bg);
}

.icon-option:active {
  opacity: 0.7;
}

.icon-selected {
  border-color: var(--accent);
  background-color: #FFF8E8;
  box-shadow: 0 3rpx 0 var(--accent-dark);
}

/* 正负号选择 */
.sign-group {
  gap: 16rpx;
  margin-bottom: 20rpx;
}

.sign-option {
  flex: 1;
  height: 76rpx;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: var(--r-md);
  border: var(--bw-btn) solid var(--divider);
  background-color: var(--card-bg);
}

.sign-option:active {
  opacity: 0.7;
}

.sign-option-text {
  font-size: 28rpx;
  font-weight: 800;
  color: var(--text-secondary);
}

.sign-active-positive {
  border-color: var(--reward);
  background-color: #EBF8E2;
  box-shadow: 0 3rpx 0 var(--reward-dark);
}

.sign-active-positive .sign-option-text {
  color: var(--reward-dark);
}

.sign-active-negative {
  border-color: var(--penalty);
  background-color: #FFEFDD;
  box-shadow: 0 3rpx 0 var(--penalty-dark);
}

.sign-active-negative .sign-option-text {
  color: var(--penalty-dark);
}

.form-actions {
  gap: 20rpx;
  margin-top: 20rpx;
}
```

- [ ] **Step 2: Verify in DevTools**

Save → recompile → navigate to Rule Manage (via Settings → 管理规则). Confirm:
- Rule list items have yellow border + sticker shadow
- Tap "添加规则": icon picker selected state shows yellow border + cream background + yellow hard shadow
- Tap "＋ 奖励": green border, light-green background, green hard shadow
- Tap "－ 扣减": orange border, light-orange background, orange hard shadow
- Edit button (pencil) on a rule shows cream/yellow; Delete button shows light-orange with red text

- [ ] **Step 3: Commit**

```bash
cd D:/KidsHabitHelper
git add miniprogram/miniprogram/pages/rule-manage/rule-manage.wxss
git commit -m "feat(ui): candy-style rule manage page"
```

---

## Task 8: Restyle Statistics Page + Chart Colors

**Files:**
- Modify: `miniprogram/miniprogram/pages/statistics/statistics.wxss` (full rewrite)
- Modify: `miniprogram/miniprogram/pages/statistics/statistics.js` (chart color constants only)

**Goal:** Candy-style range buttons, summary cards, record items; update chart line/point colors to match palette.

- [ ] **Step 1: Rewrite `statistics.wxss`**

Replace the entire file content with:

```css
/* 选择器 */
.picker-row {
  padding: 4rpx 0;
}

.picker-label {
  font-size: 28rpx;
  color: var(--text-secondary);
}

.picker-value {
  font-size: 30rpx;
  color: var(--primary);
  font-weight: 800;
}

.picker-arrow {
  margin-left: 10rpx;
  font-size: 24rpx;
  color: var(--text-hint);
}

/* 时间范围 */
.date-range {
  gap: 16rpx;
}

.range-btn {
  flex: 1;
  text-align: center;
  padding: 18rpx 0;
  border-radius: var(--r-md);
  background-color: var(--card-bg);
  font-size: 26rpx;
  color: var(--text-secondary);
  font-weight: 700;
  border: var(--bw-btn) solid var(--divider);
}

.range-btn:active {
  opacity: 0.8;
}

.range-active {
  background-color: var(--primary);
  color: #FFFFFF;
  font-weight: 800;
  border-color: var(--primary);
  box-shadow: var(--shadow-btn-primary);
}

/* 汇总卡片 */
.summary-cards {
  gap: 16rpx;
}

.summary-card {
  display: flex;
  flex-direction: column;
  align-items: center;
  padding: 26rpx 10rpx;
}

.summary-title {
  font-size: 22rpx;
  color: var(--text-secondary);
  margin-bottom: 8rpx;
}

.summary-num {
  font-size: 36rpx;
  font-weight: 800;
}

.summary-unit {
  font-size: 20rpx;
  color: var(--text-hint);
  margin-top: 4rpx;
}

/* 记录列表 */
.section-title {
  padding: 0 10rpx;
}

.section-text {
  font-size: 30rpx;
  font-weight: 800;
  color: var(--text-primary);
}

.record-item {
  padding: 22rpx 26rpx;
  border-left: 6rpx solid var(--divider);
}

.record-item.record-positive {
  border-left-color: var(--reward);
}

.record-item.record-negative {
  border-left-color: var(--penalty);
}

.record-left {
  display: flex;
  flex-direction: column;
}

.record-date {
  font-size: 24rpx;
  color: var(--text-secondary);
}

.record-rule-name {
  font-size: 28rpx;
  color: var(--text-primary);
  margin-top: 4rpx;
  font-weight: 700;
}

.record-creator {
  font-size: 22rpx;
  color: var(--text-secondary);
  margin-top: 4rpx;
}

.record-val {
  font-size: 30rpx;
  font-weight: 800;
}

/* 折线图 */
.chart-section {
  padding: 26rpx;
}

.chart-header {
  margin-bottom: 12rpx;
}

.chart-title {
  font-size: 30rpx;
  font-weight: 800;
  color: var(--text-primary);
}

.trend-chart {
  width: 100%;
  height: 360rpx;
}
```

- [ ] **Step 2: Update chart colors in `statistics.js`**

Open `miniprogram/miniprogram/pages/statistics/statistics.js`. Find these `ctx.strokeStyle` / `ctx.fillStyle` calls (around lines 247-312):

```js
ctx.strokeStyle = '#F0F0F0'
```
Change to:
```js
ctx.strokeStyle = '#FFE5EE'
```

```js
ctx.strokeStyle = '#E0E0E0'
```
Change to:
```js
ctx.strokeStyle = '#FFC2DC'
```

```js
ctx.strokeStyle = '#26A69A'
```
Change to:
```js
ctx.strokeStyle = '#FF6B9D'
```

```js
ctx.fillStyle = p.val >= 0 ? '#4CAF50' : '#F44336'
```
Change to:
```js
ctx.fillStyle = p.val >= 0 ? '#7ED957' : '#FFA63D'
```

- [ ] **Step 3: Update `statistics.wxml` to add record-item left-border color class**

Open `miniprogram/miniprogram/pages/statistics/statistics.wxml`. Find the record-item loop (around line 70):

```xml
<view class="record-item card" wx:for="{{records}}" wx:key="_id">
```

Change to:
```xml
<view class="record-item card {{item.minutesChange >= 0 ? 'record-positive' : 'record-negative'}}" wx:for="{{records}}" wx:key="_id">
```

- [ ] **Step 4: Verify in DevTools**

Save → recompile → Statistics tab. Confirm:
- Time range buttons: selected = solid pink with pink shadow; unselected = white with light border
- Summary cards (总积分/日均/次数) have yellow borders + sticker shadow
- Line chart renders in pink (was teal); positive points green, negative points orange
- Each record item has a colored left border (green for +, orange for -)

- [ ] **Step 5: Commit**

```bash
cd D:/KidsHabitHelper
git add miniprogram/miniprogram/pages/statistics/
git commit -m "feat(ui): candy-style statistics page with pink chart line"
```

---

## Task 9: Restyle Detail Page

**Files:**
- Modify: `miniprogram/miniprogram/pages/detail/detail.wxss` (full rewrite)
- Modify: `miniprogram/miniprogram/pages/detail/detail.wxml` (rule chip class + record border class + empty hint upgrade)

**Goal:** Apply candy card styling, replace rule buttons with `.candy-rule-chip-*`, add record left-border colors, restyle timer entry card.

- [ ] **Step 1: Rewrite `detail.wxss`**

Replace the entire file content with:

```css
/* 孩子资料 */
.child-profile {
  padding: 30rpx;
}

.profile-top {
  margin-bottom: 10rpx;
}

.profile-avatar {
  width: 100rpx;
  height: 100rpx;
  border-radius: 50%;
  background-color: var(--primary);
  display: flex;
  align-items: center;
  justify-content: center;
  border: 3rpx solid #FFFFFF;
  box-shadow: 0 4rpx 0 var(--primary-dark);
  margin-right: 24rpx;
}

.profile-avatar.avatar-positive {
  background-color: var(--reward);
  box-shadow: 0 4rpx 0 var(--reward-dark);
}

.profile-avatar.avatar-negative {
  background-color: var(--penalty);
  box-shadow: 0 4rpx 0 var(--penalty-dark);
}

.profile-avatar .avatar-text {
  font-size: 44rpx;
  color: #FFFFFF;
  font-weight: 800;
}

.profile-info {
  display: flex;
  flex-direction: column;
}

.profile-name {
  font-size: 36rpx;
  font-weight: 800;
  color: var(--text-primary);
}

.profile-date {
  font-size: 24rpx;
  margin-top: 6rpx;
}

.balance-box {
  display: flex;
  flex-direction: column;
  align-items: flex-end;
}

.balance-label {
  font-size: 22rpx;
  color: var(--text-secondary);
  margin-bottom: 6rpx;
}

.balance-amount {
  font-size: 34rpx;
  font-weight: 800;
}

/* 今日汇总 */
.today-summary {
  padding-top: 20rpx;
  border-top: 2rpx solid var(--divider);
}

.summary-label {
  font-size: 28rpx;
  color: var(--text-secondary);
}

.summary-value {
  font-size: 32rpx;
  font-weight: 800;
}

/* 表单 */
.form-group {
  margin-bottom: 20rpx;
}

.form-label {
  display: block;
  font-size: 28rpx;
  color: var(--text-secondary);
  margin-bottom: 10rpx;
}

.form-input {
  border: 2rpx solid var(--divider);
  border-radius: var(--r-md);
  padding: 18rpx 22rpx;
  font-size: 30rpx;
  background-color: #FFFBFC;
}

.picker-input {
  color: var(--text-primary);
}

/* 分区标题 */
.section-title {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 0 10rpx;
}

.section-text {
  display: flex;
  align-items: center;
  font-size: 30rpx;
  font-weight: 800;
  color: var(--text-primary);
}

.section-text::before {
  content: '';
  display: inline-block;
  width: 8rpx;
  height: 28rpx;
  background-color: var(--primary);
  border-radius: 4rpx;
  margin-right: 12rpx;
}

.section-link {
  font-size: 24rpx;
  color: var(--primary);
  font-weight: 700;
}

/* 规则网格 */
.rules-grid {
  display: flex;
  flex-wrap: wrap;
  gap: 16rpx;
}

.rule-btn {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  padding: 20rpx 28rpx;
  border-radius: var(--r-md);
  min-width: 140rpx;
  border-width: var(--bw-btn);
  border-style: solid;
  transition: transform 0.08s;
}

.rule-positive {
  background-color: #EBF8E2;
  border-color: var(--reward);
  box-shadow: var(--shadow-btn-reward);
}

.rule-negative {
  background-color: #FFEFDD;
  border-color: var(--penalty);
  box-shadow: var(--shadow-btn-penalty);
}

.rule-btn:active {
  transform: translateY(2rpx);
  opacity: 0.9;
}

.rule-name {
  font-size: 26rpx;
  color: var(--text-primary);
  font-weight: 800;
  margin-bottom: 6rpx;
}

.rule-minutes {
  font-size: 24rpx;
  font-weight: 800;
}

.rule-positive .rule-minutes {
  color: var(--reward-dark);
}

.rule-negative .rule-minutes {
  color: var(--penalty-dark);
}

/* 记录列表 */
.empty-hint {
  text-align: center;
  padding: 30rpx 0;
  color: var(--text-secondary);
  font-size: 26rpx;
}

.record-item {
  padding: 22rpx 26rpx;
  border-left: 6rpx solid var(--divider);
}

.record-item.record-positive {
  border-left-color: var(--reward);
}

.record-item.record-negative {
  border-left-color: var(--penalty);
}

.record-info {
  display: flex;
  flex-direction: column;
}

.record-rule {
  font-size: 28rpx;
  color: var(--text-primary);
  font-weight: 700;
}

.record-creator {
  font-size: 22rpx;
  color: var(--text-secondary);
  margin-top: 4rpx;
}

.record-time {
  font-size: 22rpx;
  margin-top: 4rpx;
}

.record-minutes {
  font-size: 30rpx;
  font-weight: 800;
  margin-right: 16rpx;
}

.delete-btn {
  width: 48rpx;
  height: 48rpx;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: 50%;
  background-color: #FFEFDD;
}

.delete-icon {
  font-size: 32rpx;
  color: var(--danger);
  line-height: 1;
}

.delete-btn:active {
  background-color: var(--danger);
}

.delete-btn:active .delete-icon {
  color: #FFFFFF;
}

/* 计时器入口 */
.timer-entry {
  display: flex;
  align-items: center;
  justify-content: space-between;
  background: linear-gradient(135deg, #FF6B9D, #FF8AB0);
  border-radius: var(--r-lg);
  padding: 28rpx 30rpx;
  border: var(--bw-card) solid var(--accent);
  box-shadow: var(--shadow-sticker);
}

.timer-entry-left {
  display: flex;
  align-items: center;
}

.timer-entry-icon {
  font-size: 48rpx;
  margin-right: 20rpx;
}

.timer-entry-text {
  display: flex;
  flex-direction: column;
}

.timer-entry-title {
  font-size: 32rpx;
  font-weight: 800;
  color: #FFFFFF;
}

.timer-entry-desc {
  font-size: 24rpx;
  color: rgba(255, 255, 255, 0.9);
  margin-top: 4rpx;
}

.timer-entry-arrow {
  font-size: 40rpx;
  color: #FFFFFF;
  opacity: 0.8;
}

.timer-entry:active {
  opacity: 0.9;
}

/* 计时进行中卡片 */
.timer-running-card {
  display: flex;
  align-items: center;
  justify-content: space-between;
  background: linear-gradient(135deg, #FFA63D, #FFC370);
  border-radius: var(--r-lg);
  padding: 24rpx 30rpx;
  border: var(--bw-card) solid var(--accent);
  box-shadow: 0 4rpx 0 var(--penalty-dark);
}

.timer-running-info {
  display: flex;
  align-items: center;
}

.timer-running-icon {
  font-size: 44rpx;
  margin-right: 20rpx;
}

.timer-running-text {
  display: flex;
  flex-direction: column;
}

.timer-running-display {
  font-size: 40rpx;
  font-weight: 800;
  color: #FFFFFF;
  font-family: monospace;
}

.timer-running-desc {
  font-size: 24rpx;
  color: rgba(255, 255, 255, 0.95);
  margin-top: 4rpx;
}

.timer-running-cancel {
  font-size: 26rpx;
  color: #FFFFFF;
  font-weight: 700;
  padding: 8rpx 20rpx;
  border: 2rpx solid rgba(255, 255, 255, 0.7);
  border-radius: var(--r-sm);
}

.timer-running-cancel:active {
  background-color: rgba(255, 255, 255, 0.2);
}
```

- [ ] **Step 2: Update `detail.wxml`**

Open `miniprogram/miniprogram/pages/detail/detail.wxml`. Make these targeted edits:

**(a)** Profile avatar gets balance-driven color (around line 46). Find:
```xml
<view class="profile-avatar flex-center">
  <text class="avatar-text">{{child.avatar || child.name[0]}}</text>
</view>
```
Replace with:
```xml
<view class="profile-avatar {{child.balance > 0 ? 'avatar-positive' : child.balance < 0 ? 'avatar-negative' : ''}}">
  <text class="avatar-text">{{child.avatar || child.name[0]}}</text>
</view>
```

**(b)** Record items get left-border color class (two occurrences around lines 113-114). Find:
```xml
<view
  class="record-item card"
  wx:for="{{todayRecords}}"
  wx:key="_id"
>
```
Replace with:
```xml
<view
  class="record-item card {{item.minutesChange >= 0 ? 'record-positive' : 'record-negative'}}"
  wx:for="{{todayRecords}}"
  wx:key="_id"
>
```

**(c)** Empty hints upgraded. Find (around line 89-91):
```xml
<view wx:if="{{rules.length === 0}}" class="empty-hint">
  <text class="text-secondary">暂无规则，请先添加规则</text>
</view>
```
Replace with:
```xml
<view wx:if="{{rules.length === 0}}" class="empty-state">
  <view class="candy-empty-circle">📋</view>
  <text class="candy-empty-title">还没有规则</text>
  <text class="candy-empty-text">先添加规则才能快速打卡</text>
</view>
```

Find (around line 110-112):
```xml
<view wx:if="{{todayRecords.length === 0}}" class="empty-hint">
  <text class="text-secondary">今天还没有记录</text>
</view>
```
Replace with:
```xml
<view wx:if="{{todayRecords.length === 0}}" class="empty-state">
  <view class="candy-empty-circle">📝</view>
  <text class="candy-empty-title">今天还没有记录</text>
  <text class="candy-empty-text">点击上方规则开始打卡</text>
</view>
```

- [ ] **Step 3: Verify in DevTools**

Save → recompile → tap a child from Home. Confirm:
- Profile card yellow border + sticker shadow
- Profile avatar color reflects balance (green/orange/pink)
- Rule chips: green border + green shadow for rewards, orange for penalties; press = down 2rpx
- Timer entry card: pink gradient + yellow border + yellow shadow
- Records list: each item has colored left border (green/orange)
- Empty rules/records state shows dashed pink box with circle + title + subtitle

- [ ] **Step 4: Commit**

```bash
cd D:/KidsHabitHelper
git add miniprogram/miniprogram/pages/detail/
git commit -m "feat(ui): candy-style detail page with balance-driven avatar and left-border records"
```

---

## Task 10: Restyle Timer Page — UX Fix #3 (Hardcoded Colors)

**Files:**
- Modify: `miniprogram/miniprogram/pages/timer/timer.wxss` (full rewrite — eliminates all hardcoded `#009688`/`#F44336`/`#eee`)

**Goal:** Every hardcoded hex color replaced with CSS variables; layout gets candy styling.

- [ ] **Step 1: Rewrite `timer.wxss`**

Replace the entire file content with:

```css
.setup-area, .running-area {
  padding: 10rpx 0;
}

.time-picker {
  display: flex;
  justify-content: space-around;
  margin-top: 20rpx;
}

.time-cell {
  display: flex;
  align-items: baseline;
}

.time-num {
  font-size: 60rpx;
  font-weight: 800;
  color: var(--primary);
}

.time-unit {
  font-size: 24rpx;
  color: var(--text-secondary);
  margin-left: 8rpx;
}

.rules-list {
  margin-top: 16rpx;
}

.rule-row {
  display: flex;
  align-items: center;
  padding: 20rpx 16rpx;
  border-bottom: 2rpx solid var(--divider);
  border-radius: var(--r-sm);
}

.rule-row.rule-selected {
  background: #FFF4F8;
  border: var(--bw-btn) solid var(--primary);
}

.rule-icon {
  font-size: 36rpx;
  margin-right: 16rpx;
}

.rule-name {
  flex: 1;
  font-size: 28rpx;
  font-weight: 700;
}

.rule-minutes {
  font-size: 28rpx;
  font-weight: 800;
}

.countdown-card {
  text-align: center;
  padding: 60rpx 20rpx;
}

.countdown-display {
  font-size: 96rpx;
  font-weight: 800;
  color: var(--primary);
  font-family: monospace;
}

.progress-bar {
  height: 12rpx;
  background: var(--divider);
  border-radius: 6rpx;
  margin-top: 30rpx;
  overflow: hidden;
}

.progress-fill {
  height: 100%;
  background: var(--primary);
  transition: width 1s linear;
}

.info-card {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 24rpx;
}

.info-rule {
  font-size: 32rpx;
  font-weight: 700;
}

.info-minutes {
  font-size: 32rpx;
  font-weight: 800;
}

.btn-cancel {
  background: var(--card-bg);
  color: var(--danger);
  border: var(--bw-btn) solid var(--danger);
  border-radius: var(--r-md);
  margin-top: 40rpx;
  font-weight: 700;
}

.rule-edit-icon {
  font-size: 32rpx;
  color: var(--primary);
  padding: 0 8rpx;
  margin-left: 12rpx;
}

.add-rule-link {
  text-align: center;
  padding: 20rpx 0 4rpx;
  color: var(--primary);
  font-size: 28rpx;
  font-weight: 700;
}

.add-rule-link:active {
  opacity: 0.6;
}
```

- [ ] **Step 2: Verify no hardcoded theme colors remain**

Run:
```bash
cd D:/KidsHabitHelper
grep -n '#009688\|#4DB6AC\|#00796B\|#F44336\|#4CAF50\|#FF9800' miniprogram/miniprogram/pages/timer/timer.wxss
```
Expected: **no output** (all matches eliminated).

- [ ] **Step 3: Verify in DevTools**

Save → recompile → navigate to Timer (via a child detail page → 开始计时). Confirm:
- Time numbers are pink (was teal)
- Selected rule row has pink border + light pink background (was teal tint)
- Countdown display (start a timer to test) is pink
- Progress bar is pink
- Cancel button has red text + red border, white background
- "+ 新建规则" link is pink

- [ ] **Step 4: Commit**

```bash
cd D:/KidsHabitHelper
git add miniprogram/miniprogram/pages/timer/timer.wxss
git commit -m "feat(ui): replace timer page hardcoded colors with tokens (UX fix #3)"
```

---

## Task 11: Restyle Family Page — UX Fix #2 (Consistency)

**Files:**
- Modify: `miniprogram/miniprogram/pages/family/family.wxss` (full rewrite)
- Modify: `miniprogram/miniprogram/pages/family/family.wxml` (class renames: `.section` → `.card`, button class updates)

**Goal:** Bring family page into full visual consistency with rest of app: same tokens, same card pattern, same radii, same button styles.

- [ ] **Step 1: Rewrite `family.wxss`**

Replace the entire file content with:

```css
.container {
  padding: 24rpx;
  background: var(--bg);
  min-height: 100vh;
}

.loading {
  text-align: center;
  padding: 80rpx 0;
  color: var(--text-secondary);
}

/* 空状态（与全局 .candy-empty 一致） */
.empty-state {
  display: flex;
  flex-direction: column;
  align-items: center;
  padding: 80rpx 40rpx;
  background-color: #FFF8FA;
  border: 3rpx dashed #FFC2DC;
  border-radius: var(--r-lg);
  margin: 20rpx 0;
}

.empty-icon {
  width: 96rpx;
  height: 96rpx;
  border-radius: 50%;
  background-color: #FFE0EA;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 48rpx;
  margin-bottom: 24rpx;
}

.empty-title {
  font-size: 34rpx;
  font-weight: 800;
  color: var(--text-primary);
  margin-bottom: 12rpx;
}

.empty-desc {
  font-size: 26rpx;
  color: var(--text-secondary);
  margin-bottom: 40rpx;
}

.primary-btn {
  background: var(--primary);
  color: #FFFFFF;
  margin-bottom: 20rpx;
  border-radius: var(--r-md);
  font-weight: 800;
  box-shadow: var(--shadow-btn-primary);
}

.primary-btn:active {
  background: var(--primary-dark);
  transform: translateY(2rpx);
}

.secondary-btn {
  background: var(--card-bg);
  color: var(--primary);
  border: var(--bw-btn) solid var(--primary);
  border-radius: var(--r-md);
  font-weight: 700;
}

/* 统一用全局 .card 样式（黄色描边+贴纸阴影） */
.section {
  background: var(--card-bg);
  border: var(--bw-card) solid var(--card-border);
  border-radius: var(--r-lg);
  padding: 24rpx;
  margin-bottom: 24rpx;
  box-shadow: var(--shadow-sticker);
}

.section-title {
  font-size: 26rpx;
  color: var(--text-secondary);
  margin-bottom: 16rpx;
  font-weight: 700;
}

.row {
  display: flex;
  align-items: center;
  padding: 18rpx 0;
  border-bottom: 2rpx solid var(--divider);
}

.row:last-child {
  border-bottom: 0;
}

.row .label {
  width: 160rpx;
  color: var(--text-secondary);
  font-size: 28rpx;
}

.row .value {
  flex: 1;
  color: var(--text-primary);
  font-size: 28rpx;
  font-weight: 700;
}

.link {
  color: var(--primary);
  font-size: 26rpx;
  padding: 0 12rpx;
  font-weight: 700;
}

.link.danger {
  color: var(--danger);
}

/* 邀请码 */
.invite-row {
  display: flex;
  align-items: center;
  padding: 16rpx 0;
}

.invite-code {
  flex: 1;
  font-size: 44rpx;
  font-weight: 800;
  letter-spacing: 10rpx;
  color: var(--primary-dark);
  background: #FFF8E8;
  border: var(--bw-btn) solid var(--accent);
  border-radius: var(--r-md);
  padding: 12rpx 16rpx;
  text-align: center;
  box-shadow: var(--shadow-sticker);
}

.hint {
  font-size: 24rpx;
  color: var(--text-secondary);
  margin-top: 12rpx;
}

/* 成员列表 */
.member-row {
  display: flex;
  align-items: center;
  padding: 18rpx 0;
  border-bottom: 2rpx solid var(--divider);
}

.member-row:last-child {
  border-bottom: 0;
}

.member-name {
  flex: 1;
  color: var(--text-primary);
  font-size: 28rpx;
  font-weight: 700;
}

.member-role {
  color: var(--text-secondary);
  font-size: 24rpx;
  margin-right: 16rpx;
}

/* 操作区 */
.actions {
  padding: 24rpx;
}

.action-btn {
  margin-bottom: 16rpx;
  border-radius: var(--r-md);
  font-weight: 700;
}

.action-btn.danger {
  color: var(--danger);
  border: var(--bw-btn) solid var(--danger);
  background: var(--card-bg);
}

/* 弹窗 */
.modal-mask {
  position: fixed;
  left: 0;
  top: 0;
  right: 0;
  bottom: 0;
  background: rgba(0, 0, 0, 0.5);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 100;
}

.modal {
  background: var(--card-bg);
  border: var(--bw-card) solid var(--card-border);
  border-radius: var(--r-xl);
  padding: 32rpx;
  width: 80%;
  box-shadow: var(--shadow-soft);
}

.modal-title {
  font-size: 32rpx;
  font-weight: 800;
  margin-bottom: 24rpx;
  color: var(--text-primary);
}

.modal-input {
  border: 2rpx solid var(--divider);
  border-radius: var(--r-md);
  padding: 18rpx 20rpx;
  margin-bottom: 24rpx;
  font-size: 30rpx;
  background-color: #FFFBFC;
}

.picker {
  border: 2rpx solid var(--divider);
  border-radius: var(--r-md);
  padding: 18rpx 20rpx;
  color: var(--text-secondary);
  margin-bottom: 24rpx;
  background-color: #FFFBFC;
}

.modal-actions {
  display: flex;
  gap: 16rpx;
}

.modal-actions button {
  flex: 1;
  border-radius: var(--r-md);
}
```

- [ ] **Step 2: Verify no hardcoded theme colors remain in family.wxss**

Run:
```bash
cd D:/KidsHabitHelper
grep -n '#009688\|#F44336\|#333\|#999\|#F0F0F0\|#F6F6F6' miniprogram/miniprogram/pages/family/family.wxss
```
Expected: **no output**.

- [ ] **Step 3: Verify in DevTools**

Save → recompile → navigate to Family (via Settings → 👪). Confirm:
- Family info / invite code / members sections all use the same card style as Settings/Home (yellow border, sticker shadow, same radius)
- Invite code shown in a cream-yellow bordered box with sticker shadow (the signature candy treatment for a distinctive element)
- Buttons: primary = pink with shadow, danger = red outline
- Modals (tap "创建家庭" or "修改" to test) have large rounded corners + soft pink-tinted shadow
- Member list rows separated by light pink divider
- Empty state (if you leave family to test) shows dashed pink border + circle emoji

- [ ] **Step 4: Commit**

```bash
cd D:/KidsHabitHelper
git add miniprogram/miniprogram/pages/family/family.wxss
git commit -m "feat(ui): align family page with global candy card system (UX fix #2)"
```

---

## Task 12: JS Hardcoded Color Sweep + Final Verification

**Files:**
- Modify: `miniprogram/miniprogram/pages/index/index.js:136` — `confirmColor`
- Modify: `miniprogram/miniprogram/pages/detail/detail.js:196` — `confirmColor`
- Modify: `miniprogram/miniprogram/pages/rule-manage/rule-manage.js:180` — `confirmColor`
- Modify: `miniprogram/miniprogram/pages/family/family.js:213,243,407` — `confirmColor` (3 occurrences)

**Goal:** Update all `wx.showModal` `confirmColor: '#F44336'` to the new `--danger` value, then run the full verification checklist.

**Context:** `wx.showModal` takes a hex string, not a CSS variable, so these JS-side colors must be updated manually.

- [ ] **Step 1: Update confirmColor across all JS files**

Run this search to confirm the 6 occurrences:
```bash
cd D:/KidsHabitHelper
grep -rn "confirmColor: '#F44336'" miniprogram/miniprogram/
```
Expected output (6 lines):
```
miniprogram/miniprogram/pages/detail/detail.js:196:      confirmColor: '#F44336',
miniprogram/miniprogram/pages/family/family.js:213:      confirmColor: '#F44336',
miniprogram/miniprogram/pages/family/family.js:243:      confirmColor: '#F44336',
miniprogram/miniprogram/pages/family/family.js:407:      confirmColor: '#F44336',
miniprogram/miniprogram/pages/index/index.js:136:      confirmColor: '#F44336',
miniprogram/miniprogram/pages/rule-manage/rule-manage.js:180:      confirmColor: '#F44336',
```

For each of these 6 occurrences, change:
```js
confirmColor: '#F44336',
```
to:
```js
confirmColor: '#FF5C5C',
```

Use the Edit tool with `replace_all: true` on each file, or do them one-by-one — your choice.

- [ ] **Step 2: Verify the sweep is complete**

```bash
cd D:/KidsHabitHelper
grep -rn "confirmColor: '#F44336'" miniprogram/miniprogram/
```
Expected: **no output**.

```bash
grep -rn "confirmColor: '#FF5C5C'" miniprogram/miniprogram/
```
Expected: 6 lines (one per occurrence).

- [ ] **Step 3: Grep sweep — no stray hardcoded theme colors in WXSS**

```bash
cd D:/KidsHabitHelper
grep -rn '#009688\|#4DB6AC\|#00796B\|#26A69A\|#FFB74D' miniprogram/miniprogram/**/*.wxss miniprogram/miniprogram/*.wxss
```
Expected: **no output** (all old teal/orange theme colors eliminated).

- [ ] **Step 4: Run the full visual verification checklist**

Open WeChat DevTools and walk through each item. Tick each only after visual confirmation in the simulator (or real device):

- [ ] Nav bar background is pink `#FF6B9D`, text white and readable
- [ ] TabBar at bottom: 3 emoji icons; selected has pink pill background + larger icon + pink bold text
- [ ] Home: child cards have yellow border + hard yellow shadow; avatar color matches balance (green/orange/pink); balance shown as tilted badge
- [ ] Home empty state (delete all children): dashed pink box, pink-circle emoji, title + subtitle
- [ ] Detail: profile card has sticker shadow; avatar reflects balance; timer entry card is pink gradient with yellow border
- [ ] Detail: rule chips green-bordered (reward) or orange-bordered (penalty); press makes them shift down
- [ ] Detail: records list has colored left border (green for +, orange for -)
- [ ] Statistics: range buttons pink when selected; chart line is pink; positive points green, negative orange
- [ ] Statistics: record items have colored left border
- [ ] Timer: all formerly-teal elements are now pink; no `#009688` anywhere
- [ ] Rule manage: icon picker selected = yellow border + cream bg + yellow shadow; sign selector rewards green / penalties orange
- [ ] Settings: each setting emoji has colored circular background (family pink, add green, rules yellow, cache orange, about blue); section titles have pink left bar
- [ ] Family: cards look identical to Settings/Home cards (same yellow border, shadow, radius); invite code in cream-yellow box
- [ ] Delete confirm modal (long-press a child): confirm button is soft red `#FF5C5C` (not harsh `#F44336`)
- [ ] Token test: temporarily change `--primary` in `app.wxss` to `#000000`, save, confirm the whole app's pink elements turn black; revert.

- [ ] **Step 5: Commit**

```bash
cd D:/KidsHabitHelper
git add miniprogram/miniprogram/pages/index/index.js miniprogram/miniprogram/pages/detail/detail.js miniprogram/miniprogram/pages/rule-manage/rule-manage.js miniprogram/miniprogram/pages/family/family.js
git commit -m "feat(ui): update modal confirmColor to new danger red

Final sweep: all wx.showModal confirm buttons now use #FF5C5C to match
the candy danger token. No stray #F44336 remains in JS."
```

---

## Implementation Order Summary

Tasks are sequenced for safe incremental delivery:

1. **Foundation** (Tasks 1-2): tokens + utility classes — everything else depends on these
2. **TabBar** (Tasks 3-4): new component — unblocks navigation testing
3. **Pages easy→hard** (Tasks 5-11): settings → index → rule-manage → statistics → detail → timer → family
4. **Final sweep** (Task 12): JS colors + verification

After each task: save, check DevTools simulator, commit. If a page breaks, `git diff HEAD~1` shows exactly what changed.

**Rollback hint:** If any single page looks wrong, `git checkout HEAD~1 -- miniprogram/miniprogram/pages/<page>/` reverts just that page while keeping the foundation.
