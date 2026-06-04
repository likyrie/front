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
