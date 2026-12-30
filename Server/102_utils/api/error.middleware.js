import { discardRequestUploads } from "../../04_service/file-cleanup.js"

export async function errorHandler(err, req, res, next) {
  await discardRequestUploads(req)
  if (res.headersSent) return next(err)
  let statusCode = err.statusCode || 500
  let message = err.message
  if (err.code === 11000) { statusCode = 409; message = "이미 사용 중인 정보입니다." }
  else if (err.name === "ValidationError" || err.name === "CastError" || err.type === "entity.parse.failed") {
    statusCode = 400; message = "입력값의 형식과 필수 항목을 확인해주세요."
  } else if (err.name === "MulterError") {
    statusCode = 400; message = "이미지 개수와 파일 크기를 확인해주세요."
  }
  if (statusCode >= 500) {
    console.error("요청 처리 실패:", err.name)
    message = "서버 오류가 발생했습니다. 잠시 후 다시 시도해주세요."
  }
  res.status(statusCode).json({ success: false, message, errorData: statusCode < 500 ? err.errorData || {} : {} })
}
