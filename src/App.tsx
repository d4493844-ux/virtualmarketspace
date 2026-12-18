import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider, useAuth } from './contexts/AuthContext';
import { BasketProvider } from './contexts/BasketContext';
import { LocationProvider } from './contexts/LocationContext';
import { ThemeProvider } from './contexts/ThemeContext';
import { useState } from 'react';
import SplashScreen from './components/SplashScreen';
import PWAInstallBanner from './components/PWAInstallBanner';

import AuthPage from './pages/AuthPage';
import HomePage from './pages/HomePage';
import AdminSupportStaffPage from './pages/AdminSupportStaffPage';
import SupportDeskPage from './pages/SupportDeskPage';
import LegalDocPage from './pages/LegalDocPage';
import TagProductPage from './pages/TagProductPage';
import AdminDeliveryZonesPage from './pages/AdminDeliveryZonesPage';
import BasketPage from './pages/BasketPage';
import NearbyPage from './pages/NearbyPage';
import ReelsPage from './pages/ReelsPage';
import ExplorePage from './pages/ExplorePage';
import NotificationsPage from './pages/NotificationsPage';
import ProfilePage from './pages/ProfilePage';
import ProductDetailPage from './pages/ProductDetailPage';
import SettingsPage from './pages/SettingsPage';
import SmartCityPage from './pages/SmartCityPage';
import CataloguePage from './pages/CataloguePage';
import AddProductPage from './pages/AddProductPage';
import PublicStorePage from './pages/PublicStorePage';
import CreatePostPage from './pages/CreatePostPage';
import MessagesPage from './pages/MessagesPage';
import VideoDetailPage from './pages/VideoDetailPage';

// Settings Pages
import VerificationPage from './pages/VerificationPage';
import AddressBookPage from './pages/AddressBookPage';
import BillingPage from './pages/BillingPage';
import EditProfilePage from './pages/EditProfilePage';
import ContactInfoPage from './pages/ContactInfoPage';
import NotificationSettingsPage from './pages/NotificationSettingsPage';
import LanguageRegionPage from './pages/LanguageRegionPage';
import PasswordSecurityPage from './pages/PasswordSecurityPage';
import PrivacySettingsPage from './pages/PrivacySettingsPage';
import HelpSupportPage from './pages/HelpSupportPage';
import LegalPoliciesPage from './pages/LegalPoliciesPage';
import DeleteAccountPage from './pages/DeleteAccountPage';

// Ads & Admin Pages
import AdsDashboardPage from './pages/AdsDashboardPage';
import CreateAdPage from './pages/CreateAdPage';
import AdminDashboardPage from './pages/AdminDashboardPage';
import WalletPage from './pages/WalletPage';
import DeliveryTrackingPage from './pages/DeliveryTrackingPage';
import RiderDashboardPage from './pages/RiderDashboardPage';
import DeliveryRequestPage from './pages/DeliveryRequestPage';
import AvailableDeliveriesPage from './pages/AvailableDeliveriesPage';
import RiderApplyPage from './pages/RiderApplyPage';

function PrivateRoute({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth();

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center" style={{ backgroundColor: 'var(--bg-primary)' }}>
        <div className="w-8 h-8 border-2 rounded-full animate-spin" style={{ borderColor: 'var(--border-color)', borderTopColor: 'var(--text-primary)' }} />
      </div>
    );
  }

  return user ? <>{children}</> : <Navigate to="/auth" />;
}

