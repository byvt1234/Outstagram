import mongoose from "mongoose"
import * as bookmarkRepository from "../05_data/bookmarks.js"
import * as postRepository from "../05_data/posts.js"
import { ApiError } from "../102_utils/api/ApiError.js"
import { withActiveUser } from "./write-transaction.js"

function validateIds(userId, postId) {
  if (!mongoose.isValidObjectId(userId) || !mongoose.isValidObjectId(postId)) throw new ApiError(400, "사용자 또는 게시글 ID 형식이 올바르지 않습니다.")
}

export async function checkUserBookmarkPostById({ userId, postId }) {
  validateIds(userId, postId)
  return !!await bookmarkRepository.checkUserBookmarkPostById({ userId, postId })
}

export async function getMyBookmarks({ userId }) {
  return bookmarkRepository.getMyBookmarks({ userId })
}

export async function createBookmark({ userId, postId }) {
  validateIds(userId, postId)
  if (!await postRepository.getById(postId)) throw new ApiError(404, "게시글을 찾을 수 없습니다.")
  if (await checkUserBookmarkPostById({ userId, postId })) throw new ApiError(409, "이미 북마크한 게시물입니다.")
  return withActiveUser(userId, session => bookmarkRepository.createBookmark({ userId, postId, session }), postId)
}

export async function deleteBookmark({ userId, postId }) {
  validateIds(userId, postId)
  const result = await bookmarkRepository.deleteBookmark({ userId, postId })
  if (!result.deletedCount) throw new ApiError(404, "북마크를 찾을 수 없습니다.")
  return result
}
