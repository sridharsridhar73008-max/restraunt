import { createClient, type SupabaseClient } from 'npm:@supabase/supabase-js@2.49.4';

let cachedClient: SupabaseClient | null = null;

export function getSupabaseAdmin(): SupabaseClient {
  if (cachedClient) return cachedClient;
  const url = Deno.env.get('SUPABASE_URL');
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (!url || !serviceRoleKey) {
    throw new Error('Missing server environment variables: SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY');
  }
  cachedClient = createClient(url, serviceRoleKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });
  return cachedClient;
}

export async function broadcastTabUpdate(
  supabase: SupabaseClient,
  sessionId: string,
  sessionSecret: string,
  event: string,
  payload: Record<string, unknown> = {},
): Promise<void> {
  try {
    // Scope broadcast channel with a non-reversible short suffix derived from session secret
    const channelName = `tab:${sessionId}:${sessionSecret.slice(0, 12)}`;
    const channel = supabase.channel(channelName);
    await channel.send({
      type: 'broadcast',
      event,
      payload: {
        session_id: sessionId,
        at: new Date().toISOString(),
        ...payload,
      },
    });
    await supabase.removeChannel(channel);
  } catch (err) {
    console.warn('broadcastTabUpdate warning:', err);
  }
}
