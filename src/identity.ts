import { createClient } from "@supabase/supabase-js";
const url = import.meta.env.VITE_SUPABASE_URL;
export const identity = url
  ? createClient(url, import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY)
  : null;
