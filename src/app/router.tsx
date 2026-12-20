import { createBrowserRouter, Navigate } from 'react-router-dom';
import { newsEnabled } from '@/lib/desktop';
import { NotFound } from '@/components/NotFound';
import { RequireAdmin, RequireMember } from '@/features/admin/guards';
import { AuthLayout } from '@/features/auth/AuthLayout';
import { ForgotPasswordPage } from '@/features/auth/ForgotPasswordPage';
import { GuestOnly, RequireAuth } from '@/features/auth/guards';
import { LoginPage } from '@/features/auth/LoginPage';
import { ResetPasswordPage } from '@/features/auth/ResetPasswordPage';
import { SignupPage } from '@/features/auth/SignupPage';
import { PublicLayout } from '@/features/landing/PublicLayout';
import { Layout } from './Layout';
import {
  AddonsAdminPage,
  DiagnosePage,
  SupportAdminPage,
  ThemesAdminPage,
  AdminLayout,
  AdminPage,
  AnimePage,
  BrowsePage,
  ArticlePage,
  ComingSoonPage,
  HelpPage,
  NewsPage,
  LibraryPage,
  DetailsPage,
  ImdbRedirect,
  HomePage,
  LandingPage,
  AboutPage,
  DownloadPage,
  FaqPage,
  SupportPage,
  ContactPage,
  InfoPage,
  ProfilePage,
  SearchPage,
} from './pages';

export const router = createBrowserRouter([
  // Public: what this is, how to get it (web, desktop, TV), questions and support
  {
    element: <PublicLayout />,
    children: [
      { index: true, element: <LandingPage /> },
      { path: 'about', element: <AboutPage /> },
      { path: 'download', element: <DownloadPage /> },
      { path: 'faq', element: <FaqPage /> },
      { path: 'support', element: <SupportPage /> },
      { path: 'contact', element: <ContactPage /> },
      { path: 'privacy', element: <InfoPage kind="privacy" /> },
      { path: 'safety', element: <InfoPage kind="safety" /> },
      { path: 'terms', element: <InfoPage kind="terms" /> },
    ],
  },
  // Public: account pages
  {
    element: <AuthLayout />,
    children: [
      {
        element: <GuestOnly />,
        children: [
          { path: 'login', element: <LoginPage /> },
          { path: 'signup', element: <SignupPage /> },
          { path: 'forgot-password', element: <ForgotPasswordPage /> },
        ],
      },
      // Not GuestOnly: the recovery link signs the user in before they set a new password.
      { path: 'reset-password', element: <ResetPasswordPage /> },
    ],
  },
  // Everything else: signed in → approved member → app layout.
  {
    element: <RequireAuth />,
    children: [
      {
        element: <RequireMember />,
        children: [
          {
            element: <Layout />,
            children: [
              { path: 'home', element: <HomePage /> },
              { path: 'movies', element: <BrowsePage section="movies" /> },
              { path: 'series', element: <BrowsePage section="series" /> },
              { path: 'anime', element: <AnimePage /> },
              { path: 'coming-soon', element: <ComingSoonPage /> },
              // The news is for the website; the desktop app sends you home instead.
              {
                path: 'news',
                element: newsEnabled ? <NewsPage /> : <Navigate to="/home" replace />,
              },
              {
                path: 'news/read',
                element: newsEnabled ? <ArticlePage /> : <Navigate to="/home" replace />,
              },
              { path: 'help', element: <HelpPage /> },
              { path: 'search', element: <SearchPage /> },
              { path: 'movie/:id', element: <DetailsPage kind="movie" /> },
              { path: 'tv/:id', element: <DetailsPage kind="tv" /> },
              { path: 'imdb/:imdbId', element: <ImdbRedirect /> },
              { path: 'library', element: <LibraryPage /> },
              { path: 'profile', element: <ProfilePage /> },
              {
                element: <RequireAdmin />,
                children: [
                  {
                    path: 'admin',
                    element: <AdminLayout />,
                    children: [
                      { index: true, element: <AdminPage /> },
                      { path: 'addons', element: <AddonsAdminPage /> },
                      { path: 'themes', element: <ThemesAdminPage /> },
                      { path: 'support', element: <SupportAdminPage /> },
                      { path: 'diagnose', element: <DiagnosePage /> },
                    ],
                  },
                ],
              },
              { path: '*', element: <NotFound /> },
            ],
          },
        ],
      },
    ],
  },
]);
