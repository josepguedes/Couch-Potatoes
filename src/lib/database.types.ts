// Mirrors supabase/migrations. Regenerate with `npm run db:types` once the local
// stack is running, or keep in sync by hand when the schema changes.

export type MediaType = 'movie' | 'tv';
export type Language = 'en' | 'pt';
export type AppRole = 'owner' | 'admin' | 'member' | 'pending' | 'banned';

type Table<Row, Insert, Update = Partial<Insert>> = {
  Row: Row;
  Insert: Insert;
  Update: Update;
  Relationships: [];
};

export type Profile = {
  id: string;
  display_name: string;
  avatar_url: string | null;
  preferred_language: Language;
  role: AppRole;
  access_requested_at: string | null;
  access_rejected_at: string | null;
  created_at: string;
  updated_at: string;
};

/** Row returned by the admin_list_users() RPC. */
export type AdminUser = {
  id: string;
  display_name: string;
  avatar_url: string | null;
  role: AppRole;
  email: string;
  created_at: string;
  last_sign_in_at: string | null;
  email_confirmed: boolean;
  preferred_language: Language;
  access_requested_at: string | null;
  access_rejected_at: string | null;
};

export type AdminStats = {
  members: number;
  pending: number;
  banned: number;
  watchlist: number;
  watched: number;
  recommendations: number;
};

export type Viewer = {
  id: string;
  account_id: string;
  name: string;
  created_at: string;
};

export type WatchlistItem = {
  id: number;
  user_id: string;
  viewer_id: string;
  tmdb_id: number;
  media_type: MediaType;
  added_at: string;
};

export type WatchHistoryItem = {
  id: number;
  user_id: string;
  viewer_id: string;
  tmdb_id: number;
  media_type: MediaType;
  season: number | null;
  episode: number | null;
  rating: number | null;
  watched_at: string;
};

export type Recommendation = {
  id: number;
  from_user: string;
  to_user: string | null;
  tmdb_id: number;
  media_type: MediaType;
  note: string | null;
  created_at: string;
};

export type WatchProgress = {
  user_id: string;
  viewer_id: string;
  tmdb_id: number;
  media_type: MediaType;
  season: number | null;
  episode: number | null;
  position_seconds: number;
  duration_seconds: number;
  updated_at: string;
};

export type AddonCatalog = {
  type: string;
  id: string;
  name: string | null;
  extraRequired?: boolean;
};

export type Addon = {
  id: string;
  manifest_url: string;
  addon_id: string;
  name: string;
  version: string;
  description: string | null;
  logo: string | null;
  types: string[];
  resources: string[];
  catalogs: AddonCatalog[];
  manifest: Record<string, unknown>;
  enabled: boolean;
  position: number;
  added_by: string | null;
  created_at: string;
  updated_at: string;
};

export type ThemeMode = 'auto' | 'on' | 'off';

export type SiteTheme = {
  id: string;
  mode: ThemeMode;
  snow: boolean;
  updated_at: string;
};

export type Platform = 'web' | 'desktop' | 'mobile' | 'tv';
export type PlatformState = 'operational' | 'down';

export type PlatformStatus = {
  id: Platform;
  status: PlatformState;
  updated_at: string;
};
export type SectionId = 'home' | 'movies' | 'series' | 'anime' | 'sports' | 'tv';
export type SectionState = 'open' | 'maintenance';
export type SectionStatus = { id: SectionId; status: SectionState; updated_at: string };

export type SupportTopic = 'account' | 'watching' | 'subtitles' | 'app' | 'other';
export type SupportStatus = 'open' | 'done';

export type SupportRequest = {
  id: number;
  created_at: string;
  user_id: string | null;
  name: string;
  email: string;
  topic: SupportTopic;
  message: string;
  status: SupportStatus;
};

export type AccessMessage = {
  id: number;
  user_id: string;
  from_admin: boolean;
  body: string;
  created_at: string;
};

export type BannedIp = { ip: string; note: string | null; created_at: string };

type AddonFields = Omit<
  Addon,
  'id' | 'enabled' | 'position' | 'added_by' | 'created_at' | 'updated_at'
