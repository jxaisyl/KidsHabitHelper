const cloud = require('wx-server-sdk')

cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV })

exports.main = async (event, context) => {
  return { error: 'not-implemented', message: 'family 云函数尚未实现' }
}
