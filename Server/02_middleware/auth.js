import jwt from "jsonwebtoken"
import mongoose from "mongoose"
import { config } from "../config.js"
import * as userRepository from "../05_data/users.js"

const AUTH_ERROR = { success: false, message: "로그인이 필요합니다." }

export const isAuth = async (req, res, next) => {
  const authHeader = req.get("Authorization")
  if (!authHeader || !/^Bearer \S+$/.test(authHeader)) return res.status(401).json(AUTH_ERROR)
  const token = authHeader.slice(7)
  let decoded
  try {
    decoded = jwt.verify(token, config.jwt.secretKey)
  } catch {
    return res.status(401).json(AUTH_ERROR)
  }
  if (!decoded || typeof decoded !== "object" || typeof decoded.id !== "string" || !mongoose.isValidObjectId(decoded.id)) {
    return res.status(401).json(AUTH_ERROR)
  }
  try {
    const user = await userRepository.findById(decoded.id)
    if (!user || (decoded.tokenVersion ?? 0) !== (user.tokenVersion ?? 0)) return res.status(401).json(AUTH_ERROR)
    req.id = user._id
    req.token = token
    return next()
  } catch (error) {
    return next(error)
  }
}
