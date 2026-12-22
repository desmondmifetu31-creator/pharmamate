import { createClient } from '@supabase/supabase-js';

const SUPABASE_URL =
  import.meta.env.VITE_SUPABASE_URL || 'https://bfozqrrtibpavxtjvkli.supabase.co';
const SUPABASE_PUBLISHABLE_KEY =
  import.meta.env.VITE_SUPABASE_ANON_KEY || 'sb_publishable_o4rapPCnraOAbk1wm5a7Ow_EGirP4dI';

export const supabase = createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: true,
  },
});

export interface AppTimestamp {
  toMillis(): number;
  toDate(): Date;
  toISOString(): string;
}

export function toAppTimestamp(value?: string | number | Date | null): AppTimestamp {
  const date = value instanceof Date ? value : value ? new Date(value) : new Date();
  const safeMs = Number.isNaN(date.getTime()) ? Date.now() : date.getTime();
  const safeDate = new Date(safeMs);
  return {
    toMillis: () => safeMs,
    toDate: () => safeDate,
    toISOString: () => safeDate.toISOString(),
  };
}
