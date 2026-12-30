export default function handleLogout({ navigate }) {
  localStorage.removeItem("token")
  localStorage.removeItem("userid")
  navigate("/", { replace: true })
}
