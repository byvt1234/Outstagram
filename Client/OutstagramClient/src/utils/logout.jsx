import { useNavigate } from "react-router"
import handleLogout from "./logout.js"

export default function Logout() {
  const navigate = useNavigate()
  return <button type="button" className="logoutButton" onClick={() => handleLogout({ navigate })}>로그아웃</button>
}
