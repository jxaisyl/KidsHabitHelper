const util = require('../../utils/util.js')
const db = wx.cloud.database()
const app = getApp()

Page({
  data: {
    mode: 'view',
    childId: '',
    child: null,
    rules: [],
    todayRecords: [],
    today: '',
    todayTotal: 0,
    newChildName: '',
    newChildAvatar: '',
    submitting: false,
    loading: true,
    activeTimer: null,
    timerDisplay: ''
  },

  avatarOptions: ['👦', '👧', '👶', '🧒', '👦🏽', '👧🏽', '🧒🏻', '👶🏻'],

  onLoad: function (options) {
    var today = util.formatDate(new Date())
    this.setData({ today: today })

    if (options.mode === 'add') {
      this.setData({ mode: 'add', loading: false })
      wx.setNavigationBarTitle({ title: '添加孩子' })
    } else if (options.childId) {
      this.setData({ childId: options.childId })
      wx.setStorageSync('lastChildId', options.childId)
      this.loadChildData()
    }
  },

  onShow: function () {
    if (this.data.childId && this.data.mode === 'view') {
      this.loadChildData()
    }
    this._checkActiveTimer()
  },

  onUnload: function () {
    this._stopTimerTick()
  },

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

    var familyPromise = db.collection('families').doc(familyId).get()

    Promise.all([childPromise, rulesPromise, recordsPromise, familyPromise])
      .then(function (results) {
        var child = results[0].data
        var rules = results[1].data
        var todayRecords = results[2].data

        var memberMap = {}
        var familyData = (results[3] && results[3].data) || {}
        var members = familyData.members || []
        members.forEach(function (m) {
          memberMap[m.openid] = m.nickname || '未命名成员'
        })

        var todayTotal = 0
        var ruleMap = {}
        rules.forEach(function (r) { ruleMap[r._id] = r })
        todayRecords.forEach(function (r) {
          todayTotal += r.minutesChange || 0
          r.ruleName = r.ruleId && ruleMap[r.ruleId] ? ruleMap[r.ruleId].name : '自定义'
          r.ruleIcon = r.ruleId && ruleMap[r.ruleId] ? ruleMap[r.ruleId].icon : '📝'
          r.creatorName = memberMap[r.createdBy] || '未知'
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

  onNameInput: function (e) {
    this.setData({ newChildName: e.detail.value })
  },

  onAvatarSelect: function (e) {
    this.setData({ newChildAvatar: e.currentTarget.dataset.avatar })
  },

  onSubmitAddChild: function () {
    var that = this
    var name = that.data.newChildName.trim()
    if (!name) {
      wx.showToast({ title: '请输入孩子姓名', icon: 'none' })
      return
    }

    var openid = app.globalData.openid
    var familyId = app.globalData.familyId
    that.setData({ submitting: true })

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
    .then(function () {
      wx.showToast({ title: '添加成功', icon: 'success' })
      setTimeout(function () { wx.navigateBack() }, 1000)
    })
    .catch(function (err) {
      console.error('添加失败', err)
      wx.showToast({ title: '添加失败', icon: 'none' })
      that.setData({ submitting: false })
    })
  },

  onRuleTap: function (e) {
    var ruleId = e.currentTarget.dataset.id
    var ruleMinutes = e.currentTarget.dataset.minutes
    this.addRecord(ruleId, ruleMinutes)
  },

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

  onDeleteRecord: function (e) {
    var that = this
    var recordId = e.currentTarget.dataset.id

    wx.showModal({
      title: '确认删除',
      content: '确定要删除这条记录吗？',
      confirmColor: '#FF5C5C',
      success: function (res) {
        if (res.confirm) {
          db.collection('records').doc(recordId).remove()
            .then(function () {
              wx.showToast({ title: '已删除', icon: 'success' })
              that.loadChildData()
            })
            .catch(function (err) {
              console.error('删除失败', err)
              wx.showToast({ title: '删除失败', icon: 'none' })
            })
        }
      }
    })
  },

  onGoRuleManage: function () {
    wx.navigateTo({
      url: '/pages/rule-manage/rule-manage'
    })
  },

  onGoTimer: function () {
    wx.navigateTo({
      url: '/pages/timer/timer?childId=' + this.data.childId
    })
  },

  _checkActiveTimer: function () {
    var saved = wx.getStorageSync('activeTimer')
    if (saved && saved.status === 'running' && saved.childId === this.data.childId) {
      this.setData({ activeTimer: saved })
      this._startTimerTick()
    } else {
      this.setData({ activeTimer: null })
      this._stopTimerTick()
    }
  },

  _startTimerTick: function () {
    var that = this
    this._stopTimerTick()
    var tick = function () {
      var saved = that.data.activeTimer
      if (!saved) return
      var fireTs = new Date(saved.fireAt).getTime()
      var remain = Math.max(0, Math.floor((fireTs - Date.now()) / 1000))
      function p(n) { return n < 10 ? '0' + n : '' + n }
      var h = Math.floor(remain / 3600)
      var m = Math.floor((remain % 3600) / 60)
      var s = remain % 60
      that.setData({ timerDisplay: p(h) + ':' + p(m) + ':' + p(s) })
      if (remain <= 0) {
        that._stopTimerTick()
        that.setData({ activeTimer: null })
      }
    }
    tick()
    this._timerTickHandle = setInterval(tick, 1000)
  },

  _stopTimerTick: function () {
    if (this._timerTickHandle) {
      clearInterval(this._timerTickHandle)
      this._timerTickHandle = null
    }
  },

  onCancelTimer: function () {
    var that = this
    wx.showModal({
      title: '取消计时',
      content: '确定取消当前计时？',
      success: function (res) {
        if (res.confirm) {
          app._clearActiveTimer()
          that.setData({ activeTimer: null })
          that._stopTimerTick()
        }
      }
    })
  }
})
