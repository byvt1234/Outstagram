import mongoose from "mongoose"
import User from "../103_models/user.js"
import Post from "../103_models/post.js"
import { ApiError } from "../102_utils/api/ApiError.js"

// 생성과 탈퇴/게시글 삭제가 겹쳐도 참조 대상이 사라진 데이터가 남지 않게 한다.
// 동일 사용자/게시글 문서의 쓰기 충돌은 withTransaction이 재시도한다.
export async function withActiveUser(userId, work, postId) {
  const session = await mongoose.startSession()
  let result
  try {
    await session.withTransaction(async () => {
      const user = await User.updateOne({ _id: userId }, { $inc: { __v: 1 } }, { session, timestamps: false })
      if (!user.matchedCount) throw new ApiError(401, "로그인이 필요합니다.")
      if (postId) {
        const post = await Post.updateOne({ _id: postId }, { $inc: { __v: 1 } }, { session, timestamps: false })
        if (!post.matchedCount) throw new ApiError(404, "게시글을 찾을 수 없습니다.")
      }
      result = await work(session)
    })
  } finally { await session.endSession() }
  return result
}
