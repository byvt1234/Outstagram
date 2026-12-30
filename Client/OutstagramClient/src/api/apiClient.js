import config from "../utils/config.js"

export default async function apiFetch({ path, options = {} }) {
  const token = localStorage.getItem("token")
  const headers = new Headers(options.headers)
  if (options.body !== undefined && !(options.body instanceof FormData) && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json")
  }
  if (token && !headers.has("Authorization")) headers.set("Authorization", `Bearer ${token}`)
  return fetch(`${config.api.baseUrl}${path}`, { ...options, headers })
}

// 기존 성공 응답 형식은 유지하고 실패 처리만 한곳으로 모은다.
export async function readApiResponse(response) {
  let data = null
  if (response.status !== 204) {
    try {
      data = await response.json()
    } catch {
      const error = new Error(response.ok ? "서버 응답을 읽을 수 없습니다." : `요청에 실패했습니다. (${response.status})`)
      error.status = response.status
      throw error
    }
  }
  if (!response.ok || data?.success === false) {
    const error = new Error(data?.message || `요청에 실패했습니다. (${response.status})`)
    error.status = response.status
    throw error
  }
  return data
}
