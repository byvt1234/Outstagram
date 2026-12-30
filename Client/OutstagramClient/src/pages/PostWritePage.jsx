import { useEffect, useState } from "react"
import { useNavigate } from "react-router"
import { createPostApi } from "../api/post.js"
import { readApiResponse } from "../api/apiClient.js"

export default function PostWritePage() {
  const [title, setTitle] = useState("")
  const [content, setContent] = useState("")
  const [images, setImages] = useState([])
  const [previews, setPreviews] = useState([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState("")
  const navigate = useNavigate()

  useEffect(() => {
    const urls = images.map(file => URL.createObjectURL(file))
    Promise.resolve().then(() => setPreviews(urls))
    return () => urls.forEach(url => URL.revokeObjectURL(url))
  }, [images])

  async function handleSubmit(event) {
    event.preventDefault()
    if (loading) return
    if (!title.trim() || !content.trim()) { setError("제목과 내용을 입력해주세요."); return }
    setLoading(true)
    setError("")
    try {
      const data = new FormData()
      data.set("title", title.trim())
      data.set("content", content.trim())
      images.forEach(image => data.append("images", image))
      const result = await readApiResponse(await createPostApi(data))
      navigate(`/post/${result.data.postId}`)
    } catch (error) { setError(error.message) }
    finally { setLoading(false) }
  }

  return <main className="write-page">
    <h1>새 게시글</h1>
    <p className="intro">나누고 싶은 순간과 이야기를 남겨보세요.</p>
    {error && <p role="alert">{error}</p>}
    <form onSubmit={handleSubmit} className="write-form">
      <label htmlFor="post-title">제목</label>
      <input id="post-title" placeholder="제목을 입력하세요" value={title} onChange={event => setTitle(event.target.value)} />
      <label htmlFor="post-content">내용</label>
      <textarea id="post-content" placeholder="내용을 입력하세요" value={content} onChange={event => setContent(event.target.value)} />
      <div className="prview-container">
        {previews.map((url, index) => <div key={url} className="preview-item">
          <img src={url} alt={`첨부 이미지 ${index + 1}`} />
          <button type="button" aria-label={`이미지 ${index + 1} 제거`} className="remove-btn" onClick={() => setImages(previous => previous.filter((_, i) => i !== index))}>×</button>
        </div>)}
      </div>
      <label htmlFor="file-upload">이미지 첨부 <small>(PNG·JPEG·WebP, 최대 3개, 파일당 5MB)</small></label>
      <input id="file-upload" type="file" accept="image/png,image/jpeg,image/webp" multiple disabled={loading || images.length >= 3} onChange={event => {
        const files = Array.from(event.target.files)
        event.target.value = ""
        if (images.length + files.length > 3) { setError("이미지는 최대 3개까지 첨부할 수 있습니다."); return }
        if (files.some(file => !["image/png", "image/jpeg", "image/webp"].includes(file.type) || file.size > 5 * 1024 * 1024)) { setError("5MB 이하의 PNG, JPEG, WebP 이미지를 선택해주세요."); return }
        setError("")
        setImages(previous => [...previous, ...files])
      }} />
      <div className="bottom-bar">
        <button type="button" disabled={loading} onClick={() => navigate("/main")}>취소</button>
        <button type="submit" disabled={loading}>{loading ? "등록 중..." : "게시하기"}</button>
      </div>
    </form>
  </main>
}
