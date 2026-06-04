# 前端 Mock 后端联调 实施计划

> **For agentic workers:** 本计划可逐任务执行。各步骤用 checkbox（`- [ ]`）跟踪。本项目**没有测试框架**（package.json 无 vitest/jest），因此每个任务的验收方式是「运行 `npm run dev`，在浏览器对着页面核对数据是否渲染」，而非自动化测试。请严格按任务顺序执行，每完成一个里程碑用浏览器验证后再继续。

**Goal:** 在不依赖 Django 后端的情况下，用 `axios-mock-adapter` 拦截所有 `/app/*` 请求并返回假数据，让整个前端（登录 → 首页 → 图表 → 预测 → 大屏 → 个人中心）能完整跑起来。

**Architecture:** 在 `src/utils/request.ts` 导出的那个 axios 实例上挂载一个 `MockAdapter`，用正则匹配 14 个接口，每个返回符合后端「响应信封」约定的假数据。通过 `.env` 里的 `VITE_USE_MOCK` 开关控制是否启用，`main.ts` 在挂载应用前按需 `await import('@/mock')`，以后切回真后端只改 `.env`、零代码改动。

**Tech Stack:** Vue 3 + Vite + Pinia + axios 1.7 + axios-mock-adapter + jwt-decode 4。

---

## 背景：必须照搬的后端「不规范」行为（实现前务必读懂）

这些不是 bug，是真实后端的既有行为，前端代码已按它们写死。Mock 必须 1:1 复刻，否则页面静默空白。

