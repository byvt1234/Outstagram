import apiFetch, { readApiResponse } from "./apiClient.js"

export async function changeBookmarkedState({ postId, isBookmarkedCurrent, setBookmarked }) {
  await readApiResponse(await apiFetch({
    path: `/posts/${postId}/bookmarks`,
    options: { method: isBookmarkedCurrent ? "DELETE" : "POST" },
  }))
  setBookmarked(!isBookmarkedCurrent)
}
