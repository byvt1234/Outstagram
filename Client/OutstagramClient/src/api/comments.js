import apiFetch, { readApiResponse } from "./apiClient.js"

export async function fetchComments({ postId, signal }) {
  const data = await readApiResponse(await apiFetch({ path: `/posts/${postId}/comments`, options: { signal } }))
  return data.data.comments
}

export async function postComment({ postId, comment }) {
  const content = comment.trim()
  if (!content) throw new Error("댓글 내용을 입력해주세요.")
  const data = await readApiResponse(await apiFetch({
    path: `/posts/${postId}/comments`,
    options: { method: "POST", body: JSON.stringify({ content }) },
  }))
  return data.data
}

export async function deleteComment({ commentId }) {
  await readApiResponse(await apiFetch({ path: `/comments/${commentId}`, options: { method: "DELETE" } }))
}
