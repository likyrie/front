import MockAdapter from 'axios-mock-adapter'
import requests from '@/utils/request'
import { fakeJwt } from './jwt'
import {
  AREA_ANALYSIS,
  AREA_LIST,
  BUILDING_TYPE_ANALYSIS,
  DECORATION_ANALYSIS,
  HOUSE_INFO,
  HOUSE_TYPE_ANALYSIS,
  MOCK_USER_INFO,
  OPTIONS,
  PAGE_MAX,
  TOWARD_ANALYSIS,
  makeHouseList,
} from './data'

const mock = new MockAdapter(requests, { delayResponse: 300 })

// 登录：返回合法 JWT，payload 结构必须匹配 LoginForm.vue 的解码读取
mock.onPost(/\/app\/login\/?$/).reply(() => {
  const token = fakeJwt({
    user: {
      username: 'demo',
      role: 'admin',
      userInfo: MOCK_USER_INFO,
    },
  })
  return [200, { code: 200, token }]
})

// 注册 / 发邮件验证码 / 改密码
mock.onPost(/\/app\/register\/?$/).reply(200, { code: 200, msg: '注册成功' })
mock.onPost(/\/app\/email\/?$/).reply(200, { code: 200, msg: '发送成功' })
mock.onPut(/\/app\/pwd\/?$/).reply(200, { code: 200, msg: '修改成功' })

// 首页统计卡
mock.onGet(/\/app\/houseInfo\/?$/).reply(200, { code: 200, data: HOUSE_INFO })

// 首页城市级联
mock.onGet(/\/app\/area\/?$/).reply(200, { code: 200, data: AREA_LIST })

// 首页房源列表：按 page 翻页，超出 PAGE_MAX 返回非 200（前端据此停止无限滚动）
mock.onGet(/\/app\/houseList\/?$/).reply((config) => {
  const page = Number(config.params?.page ?? 1)
  const city = config.params?.city ?? null
  const list = makeHouseList(page, city)
  if (page > PAGE_MAX || list.length === 0) {
    return [200, { code: 201, msg: '没有更多数据' }]
  }
  return [200, { code: 200, data: list }]
})

// 房源概况页：注意数据在「顶层」，不套 data 壳！
mock.onGet(/\/app\/analysis\/?$/).reply(200, {
  code: 200,
  area: AREA_ANALYSIS,
  decoration: DECORATION_ANALYSIS,
  house_type: HOUSE_TYPE_ANALYSIS,
})

// 预测页下拉项
mock.onGet(/\/app\/options\/?$/).reply(200, { code: 200, data: OPTIONS })

// 房价预测
mock.onPost(/\/app\/predict\/?$/).reply(() => {
  const single_price = 13000 + Math.floor(Math.random() * 4000)
  const total_price = Math.round((single_price * 90) / 10000) // 约 90 平米
  return [200, { code: 200, data: { total_price, single_price } }]
})

// 大屏可视化
mock.onGet(/\/app\/houseview\/?$/).reply(200, {
  code: 200,
  data: {
    area_Analysis: AREA_ANALYSIS,
    house_type_Analysis: HOUSE_TYPE_ANALYSIS,
    toward_Analysis: TOWARD_ANALYSIS,
    decoration_Analysis: DECORATION_ANALYSIS,
    building_type_Analysis: BUILDING_TYPE_ANALYSIS,
  },
})

// 修改个人资料：把提交的字段并入并回传完整 userInfo（会被写回 localStorage）
mock.onPut(/\/app\/userInfo\/?$/).reply((config) => {
  const patch = config.data ? JSON.parse(config.data) : {}
  const merged = { ...MOCK_USER_INFO, ...patch }
  return [200, { code: 200, data: merged }]
})

// 上传头像
mock.onPost(/\/app\/avatar\/?$/).reply(200, {
  code: 200,
  data: { avatar: 'https://picsum.photos/seed/avatar/100/100' },
})

// 兜底：未覆盖的 /app 请求也别真发出去
mock.onAny(/\/app\//).reply(200, { code: 200, data: {} })

export default mock
