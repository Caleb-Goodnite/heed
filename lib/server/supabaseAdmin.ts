import "server-only";
import { createClient, type SupabaseClient, type User } from "@supabase/supabase-js";

let admin: SupabaseClient | null = null;

/** Service-role client. Server only: bypasses RLS. */
export function supabaseAdmin(): SupabaseClient | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return null;
  return (admin ??= createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } }));
}

/** Validates the Bearer token from the browser and returns the user, or null. */
export async function userFromRequest(req: Request): Promise<User | null> {
  const token = req.headers.get("authorization")?.match(/^Bearer (.+)$/)?.[1];
  const sb = supabaseAdmin();
  if (!token || !sb) return null;
  const { data, error } = await sb.auth.getUser(token);
  return error ? null : data.user;
}

export const json = (data: unknown, status = 200) => Response.json(data, { status });
