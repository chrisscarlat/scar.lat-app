// Public settings for app.scar.lat. The anon key is the PUBLIC key (Supabase: Project settings > API > anon / publishable).
// It cannot read anything by itself: the database only answers the two readers in supabase-access.sql after sign-in (see supabase-access.sql).
window.SCAR_APP = {
  supabaseUrl: 'https://dcfuliyfkbeyqmumfagp.supabase.co',
  supabaseAnonKey: 'sb_publishable_bD520VUu3XognstlVrg2hg_9nWxyjzG'
};
