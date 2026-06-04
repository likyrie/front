// 重庆主城区（需与 View.vue 的地图 GeoJSON 区域名对得上才会在地图高亮）
export const CITIES = ['渝中区', '江北区', '南岸区', '沙坪坝区', '九龙坡区', '渝北区']

export const HOUSE_TYPES = ['2室1厅', '3室1厅', '3室2厅', '4室2厅', '1室1厅']
export const BUILDING_TYPES = ['板楼', '塔楼', '板塔结合']
export const DECORATIONS = ['精装', '简装', '毛坯', '豪装']
export const TOWARDS = ['南', '北', '东', '西', '南北', '东南']

// 登录后写入 localStorage 的用户资料（字段名必须是下划线风格）
export const MOCK_USER_INFO = {
  uuid: 'mock-uuid-0001',
  nick_name: '黄小耶',
  name: '李洪宁',
  age: 25,
  city: '渝中区',
  phone: '13800000000',
  email: 'demo@example.com',
  born: '2000-01-01',
  sex: true,
}

// /app/houseInfo/ 顶部统计卡
export const HOUSE_INFO = {
  house_num: 1280,
  mean_total_price: 156,
  mean_single_price: 14200,
  view_num: 38900,
}

// /app/area/ 首页城市级联（只有一层）
export const AREA_LIST = CITIES.map((city) => ({ city }))

// /app/analysis/ 与 /app/houseview/ 共用的按区聚合数据
export const AREA_ANALYSIS = CITIES.map((city, i) => ({
  city,
  total_price: 120 + i * 18 + 0.5,
  single_price: 12000 + i * 800 + 0.5,
  view_num: 3000 + i * 650,
}))

export const DECORATION_ANALYSIS = DECORATIONS.map((decoration, i) => ({
  decoration,
  view_num: 8000 - i * 1500,
  single_price: 16000 - i * 1200 + 0.5,
}))

export const HOUSE_TYPE_ANALYSIS = HOUSE_TYPES.map((house_type, i) => ({
  house_type,
  view_num: 7000 - i * 900,
}))

export const TOWARD_ANALYSIS = TOWARDS.map((toward, i) => ({
  toward,
  toward_num: 600 - i * 70,
}))

export const BUILDING_TYPE_ANALYSIS = BUILDING_TYPES.map((building_type, i) => ({
  building_type,
  total_price: 140 + i * 25 + 0.5,
}))

// /app/options/ 预测页下拉项
export const OPTIONS = {
  city_area_list: CITIES.map((city) => ({
    city,
    areas: ['解放碑', '观音桥', '杨家坪', '南坪'],
  })),
  house_type_list: HOUSE_TYPES,
  building_type_list: BUILDING_TYPES,
  decoration_list: DECORATIONS,
}

// 按页生成房源列表；共 PAGE_MAX 页，超出返回空（handler 据此返回非 200）
export const PAGE_MAX = 3
const PAGE_SIZE = 20

export function makeHouseList(page: number, city?: string | null) {
  if (page < 1 || page > PAGE_MAX) return []
  const list = []
  for (let i = 0; i < PAGE_SIZE; i++) {
    const idx = (page - 1) * PAGE_SIZE + i
    const c = city || CITIES[idx % CITIES.length]
    list.push({
      id: idx + 1,
      img: 'https://picsum.photos/seed/house' + idx + '/250/160',
      title: `精选好房 ${c} 地铁旁 第${idx + 1}套`,
      city: c,
      area: ['解放碑', '观音桥', '杨家坪', '南坪'][idx % 4],
      region: `阳光花园 ${idx + 1} 栋`,
      house_type: HOUSE_TYPES[idx % HOUSE_TYPES.length],
      house_size: `${80 + (idx % 50)}平米`,
      toward: TOWARDS[idx % TOWARDS.length],
      decoration: DECORATIONS[idx % DECORATIONS.length],
      floor: `${(idx % 30) + 1}/33层`,
      year: `${2005 + (idx % 18)}年`,
      building_type: BUILDING_TYPES[idx % BUILDING_TYPES.length],
      view_num: 100 + idx * 3,
      release_time: '2026-05-01',
      total_price: 120 + (idx % 80),
      single_price: 12000 + (idx % 50) * 100,
    })
  }
  return list
}
