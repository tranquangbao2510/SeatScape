/** Kèm theo khi chuyển trang, để trang sau biết đường về. Nằm trong lịch sử của trình duyệt. */
export type CameFrom = {
  from?: string
  /** `from` là trang ngay trước trong lịch sử, nên chỉ cần lùi một bước là về tới. */
  isPrevious?: boolean
}