function App() {
  const [splashDone, setSplashDone] = useState(false);

  return (
    <>
      {!splashDone && <SplashScreen onDone={() => setSplashDone(true)} />}
      <BrowserRouter>
        <ThemeProvider>
          <AuthProvider>
          <LocationProvider>
          <BasketProvider>
            <PWAInstallBanner />
            <Routes>
              <Route path="/auth" element={<AuthPage />} />
              <Route path="/" element={<PrivateRoute><HomePage /></PrivateRoute>} />
              <Route path="/explore" element={<PrivateRoute><ExplorePage /></PrivateRoute>} />
              <Route path="/notifications" element={<PrivateRoute><NotificationsPage /></PrivateRoute>} />
              <Route path="/profile" element={<PrivateRoute><ProfilePage /></PrivateRoute>} />
              <Route path="/profile/:userId" element={<PrivateRoute><ProfilePage /></PrivateRoute>} />
              <Route path="/product/:id" element={<PrivateRoute><ProductDetailPage /></PrivateRoute>} />
              <Route path="/settings" element={<PrivateRoute><SettingsPage /></PrivateRoute>} />
              <Route path="/video/:videoId" element={<PrivateRoute><VideoDetailPage /></PrivateRoute>} />
              
              {/* Settings Sub-Routes */}
              <Route path="/settings/profile" element={<PrivateRoute><EditProfilePage /></PrivateRoute>} />
              <Route path="/settings/address" element={<PrivateRoute><AddressBookPage /></PrivateRoute>} />
              <Route path="/settings/contact" element={<PrivateRoute><ContactInfoPage /></PrivateRoute>} />
              <Route path="/settings/verification" element={<PrivateRoute><VerificationPage /></PrivateRoute>} />
              <Route path="/settings/billing" element={<PrivateRoute><BillingPage /></PrivateRoute>} />
              <Route path="/settings/notifications" element={<PrivateRoute><NotificationSettingsPage /></PrivateRoute>} />
              <Route path="/settings/language" element={<PrivateRoute><LanguageRegionPage /></PrivateRoute>} />
              <Route path="/settings/password" element={<PrivateRoute><PasswordSecurityPage /></PrivateRoute>} />
              <Route path="/settings/privacy" element={<PrivateRoute><PrivacySettingsPage /></PrivateRoute>} />
              <Route path="/settings/help" element={<PrivateRoute><HelpSupportPage /></PrivateRoute>} />
              <Route path="/settings/legal" element={<PrivateRoute><LegalPoliciesPage /></PrivateRoute>} />
              <Route path="/settings/delete-account" element={<PrivateRoute><DeleteAccountPage /></PrivateRoute>} />
              
              {/* Other Pages */}
              <Route path="/smart-city" element={<PrivateRoute><SmartCityPage /></PrivateRoute>} />
              <Route path="/catalogue" element={<PrivateRoute><CataloguePage /></PrivateRoute>} />
              <Route path="/catalogue/add" element={<PrivateRoute><AddProductPage /></PrivateRoute>} />
              <Route path="/store/:sellerId" element={<PublicStorePage />} />
              <Route path="/create" element={<PrivateRoute><CreatePostPage /></PrivateRoute>} />
              <Route path="/messages" element={<PrivateRoute><MessagesPage /></PrivateRoute>} />
              <Route path="/messages/:userId" element={<PrivateRoute><MessagesPage /></PrivateRoute>} />
              
              {/* Ads Routes */}
              <Route path="/ads/dashboard" element={<PrivateRoute><AdsDashboardPage /></PrivateRoute>} />
              <Route path="/ads/create" element={<PrivateRoute><CreateAdPage /></PrivateRoute>} />
              
              {/* Admin Route */}
              <Route path="/admin" element={<PrivateRoute><AdminDashboardPage /></PrivateRoute>} />

              {/* Wallet */}
              <Route path="/wallet" element={<PrivateRoute><WalletPage /></PrivateRoute>} />

              {/* Delivery & Rider */}
              <Route path="/delivery/:orderId" element={<PrivateRoute><DeliveryTrackingPage /></PrivateRoute>} />
              <Route path="/rider" element={<PrivateRoute><RiderDashboardPage /></PrivateRoute>} />
              <Route path="/rider/apply" element={<PrivateRoute><RiderApplyPage /></PrivateRoute>} />
              <Route path="/rider/deliveries" element={<PrivateRoute><AvailableDeliveriesPage /></PrivateRoute>} />
              <Route path="/delivery/request/:orderId" element={<PrivateRoute><DeliveryRequestPage /></PrivateRoute>} />
              <Route path="/admin/delivery-zones" element={<PrivateRoute><AdminDeliveryZonesPage /></PrivateRoute>} />
              <Route path="/nearby" element={<PrivateRoute><NearbyPage /></PrivateRoute>} />
              <Route path="/basket" element={<PrivateRoute><BasketPage /></PrivateRoute>} />
              <Route path="/reels" element={<PrivateRoute><ReelsPage /></PrivateRoute>} />
              <Route path="/tag/:videoId" element={<PrivateRoute><TagProductPage /></PrivateRoute>} />
              <Route path="/privacy" element={<LegalDocPage kind="privacy" />} />
              <Route path="/terms" element={<LegalDocPage kind="terms" />} />
              <Route path="/support-agent" element={<Navigate to="/support" replace />} />
              <Route path="/support" element={<PrivateRoute><SupportDeskPage /></PrivateRoute>} />
              <Route path="/admin/support-staff" element={<PrivateRoute><AdminSupportStaffPage /></PrivateRoute>} />
              
              <Route path="*" element={<Navigate to="/" />} />
            </Routes>
          </BasketProvider>
          </LocationProvider>
          </AuthProvider>
        </ThemeProvider>
      </BrowserRouter>
    </>
  );
}

export default App;