1. **统一响应信封**：绝大多数接口返回 `{ code: 200, data: {...} }`，前端判断 `res.data.code === 200`，业务数据在 `res.data.data`。Mock 不能直接返回业务对象。
2. **`/app/analysis/` 是唯一例外**：业务数据在**顶层**（`res.data.area` / `res.data.decoration` / `res.data.house_type`），与 `code` 平级，**不套 `data` 壳**。见 [HouseInfoStore.ts:26-44](../../../src/store/HouseInfoStore.ts#L26-L44)。
3. **`/app/houseList/` 靠「非 200」表示翻到底**：[InddexStore.ts:60-61](../../../src/store/InddexStore.ts#L60-L61) 在 `code !== 200` 时弹"数据到底了"。Mock 必须按 `params.page` 判断：有数据返回 `code:200`，超出页数返回 `code:201`（任意非 200）。否则无限滚动会一直触发。
4. **登录返回的是可被 `jwtDecode` 解析的真 JWT**：[LoginForm.vue:71-78](../../../src/components/LoginForm.vue#L71-L78) 会 `jwtDecode(token)` 并读取 `decode.user.userInfo`（整体写入 localStorage）、`decode.user.userInfo.uuid`、`decode.user.username`、`decode.user.role`。Mock 的 token 必须是合法 JWT 三段式结构。
5. **个人资料字段名是下划线**：[UserStore.ts:36-43](../../../src/store/UserStore.ts#L36-L43) 从 localStorage 的 `userInfo` 读 `nick_name`、`name`、`age`、`city`、`phone`、`email`、`born`、`sex`。这些必须塞进 JWT 的 `user.userInfo`。
6. **请求路径前缀不一致**：部分 store 用 `/app/xxx/`（带前导斜杠），部分用 `app/xxx/`（不带）。Mock 一律用**正则**匹配以兼容两者及 baseURL 前缀。

### 接口字段清单（Mock 必须严格对齐 key 名）

| 接口 | 前端取值路径 | 必须返回的字段形状 |
|---|---|---|
| `POST /app/login/` | `res.data.token` | 合法 JWT，payload = `{ user: { username, role, userInfo: { uuid, nick_name, name, age, city, phone, email, born, sex } } }` |
| `POST /app/register/` | `res.data.code` | `{ code: 200 }` |
| `POST /app/email/` | `res.data.msg` | `{ msg: '发送成功' }` |
| `GET /app/houseInfo/` | `res.data.data` | `{ house_num, mean_total_price, mean_single_price, view_num }` |
| `GET /app/houseList/` | `res.data.data`（数组） | 每项：`{ id, img, title, city, area, region, house_type, house_size, toward, decoration, floor, year, building_type, view_num, release_time, total_price, single_price }`；翻到底返回 `code:201` |
| `GET /app/area/` | `res.data.data`（数组） | `[{ city }]` |
| `GET /app/analysis/` | **顶层** `res.data.area` / `.decoration` / `.house_type` | area:`{ city,total_price,single_price,view_num }`；decoration:`{ decoration,view_num }`；house_type:`{ house_type,view_num }` |
| `GET /app/options/` | `res.data.data` | `{ city_area_list:[{ city, areas:[] }], house_type_list:[], building_type_list:[], decoration_list:[] }` |
| `POST /app/predict/` | `res.data.data` | `{ total_price, single_price }` |
| `GET /app/houseview/` | `res.data.data` | `area_Analysis:[{city,total_price,single_price,view_num}]`、`house_type_Analysis:[{house_type,view_num}]`、`toward_Analysis:[{toward,toward_num}]`、`decoration_Analysis:[{decoration,single_price}]`、`building_type_Analysis:[{building_type,total_price}]` |
| `PUT /app/userInfo/` | `res.data.data` | 返回更新后的完整 userInfo 对象（会被写回 localStorage） |
| `PUT /app/pwd/` | `res.data.code` | `{ code: 200 }` |
| `POST /app/avatar/` | `res.data.code` | `{ code: 200, data: { avatar: <url> } }` |

> 城市/区域用重庆的真实地名（如 渝中区、江北区、南岸区、沙坪坝区、九龙坡区、渝北区），因为大屏地图 [View.vue](../../../src/views/View.vue) 的 GeoJSON 是重庆地图，`name` 要能跟地图区域对上才会高亮。

---

## File Structure

- **Create** `Vue3-house-/.env` — 环境开关。
- **Create** `Vue3-house-/src/mock/jwt.ts` — 生成假 JWT 的工具（UTF-8 安全的 base64url）。
- **Create** `Vue3-house-/src/mock/data.ts` — 所有假数据与按页生成房源的函数。
- **Create** `Vue3-house-/src/mock/index.ts` — 创建 MockAdapter、注册全部路由 handler。
- **Modify** `Vue3-house-/src/main.ts` — 改为异步 bootstrap，按开关 `await import('@/mock')`。
- **Modify** `Vue3-house-/package.json` — 加入 `axios-mock-adapter` devDependency（通过 npm i 自动写入）。

> 全部 mock 代码集中在 `src/mock/` 一个目录，删除该目录 + 关掉 `.env` 开关即可彻底回到真后端，不污染业务代码。

---

## Task 1: 安装依赖与环境开关

**Files:**
- Create: `Vue3-house-/.env`
- Modify: `Vue3-house-/package.json`（由 npm 自动写入）

- [ ] **Step 1: 安装 axios-mock-adapter**

Run（在 `Vue3-house-` 目录下）:
```bash
npm install -D axios-mock-adapter
```
Expected: `package.json` 的 `devDependencies` 出现 `"axios-mock-adapter"`，无报错。

- [ ] **Step 2: 创建环境开关文件**

Create `Vue3-house-/.env`:
```
VITE_USE_MOCK=true
```

- [ ] **Step 3: 提交**

```bash
git add package.json package-lock.json .env
git commit -m "chore: add axios-mock-adapter and VITE_USE_MOCK switch"
```

---

## Task 2: 假 JWT 生成工具

**Files:**
- Create: `Vue3-house-/src/mock/jwt.ts`

- [ ] **Step 1: 写 jwt.ts**

`jwt-decode` 只解码不验签，签名段可任意填。注意 payload 含中文（name/city），`btoa` 不能直接处理 UTF-8，需先编码。

Create `Vue3-house-/src/mock/jwt.ts`:
```ts
// UTF-8 安全的 base64url 编码（btoa 不支持非 Latin1 字符，需先转 UTF-8）
function base64url(obj: unknown): string {
  const json = JSON.stringify(obj)
  const utf8 = encodeURIComponent(json).replace(
    /%([0-9A-F]{2})/g,
    (_, p1: string) => String.fromCharCode(parseInt(p1, 16))
  )
  return btoa(utf8).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

// 生成一个可被 jwt-decode 解析的假 JWT（签名段是占位字符串，不参与校验）
export function fakeJwt(payload: Record<string, unknown>): string {
  const header = base64url({ alg: 'HS256', typ: 'JWT' })
  const body = base64url(payload)
  return `${header}.${body}.mocksignature`
}
```

- [ ] **Step 2: 提交**

```bash
git add src/mock/jwt.ts
git commit -m "feat(mock): add fake JWT generator"
```

---

## Task 3: 假数据与房源分页生成

**Files:**
- Create: `Vue3-house-/src/mock/data.ts`

- [ ] **Step 1: 写 data.ts**

Create `Vue3-house-/src/mock/data.ts`:
```ts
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
```

- [ ] **Step 2: 提交**

```bash
git add src/mock/data.ts
git commit -m "feat(mock): add fixture data and paged house list generator"
```

---

## Task 4: Mock 路由注册（核心）

**Files:**
- Create: `Vue3-house-/src/mock/index.ts`

- [ ] **Step 1: 写 index.ts**

注意：所有路由用**正则**匹配，兼容 `app/xxx/` 与 `/app/xxx/` 及 baseURL 前缀。`/app/analysis/` 数据放**顶层**。`/app/houseList/` 按 `config.params.page` 判断翻底。

Create `Vue3-house-/src/mock/index.ts`:
```ts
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
```

- [ ] **Step 2: 提交**

```bash
git add src/mock/index.ts
git commit -m "feat(mock): register all /app endpoints on axios instance"
```

---

## Task 5: 在 main.ts 接入开关

**Files:**
- Modify: `Vue3-house-/src/main.ts`

- [ ] **Step 1: 改写 main.ts**

改为异步 bootstrap，确保 mock 在应用挂载（及首批请求）前装好。

把 `Vue3-house-/src/main.ts` 整个替换为：
```ts
import { createApp } from 'vue'
import App from './App.vue'
import router from '@/router'
import { createPinia } from 'pinia'
import ElementPlus from 'element-plus'
import 'element-plus/dist/index.css'

async function bootstrap() {
  if (import.meta.env.VITE_USE_MOCK === 'true') {
    await import('@/mock')
  }
  const pinia = createPinia()
  const app = createApp(App)
  app.use(router)
  app.use(pinia)
  app.use(ElementPlus)
  app.mount('#app')
}

bootstrap()
```

- [ ] **Step 2: 启动验证（里程碑 1 — 登录打通）** 🎯

Run:
```bash
npm run dev
```
浏览器打开 dev 地址（默认 `http://localhost:5173`），在登录页随便输账号密码点「登录」。
Expected: 成功跳转到 `/home/index`，**不报「请求异常」**，DevTools → Application → Local Storage 里能看到 `token`、`userInfo`、`uuid`、`username`、`role`。若卡在登录页，检查 jwt 工具与 login handler。

- [ ] **Step 3: 提交**

```bash
git add src/main.ts
git commit -m "feat(mock): wire mock loader into app bootstrap via VITE_USE_MOCK"
```

---

## Task 6: 逐页验证（里程碑 2 — 全站跑通）

无需改代码，纯手动验收。`npm run dev` 已在运行。

- [ ] **Step 1: 首页 `/home/index`** — 顶部 4 张统计卡有数字；下方房源列表有图有文；向下滚动能加载到第 3 页后停止并提示"数据到底了"；左上角城市级联可选并筛选。

- [ ] **Step 2: 房源概况 `/home/houseInfo`** — 5 张图都渲染（2 个柱状=各区均价、1 个柱状=各区关注、1 个漏斗=装修关注、1 个饼=户型关注）。若图空白，重点查 `/app/analysis/` 是否把数据放在了**顶层**而非 `data`。

- [ ] **Step 3: 房价预测 `/home/housePredict`** — 级联选区域、选户型/建筑类型/装修/年份、填面积，点预测后弹"预测成功"并显示总价/单价。

- [ ] **Step 4: 可视化大屏 `/home/houseView` → 点进 `/view`** — 暗色大屏：左右 4 张图 + 中间重庆地图。地图区域应随数据着色（区域名能与地名对上才高亮）。词云显示朝向。

- [ ] **Step 5: 个人信息 `/home/user`** — 显示用户资料（昵称黄小耶等）；点编辑、改昵称、保存后弹"修改成功"且页面刷新为新值。

- [ ] **Step 6: 修改密码 `/home/pwd`** — 填三项密码提交，能走通无报错。

- [ ] **Step 7: 头像上传（Header 右上角）** — 选一张 ≤2MB 的 JPG，上传无报错。

全部通过后，本计划完成。

---

## 回滚到真后端

把 `.env` 改为 `VITE_USE_MOCK=false`（或删除该行）并重启 dev server 即可，业务代码零改动。

---

## 已知注意点

- 房源图片用了 `picsum.photos`，Index.vue 又包了一层 `images.weserv.nl` 代理，**需要联网**才显示；离线时图裂但不影响功能。
- 大屏地图 GeoJSON 由 [src/utils/ChongQing.ts](../../../src/utils/ChongQing.ts) 从阿里云 CDN 拉取，**也需要联网**。
- `delayResponse: 300` 是模拟网络延迟，想要更快可调小或删掉。
