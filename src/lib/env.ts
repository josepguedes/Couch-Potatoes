const raw = {
  VITE_SUPABASE_URL: import.meta.env.VITE_SUPABASE_URL,
  VITE_SUPABASE_ANON_KEY: import.meta.env.VITE_SUPABASE_ANON_KEY,
};

/** Required variables that are not set. main.tsx shows a setup screen instead of the app. */
export const missingEnv = Object.entries(raw)
  .filter(([, value]) => !value)
  .map(([name]) => name);

export const env = {
  supabaseUrl: raw.VITE_SUPABASE_URL ?? '',
  supabaseAnonKey: raw.VITE_SUPABASE_ANON_KEY ?? '',
  jellyfinUrl: import.meta.env.VITE_JELLYFIN_URL || undefined,
  contactEmail: import.meta.env.VITE_CONTACT_EMAIL || undefined,
  streamingServerUrl: import.meta.env.VITE_STREAMING_SERVER_URL || undefined,
} as const;
