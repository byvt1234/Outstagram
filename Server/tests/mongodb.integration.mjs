import assert from "node:assert/strict"
import { test, mock } from "node:test"
import { mkdtemp, readdir, access, rm, mkdir, rmdir, writeFile, readFile, utimes } from "node:fs/promises"
import { tmpdir } from "node:os"
import path from "node:path"
import { randomUUID } from "node:crypto"

if (!process.env.TEST_MONGODB_URI) throw new Error("별도 테스트 MongoDB의 TEST_MONGODB_URI가 필요합니다.")
const root = await mkdtemp(path.join(tmpdir(), "outstagram-test-"))
const listUploads = async () => (await readdir(root)).filter(name => !name.startsWith("."))
Object.assign(process.env, {
  JWT_SECRET: "outstagram-integration-only", JWT_EXPIRES_SEC: "3600", BCRYPT_SALT_ROUNDS: "4",
  DB_HOST: process.env.TEST_MONGODB_URI, MULTER_UPLOAD_DIR: root,
  LOGIN_LIMIT_WINDOW_MS: "500", LOGIN_LIMIT_ATTEMPTS: "2", LOGIN_LIMIT_IP_ATTEMPTS: "6",
})
const { default: mongoose } = await import("mongoose")
const { createApp } = await import("../create-app.js")
const { default: User } = await import("../103_models/user.js")
const { default: Post } = await import("../103_models/post.js")
const { default: Comment } = await import("../103_models/comment.js")
const { default: Bookmark } = await import("../103_models/bookmark.js")
const { default: FileCleanup } = await import("../103_models/file-cleanup.js")
const { drainImageCleanup, stageUpload } = await import("../04_service/file-cleanup.js")
const { imageFilename, removeUpload } = await import("../102_utils/upload-files.js")
const { default: sharp } = await import("sharp")
const { collectOrphanUploads } = await import("../04_service/orphan-uploads.js")
const { createUUIDFileName } = await import("../102_utils/crypto.js")

