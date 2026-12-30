import FileCleanup from "../103_models/file-cleanup.js"
import Post from "../103_models/post.js"
import { imageFilename, removeUpload, removePendingUpload } from "../102_utils/upload-files.js"

export async function queueImageCleanup(urls, session) {
  const filenames = [...new Set(urls.map(imageFilename).filter(Boolean))]
  if (filenames.length) await FileCleanup.insertMany(filenames.map(filename => ({ filename })), { session })
}

let running = false
export async function drainImageCleanup() {
  if (running) return
  running = true
  try {
    const jobs = await FileCleanup.find({ readyAt: { $lte: new Date() } }).sort({ updatedAt: 1 }).limit(100)
    for (const job of jobs) {
      try {
        await removePendingUpload(job.filename)
        // 같은 파일을 참조하는 게시글이 남아 있다면 파일을 보존한다.
        if (!await Post.exists({ imageUrls: `/uploads/posts/${job.filename}` })) await removeUpload(job.filename)
        await FileCleanup.deleteOne({ _id: job._id })
      } catch {
        await FileCleanup.updateOne({ _id: job._id }, { $inc: { attempts: 1 } })
      }
    }
  } catch {
    console.error("이미지 정리 작업을 처리하지 못했습니다. 다음 주기에 재시도합니다.")
  } finally { running = false }
}

export async function discardRequestUploads(req) {
  if (req.uploadsCommitted) return
  for (const file of req.files || []) {
    try {
      await removePendingUpload(file.filename)
      // 커밋 응답이 끊긴 경우에도 DB가 참조 중인 이미지는 지우지 않는다.
      if (await Post.exists({ imageUrls: `/uploads/posts/${file.filename}` })) continue
      await removeUpload(file.filename)
      await FileCleanup.deleteMany({ filename: file.filename, readyAt: { $gt: new Date() } })
    }
    catch {
      try { await queueImageCleanup([`/uploads/posts/${file.filename}`]) }
      catch { console.error("미완료 업로드 정리에 실패했습니다. 업로드 폴더 점검이 필요합니다.") }
    }
  }
}

export function startImageCleanup() {
  void drainImageCleanup()
  const timer = setInterval(() => { void drainImageCleanup() }, 60_000)
  timer.unref()
  return timer
}

// 파일 저장 전에 정리 예약을 남겨 업로드 도중 서버가 종료되어도 추후 회수한다.
export async function stageUpload(filename) {
  await FileCleanup.create({ filename, readyAt: new Date(Date.now() + 24 * 60 * 60 * 1000) })
}

export async function acceptRequestUploads(req) {
  req.uploadsCommitted = true
  const filenames = (req.files || []).map(file => file.filename)
  if (!filenames.length) return
  try { await FileCleanup.deleteMany({ filename: { $in: filenames }, readyAt: { $gt: new Date() } }) }
  catch { console.error("업로드 예약 해제 실패: 다음 정리 주기에 참조 여부를 확인합니다.") }
}
