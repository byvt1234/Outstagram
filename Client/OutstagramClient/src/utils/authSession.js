const listeners = new Set()

export const getSessionToken = () => localStorage.getItem("token")
export const getServerToken = () => null

export function subscribeSession(listener) {
  listeners.add(listener)
  if (typeof window !== "undefined") window.addEventListener("storage", listener)
  return () => {
    listeners.delete(listener)
    if (typeof window !== "undefined") window.removeEventListener("storage", listener)
  }
}

export function saveSession({ token, userid }) {
  if (typeof token !== "string" || !token) throw new Error("로그인 응답을 확인할 수 없습니다.")
  localStorage.setItem("token", token)
  if (userid) localStorage.setItem("userid", userid)
  else localStorage.removeItem("userid")
  listeners.forEach(listener => listener())
}

export function clearSession() {
  localStorage.removeItem("token")
  localStorage.removeItem("userid")
  listeners.forEach(listener => listener())
}
