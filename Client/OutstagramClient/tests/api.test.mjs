import assert from "node:assert/strict"
import { afterEach, mock, test } from "node:test"

const storage = new Map()
globalThis.localStorage = {
  getItem: key => storage.get(key) ?? null,
  setItem: (key, value) => storage.set(key, value),
  removeItem: key => storage.delete(key),
}
const { default: apiFetch, readApiResponse } = await import("../src/api/apiClient.js")
const { postComment, deleteComment } = await import("../src/api/comments.js")
const { changeBookmarkedState } = await import("../src/api/bookmarks.js")
const { updatePost } = await import("../src/api/post.js")
afterEach(() => { mock.restoreAll(); storage.clear() })

test("JSON 인증 헤더와 FormData boundary를 올바르게 처리", async () => {
  storage.set("token", "test-token")
  const fetch = mock.method(globalThis, "fetch", async () => new Response("{}"))
  await apiFetch({ path: "/comments", options: { method: "POST", body: "{}" } })
  const jsonHeaders = fetch.mock.calls[0].arguments[1].headers
  assert.equal(jsonHeaders.get("Content-Type"), "application/json")
  assert.equal(jsonHeaders.get("Authorization"), "Bearer test-token")
  await apiFetch({ path: "/posts", options: { method: "POST", body: new FormData() } })
  assert.equal(fetch.mock.calls[1].arguments[1].headers.has("Content-Type"), false)
})

test("서버 오류·비JSON 오류·204를 구분", async () => {
  await assert.rejects(readApiResponse(new Response(JSON.stringify({ message: "권한 없음" }), { status: 403 })), /권한 없음/)
  await assert.rejects(readApiResponse(new Response("bad gateway", { status: 502 })), /502/)
  assert.equal(await readApiResponse(new Response(null, { status: 204 })), null)
})

test("빈 댓글은 전송하지 않고 작성 실패를 호출자에게 전달", async () => {
  const fetch = mock.method(globalThis, "fetch", async () => new Response(JSON.stringify({ message: "저장 실패" }), { status: 500 }))
  await assert.rejects(postComment({ postId: "p", comment: "  " }), /댓글 내용/)
  assert.equal(fetch.mock.callCount(), 0)
  await assert.rejects(postComment({ postId: "p", comment: "hello" }), /저장 실패/)
})

test("북마크 실패 시 화면 상태를 변경하지 않음", async () => {
  mock.method(globalThis, "fetch", async () => new Response(JSON.stringify({ message: "거절" }), { status: 403 }))
  let changed = false
  await assert.rejects(changeBookmarkedState({ postId: "p", isBookmarkedCurrent: false, setBookmarked: () => { changed = true } }), /거절/)
  assert.equal(changed, false)
})

test("댓글 삭제 204는 JSON 파싱 없이 성공하고 수정 실패는 전달", async () => {
  const fetch = mock.method(globalThis, "fetch", async () => new Response(null, { status: 204 }))
  await deleteComment({ commentId: "c" })
  fetch.mock.restore()
  mock.method(globalThis, "fetch", async () => new Response(JSON.stringify({ message: "수정 실패" }), { status: 403 }))
  await assert.rejects(updatePost({ postId: "p", title: "t", content: "c", existingImageUrls: [], newImages: [] }), /수정 실패/)
})
