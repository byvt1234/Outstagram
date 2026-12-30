import { readdir, lstat, mkdir, copyFile, writeFile } from "node:fs/promises"
import path from "node:path"
import { randomUUID } from "node:crypto"
import Post from "../103_models/post.js"
import FileCleanup from "../103_models/file-cleanup.js"
import { uploadRoot } from "../102_utils/upload-files.js"
import { queueImageCleanup, drainImageCleanup } from "./file-cleanup.js"

const managedName = /^\[[^\]\\/\x00-\x1f]+\]_\[USER_[a-f\d]{24}\]_[a-f\d]{8}-[a-f\d]{4}-[a-f\d]{4}-[a-f\d]{4}-[a-f\d]{12}(?:\.[a-z\d]{1,10})?$/i
const DAY = 24 * 60 * 60 * 1000

// 기본값은 조회 전용. 최근 파일, 임의 파일, 심볼릭 링크, DB 참조 파일은 보존한다.
export async function collectOrphanUploads({ apply = false, now = Date.now() } = {}) {
  const root = uploadRoot()
  let entries
  try { entries = await readdir(root, { withFileTypes: true }) }
  catch (error) { if (error.code === "ENOENT") return { candidates: [], queued: [], backupDir: null }; throw error }
  const candidates = []
  for (const entry of entries) {
    if (!entry.isFile() || !managedName.test(entry.name)) continue
    const info = await lstat(path.join(root, entry.name))
    if (!info.isFile() || now - Math.max(info.mtimeMs, info.ctimeMs) < DAY) continue
    const url = `/uploads/posts/${entry.name}`
    if (await Post.exists({ imageUrls: url }) || await FileCleanup.exists({ filename: entry.name })) continue
    candidates.push(entry.name)
  }
  if (!apply || !candidates.length) return { candidates, queued: [], backupDir: null }
  const backupDir = path.join(root, ".orphan-backup", randomUUID())
  await mkdir(backupDir, { recursive: true })
  const queued = []
  for (const filename of candidates) {
    if (await Post.exists({ imageUrls: `/uploads/posts/${filename}` }) || await FileCleanup.exists({ filename })) continue
    await copyFile(path.join(root, filename), path.join(backupDir, filename))
    // 원본을 정리하기 전에 복구용 파일과 목록을 남긴다.
    await writeFile(path.join(backupDir, "manifest.json"), JSON.stringify({ createdAt: new Date().toISOString(), files: [...queued, filename] }, null, 2))
    await queueImageCleanup([`/uploads/posts/${filename}`])
    queued.push(filename)
  }
  await drainImageCleanup()
  return { candidates, queued, backupDir }
}
