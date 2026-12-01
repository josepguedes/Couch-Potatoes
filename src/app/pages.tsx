import { lazy } from 'react';

// Route-level code splitting: each page downloads only when first visited.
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
export const DiagnosePage = lazy(() =>
  import('@/features/admin/DiagnosePage').then((m) => ({ default: m.DiagnosePage })),
);
