import { createBrowserRouter } from 'react-router-dom';
import { NotFound } from '@/components/NotFound';
import { RequireAdmin, RequireMember } from '@/features/admin/guards';
import { AuthLayout } from '@/features/auth/AuthLayout';
import { ForgotPasswordPage } from '@/features/auth/ForgotPasswordPage';
import { GuestOnly, RequireAuth } from '@/features/auth/guards';
import { LoginPage } from '@/features/auth/LoginPage';
import { ResetPasswordPage } from '@/features/auth/ResetPasswordPage';
import { SignupPage } from '@/features/auth/SignupPage';
import { Layout } from './Layout';
import {
  AddonsAdminPage,
  DiagnosePage,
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
  ProfilePage,
  SearchPage,
} from './pages';

export const router = createBrowserRouter([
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
              { index: true, element: <HomePage /> },
              { path: 'movies', element: <BrowsePage section="movies" /> },
              { path: 'series', element: <BrowsePage section="series" /> },
              { path: 'anime', element: <AnimePage /> },
              { path: 'coming-soon', element: <ComingSoonPage /> },
              { path: 'news', element: <NewsPage /> },
              { path: 'news/read', element: <ArticlePage /> },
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
