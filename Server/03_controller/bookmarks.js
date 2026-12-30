import * as bookmarkService from "../04_service/bookmarks.js"

export async function getMyBookmarks(req, res) {
  const bookmarks = await bookmarkService.getMyBookmarks({ userId: req.id })
  const posts = bookmarks.filter(bookmark => bookmark.postId).map(bookmark => ({
    postId: bookmark.postId._id, title: bookmark.postId.title,
    authorUserid: bookmark.postId.authorUserid,
    viewCount: bookmark.postId.viewCount, createdAt: bookmark.postId.createdAt,
    bookmarkedAt: bookmark.createdAt,
  }))
  return res.status(200).json({ success: true, data: { posts } })
}

export async function createBookmark(req, res) {
  const { postId } = req.params
  await bookmarkService.createBookmark({ userId: req.id, postId })
  return res.status(201).json({ success: true, data: { postId, bookmarked: true } })
}

export async function deleteBookmark(req, res) {
  await bookmarkService.deleteBookmark({ userId: req.id, postId: req.params.postId })
  return res.status(204).send()
}
