import type { RouteObject } from 'react-router'
import { AccountForm } from './account/AccountForm'
import { AccountPage } from './account/AccountPage'
import { RequireAccount } from './account/RequireAccount'
import { AdminPage } from './admin/AdminPage'
import { DiscountsPage } from './admin/DiscountsPage'
import { EventEditPage } from './admin/EventEditPage'
import { EventsPage } from './admin/EventsPage'
import { NewEventPage } from './admin/NewEventPage'
import { PlanPage } from './admin/PlanPage'
import { QueuesPage } from './admin/QueuesPage'
import { SessionEditPage } from './admin/SessionEditPage'
import { StaffPage } from './admin/StaffPage'
import { StatsPage } from './admin/StatsPage'
import { CheckInListPage } from './checkIn/CheckInListPage'
import { CheckInPage } from './checkIn/CheckInPage'
import { ReturnsPage } from './checkIn/ReturnsPage'
import { EventListPage } from './event/EventListPage'
import { EventPage } from './event/EventPage'
import { SessionPage } from './event/SessionPage'
import { NotFoundPage } from './NotFoundPage'
import { CheckoutPage } from './order/CheckoutPage'
import { OrderPage } from './order/OrderPage'
import { SiteLayout } from './SiteLayout'
import { StudyPage } from './study/StudyPage'
import { VenuePage } from './venue/VenuePage'

export const routes: RouteObject[] = [
  {
    element: <SiteLayout />,
    children: [
      { path: '/', element: <EventListPage /> },
      { path: '/events/:id', element: <EventPage /> },
      { path: '/sessions/:id', element: <SessionPage /> },
      {
        path: '/sessions/:id/checkout',
        element: (
          <RequireAccount>
            <CheckoutPage />
          </RequireAccount>
        ),
      },
      {
        path: '/orders/:id',
        element: (
          <RequireAccount>
            <OrderPage />
          </RequireAccount>
        ),
      },
      // Xem phòng mà không cần có suất nào, để thử cấu hình phòng, chạy test và đo FPS.
      { path: '/venues/:code', element: <VenuePage /> },
      // key: đổi giữa hai trang thì bỏ lỗi và chữ đã gõ của trang kia.
      { path: '/login', element: <AccountForm key="login" mode="login" /> },
      { path: '/register', element: <AccountForm key="register" mode="register" /> },
      {
        path: '/account',
        element: (
          <RequireAccount>
            <AccountPage />
          </RequireAccount>
        ),
      },
      {
        path: '/admin',
        element: (
          <RequireAccount role="ADMIN">
            <AdminPage />
          </RequireAccount>
        ),
      },
      {
        path: '/admin/events',
        element: (
          <RequireAccount role="ADMIN">
            <EventsPage />
          </RequireAccount>
        ),
      },
      {
        path: '/admin/events/new',
        element: (
          <RequireAccount role="ADMIN">
            <NewEventPage />
          </RequireAccount>
        ),
      },
      {
        path: '/admin/events/:id',
        element: (
          <RequireAccount role="ADMIN">
            <EventEditPage />
          </RequireAccount>
        ),
      },
      // `sessionId` là "new" thì tạo suất mới.
      {
        path: '/admin/events/:id/sessions/:sessionId',
        element: (
          <RequireAccount role="ADMIN">
            <SessionEditPage />
          </RequireAccount>
        ),
      },
      {
        path: '/admin/stats',
        element: (
          <RequireAccount role="ADMIN">
            <StatsPage />
          </RequireAccount>
        ),
      },
      {
        path: '/admin/queues',
        element: (
          <RequireAccount role="ADMIN">
            <QueuesPage />
          </RequireAccount>
        ),
      },
      {
        path: '/admin/discounts',
        element: (
          <RequireAccount role="ADMIN">
            <DiscountsPage />
          </RequireAccount>
        ),
      },
      {
        path: '/admin/venues/:code',
        element: (
          <RequireAccount role="ADMIN">
            <PlanPage />
          </RequireAccount>
        ),
      },
      {
        path: '/admin/staff',
        element: (
          <RequireAccount role="ADMIN">
            <StaffPage />
          </RequireAccount>
        ),
      },
      {
        path: '/admin/check-in',
        element: (
          <RequireAccount role="STAFF">
            <CheckInListPage />
          </RequireAccount>
        ),
      },
      {
        path: '/admin/check-in/:id',
        element: (
          <RequireAccount role="STAFF">
            <CheckInPage />
          </RequireAccount>
        ),
      },
      {
        path: '/admin/check-in/:id/returns',
        element: (
          <RequireAccount role="ADMIN">
            <ReturnsPage />
          </RequireAccount>
        ),
      },
      { path: '*', element: <NotFoundPage /> },
    ],
  },
  // Đo thời gian chọn ghế. Không có thanh trên cùng, để người tham gia không bấm nhầm đi chỗ khác.
  { path: '/study', element: <StudyPage /> },
]
