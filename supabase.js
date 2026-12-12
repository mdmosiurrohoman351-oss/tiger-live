// MH(4)LIFE — Supabase public client configuration.
// This is the publishable/anon key only. Never place a service-role key in browser code.
const MH4_SUPABASE_URL = "https://yehheffwgloegvmexqzy.supabase.co";
const MH4_SUPABASE_PUBLISHABLE_KEY = "sb_publishable_tOdDjkFgQmry_2PXk3vM8Q_KZjZTwhg";
if (window.supabase && typeof window.supabase.createClient === "function") {
  window.mh4Supabase = window.supabase.createClient(
    MH4_SUPABASE_URL,
    MH4_SUPABASE_PUBLISHABLE_KEY,
    {
      auth: {
        storage: window.localStorage,
        storageKey: "sb-yehheffwgloegvmexqzy-auth-token",
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
        flowType: "pkce"
      }
    }
  );
}
