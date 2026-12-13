// MS(4)LIFE — public Supabase client only. Never place service-role keys here.
const MS4_SUPABASE_URL = "https://yehheffwgloegvmexqzy.supabase.co";
const MS4_SUPABASE_PUBLISHABLE_KEY = "sb_publishable_tOdDjkFgQmry_2PXk3vM8Q_KZjZTwhg";
if (window.supabase && typeof window.supabase.createClient === "function") {
  window.mh4Supabase = window.supabase.createClient(
    MS4_SUPABASE_URL,
    MS4_SUPABASE_PUBLISHABLE_KEY,
    { auth: { storage: window.localStorage, storageKey: "sb-yehheffwgloegvmexqzy-auth-token", persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, flowType: "pkce" } }
  );
}
