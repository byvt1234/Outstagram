import apiFetch, { readApiResponse } from "../api/apiClient.js"
import { clearSession } from "./authSession.js"

export default async function handleLogout({ navigate }) {
  if (localStorage.getItem("token")) {
    const response = await apiFetch({ path: "/auth/logout", options: { method: "POST" } })
    if (response.status !== 401) await readApiResponse(response)
  }
  clearSession()
  navigate("/", { replace: true })
}
