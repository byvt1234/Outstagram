import path from "node:path"
import { unlink } from "node:fs/promises"
import { config } from "../config.js"

export const uploadRoot = () => path.resolve(config.host.multerUploadDir)
export const pendingUploadRoot = () => path.join(uploadRoot(), ".incoming")

export function imageFilename(url) {
  if (typeof url !== "string" || !url.startsWith("/uploads/posts/")) return null
  const name = url.slice("/uploads/posts/".length)
  if (!name || name === "." || name === ".." || /[\\/\x00-\x1f:]/.test(name) || name.includes("%")) return null
  return name
}

// DB의 URL을 그대로 파일 경로로 사용하지 않고 업로드 폴더의 직계 파일만 다룬다.
export async function removeUpload(filename, root = uploadRoot()) {
  if (imageFilename(`/uploads/posts/${filename}`) !== filename) throw new Error("Invalid upload filename")
  const target = path.resolve(root, filename)
  if (path.dirname(target) !== path.resolve(root)) throw new Error("Invalid upload path")
  try { await unlink(target) }
  catch (error) { if (error.code !== "ENOENT") throw error }
}

export async function removePendingUpload(filename) {
  await removeUpload(filename, pendingUploadRoot())
}
