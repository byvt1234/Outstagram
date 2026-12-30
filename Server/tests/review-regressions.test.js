import assert from "node:assert/strict"
import { afterEach, test, mock } from "node:test"
import express from "express"

Object.assign(process.env, {
  JWT_SECRET: "outstagram-regression-test-only-secret",
  JWT_EXPIRES_SEC: "3600",
  DB_HOST: "mongodb://127.0.0.1:27017/unused_test_database",
  BCRYPT_SALT_ROUNDS: "4",
})

const { default: jwt } = await import("jsonwebtoken")
const { default: User } = await import("../103_models/user.js")
const { default: Post } = await import("../103_models/post.js")
const { default: Comment } = await import("../103_models/comment.js")
const { default: mongoose } = await import("mongoose")
const { default: postsRouter } = await import("../01_router/posts.js")
const { default: commentsRouter } = await import("../01_router/comments.js")
const { default: usersRouter } = await import("../01_router/users.js")
const { isAuth } = await import("../02_middleware/auth.js")
const { errorHandler } = await import("../102_utils/api/error.middleware.js")

const userId = "507f1f77bcf86cd799439011"
const postId = "507f1f77bcf86cd799439012"
const commentId = "507f1f77bcf86cd799439013"
const token = jwt.sign({ id: userId }, process.env.JWT_SECRET, { expiresIn: 3600 })
afterEach(() => mock.restoreAll())

async function serve(t) {
  const app = express()
  app.use(express.json())
  app.get("/protected", isAuth, (req, res) => res.json({ id: req.id }))
  app.use("/api/posts", postsRouter)
  app.use("/api/comments", commentsRouter)
  app.use("/api/users", usersRouter)
  app.use(errorHandler)
  const server = await new Promise(resolve => {
    const instance = app.listen(0, "127.0.0.1", () => resolve(instance))
  })
  t.after(() => new Promise(resolve => { server.closeAllConnections(); server.close(resolve) }))
  return (path, options = {}) => fetch(`http://127.0.0.1:${server.address().port}${path}`, options)
}

function authenticatedUser() {
  mock.method(User, "findById", () => ({ select: async () => ({ _id: userId, userid: "tester" }) }))
  mock.method(mongoose, "startSession", async () => ({ withTransaction: work => work(), endSession: async () => {} }))
  mock.method(User, "updateOne", async () => ({ matchedCount: 1 }))
  mock.method(Post, "updateOne", async () => ({ matchedCount: 1 }))
}

function request(method, body) {
  return {
    method,
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  }
}

test("인증 헤더 누락·잘못된 토큰·만료 토큰은 401", async t => {
  const fetch = await serve(t)
  const expired = jwt.sign({ id: userId }, process.env.JWT_SECRET, { expiresIn: -1 })
  for (const headers of [{}, { Authorization: "Bearer invalid" }, { Authorization: `Bearer ${expired}` }]) {
    const response = await fetch("/protected", { headers })
    assert.equal(response.status, 401)
    assert.equal((await response.json()).success, false)
  }
})

test("유효한 인증은 사용자 정보를 전달하고 DB 장애는 500으로 전달", async t => {
  authenticatedUser()
  const fetch = await serve(t)
  const response = await fetch("/protected", request("GET"))
  assert.equal(response.status, 200)
  assert.equal((await response.json()).id, userId)
  User.findById.mock.restore()
  mock.method(User, "findById", () => ({ select: async () => { throw new Error("private database detail") } }))
  const failed = await fetch("/protected", request("GET"))
  assert.equal(failed.status, 500)
  assert.doesNotMatch(await failed.text(), /private database detail/)
})

