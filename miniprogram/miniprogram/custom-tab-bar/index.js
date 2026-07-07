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
