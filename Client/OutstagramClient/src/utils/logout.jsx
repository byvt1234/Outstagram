import { useNavigate } from "react-router"
import handleLogout from "./logout.js"
import { useState } from "react"

export default function Logout() {
  const navigate = useNavigate()
  const [error, setError] = useState("")
  return <><button type="button" className="logoutButton" onClick={() => handleLogout({ navigate }).catch(error => setError(error.message))}>로그아웃</button>{error && <p role="alert">{error}</p>}</>
}
