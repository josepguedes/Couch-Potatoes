import { lazy } from 'react';
import { piece } from '@/lib/chunks';

// Route-level code splitting: each page downloads only when first visited.
export const AdminChatPage = lazy(
  piece(() =>
    import('@/features/access/chat/AdminChatPage').then((m) => ({ default: m.AdminChatPage })),
  ),
);
export const Layout = lazy(piece(() => import('./Layout').then((m) => ({ default: m.Layout }))));
export const ChatPage = lazy(
  piece(() => import('@/features/access/chat/ChatPage').then((m) => ({ default: m.ChatPage }))),
);
export const LandingPage = lazy(
  piece(() => import('@/features/landing/LandingPage').then((m) => ({ default: m.LandingPage }))),
);
export const AboutPage = lazy(
  piece(() => import('@/features/landing/AboutPage').then((m) => ({ default: m.AboutPage }))),
);
export const DownloadPage = lazy(
  piece(() => import('@/features/landing/DownloadPage').then((m) => ({ default: m.DownloadPage }))),
);
export const FaqPage = lazy(
  piece(() => import('@/features/landing/FaqPage').then((m) => ({ default: m.FaqPage }))),
);
export const SupportPage = lazy(
  piece(() => import('@/features/landing/SupportPage').then((m) => ({ default: m.SupportPage }))),
);
export const InfoPage = lazy(
  piece(() => import('@/features/landing/InfoPage').then((m) => ({ default: m.InfoPage }))),
);
export const ContactPage = lazy(
  piece(() => import('@/features/landing/ContactPage').then((m) => ({ default: m.ContactPage }))),
);
export const HomePage = lazy(
  piece(() => import('@/features/catalogue/HomePage').then((m) => ({ default: m.HomePage }))),
);
export const BrowsePage = lazy(
  piece(() => import('@/features/catalogue/BrowsePage').then((m) => ({ default: m.BrowsePage }))),
);
export const AnimePage = lazy(
  piece(() => import('@/features/catalogue/AnimePage').then((m) => ({ default: m.AnimePage }))),
);
export const SearchPage = lazy(
  piece(() => import('@/features/catalogue/SearchPage').then((m) => ({ default: m.SearchPage }))),
);
export const DetailsPage = lazy(
  piece(() => import('@/features/details/DetailsPage').then((m) => ({ default: m.DetailsPage }))),
);
export const NewsPage = lazy(
  piece(() => import('@/features/news/NewsPage').then((m) => ({ default: m.NewsPage }))),
);
export const ArticlePage = lazy(
  piece(() => import('@/features/news/ArticlePage').then((m) => ({ default: m.ArticlePage }))),
);
export const ComingSoonPage = lazy(
  piece(() =>
    import('@/features/upcoming/ComingSoonPage').then((m) => ({ default: m.ComingSoonPage })),
  ),
);
export const SportsPage = lazy(
  piece(() => import('@/features/sports/SportsPage').then((m) => ({ default: m.SportsPage }))),
);
export const TvPage = lazy(
  piece(() => import('@/features/tv/TvPage').then((m) => ({ default: m.TvPage }))),
);
export const LibraryPage = lazy(
  piece(() => import('@/features/library/LibraryPage').then((m) => ({ default: m.LibraryPage }))),
);
export const ProfilePage = lazy(
  piece(() => import('@/features/profiles/ProfilePage').then((m) => ({ default: m.ProfilePage }))),
);
export const TvLinkPage = lazy(
  piece(() => import('@/features/cast/TvLinkPage').then((m) => ({ default: m.TvLinkPage }))),
);
export const ImdbRedirect = lazy(
  piece(() => import('@/features/addons/ImdbRedirect').then((m) => ({ default: m.ImdbRedirect }))),
);
export const AdminLayout = lazy(
  piece(() => import('@/features/admin/AdminLayout').then((m) => ({ default: m.AdminLayout }))),
);
export const AddonsAdminPage = lazy(
  piece(() =>
    import('@/features/addons/AddonsAdminPage').then((m) => ({ default: m.AddonsAdminPage })),
  ),
);
export const AdminPage = lazy(
  piece(() => import('@/features/admin/AdminPage').then((m) => ({ default: m.AdminPage }))),
);
export const StatusPage = lazy(
  piece(() => import('@/features/status/StatusPage').then((m) => ({ default: m.StatusPage }))),
);
export const StatusAdminPage = lazy(
  piece(() =>
    import('@/features/status/StatusAdminPage').then((m) => ({ default: m.StatusAdminPage })),
  ),
);
export const MaintenanceAdminPage = lazy(
  piece(() =>
    import('@/features/maintenance/MaintenanceAdminPage').then((m) => ({
      default: m.MaintenanceAdminPage,
    })),
  ),
);
export const ThemesAdminPage = lazy(
  piece(() =>
    import('@/features/themes/ThemesAdminPage').then((m) => ({ default: m.ThemesAdminPage })),
  ),
);
export const SupportAdminPage = lazy(
  piece(() =>
    import('@/features/support/SupportAdminPage').then((m) => ({ default: m.SupportAdminPage })),
  ),
);
export const DiagnosePage = lazy(
  piece(() => import('@/features/admin/DiagnosePage').then((m) => ({ default: m.DiagnosePage }))),
);
