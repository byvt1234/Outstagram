import mongoose from "mongoose"
import { config } from "../config.js"
import { collectOrphanUploads } from "../04_service/orphan-uploads.js"

try {
  await mongoose.connect(config.db.host, { serverSelectionTimeoutMS: 8000 })
  console.log(JSON.stringify(await collectOrphanUploads({ apply: process.argv.includes("--apply") }), null, 2))
} catch { console.error("업로드 점검 실패: DB 연결과 업로드 폴더를 확인해주세요."); process.exitCode = 1 }
finally { await mongoose.disconnect() }
