// multipart/form-data를 처리하기 위한 파일

// 설정을 위해 
// - 파일 저장 위치
// - 파일명 생성 규칙
// - 파일 개수 제한
// - 파일 크기 제한
// - 이미지 파일만 허용할지 등 설정

import multer from "multer"
import { createUUIDFileName } from "../102_utils/crypto.js"
import { config } from "../config.js"
import { mkdir } from "node:fs"
import { ApiError } from "../102_utils/api/ApiError.js"
import { stageUpload } from "../04_service/file-cleanup.js"
import { pendingUploadRoot, uploadRoot, removePendingUpload } from "../102_utils/upload-files.js"
import { writeFile } from "node:fs/promises"
import path from "node:path"
import sharp from "sharp"

// multer() 설정 시에 메모리에 적재하지 않고 그대로 디스크게 저장하는 경우 경로와 파일 이름을 저장해주는 두 함수 생성해주기
const storage = multer.diskStorage({
  destination(req, file, cb) {
    mkdir(pendingUploadRoot(), { recursive: true }, error => cb(error, pendingUploadRoot()))
  },

  filename(req, file, cb) {
    const filename = createUUIDFileName({ originalName: "image.webp", userId: req.id })
    stageUpload(filename).then(() => cb(null, filename), cb)
  }
})

// 파일 받는 경우에 특정 조건을 만족시키는 Content-Type 파일만 받게 설정하기
const fileFilter = (req, file, cb) => {
  if (["image/png", "image/jpeg", "image/webp"].includes(file.mimetype)) {
    return cb(null, true)
  }
  
  cb(new ApiError(400, "PNG, JPEG, WebP 이미지 파일만 업로드할 수 있습니다."))
}

const upload = multer({
  storage,
  limits: {
    files: 3, // 이미지 3개
    fileSize: 5 * 1024 * 1024 // 5MB
  },
  fileFilter
})

function verifiedUpload(field) {
  return (req, res, next) => upload.array(field, 3)(req, res, async error => {
    if (error) return next(error)
    try {
      for (const file of req.files || []) {
        let normalized
        try {
          const image = sharp(file.path, { failOn: "warning", limitInputPixels: 25_000_000 })
          const metadata = await image.metadata()
          const expected = { "image/png": "png", "image/jpeg": "jpeg", "image/webp": "webp" }[file.mimetype]
          if (metadata.format !== expected || (metadata.pages ?? 1) > 1) throw new Error("Invalid image format")
          normalized = await image.rotate().resize({ width: 2048, height: 2048, fit: "inside", withoutEnlargement: true }).webp({ quality: 85 }).toBuffer()
        } catch { throw new ApiError(400, "손상되었거나 지원하지 않는 이미지입니다. PNG, JPEG, WebP 정지 이미지를 선택해주세요.") }
        await writeFile(path.join(uploadRoot(), file.filename), normalized, { flag: "wx" })
        await removePendingUpload(file.filename)
        file.mimetype = "image/webp"
      }
      next()
    } catch (error) { next(error) }
  })
}

export const uploadPostImages = verifiedUpload("images")
export const updatePostImages = verifiedUpload("newImages")
