import { config } from "./config.js"
import { connectDB } from "./101_db/database.js"
import { createApp } from "./create-app.js"
import { startImageCleanup } from "./04_service/file-cleanup.js"

connectDB().then(() => {
  startImageCleanup()
  createApp().listen(config.host.port, config.host.address, () => {
    console.log(`Outstagram server: http://${config.host.address}:${config.host.port}`)
  })
}).catch(() => { console.error("서버를 시작하지 못했습니다."); process.exitCode = 1 })
