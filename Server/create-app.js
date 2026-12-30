import express from "express"
import cors from "cors"
import ApiRouter from "./01_router/index.js"
import { config } from "./config.js"
import { errorHandler } from "./102_utils/api/error.middleware.js"
import { uploadRoot } from "./102_utils/upload-files.js"

export function createApp() {
  const app = express()
  app.use(cors({ origin: `http://${config.client.address}:${config.client.port}` }))
  app.use(express.json())
  app.use("/api", ApiRouter)
  app.use("/uploads/posts", express.static(uploadRoot()))
  app.use((req, res) => res.sendStatus(404))
  app.use(errorHandler)
  return app
}
