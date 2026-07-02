var app = getApp()
var db = wx.cloud.database()

Page({
  data: {
    state: 'loading',          // 'loading' | 'no-family' | 'in-family'
    family: null,
    inviteCode: '',
    members: [],
    transferCandidates: [],
    currentOpenid: '',
    isOwner: false,
    showCreateModal: false,
    showJoinModal: false,
    showRenameModal: false,
    showTransferModal: false,
    showNicknameModal: false,
    nicknameInput: '',
    newFamilyName: '',
    inviteCodeInput: '',
    renameInput: '',
    transferTargetOpenid: '',
    submitting: false
  },

  onLoad: function () {
    this.setData({ currentOpenid: app.globalData.openid || '' })
  },

  onShow: function () {
    this.loadFamily()
  },

  onPullDownRefresh: function () {
    var that = this
    that.loadFamily().then(function () {
      wx.stopPullDownRefresh()
    })
  },

  loadFamily: function () {
    var that = this
    that.setData({ state: 'loading' })

    return app.ready().then(function () {
      var openid = app.globalData.openid
      var familyId = app.globalData.familyId
      that.setData({ currentOpenid: openid || '' })

      if (!familyId) {
        that.setData({
          state: 'no-family',
          family: null,
          members: [],
          isOwner: false,
          inviteCode: ''
        })
        return
      }

      return db.collection('families').doc(familyId).get().then(function (res) {
        var family = res.data
        var isOwner = that._computeIsOwner(family, openid)
        var transferCandidates = (family.members || []).filter(function (m) {
          return m.openid !== openid
        })
        that.setData({
          state: 'in-family',
          family: family,
          inviteCode: family.inviteCode || '',
          members: family.members || [],
          transferCandidates: transferCandidates,
          isOwner: isOwner
        })
      })
    }).catch(function (err) {
      console.error('loadFamily failed', err)
      that.setData({ state: 'no-family' })
      wx.showToast({ title: '加载失败', icon: 'none' })
    })
  },

  _computeIsOwner: function (family, openid) {
    if (!family || !family.members) return false
    return family.members.some(function (m) {
      return m.openid === openid && m.role === 'owner'
    })
  },

  // create
  onTapCreate: function () {
    this.setData({ showCreateModal: true, newFamilyName: '' })
  },
  onFamilyNameInput: function (e) {
    this.setData({ newFamilyName: e.detail.value })
  },
  onConfirmCreate: function () {
    var that = this
    if (that.data.submitting) return
    var name = (that.data.newFamilyName || '').trim()
    if (!name) {
      wx.showToast({ title: '请输入家庭名', icon: 'none' })
      return
    }
    that.setData({ submitting: true })
    wx.cloud.callFunction({
      name: 'family',
      data: { action: 'create', name: name }
    }).then(function (res) {
      var result = res.result || {}
      if (result.error) {
        wx.showToast({ title: result.message || '创建失败', icon: 'none' })
        that.setData({ submitting: false })
        return
      }
      app.globalData.familyId = result.familyId
      wx.showToast({ title: '创建成功', icon: 'success' })
      that.setData({ showCreateModal: false, submitting: false })
      that.loadFamily()
    }).catch(function (err) {
      console.error('create failed', err)
      wx.showToast({ title: '创建失败', icon: 'none' })
      that.setData({ submitting: false })
    })
  },
  onCancelCreate: function () {
    this.setData({ showCreateModal: false })
  },

  // join
  onTapJoin: function () {
    this.setData({ showJoinModal: true, inviteCodeInput: '' })
  },
  onInviteInput: function (e) {
    var v = (e.detail.value || '').toUpperCase().slice(0, 6)
    this.setData({ inviteCodeInput: v })
  },
  onConfirmJoin: function () {
    var that = this
    if (that.data.submitting) return
    var code = (that.data.inviteCodeInput || '').trim()
    if (code.length !== 6) {
      wx.showToast({ title: '请输入 6 位邀请码', icon: 'none' })
      return
    }
    that.setData({ submitting: true })
    wx.cloud.callFunction({
      name: 'family',
      data: { action: 'join', code: code }
    }).then(function (res) {
      var result = res.result || {}
      if (result.error) {
        wx.showToast({ title: result.message || '加入失败', icon: 'none' })
        that.setData({ submitting: false })
        return
      }
      app.globalData.familyId = result.familyId
      wx.showToast({ title: '加入成功', icon: 'success' })
      that.setData({ showJoinModal: false, submitting: false })
      that.loadFamily()
    }).catch(function (err) {
      console.error('join failed', err)
      wx.showToast({ title: '加入失败', icon: 'none' })
      that.setData({ submitting: false })
    })
  },
  onCancelJoin: function () {
    this.setData({ showJoinModal: false })
  },

  // regenerate invite code
  onRegenerateCode: function () {
    var that = this
    wx.showModal({
      title: '刷新邀请码',
      content: '旧邀请码将立即失效，确定刷新？',
      success: function (res) {
        if (!res.confirm) return
        wx.cloud.callFunction({
          name: 'family',
          data: { action: 'regenerate', familyId: that.data.family._id }
        }).then(function (r) {
          var result = r.result || {}
          if (result.error) {
            wx.showToast({ title: result.message || '刷新失败', icon: 'none' })
            return
          }
          wx.showToast({ title: '已刷新', icon: 'success' })
          that.loadFamily()
        }).catch(function () {
          wx.showToast({ title: '刷新失败', icon: 'none' })
        })
      }
    })
  },

  // copy invite code
  onCopyInvite: function () {
    wx.setClipboardData({
      data: this.data.inviteCode,
      success: function () {
        wx.showToast({ title: '已复制', icon: 'success' })
      }
    })
  },

  // member self-leave
  onLeave: function () {
    var that = this
    wx.showModal({
      title: '退出家庭',
      content: '退出后你将无法查看此家庭的数据。你创建的历史记录会保留在家庭里。确认退出？',
      confirmColor: '#F44336',
      success: function (res) {
        if (!res.confirm) return
        wx.cloud.callFunction({
          name: 'family',
          data: { action: 'leave' }
        }).then(function (r) {
          var result = r.result || {}
          if (result.error) {
            wx.showToast({ title: result.message || '退出失败', icon: 'none' })
            return
          }
          app.globalData.familyId = null
          wx.showToast({ title: '已退出', icon: 'success' })
          that.loadFamily()
        }).catch(function () {
          wx.showToast({ title: '退出失败', icon: 'none' })
        })
      }
    })
  },

  // owner kicks member
  onKick: function (e) {
    var that = this
    var targetOpenid = e.currentTarget.dataset.openid
    var targetName = e.currentTarget.dataset.nickname || '该成员'
    wx.showModal({
      title: '移除成员',
      content: '确定把 ' + targetName + ' 移出家庭？对方将立即失去访问权。',
      confirmColor: '#F44336',
      success: function (res) {
        if (!res.confirm) return
        wx.cloud.callFunction({
          name: 'family',
          data: {
            action: 'kick',
            familyId: that.data.family._id,
            targetOpenid: targetOpenid
          }
        }).then(function (r) {
          var result = r.result || {}
          if (result.error) {
            wx.showToast({ title: result.message || '移除失败', icon: 'none' })
            return
          }
          wx.showToast({ title: '已移除', icon: 'success' })
          that.loadFamily()
        }).catch(function () {
          wx.showToast({ title: '移除失败', icon: 'none' })
        })
      }
    })
  },

  // rename family
  onTapRename: function () {
    this.setData({
      showRenameModal: true,
      renameInput: (this.data.family && this.data.family.name) || ''
    })
  },
  onRenameInput: function (e) {
    this.setData({ renameInput: e.detail.value })
  },
  onConfirmRename: function () {
    var that = this
    var name = (that.data.renameInput || '').trim()
    if (!name) {
      wx.showToast({ title: '请输入家庭名', icon: 'none' })
      return
    }
    wx.cloud.callFunction({
      name: 'family',
      data: { action: 'rename', familyId: that.data.family._id, name: name }
    }).then(function (r) {
      var result = r.result || {}
      if (result.error) {
        wx.showToast({ title: result.message || '修改失败', icon: 'none' })
        return
      }
      wx.showToast({ title: '已修改', icon: 'success' })
      that.setData({ showRenameModal: false })
      that.loadFamily()
    }).catch(function () {
      wx.showToast({ title: '修改失败', icon: 'none' })
    })
  },
  onCancelRename: function () {
    this.setData({ showRenameModal: false })
  },

  // edit own nickname
  onTapEditOwnNickname: function () {
    var that = this
    var me = (that.data.members || []).filter(function (m) { return m.openid === app.globalData.openid })[0]
    that.setData({
      showNicknameModal: true,
      nicknameInput: (me && me.nickname) || ''
    })
  },
  onNicknameInput: function (e) {
    this.setData({ nicknameInput: e.detail.value })
  },
  onConfirmNickname: function () {
    var that = this
    if (that.data.submitting) return
    var nickname = (that.data.nicknameInput || '').trim()
    if (!nickname) {
      wx.showToast({ title: '请输入称呼', icon: 'none' })
      return
    }
    that.setData({ submitting: true })
    wx.cloud.callFunction({
      name: 'family',
      data: { action: 'updateNickname', nickname: nickname }
    }).then(function (res) {
      var result = res.result || {}
      if (result.error) {
        wx.showToast({ title: result.message || '修改失败', icon: 'none' })
        that.setData({ submitting: false })
        return
      }
      wx.showToast({ title: '已修改', icon: 'success' })
      that.setData({ showNicknameModal: false, submitting: false })
      that.loadFamily()
    }).catch(function (err) {
      console.error('updateNickname failed', err)
      wx.showToast({ title: '修改失败', icon: 'none' })
      that.setData({ submitting: false })
    })
  },
  onCancelNickname: function () {
    this.setData({ showNicknameModal: false })
  },

  // transfer ownership
  onTapTransfer: function () {
    this.setData({ showTransferModal: true, transferTargetOpenid: '' })
  },
  onTransferPick: function (e) {
    var idx = e.detail.value
    var candidate = this.data.transferCandidates[idx]
    if (candidate) {
      this.setData({ transferTargetOpenid: candidate.openid })
    }
  },
  onConfirmTransfer: function () {
    var that = this
    var target = that.data.transferTargetOpenid
    if (!target) {
      wx.showToast({ title: '请选择新创建者', icon: 'none' })
      return
    }
    wx.showModal({
      title: '转让所有权',
      content: '转让后你将变为普通成员，确定？',
      success: function (res) {
        if (!res.confirm) return
        wx.cloud.callFunction({
          name: 'family',
          data: {
            action: 'transfer',
            familyId: that.data.family._id,
            targetOpenid: target
          }
        }).then(function (r) {
          var result = r.result || {}
          if (result.error) {
            wx.showToast({ title: result.message || '转让失败', icon: 'none' })
            return
          }
          wx.showToast({ title: '已转让', icon: 'success' })
          that.setData({ showTransferModal: false })
          that.loadFamily()
        }).catch(function () {
          wx.showToast({ title: '转让失败', icon: 'none' })
        })
      }
    })
  },
  onCancelTransfer: function () {
    this.setData({ showTransferModal: false })
  },

  // dissolve family
  onDissolve: function () {
    var that = this
    var names = (that.data.members || [])
      .map(function (m) { return m.nickname || '未命名' })
      .join('、')
    wx.showModal({
      title: '解散家庭',
      content: '解散后所有成员失去访问权（数据保留以便恢复）。成员：' + names + '。确定解散？',
      confirmColor: '#F44336',
      success: function (res) {
        if (!res.confirm) return
        wx.cloud.callFunction({
          name: 'family',
          data: { action: 'dissolve', familyId: that.data.family._id }
        }).then(function (r) {
          var result = r.result || {}
          if (result.error) {
            wx.showToast({ title: result.message || '解散失败', icon: 'none' })
            return
          }
          app.globalData.familyId = null
          wx.showToast({ title: '已解散', icon: 'success' })
          that.loadFamily()
        }).catch(function () {
          wx.showToast({ title: '解散失败', icon: 'none' })
        })
      }
    })
  }
})
