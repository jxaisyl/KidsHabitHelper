const util = require('../../utils/util.js')
const db = wx.cloud.database()
const app = getApp()

Page({
  data: {
    children: [],
    loading: true,
    today: '',
    isEmpty: false
  },

  onLoad: function () {
    this.setData({ today: util.formatDate(new Date()) })
  },

  onShow: function () {
    if (typeof this.getTabBar === 'function' && this.getTabBar()) {
      this.getTabBar().setData({ selected: 0 })
    }
    this.loadChildren()
  },

  onPullDownRefresh: function () {
    this.loadChildren().then(function () {
      wx.stopPullDownRefresh()
    })
  },

  loadChildren: function () {
    var that = this

    if (!app.globalData._bootstrapLoaded) {
      // Wait for login cloud function to set openid + familyId
      if (!that._retryCount) that._retryCount = 0
      that._retryCount++
      if (that._retryCount > 10) {
        that.setData({ loading: false, isEmpty: true })
        wx.showToast({ title: '请检查网络连接', icon: 'none' })
        return Promise.resolve()
      }
      setTimeout(function () { that.loadChildren() }, 500)
      return Promise.resolve()
    }

    // No family yet → force user to family center
    if (!app.globalData.familyId) {
      that.setData({ loading: false, isEmpty: true })
      wx.redirectTo({ url: '/pages/family/family' })
      return Promise.resolve()
    }

    var familyId = app.globalData.familyId

    // 已有数据时不显示加载状态，避免闪烁
    if (that.data.children.length === 0) {
      that.setData({ loading: true })
    }

    return db.collection('children')
      .where({ familyId: familyId })
      .orderBy('createdAt', 'asc')
      .get()
      .then(function (childrenRes) {
        var children = childrenRes.data

        // 服务端聚合求每个孩子的余额，绕开 db.get() 默认 20 条上限
        var $ = db.command.aggregate
        return db.collection('records').aggregate()
          .match({ familyId: familyId })
          .group({
            _id: '$childId',
            balance: $.sum('$minutesChange')
          })
          .end()
          .then(function (aggRes) {
            var balanceMap = {}
            var list = (aggRes && aggRes.list) || []
            list.forEach(function (item) {
              balanceMap[item._id] = item.balance || 0
            })

            children.forEach(function (c) {
              c.balance = balanceMap[c._id] || 0
            })

            // 首次启动且有孩子时，直接跳转到上次访问的孩子
            var isFirstLaunch = !app.globalData._indexLoaded
            app.globalData._indexLoaded = true

            if (isFirstLaunch && children.length > 0) {
              var lastId = wx.getStorageSync('lastChildId')
              var target = lastId && children.find(function (c) { return c._id === lastId })
              if (!target) target = children[0]
              wx.navigateTo({
                url: '/pages/detail/detail?childId=' + target._id
              })
            }

            that.setData({
              children: children,
              loading: false,
              isEmpty: children.length === 0
            })
          })
      })
      .catch(function (err) {
        console.error('加载孩子列表失败', err)
        that.setData({ loading: false })
        wx.showToast({ title: '加载失败', icon: 'none' })
      })
  },

  onChildTap: function (e) {
    var childId = e.currentTarget.dataset.id
    wx.navigateTo({
      url: '/pages/detail/detail?childId=' + childId
    })
  },

  onAddChild: function () {
    wx.navigateTo({
      url: '/pages/detail/detail?mode=add'
    })
  },

  onLongPressChild: function (e) {
    var that = this
    var childId = e.currentTarget.dataset.id
    var childName = e.currentTarget.dataset.name

    wx.showActionSheet({
      itemList: ['删除'],
      success: function (res) {
        if (res.tapIndex === 0) {
          wx.showModal({
            title: '确认删除',
            content: '确定要删除"' + childName + '"吗？所有相关记录将被清除。',
            confirmColor: '#FF5C5C',
            success: function (modalRes) {
              if (modalRes.confirm) {
                that.deleteChild(childId)
              }
            }
          })
        }
      }
    })
  },

  deleteChild: function (childId) {
    var that = this
    var familyId = app.globalData.familyId

    // 客户端 where().remove() 单次最多删 20 条，循环到清空
    function deleteAllRecords() {
      return db.collection('records')
        .where({ familyId: familyId, childId: childId })
        .limit(20)
        .remove()
        .then(function (res) {
          var removed = (res.stats && res.stats.removed) || 0
          if (removed === 0) return Promise.resolve()
          return deleteAllRecords()
        })
    }

    deleteAllRecords()
      .then(function () {
        return db.collection('children').doc(childId).remove()
      })
      .then(function () {
        wx.showToast({ title: '已删除', icon: 'success' })
        that.loadChildren()
      })
      .catch(function (err) {
        console.error('删除失败', err)
        wx.showToast({ title: '删除失败', icon: 'none' })
      })
  }
})
