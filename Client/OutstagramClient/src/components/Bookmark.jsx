
export default function Bookmark({ active }) {
  return <span className={`bookmark-label ${active ? "is-active" : ""}`}>
    <svg viewBox="0 0 24 24" aria-hidden="true" fill={active ? "currentColor" : "none"} stroke="currentColor" strokeWidth="1.7"><path d="M6 3h12v18l-6-4-6 4z" /></svg>
    {active ? "저장됨" : "저장"}
  </span>
}
