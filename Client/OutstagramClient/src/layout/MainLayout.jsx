import { Link, Outlet } from "react-router";

export default function MainLayout() {
  return (
    <div className="app-shell">
      <header className="site-header">
        <Link className="brand" to="/main">Outstagram<span>작은 일상을 나누는 공간</span></Link>
        <nav aria-label="주 메뉴"><Link to="/main">게시글</Link><Link to="/mypage">마이페이지</Link></nav>
      </header>
      <Outlet />
    </div>
  )
}
