import { useEffect, useState } from "react"
import { Navigate, Outlet, useLocation } from "react-router"
import constRole from "./role"
import apiFetch from "../api/apiClient"
import useSessionToken from "../utils/useSessionToken"
import { clearSession } from "../utils/authSession"

export default function Auth({ role, children }) {
  const { pathname } = useLocation()
  const token = useSessionToken()
  const [result, setResult] = useState(null)

  useEffect(() => {
    if (role === constRole.PUBLIC || !token) return
    const controller = new AbortController()
    apiFetch({ path: "/auth/me", options: { signal: controller.signal } })
      .then(response => {
        if (controller.signal.aborted) return
        if (response.status === 401) {
          clearSession()
        }
        setResult({ pathname, token, loggedIn: response.ok, unavailable: !response.ok && response.status !== 401 })
      })
      .catch(() => {
        if (!controller.signal.aborted) setResult({ pathname, token, loggedIn: false, unavailable: true })
      })
    return () => controller.abort()
  }, [pathname, token, role])

  if (role === constRole.PUBLIC) return children || <Outlet />
  if (!token) return role === constRole.LOGIN ? <Navigate to="/" replace /> : children || <Outlet />
  if (result?.pathname !== pathname || result?.token !== token) return <p>로그인 상태를 확인하고 있습니다.</p>
  if (result.unavailable) return <p role="alert">서버에 연결하지 못했습니다. 잠시 후 새로고침해주세요.</p>
  if (role === constRole.GUEST && result.loggedIn) return <Navigate to="/main" replace />
  if (role === constRole.LOGIN && !result.loggedIn) return <Navigate to="/" replace />
  return children || <Outlet />
}
