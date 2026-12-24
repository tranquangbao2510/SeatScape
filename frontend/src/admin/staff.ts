import { del, getJson, post } from '../api'

export type StaffMember = { id: number; email: string }

const STAFF = '/api/admin/staff'

export const fetchStaff = (_: null, signal: AbortSignal) => getJson<StaffMember[]>(STAFF, signal)

/** Cả hai hàm dưới trả về danh sách mới. */
export const grantStaff = async (email: string) =>
  (await (await post(STAFF, { email })).json()) as StaffMember[]

export const revokeStaff = async (id: number) =>
  (await (await del(`${STAFF}/${id}`)).json()) as StaffMember[]
