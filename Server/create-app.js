import express from "express"
import cors from "cors"
import ApiRouter from "./01_router/index.js"
import { config } from "./config.js"
import { errorHandler } from "./102_utils/api/error.middleware.js"
import { uploadRoot } from "./102_utils/upload-files.js"
import { createLoginLimiters } from "./02_middleware/login-limit.js"

export function createApp() {
  const app = express()
  app.use(cors({ origin: `http://${config.client.address}:${config.client.port}` }))
  app.use(express.json({ limit: "16kb" }))
  app.post("/api/auth/login", ...createLoginLimiters())
  app.use("/api", ApiRouter)
  app.use("/uploads/posts", express.static(uploadRoot(), {
    setHeaders: res => res.setHeader("X-Content-Type-Options", "nosniff"),
  }))
  app.use((req, res) => res.sendStatus(404))
  app.use(errorHandler)
  return app
}
