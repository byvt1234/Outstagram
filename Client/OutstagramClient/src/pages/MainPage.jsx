import { useEffect, useState } from "react"
import { useNavigate } from "react-router"
import apiFetch, { readApiResponse } from "../api/apiClient"
import handleLogout from "../utils/logout"

export default function MainPage() {
  const navigate = useNavigate()
  const [keyword, setKeyword] = useState("")
  const [query, setQuery] = useState({ page: 1, size: 10, keyword: "", sort: "newest" })
  const [result, setResult] = useState(null)
  const [logoutState, setLogoutState] = useState({ pending: false, error: "" })
  const key = JSON.stringify(query)

  useEffect(() => {
    const controller = new AbortController()
    apiFetch({ path: `/posts?${new URLSearchParams(query)}`, options: { signal: controller.signal } })
      .then(readApiResponse)
      .then(data => {
        if (!controller.signal.aborted) setResult({ key, data: data.data })
      })
      .catch(error => {
        if (!controller.signal.aborted) setResult({ key, error: error.message })
      })
    return () => controller.abort()
  }, [query, key])

  const loading = result?.key !== key
  const data = loading ? null : result?.data
  return (
    <main>
      <h1>게시글 목록</h1>
      <form onSubmit={event => {
        event.preventDefault()
        setQuery(previous => ({ ...previous, page: 1, keyword: keyword.trim() }))
      }}>
        <input aria-label="검색어" placeholder="검색어를 입력하세요" value={keyword} onChange={event => setKeyword(event.target.value)} />
        <button type="submit">검색</button>
        <select aria-label="정렬" value={query.sort} onChange={event => setQuery(previous => ({ ...previous, page: 1, sort: event.target.value }))}>
          <option value="newest">최신순</option>
          <option value="latest">오래된순</option>
          <option value="mostViewed">조회수순</option>
        </select>
      </form>
      <button onClick={() => navigate("/mypage")}>마이페이지</button>
      <button disabled={logoutState.pending} onClick={async () => {
        setLogoutState({ pending: true, error: "" })
        try { await handleLogout({ navigate }) }
        catch (error) { setLogoutState({ pending: false, error: error.message }) }
      }}>{logoutState.pending ? "로그아웃 중..." : "로그아웃"}</button>
      {logoutState.error && <p role="alert">{logoutState.error}</p>}
      {loading && <p role="status">게시글을 불러오는 중입니다.</p>}
      {!loading && result?.error && <p role="alert">{result.error}</p>}
      {data && <>
        <ul className="post-list">
          {data.posts.map(post => <li key={post.postId} className="post-item">
            <button onClick={() => navigate(`/post/${post.postId}`)}>{post.title}</button>
            <p>작성자: {post.authorUserid}</p>
            <p>작성일: {new Date(post.createdAt).toLocaleString("ko-KR")}</p>
            <p>조회수: {post.viewCount}</p>
          </li>)}
        </ul>
        {data.posts.length === 0 && <p>게시글이 없습니다.</p>}
        <button disabled={query.page <= 1} onClick={() => setQuery(previous => ({ ...previous, page: previous.page - 1 }))}>이전</button>
        <span>{query.page}</span>
        <button disabled={!data.pagination.hasNext} onClick={() => setQuery(previous => ({ ...previous, page: previous.page + 1 }))}>다음</button>
      </>}
      <button onClick={() => navigate("/write")}>게시글 작성</button>
    </main>
  )
}
