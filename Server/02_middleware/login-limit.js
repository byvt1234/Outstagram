import { rateLimit, ipKeyGenerator } from "express-rate-limit"
import { config } from "../config.js"

// 앱 인스턴스마다 저장소를 분리한다. 현재 단일 Node 서버 구성의 요청 제한이다.
export function createLoginLimiters() {
  const common = {
    windowMs: config.loginLimit.windowMs,
    standardHeaders: "draft-8", legacyHeaders: false,
    skipSuccessfulRequests: true,
    message: { success: false, message: "로그인 시도가 많습니다. 잠시 후 다시 시도해주세요." },
  }
  return [
    rateLimit({ ...common, limit: config.loginLimit.ipAttempts }),
    rateLimit({ ...common, limit: config.loginLimit.attempts,
      keyGenerator: req => `${ipKeyGenerator(req.ip)}:${typeof req.body?.userid === "string" ? req.body.userid.trim().slice(0, 100) : "invalid"}`,
    }),
  ]
}
