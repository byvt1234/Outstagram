import { useEffect, useState } from "react"
import { useNavigate, useParams } from "react-router"
import { fetchPost, updatePost } from "../api/post"
import { fetchComments, postComment, deleteComment } from "../api/comments"
import { changeBookmarkedState } from "../api/bookmarks"
import Bookmark from "../components/Bookmark"
import config from "../utils/config"
import apiFetch, { readApiResponse } from "../api/apiClient"

export default function PostDetailPage() {
  const { postId } = useParams()
  const navigate = useNavigate()
  const [loaded, setLoaded] = useState(null)
  const [error, setError] = useState("")
  const [pending, setPending] = useState("")
  const [commentInput, setCommentInput] = useState("")
  const [edit, setEdit] = useState(null)
  const [previews, setPreviews] = useState([])
  const post = loaded?.postId === postId ? loaded.post : null
  const comments = loaded?.postId === postId ? loaded.comments : []

  useEffect(() => {
    const controller = new AbortController()
    Promise.all([
      fetchPost({ postId, signal: controller.signal }),
      fetchComments({ postId, signal: controller.signal }),
    ]).then(([post, comments]) => {
      if (!controller.signal.aborted) setLoaded({ postId, post, comments })
    }).catch(error => {
      if (!controller.signal.aborted) setLoaded({ postId, error: error.message, comments: [] })
    })
    return () => controller.abort()
  }, [postId])

  useEffect(() => {
    const urls = (edit?.newImages || []).map(file => URL.createObjectURL(file))
    // 미리보기 URL은 파일 변경 후 준비하고 이전 URL은 해제한다.
    Promise.resolve().then(() => setPreviews(urls))
    return () => urls.forEach(url => URL.revokeObjectURL(url))
  }, [edit?.newImages])

  async function perform(action, work) {
    if (pending) return
    setPending(action)
    setError("")
    try { await work() }
    catch (error) { setError(error.message) }
    finally { setPending("") }
  }

  if (loaded?.postId !== postId) return <p role="status">게시글을 불러오는 중입니다.</p>
  if (!post) return <div><p role="alert">{loaded.error || "게시글을 찾을 수 없습니다."}</p><button onClick={() => navigate("/main")}>목록으로</button></div>

  return <main>
    <button onClick={() => navigate("/main")}>목록으로</button>
    {error && <p role="alert">{error}</p>}
    <div id="post-container">
      <div id="post-author-container">
        <img src={config.settings.userDefaultImageSrc} alt="사용자 아이콘" />
        <h3>작성자 아이디: {post.author?.userid}</h3>
        <button aria-label="북마크" aria-pressed={post.bookmarked} disabled={!!pending} onClick={() => perform("bookmark", () => changeBookmarkedState({
          postId, isBookmarkedCurrent: post.bookmarked,
          setBookmarked: bookmarked => setLoaded(previous => ({ ...previous, post: { ...previous.post, bookmarked } })),
        }))}><Bookmark active={post.bookmarked} /></button>
      </div>
      <div id="post-img-container">
        {post.imageUrls?.map(url => <img key={url} src={`${config.host.origin}${url}`} alt="게시글 이미지" />)}
      </div>
      {post.editable && <div id="post-owner-selection">
        <button disabled={!!pending} onClick={() => {
          setError("")
          setEdit(edit ? null : { title: post.title, content: post.content, existingImageUrls: [...post.imageUrls], newImages: [] })
        }}>{edit ? "수정 취소하기" : "수정하기"}</button>
        <button disabled={!!pending} onClick={() => perform("delete", async () => {
          await readApiResponse(await apiFetch({ path: `/posts/${postId}`, options: { method: "DELETE" } }))
          navigate("/main")
        })}>삭제하기</button>
      </div>}
      {edit ? <form id="editing-space" onSubmit={event => {
        event.preventDefault()
        if (!edit.title.trim() || !edit.content.trim()) { setError("제목과 내용을 입력해주세요."); return }
        perform("edit", async () => {
          await updatePost({ postId, ...edit, title: edit.title.trim(), content: edit.content.trim() })
          const updated = await fetchPost({ postId })
          setLoaded(previous => ({ ...previous, post: updated }))
          setEdit(null)
        })
      }}>
        <input aria-label="제목" value={edit.title} onChange={event => setEdit(previous => ({ ...previous, title: event.target.value }))} />
        <textarea aria-label="내용" value={edit.content} onChange={event => setEdit(previous => ({ ...previous, content: event.target.value }))} />
        {edit.existingImageUrls.map(url => <div key={url}>
          <img src={`${config.host.origin}${url}`} alt="기존 이미지" />
          <button type="button" onClick={() => setEdit(previous => ({ ...previous, existingImageUrls: previous.existingImageUrls.filter(item => item !== url) }))}>이미지 삭제</button>
        </div>)}
        <label htmlFor="edit-images">새 이미지 (PNG·JPEG·WebP, 파일당 5MB)</label>
        <input id="edit-images" aria-label="새 이미지" type="file" accept="image/png,image/jpeg,image/webp" multiple onChange={event => {
          const files = Array.from(event.target.files)
          if (files.some(file => !["image/png", "image/jpeg", "image/webp"].includes(file.type) || file.size > 5 * 1024 * 1024)) { setError("5MB 이하의 PNG, JPEG, WebP 이미지를 선택해주세요."); return }
          if (edit.existingImageUrls.length + files.length > 3) { setError("이미지는 최대 3개까지 등록할 수 있습니다."); return }
          setEdit(previous => ({ ...previous, newImages: files }))
        }} />
        {previews.map(url => <img key={url} src={url} alt="새 이미지 미리보기" />)}
        <button disabled={!!pending}>수정 저장</button>
      </form> : <div id="content-space">
        <h1>{post.title}</h1><p>{post.content}</p><p>{post.updatedAt || post.createdAt}</p>
      </div>}
      <section id="post-comments-container">
        <form onSubmit={event => {
          event.preventDefault()
          perform("comment", async () => {
            const created = await postComment({ postId, comment: commentInput })
            setLoaded(previous => ({ ...previous, comments: [...previous.comments, { ...created, deletable: true }] }))
            setCommentInput("")
          })
        }}>
          <input aria-label="댓글" placeholder="댓글을 작성하세요" value={commentInput} onChange={event => setCommentInput(event.target.value)} />
          <button disabled={!!pending}>댓글 작성</button>
        </form>
        {comments.map(comment => <div key={comment.commentId}>
          <h5>작성자: {comment.author?.userid}</h5><p>{comment.content}</p>
          {comment.deletable && <button disabled={!!pending} onClick={() => perform("comment-delete", async () => {
            await deleteComment({ commentId: comment.commentId })
            setLoaded(previous => ({ ...previous, comments: previous.comments.filter(item => item.commentId !== comment.commentId) }))
          })}>댓글 삭제하기</button>}
          <p>작성일: {comment.createdAt}</p>
        </div>)}
      </section>
    </div>
  </main>
}
