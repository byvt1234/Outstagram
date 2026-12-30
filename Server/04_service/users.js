import * as userRepository from "../05_data/users.js"
import bcrypt from "bcrypt"
import { ApiError } from "../102_utils/api/ApiError.js"
import mongoose from "mongoose"
import User from "../103_models/user.js"
import Post from "../103_models/post.js"
import Comment from "../103_models/comment.js"
import Bookmark from "../103_models/bookmark.js"
import { queueImageCleanup, drainImageCleanup } from "./file-cleanup.js"

export async function checkUserPassword({ userid, password }) {
  if (typeof password !== "string" || !password) throw new ApiError(400, "비밀번호를 입력해주세요.")
  const user = await userRepository.findByIdIncludePassword(userid)
  if (!user) throw new ApiError(404, "사용자를 찾을 수 없습니다.")
  return bcrypt.compare(password, user.passwordHash)
}

// 본인 게시글과 작성 댓글·북마크, 본인 게시글에 연결된 타인의 데이터도 함께 제거한다.
export async function deleteAccount(userId) {
  const session = await mongoose.startSession()
  try {
    await session.withTransaction(async () => {
      const user = await User.findById(userId).session(session)
      if (!user) throw new ApiError(404, "사용자를 찾을 수 없습니다.")
      const posts = await Post.find({ authorId: userId }).select("_id imageUrls").session(session)
      const ids = posts.map(post => post._id)
      await Comment.deleteMany({ $or: [{ authorId: userId }, { postId: { $in: ids } }] }).session(session)
      await Bookmark.deleteMany({ $or: [{ userId }, { postId: { $in: ids } }] }).session(session)
      await Post.deleteMany({ authorId: userId }).session(session)
      await User.deleteOne({ _id: userId }).session(session)
      await queueImageCleanup(posts.flatMap(post => post.imageUrls), session)
    })
  } finally { await session.endSession() }
  await drainImageCleanup()
  return true
}