test("실제 MongoDB: CRUD·이미지 정리·회원탈퇴·트랜잭션 롤백", async t => {
  const dbName = `outstagram_test_${randomUUID().replaceAll("-", "").slice(0, 16)}`
  let server
  t.after(async () => {
    mock.restoreAll()
    if (server) await new Promise(resolve => { server.closeAllConnections(); server.close(resolve) })
    try {
      if (mongoose.connection.readyState === 1 && mongoose.connection.name === dbName && dbName.startsWith("outstagram_test_")) await mongoose.connection.dropDatabase()
    } finally { await mongoose.disconnect() }
    assert.equal(path.dirname(root), tmpdir())
    assert.ok(path.basename(root).startsWith("outstagram-test-"))
    await rm(root, { recursive: true, force: true })
  })
  await mongoose.connect(process.env.TEST_MONGODB_URI, { dbName, serverSelectionTimeoutMS: 8000 })
  const hello = await mongoose.connection.db.admin().command({ hello: 1 })
  assert.ok(hello.setName || hello.msg === "isdbgrid", "replica set이 필요합니다.")
  await Promise.all([User.init(), Post.init(), Comment.init(), Bookmark.init(), FileCleanup.init()])
  server = await new Promise(resolve => { const s = createApp().listen(0, "127.0.0.1", () => resolve(s)) })
  const base = `http://127.0.0.1:${server.address().port}/api`
  async function call(route, { token, body, method = "GET" } = {}) {
    const headers = token ? { Authorization: `Bearer ${token}` } : {}
    if (body && !(body instanceof FormData)) headers["Content-Type"] = "application/json"
    const res = await fetch(`${base}${route}`, { method, headers, body: body instanceof FormData ? body : body ? JSON.stringify(body) : undefined })
    return { status: res.status, data: res.status === 204 ? null : await res.json() }
  }
  const password = "Review123!"
  async function signup(userid) {
    assert.equal((await call("/auth/signup", { method: "POST", body: { userid, password, name: userid, nickName: userid, email: `${userid}@example.com` } })).status, 201)
    const login = await call("/auth/login", { method: "POST", body: { userid, password } })
    assert.equal(login.status, 200)
    return login.data.token
  }
  const a = await signup("reviewa"), b = await signup("reviewb")
  const uidA = (await User.findOne({ userid: "reviewa" }))._id, uidB = (await User.findOne({ userid: "reviewb" }))._id
  const png = await sharp({ create: { width: 8, height: 8, channels: 3, background: "#aabbcc" } }).png().toBuffer()
  function form(title = "통합 검증", image = true) {
    const data = new FormData()
    data.set("title", title); data.set("content", "실제 MongoDB 통합 확인")
    if (image) data.set("images", new Blob([png], { type: "image/png" }), "review.png")
    return data
  }
  async function create(token, title) {
    const result = await call("/posts", { token, method: "POST", body: form(title) })
    assert.equal(result.status, 201)
    return result.data.data.postId
  }
  let postA, postB
  await t.test("가입·로그인·프로필·검색과 실패한 업로드 정리", async () => {
    assert.equal((await call("/auth/me", { token: a })).status, 200)
    assert.equal((await call("/users/me", { token: a, method: "PATCH", body: { name: "수정 사용자" } })).status, 200)
    assert.equal((await call("/posts", { token: a, method: "POST", body: form(" ") })).status, 400)
    assert.deepEqual(await listUploads(), [])
    postA = await create(a, "작성자 A [테스트]")
    postB = await create(b, "작성자 B")
    const uploaded = imageFilename((await Post.findById(postA)).imageUrls[0])
    const imageResponse = await fetch(`${base.slice(0, -4)}/uploads/posts/${encodeURIComponent(uploaded)}`)
    assert.equal(imageResponse.status, 200)
    assert.match(imageResponse.headers.get("content-type"), /image\/webp/)
    assert.equal(imageResponse.headers.get("x-content-type-options"), "nosniff")
    assert.equal((await sharp(Buffer.from(await imageResponse.arrayBuffer())).metadata()).format, "webp")
    const result = await call("/posts?keyword=%5B%ED%85%8C%EC%8A%A4%ED%8A%B8%5D", { token: a })
    assert.equal(result.data.data.posts.length, 1)
    assert.equal(result.data.data.posts[0].postId, postA)
  })
  await t.test("권한 없는 수정 업로드 정리·이미지 교체", async () => {
    const before = await listUploads()
    const invalid = form("권한 없음", false)
    invalid.set("newImages", new Blob([png], { type: "image/png" }), "new.png")
    assert.equal((await call(`/posts/${postA}`, { token: b, method: "PATCH", body: invalid })).status, 403)
    assert.deepEqual(await listUploads(), before)
    const old = (await Post.findById(postA)).imageUrls[0]
    const update = form("제목 수정", false)
    update.set("existingImageUrls", "[]")
    update.set("newImages", new Blob([png], { type: "image/png" }), "new.png")
    assert.equal((await call(`/posts/${postA}`, { token: a, method: "PATCH", body: update })).status, 200)
    await assert.rejects(access(path.join(root, imageFilename(old))))
    assert.equal((await listUploads()).length, 2)
    assert.equal(await FileCleanup.countDocuments(), 0)
  })
  await t.test("이미지 수정 실패 시 기존 DB·파일 보존 및 새 업로드 정리", async () => {
    const before = await Post.findById(postA).lean()
    const files = await listUploads()
    const update = form("저장 실패", false)
    update.set("existingImageUrls", "[]")
    update.set("newImages", new Blob([png], { type: "image/png" }), "new.png")
    const fail = mock.method(FileCleanup, "insertMany", async () => { throw new Error("image rollback test") })
    const response = await call(`/posts/${postA}`, { token: a, method: "PATCH", body: update })
    fail.mock.restore()
    assert.equal(response.status, 500)
    assert.equal((await Post.findById(postA)).title, before.title)
    assert.deepEqual((await Post.findById(postA)).imageUrls, before.imageUrls)
    assert.deepEqual(await listUploads(), files)
    assert.equal(await FileCleanup.countDocuments(), 0)
  })
  await t.test("파일 삭제 실패 재시도·경로 제한·참조 파일 보존", async () => {
    assert.equal(imageFilename("/uploads/posts/../outside"), null)
    await assert.rejects(removeUpload("../outside", root))
    const image = imageFilename((await Post.findById(postB)).imageUrls[0])
    await FileCleanup.create({ filename: image })
    await drainImageCleanup()
    await access(path.join(root, image))
    await mkdir(path.join(root, "retry-directory"))
    await FileCleanup.create({ filename: "retry-directory" })
    await drainImageCleanup()
    assert.equal((await FileCleanup.findOne({ filename: "retry-directory" })).attempts, 1)
    await rmdir(path.join(root, "retry-directory"))
    await drainImageCleanup()
    assert.equal(await FileCleanup.countDocuments(), 0)
  })
  await t.test("댓글·북마크 생성과 중복·작성자 권한", async () => {
    const comment = await call(`/posts/${postA}/comments`, { token: b, method: "POST", body: { content: "B가 남긴 댓글" } })
    assert.equal(comment.status, 201)
    assert.equal((await call(`/comments/${comment.data.data.commentId}`, { token: a, method: "DELETE" })).status, 403)
    assert.equal((await call(`/posts/${postA}/bookmarks`, { token: b, method: "POST" })).status, 201)
    assert.equal((await call(`/posts/${postA}/bookmarks`, { token: b, method: "POST" })).status, 409)
    await call(`/posts/${postB}/comments`, { token: a, method: "POST", body: { content: "A가 남긴 댓글" } })
    await call(`/posts/${postB}/bookmarks`, { token: a, method: "POST" })
    await call(`/posts/${postB}/comments`, { token: b, method: "POST", body: { content: "보존 댓글" } })
    await call(`/posts/${postB}/bookmarks`, { token: b, method: "POST" })
  })
  await t.test("중단된 업로드는 유예 시간 후 회수", async () => {
    await stageUpload("interrupted.png")
    await writeFile(path.join(root, "interrupted.png"), png)
    await drainImageCleanup()
    await access(path.join(root, "interrupted.png"))
    await FileCleanup.updateOne({ filename: "interrupted.png" }, { readyAt: new Date(0) })
    await drainImageCleanup()
    await assert.rejects(access(path.join(root, "interrupted.png")))
    assert.equal(await FileCleanup.countDocuments(), 0)
  })
  await t.test("탈퇴 실패 시 DB·파일 보존 및 트랜잭션 롤백", async () => {
    assert.equal((await call("/users/me", { token: a, method: "DELETE", body: { password: "wrong" } })).status, 400)
    const counts = await Promise.all([User.countDocuments(), Post.countDocuments(), Comment.countDocuments(), Bookmark.countDocuments()])
    const files = await listUploads()
    const fail = mock.method(FileCleanup, "insertMany", async () => { throw new Error("rollback test") })
    const response = await call("/users/me", { token: a, method: "DELETE", body: { password } })
    fail.mock.restore()
    assert.equal(response.status, 500)
    assert.deepEqual(await Promise.all([User.countDocuments(), Post.countDocuments(), Comment.countDocuments(), Bookmark.countDocuments()]), counts)
    assert.deepEqual(await listUploads(), files)
  })
  await t.test("탈퇴 후 연관 데이터·이미지 제거 및 타인 데이터 보존", async () => {
    assert.equal((await call("/users/me", { token: a, method: "DELETE", body: { password } })).status, 200)
    assert.equal(await User.countDocuments({ _id: uidA }), 0)
    assert.equal(await Post.countDocuments({ authorId: uidA }), 0)
    assert.equal(await Comment.countDocuments({ $or: [{ authorId: uidA }, { postId: postA }] }), 0)
    assert.equal(await Bookmark.countDocuments({ $or: [{ userId: uidA }, { postId: postA }] }), 0)
    assert.equal(await User.countDocuments({ _id: uidB }), 1)
    assert.equal(await Post.countDocuments({ _id: postB }), 1)
    assert.equal(await Comment.countDocuments({ postId: postB }), 1)
    assert.equal(await Bookmark.countDocuments({ postId: postB }), 1)
    assert.equal((await listUploads()).length, 1)
    assert.equal((await call("/auth/me", { token: a })).status, 401)
  })
  await t.test("탈퇴와 생성 요청이 겹쳐도 고아 데이터가 남지 않음", async () => {
    const c = await signup("reviewrace")
    const uidC = (await User.findOne({ userid: "reviewrace" }))._id
    const requests = Array.from({ length: 3 }, (_, i) => [
      call("/posts", { token: c, method: "POST", body: form(`동시 작성 ${i}`, false) }),
      call(`/posts/${postB}/comments`, { token: c, method: "POST", body: { content: "동시 댓글" } }),
      call(`/posts/${postB}/bookmarks`, { token: c, method: "POST" }),
    ]).flat()
    const deletion = call("/users/me", { token: c, method: "DELETE", body: { password } })
    const results = await Promise.all(requests)
    assert.ok(results.every(result => [201, 401, 409].includes(result.status)), JSON.stringify(results))
    assert.equal((await deletion).status, 200)
    assert.equal(await User.countDocuments({ _id: uidC }), 0)
    assert.equal(await Post.countDocuments({ authorId: uidC }), 0)
    assert.equal(await Comment.countDocuments({ authorId: uidC }), 0)
    assert.equal(await Bookmark.countDocuments({ userId: uidC }), 0)
  })
  await t.test("게시글 삭제 시 댓글·북마크·이미지 정리", async () => {
    assert.equal((await call(`/posts/${postB}`, { token: b, method: "DELETE" })).status, 204)
    assert.equal(await Comment.countDocuments(), 0)
    assert.equal(await Bookmark.countDocuments(), 0)
    assert.equal(await Post.countDocuments(), 0)
    assert.deepEqual(await listUploads(), [])
  })
  await t.test("위장·손상·SVG 이미지 거부와 임시 파일 정리", async () => {
    for (const [bytes, type] of [[Buffer.from("<svg onload='alert(1)'/>"), "image/png"], [png.subarray(0, 20), "image/png"], [png, "image/jpeg"], [Buffer.from("<svg/>"), "image/svg+xml"]]) {
      const body = form("가짜 이미지", false)
      body.set("images", new Blob([bytes], { type }), "fake.png")
      assert.equal((await call("/posts", { token: b, method: "POST", body })).status, 400)
      assert.deepEqual(await listUploads(), [])
      assert.deepEqual(await readdir(path.join(root, ".incoming")), [])
    }
    assert.equal(await FileCleanup.countDocuments(), 0)
  })
  await t.test("가입 토큰과 서버 로그아웃·재로그인", async () => {
    const signupResult = await call("/auth/signup", { method: "POST", body: { userid: "reviewauth", password, name: "인증 검증", nickName: "auth", email: "reviewauth@example.com" } })
    const original = signupResult.data.token
    assert.equal(typeof original, "string")
    assert.equal((await call("/auth/me", { token: original })).status, 200)
    const second = (await call("/auth/login", { method: "POST", body: { userid: "reviewauth", password } })).data.token
    assert.equal((await call("/auth/logout", { token: original, method: "POST" })).status, 204)
    assert.equal((await call("/auth/me", { token: original })).status, 401)
    assert.equal((await call("/auth/me", { token: second })).status, 401)
    const fresh = await call("/auth/login", { method: "POST", body: { userid: "reviewauth", password } })
    assert.equal(fresh.status, 200)
    assert.equal((await call("/auth/me", { token: fresh.data.token })).status, 200)
  })
  await t.test("반복 로그인 실패 제한과 시간 경과 후 복구", async () => {
    for (let i = 0; i < 2; i++) assert.equal((await call("/auth/login", { method: "POST", body: { userid: "reviewauth", password: "wrong" } })).status, 401)
    const limited = await fetch(`${base}/auth/login`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ userid: "reviewauth", password }) })
    assert.equal(limited.status, 429)
    assert.ok(Number(limited.headers.get("retry-after")) > 0)
    await new Promise(resolve => setTimeout(resolve, 550))
    assert.equal((await call("/auth/login", { method: "POST", body: { userid: "reviewauth", password } })).status, 200)
  })
  await t.test("기존 고아 파일 조회·백업 후 정리와 보존 대상 구분", async () => {
    const orphan = createUUIDFileName({ originalName: "old.png", userId: uidB })
    const recent = createUUIDFileName({ originalName: "recent.png", userId: uidB })
    const referenced = createUUIDFileName({ originalName: "keep.png", userId: uidB })
    const reserved = createUUIDFileName({ originalName: "reserved.png", userId: uidB })
    for (const name of [orphan, recent, referenced, reserved, "notes.txt"]) await writeFile(path.join(root, name), png)
    const now = Date.now() + 2 * 24 * 60 * 60 * 1000
    await utimes(path.join(root, recent), new Date(now), new Date(now))
    await Post.create({ authorId: uidB, authorUserid: "reviewb", title: "보존 게시글", content: "보존", imageUrls: [`/uploads/posts/${referenced}`] })
    await stageUpload(reserved)
    const preview = await collectOrphanUploads({ now })
    assert.deepEqual(preview.candidates, [orphan])
    await access(path.join(root, orphan))
    const applied = await collectOrphanUploads({ apply: true, now })
    assert.deepEqual(applied.queued, [orphan])
    await assert.rejects(access(path.join(root, orphan)))
    assert.deepEqual(await readFile(path.join(applied.backupDir, orphan)), png)
    for (const name of [recent, referenced, reserved, "notes.txt"]) await access(path.join(root, name))
    assert.deepEqual((JSON.parse(await readFile(path.join(applied.backupDir, "manifest.json")))).files, [orphan])
  })
})