test("빈 댓글·잘못된 ID·없는 게시글을 거부", async t => {
  authenticatedUser()
  mock.method(Post, "exists", async () => null)
  const create = mock.method(Comment, "create", async () => { throw new Error("must not save") })
  const fetch = await serve(t)
  assert.equal((await fetch(`/api/posts/${postId}/comments`, request("POST", { content: "   " }))).status, 400)
  assert.equal((await fetch("/api/posts/invalid/comments", request("POST", { content: "hello" }))).status, 400)
  assert.equal((await fetch(`/api/posts/${postId}/comments`, request("POST", { content: "hello" }))).status, 404)
  assert.equal(create.mock.callCount(), 0)
})

test("댓글 생성은 공백을 정리해 저장하고 본인 삭제 가능 상태 반환", async t => {
  authenticatedUser()
  mock.method(Post, "exists", async () => ({ _id: postId }))
  const create = mock.method(Comment, "create", async ([data]) => [{ _id: commentId, ...data, createdAt: new Date() }])
  const fetch = await serve(t)
  const response = await fetch(`/api/posts/${postId}/comments`, request("POST", { content: "  hello  " }))
  assert.equal(response.status, 201)
  assert.equal(create.mock.calls[0].arguments[0][0].content, "hello")
  assert.equal((await response.json()).data.deletable, true)
})

test("다른 작성자의 댓글은 삭제할 수 없고 본인 댓글 삭제는 빈 204", async t => {
  authenticatedUser()
  let author = "507f1f77bcf86cd799439099"
  mock.method(Comment, "findOne", () => ({ select: async () => ({ authorId: author }) }))
  const remove = mock.method(Comment, "deleteOne", async () => ({ deletedCount: 1 }))
  const fetch = await serve(t)
  assert.equal((await fetch(`/api/comments/${commentId}`, request("DELETE"))).status, 403)
  assert.equal(remove.mock.callCount(), 0)
  author = userId
  const response = await fetch(`/api/comments/${commentId}`, request("DELETE"))
  assert.equal(response.status, 204)
  assert.equal(await response.text(), "")
  assert.equal((await fetch("/api/comments/invalid", request("DELETE"))).status, 400)
})

test("회원정보 수정 실패는 응답을 종료하며 중복 이메일은 409", async t => {
  authenticatedUser()
  mock.method(User, "findByIdAndUpdate", () => ({ select: async () => { throw Object.assign(new Error("duplicate"), { code: 11000 }) } }))
  const fetch = await serve(t)
  assert.equal((await fetch("/api/users/me", request("PATCH", { email: "invalid" }))).status, 400)
  const response = await fetch("/api/users/me", request("PATCH", { email: "used@example.com" }))
  assert.equal(response.status, 409)
  assert.equal((await response.json()).success, false)
})

test("검색 정규식 문자를 문자 그대로 조회하고 목록 응답 필드를 유지", async t => {
  authenticatedUser()
  let condition
  const chain = { sort() { return this }, skip() { return this }, limit() { return this }, select: async () => [] }
  mock.method(Post, "find", query => { condition = query; return chain })
  mock.method(Post, "countDocuments", async () => 0)
  const fetch = await serve(t)
  const response = await fetch("/api/posts?keyword=%5Btest%5D&page=1&size=10", request("GET"))
  assert.equal(response.status, 200)
  assert.equal(condition.title.$regex, "\\[test\\]")
  assert.deepEqual((await response.json()).data.posts, [])
  assert.equal((await fetch("/api/posts?page=bad", request("GET"))).status, 400)
  assert.equal((await fetch("/api/posts?size=101", request("GET"))).status, 400)
})

test("이미지가 아닌 업로드는 서버 오류 대신 입력 오류로 응답", async t => {
  authenticatedUser()
  const fetch = await serve(t)
  const body = new FormData()
  body.set("title", "test")
  body.set("content", "test")
  body.set("images", new Blob(["plain text"], { type: "text/plain" }), "test.txt")
  const response = await fetch("/api/posts", { method: "POST", headers: { Authorization: `Bearer ${token}` }, body })
  assert.equal(response.status, 400)
  assert.match((await response.json()).message, /이미지/)
})
