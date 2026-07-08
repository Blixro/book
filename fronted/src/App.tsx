import { Routes, Route } from "react-router-dom";
import Layout from "./components/Layout";
import ProtectedRoute from "./components/ProtectedRoute";
import HomePage from "./pages/HomePage";
import SearchPage from "./pages/SearchPage";
import CategorySearchPage from "./pages/CategorySearchPage";
import SearchResultsPage from "./pages/SearchResultsPage";
import VendorDetailPage from "./pages/VendorDetailPage";
import ServiceDetailPage from "./pages/ServiceDetailPage";
import RoomDetailPage from "./pages/RoomDetailPage";
import BookingPage from "./pages/BookingPage";
import PaymentPage from "./pages/PaymentPage";
import MyBookingsPage from "./pages/MyBookingsPage";
import BookingDetailPage from "./pages/BookingDetailPage";
import LoginPage from "./pages/LoginPage";
import OtpVerifyPage from "./pages/OtpVerifyPage";
import VerifyEmailPage from "./pages/VerifyEmailPage";
import ForgotPasswordPage from "./pages/ForgotPasswordPage";
import ResetPasswordPage from "./pages/ResetPasswordPage";
import DashboardPage from "./pages/DashboardPage";
import ProfilePage from "./pages/ProfilePage";
import SettingsPage from "./pages/SettingsPage";
import WishlistPage from "./pages/WishlistPage";
import NotificationsPage from "./pages/NotificationsPage";
import ComparePage from "./pages/ComparePage";
import ReferralPage from "./pages/ReferralPage";
import SupportPage from "./pages/SupportPage";
import PaymentMethodsPage from "./pages/PaymentMethodsPage";
import CouponsPage from "./pages/CouponsPage";
import ChatPage from "./pages/ChatPage";
import EventPlannerPage from "./pages/EventPlannerPage";
import BudgetPlannerPage from "./pages/BudgetPlannerPage";
import AIPlannerPage from "./pages/AIPlannerPage";
import QuotePage from "./pages/QuotePage";
import QuotesPage from "./pages/QuotesPage";
import QuoteDetailPage from "./pages/QuoteDetailPage";
import SiteVisitPage from "./pages/SiteVisitPage";
import SiteVisitsPage from "./pages/SiteVisitsPage";
import PackageBuilderPage from "./pages/PackageBuilderPage";
import EscrowWalletPage from "./pages/EscrowWalletPage";

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<Layout />}>
        <Route index element={<HomePage />} />

        {/* Discovery */}
        <Route path="search" element={<SearchPage />} />
        <Route path="category/:slug" element={<CategorySearchPage />} />
        <Route path="compare" element={<ComparePage />} />
        <Route path="ai-planner" element={<AIPlannerPage />} />
        <Route path="results" element={<SearchResultsPage />} />
        <Route path="vendors/:id" element={<VendorDetailPage />} />
        <Route path="services/:id" element={<ServiceDetailPage />} />
        <Route path="services/:id/rooms/:roomId" element={<RoomDetailPage />} />
        <Route path="packages/build" element={<PackageBuilderPage />} />

        {/* Auth */}
        <Route path="login" element={<LoginPage />} />
        <Route path="verify-otp" element={<OtpVerifyPage />} />
        <Route path="verify-email" element={<VerifyEmailPage />} />
        <Route path="verify-email" element={<VerifyEmailPage />} />
        <Route path="forgot-password" element={<ForgotPasswordPage />} />
        <Route path="reset-password" element={<ResetPasswordPage />} />

        {/* Authenticated user area */}
        <Route
          path="dashboard"
          element={
            <ProtectedRoute>
              <DashboardPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="profile"
          element={
            <ProtectedRoute>
              <ProfilePage />
            </ProtectedRoute>
          }
        />
        <Route
          path="settings"
          element={
            <ProtectedRoute>
              <SettingsPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="wishlist"
          element={
            <ProtectedRoute>
              <WishlistPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="notifications"
          element={
            <ProtectedRoute>
              <NotificationsPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="referral"
          element={
            <ProtectedRoute>
              <ReferralPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="support"
          element={
            <ProtectedRoute>
              <SupportPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="payment-methods"
          element={
            <ProtectedRoute>
              <PaymentMethodsPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="coupons"
          element={
            <ProtectedRoute>
              <CouponsPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="escrow-wallet"
          element={
            <ProtectedRoute>
              <EscrowWalletPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="chat/:bookingId"
          element={
            <ProtectedRoute>
              <ChatPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="event-planner"
          element={
            <ProtectedRoute>
              <EventPlannerPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="budget-planner"
          element={
            <ProtectedRoute>
              <BudgetPlannerPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="book/:serviceId"
          element={
            <ProtectedRoute>
              <BookingPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="bookings/:id/pay"
          element={
            <ProtectedRoute>
              <PaymentPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="my-bookings"
          element={
            <ProtectedRoute>
              <MyBookingsPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="bookings/:id"
          element={
            <ProtectedRoute>
              <BookingDetailPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="quote/:serviceId"
          element={
            <ProtectedRoute>
              <QuotePage />
            </ProtectedRoute>
          }
        />
        <Route
          path="quotes"
          element={
            <ProtectedRoute>
              <QuotesPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="quotes/:id"
          element={
            <ProtectedRoute>
              <QuoteDetailPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="site-visit/:serviceId"
          element={
            <ProtectedRoute>
              <SiteVisitPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="site-visits"
          element={
            <ProtectedRoute>
              <SiteVisitsPage />
            </ProtectedRoute>
          }
        />
      </Route>
    </Routes>
  );
}