>;

export type Database = {
  public: {
    Tables: {
      profiles: Table<
        Profile,
        never,
        Partial<Pick<Profile, 'display_name' | 'avatar_url' | 'preferred_language'>>
      >;
      watchlist: Table<
        WatchlistItem,
        Pick<WatchlistItem, 'tmdb_id' | 'media_type' | 'viewer_id'> & {
          user_id?: string;
          added_at?: string;
        }
      >;
      watch_history: Table<
        WatchHistoryItem,
        Pick<WatchHistoryItem, 'tmdb_id' | 'media_type' | 'viewer_id'> &
          Partial<
            Pick<WatchHistoryItem, 'user_id' | 'season' | 'episode' | 'rating' | 'watched_at'>
          >
      >;
      viewers: Table<Viewer, Pick<Viewer, 'name'>, Pick<Viewer, 'name'>>;
      recommendations: Table<
        Recommendation,
        Pick<Recommendation, 'tmdb_id' | 'media_type'> &
          Partial<Pick<Recommendation, 'from_user' | 'to_user' | 'note'>>
      >;
      watch_progress: Table<
        WatchProgress,
        Pick<WatchProgress, 'tmdb_id' | 'media_type' | 'viewer_id'> &
          Partial<
            Pick<
              WatchProgress,
              'user_id' | 'season' | 'episode' | 'position_seconds' | 'duration_seconds'
            >
          >
      >;
      addons: Table<
        Addon,
        AddonFields & Partial<Pick<Addon, 'enabled' | 'position'>>,
        Partial<AddonFields & Pick<Addon, 'enabled' | 'position'>>
      >;
      support_requests: Table<
        SupportRequest,
        Pick<SupportRequest, 'name' | 'email' | 'topic' | 'message'>,
        Partial<Pick<SupportRequest, 'status'>>
      >;
      access_messages: Table<AccessMessage, Pick<AccessMessage, 'user_id' | 'from_admin' | 'body'>>;
      banned_ips: Table<BannedIp, never>;
      site_themes: Table<SiteTheme, never, Partial<Pick<SiteTheme, 'mode' | 'snow'>>>;
      platform_status: Table<PlatformStatus, never, Partial<Pick<PlatformStatus, 'status'>>>;
      section_status: Table<SectionStatus, never, Partial<Pick<SectionStatus, 'status'>>>;
    };
    Views: Record<never, never>;
    Functions: {
      chat_say: { Args: { room: string; body: string; viewer?: string }; Returns: undefined };
      chat_block: {
        Args: { target: string; minutes: number | null; room: string };
        Returns: undefined;
      };
      chat_unblock: { Args: { target: string; room: string }; Returns: undefined };
      chat_blocked_list: {
        Args: Record<string, never>;
        Returns: { user_id: string; name: string; until: string | null }[];
      };
      chat_my_block: { Args: Record<string, never>; Returns: { until: string | null }[] };
      admin_ban_user: { Args: { target: string }; Returns: undefined };
      owner_ban_ip: { Args: { address: string }; Returns: undefined };
      owner_ban_user_ips: { Args: { target: string }; Returns: number };
      my_role: { Args: Record<string, never>; Returns: AppRole };
      is_member: { Args: Record<string, never>; Returns: boolean };
      is_admin: { Args: Record<string, never>; Returns: boolean };
      admin_list_users: { Args: Record<string, never>; Returns: AdminUser[] };
      admin_set_role: { Args: { target: string; new_role: AppRole }; Returns: undefined };
      admin_remove_user: { Args: { target: string }; Returns: undefined };
      request_access: { Args: Record<string, never>; Returns: undefined };
      admin_reject_access: { Args: { target: string }; Returns: undefined };
      admin_stats: { Args: Record<string, never>; Returns: AdminStats };
      claim_stream: { Args: { device: string }; Returns: boolean };
      release_stream: { Args: { device: string }; Returns: undefined };
      admin_reorder_addons: { Args: { ids: string[] }; Returns: undefined };
    };
    Enums: { media_type: MediaType; app_role: AppRole };
    CompositeTypes: Record<never, never>;
  };
};
