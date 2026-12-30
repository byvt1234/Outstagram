import mongoose from "mongoose"
import Post from "../103_models/post.js"
import { ApiError } from "../102_utils/api/ApiError.js"
import { deleteByCommentId, getComment, addComment } from "../05_data/comments.js"
import { withActiveUser } from "./write-transaction.js"

function validateId(id, name) {
  if (typeof id !== "string" || !mongoose.isValidObjectId(id)) throw new ApiError(400, `${name} 형식이 올바르지 않습니다.`)
}

async function requirePost(postId) {
  validateId(postId, "postId")
  if (!await Post.exists({ _id: postId })) throw new ApiError(404, "게시글을 찾을 수 없습니다.")
}

export async function getAll(postId, loginUserId) {
  await requirePost(postId)
  const comments = await getComment(postId)
  return { comments: comments.map(comment => ({
    commentId: comment._id,
    postId: comment.postId,
    author: { id: comment.authorId, userid: comment.authorUserid },
    content: comment.content,
    deletable: String(comment.authorId) === String(loginUserId),
    createdAt: comment.createdAt,
  })) }
}

export async function createCommetBypostId({ postId, user_id, userid, content }) {
  if (typeof content !== "string" || !content.trim()) throw new ApiError(400, "댓글 내용을 입력해주세요.")
  if (content.trim().length > 2000) throw new ApiError(400, "댓글은 2000자 이내로 입력해주세요.")
  await requirePost(postId)
  const comment = await withActiveUser(user_id, session => addComment(postId, user_id, userid, content.trim(), session), postId)
  return {
    commentId: comment._id, postId: comment.postId,
    author: { id: comment.authorId, userid: comment.authorUserid },
    content: comment.content, createdAt: comment.createdAt, deletable: true,
  }
}

export async function deleteByComment(commentId, userId) {
  validateId(commentId, "commentId")
  return deleteByCommentId(commentId, userId)
}
