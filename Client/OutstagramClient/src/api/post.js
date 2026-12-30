import apiFetch, { readApiResponse } from "./apiClient.js"

export async function fetchPost({ postId, signal }) {
  const data = await readApiResponse(await apiFetch({ path: `/posts/${postId}`, options: { signal } }))
  return data.data
}

export async function createPostApi(formData) {
  return apiFetch({ path: "/posts", options: { method: "POST", body: formData } })
}

export async function updatePost({ postId, title, content, existingImageUrls, newImages }) {
  if (existingImageUrls.length + newImages.length > 3) throw new Error("이미지는 최대 3개까지 등록할 수 있습니다.")
  const formData = new FormData()
  formData.append("title", title)
  formData.append("content", content)
  formData.append("existingImageUrls", JSON.stringify(existingImageUrls))
  newImages.forEach(file => formData.append("newImages", file))
  return readApiResponse(await apiFetch({ path: `/posts/${postId}`, options: { method: "PATCH", body: formData } }))
}
