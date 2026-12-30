import { useSyncExternalStore } from "react"
import { subscribeSession, getSessionToken, getServerToken } from "./authSession.js"

export default function useSessionToken() {
  return useSyncExternalStore(subscribeSession, getSessionToken, getServerToken)
}
