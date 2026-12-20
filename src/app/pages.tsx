import { lazy } from 'react';

// Route-level code splitting: each page downloads only when first visited.
export const LandingPage = lazy(() =>
  import('@/features/landing/LandingPage').then((m) => ({ default: m.LandingPage })),
);
export const AboutPage = lazy(() =>
  import('@/features/landing/AboutPage').then((m) => ({ default: m.AboutPage })),
);
export const DownloadPage = lazy(() =>
  import('@/features/landing/DownloadPage').then((m) => ({ default: m.DownloadPage })),
);
export const FaqPage = lazy(() =>
  import('@/features/landing/FaqPage').then((m) => ({ default: m.FaqPage })),
);
export const SupportPage = lazy(() =>
  import('@/features/landing/SupportPage').then((m) => ({ default: m.SupportPage })),
);
export const InfoPage = lazy(() =>
  import('@/features/landing/InfoPage').then((m) => ({ default: m.InfoPage })),
);
export const ContactPage = lazy(() =>
  import('@/features/landing/ContactPage').then((m) => ({ default: m.ContactPage })),
);
export const HomePage = lazy(() =>
  import('@/features/catalogue/HomePage').then((m) => ({ default: m.HomePage })),
);
export const BrowsePage = lazy(() =>
  import('@/features/catalogue/BrowsePage').then((m) => ({ default: m.BrowsePage })),
);
export const AnimePage = lazy(() =>
  import('@/features/catalogue/AnimePage').then((m) => ({ default: m.AnimePage })),
);
export const SearchPage = lazy(() =>
  import('@/features/catalogue/SearchPage').then((m) => ({ default: m.SearchPage })),
);
export const DetailsPage = lazy(() =>
  import('@/features/details/DetailsPage').then((m) => ({ default: m.DetailsPage })),
);
export const NewsPage = lazy(() =>
  import('@/features/news/NewsPage').then((m) => ({ default: m.NewsPage })),
);
export const ArticlePage = lazy(() =>
  import('@/features/news/ArticlePage').then((m) => ({ default: m.ArticlePage })),
);
export const HelpPage = lazy(() =>
  import('@/features/help/HelpPage').then((m) => ({ default: m.HelpPage })),
);
export const ComingSoonPage = lazy(() =>
  import('@/features/upcoming/ComingSoonPage').then((m) => ({ default: m.ComingSoonPage })),
);
export const LibraryPage = lazy(() =>
  import('@/features/library/LibraryPage').then((m) => ({ default: m.LibraryPage })),
);
export const ProfilePage = lazy(() =>
  import('@/features/profiles/ProfilePage').then((m) => ({ default: m.ProfilePage })),
);
export const ImdbRedirect = lazy(() =>
  import('@/features/addons/ImdbRedirect').then((m) => ({ default: m.ImdbRedirect })),
);
export const AdminLayout = lazy(() =>
  import('@/features/admin/AdminLayout').then((m) => ({ default: m.AdminLayout })),
);
export const AddonsAdminPage = lazy(() =>
  import('@/features/addons/AddonsAdminPage').then((m) => ({ default: m.AddonsAdminPage })),
);
export const AdminPage = lazy(() =>
  import('@/features/admin/AdminPage').then((m) => ({ default: m.AdminPage })),
);
export const ThemesAdminPage = lazy(() =>
  import('@/features/themes/ThemesAdminPage').then((m) => ({ default: m.ThemesAdminPage })),
);
export const SupportAdminPage = lazy(() =>
  import('@/features/support/SupportAdminPage').then((m) => ({ default: m.SupportAdminPage })),
);
export const DiagnosePage = lazy(() =>
  import('@/features/admin/DiagnosePage').then((m) => ({ default: m.DiagnosePage })),
);
