import { Suspense } from 'react';
import { createBrowserRouter, Navigate } from 'react-router-dom';
import { homePath, inDesktopApp, newsEnabled } from '@/lib/desktop';
import { NotFound } from '@/components/NotFound';
import { PageLoader } from '@/components/ui/LogoLoader';
import { RequireAdmin, RequireMember } from '@/features/admin/guards';
import { AuthLayout } from '@/features/auth/AuthLayout';
import { ForgotPasswordPage } from '@/features/auth/ForgotPasswordPage';
import { GuestOnly, RequireAuth } from '@/features/auth/guards';
import { LoginPage } from '@/features/auth/LoginPage';
import { ResetPasswordPage } from '@/features/auth/ResetPasswordPage';
import { SignupPage } from '@/features/auth/SignupPage';
import { PublicLayout } from '@/features/landing/PublicLayout';
import { RouteError } from './RouteError';
import {
  AddonsAdminPage,
  AdminChatPage,
  ChatPage,
  Layout,
  DiagnosePage,
  SupportAdminPage,
  ThemesAdminPage,
  StatusPage,
  StatusAdminPage,
  AdminLayout,
  AdminPage,
  AnimePage,
  BrowsePage,
  ArticlePage,
  ComingSoonPage,
  NewsPage,
  LibraryPage,
  SportsPage,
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
  TvLinkPage,
} from './pages';

export const router = createBrowserRouter([
  {
    errorElement: <RouteError />,
    children: [
      // Public: what this is, how to get it (web, desktop, TV), questions and support
      {
        element: <PublicLayout />,
        children: [
          { index: true, element: <LandingPage /> },
          { path: 'about', element: <AboutPage /> },
          { path: 'status', element: <StatusPage /> },
          { path: 'download', element: <DownloadPage /> },
          { path: 'faq', element: <FaqPage /> },
          { path: 'support', element: <SupportPage /> },
          { path: 'contact', element: <ContactPage /> },
          { path: 'privacy', element: <InfoPage kind="privacy" /> },
          { path: 'safety', element: <InfoPage kind="safety" /> },
          { path: 'terms', element: <InfoPage kind="terms" /> },
          // Website: the profile lives in the public shell, open to pending and rejected accounts too.
          ...(inDesktopApp
            ? []
            : [
                {
                  element: <RequireAuth />,
                  children: [
                    { path: 'profile', element: <ProfilePage /> },
                    { path: 'chat', element: <ChatPage /> },
                  ],
                },
              ]),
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
          // Signs a television in, whoever is signed in here.
          { path: 'tv-link', element: <TvLinkPage /> },
        ],
      },
      // Everything else: signed in → approved member → app layout.
      {
        element: <RequireAuth />,
        children: [
          {
            element: <RequireMember />,
            children: [
              // The back office has its own shell: no player, no links to the films.
              // Web only: the app has no back office.
              ...(inDesktopApp
                ? []
                : [
                    {
                      element: <RequireAdmin />,
                      children: [
                        {
                          path: 'admin',
                          element: <AdminLayout />,
                          children: [
                            { index: true, element: <AdminPage /> },
                            { path: 'chat/:userId', element: <AdminChatPage /> },
                            { path: 'security', element: <Navigate to="/admin?tab=ips" replace /> },
                            { path: 'addons', element: <AddonsAdminPage /> },
                            { path: 'themes', element: <ThemesAdminPage /> },
                            { path: 'status', element: <StatusAdminPage /> },
                            { path: 'support', element: <SupportAdminPage /> },
                            { path: 'diagnose', element: <DiagnosePage /> },
                          ],
                        },
                      ],
                    },
                  ]),
              {
                element: (
                  <Suspense fallback={<PageLoader />}>
                    <Layout />
                  </Suspense>
                ),
                children: [
                  // A page that breaks leaves the bars where they are: any other page still opens.
                  {
                    errorElement: <RouteError />,
                    children: [
                      { path: 'home', element: <HomePage /> },
                      { path: 'movies', element: <BrowsePage section="movies" /> },
                      { path: 'series', element: <BrowsePage section="series" /> },
                      { path: 'anime', element: <AnimePage /> },
                      { path: 'coming-soon', element: <ComingSoonPage /> },
                      // The news is for the website; the desktop app sends you home instead.
                      {
                        path: 'news',
                        element: newsEnabled ? <NewsPage /> : <Navigate to={homePath} replace />,
                      },
                      {
                        path: 'news/read',
                        element: newsEnabled ? <ArticlePage /> : <Navigate to={homePath} replace />,
                      },
                      { path: 'search', element: <SearchPage /> },
                      { path: 'movie/:id', element: <DetailsPage kind="movie" /> },
                      { path: 'tv/:id', element: <DetailsPage kind="tv" /> },
                      { path: 'imdb/:imdbId', element: <ImdbRedirect /> },
                      { path: 'library', element: <LibraryPage /> },
                      { path: 'sports', element: <SportsPage /> },
                      ...(inDesktopApp
                        ? [
                            { path: 'profile', element: <ProfilePage /> },
                            { path: 'chat', element: <ChatPage /> },
                          ]
                        : []),
                      { path: '*', element: <NotFound /> },
                    ],
                  },
                ],
              },
            ],
          },
        ],
      },
    ],
  },
]);
