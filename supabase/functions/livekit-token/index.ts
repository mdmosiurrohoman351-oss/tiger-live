import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2.49.1";
import { AccessToken, TrackSource, RoomServiceClient } from "npm:livekit-server-sdk@2.20.1";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const LIVEKIT_API_KEY = Deno.env.get("LIVEKIT_API_KEY")!;
const LIVEKIT_API_SECRET = Deno.env.get("LIVEKIT_API_SECRET")!;
const LIVEKIT_URL = Deno.env.get("LIVEKIT_URL")!;

const allowedOrigins = new Set([
  "https://mdmosiurrohoman351-oss.github.io",
  "capacitor://localhost",
  "https://localhost",
  "http://localhost",
]);
function corsHeaders(origin: string | null) {
  return {
    "Access-Control-Allow-Origin": origin && allowedOrigins.has(origin) ? origin : "https://mdmosiurrohoman351-oss.github.io",
    "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Vary": "Origin",
    "Content-Type": "application/json",
  };
}
function json(data: unknown, status: number, origin: string | null) {
  return new Response(JSON.stringify(data), { status, headers: corsHeaders(origin) });
}

Deno.serve(async (req: Request) => {
  const origin = req.headers.get("origin");
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders(origin) });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405, origin);
  try {
    const bearer = req.headers.get("authorization")?.match(/^Bearer\s+(.+)$/i)?.[1];
    if (!bearer) return json({ error: "Authentication required" }, 401, origin);
    if (!SUPABASE_SERVICE_ROLE_KEY || !LIVEKIT_API_KEY || !LIVEKIT_API_SECRET || !LIVEKIT_URL) {
      return json({ error: "Room service is not configured on the server" }, 503, origin);
    }
    const admin = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
      auth: { autoRefreshToken: false, persistSession: false },
    });
    const { data: authData, error: authError } = await admin.auth.getUser(bearer);
    const user = authData?.user;
    if (authError || !user) return json({ error: "Invalid or expired session" }, 401, origin);

    const body = await req.json().catch(() => ({}));
    const action = typeof body?.action === "string" ? body.action : "";
    const roomId = typeof body?.roomId === "string" ? body.roomId.trim() : "";
    const roomMatch = roomId.match(/^(audio|video)-(?:(?:[1-9]|1[0-9]|20)|[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12})$/i);
    if (!roomMatch) return json({ error: "Invalid room" }, 400, origin);
    const roomType = roomMatch[1];
    const { data: liveRoom, error: liveRoomError } = await admin
      .from("tiger_live_live_rooms")
      .select("id, host_user_id, is_live")
      .eq("room_id", roomId)
      .eq("is_live", true)
      .gt("updated_at", new Date(Date.now() - 10 * 60 * 1000).toISOString())
      .maybeSingle();
    if (liveRoomError) return json({ error: "Unable to verify live room" }, 503, origin);
    if (!liveRoom) return json({ error: "এই লাইভ রুমটি আর চালু নেই।" }, 404, origin);

    if (action === "speaker-permission") {
      const targetUserId = typeof body?.targetUserId === "string" ? body.targetUserId : "";
      const enabled = body?.enabled === true;
      if (!targetUserId || targetUserId === liveRoom.host_user_id) return json({ error: "Invalid caller identity" }, 400, origin);
      if (user.id !== liveRoom.host_user_id && user.id !== targetUserId) return json({ error: "Only the host or the caller can change this speaker permission" }, 403, origin);
      const { data: seat, error: seatError } = await admin
        .from("tiger_live_room_call_requests")
        .select("id, caller_user_id, status")
        .eq("room_id", roomId)
        .eq("host_user_id", liveRoom.host_user_id)
        .eq("caller_user_id", targetUserId)
        .eq("status", "accepted")
        .maybeSingle();
      if (enabled && (seatError || !seat)) return json({ error: "No accepted caller seat exists" }, 403, origin);
      const roomService = new RoomServiceClient(LIVEKIT_URL, LIVEKIT_API_KEY, LIVEKIT_API_SECRET);
      try {
        await roomService.updateParticipant(roomId, targetUserId, {
          permission: {
            canPublish: enabled,
            canSubscribe: true,
            canPublishData: true,
            canPublishSources: enabled ? (roomType === "audio" ? [TrackSource.MICROPHONE] : [TrackSource.CAMERA, TrackSource.MICROPHONE]) : [],
          },
        });
      } catch (e) {
        const detail = e instanceof Error ? e.message : String(e);
        return json({ error: "Unable to update caller publishing permission", detail }, 409, origin);
      }
      return json({ success: true, targetUserId, canPublish: enabled }, 200, origin);
    }
    const isRoomHost = liveRoom.host_user_id === user.id;

    const [{ data: profile, error: profileError }, { data: controls, error: controlsError }] = await Promise.all([
      admin.from("profiles").select("display_name, full_name, is_banned").eq("id", user.id).maybeSingle(),
      admin.from("tiger_live_user_controls").select("is_blocked").eq("user_id", user.id).maybeSingle(),
    ]);
    if (profileError || controlsError) return json({ error: "Unable to verify account permissions" }, 503, origin);
    if (profile?.is_banned === true || controls?.is_blocked === true) {
      return json({ error: "This account is restricted from joining rooms" }, 403, origin);
    }

    const displayName = String(profile?.display_name || profile?.full_name || user.user_metadata?.full_name || "TIGER LIVE User").slice(0, 80);
    const at = new AccessToken(LIVEKIT_API_KEY, LIVEKIT_API_SECRET, {
      identity: user.id,
      name: displayName,
      ttl: "10m",
    });
    at.addGrant({
      roomJoin: true,
      room: roomId,
      canPublish: isRoomHost,
      canSubscribe: true,
      canPublishData: true,
      canPublishSources: isRoomHost
        ? (roomType === "audio" ? [TrackSource.MICROPHONE] : [TrackSource.CAMERA, TrackSource.MICROPHONE])
        : [],
    });
    const token = await at.toJwt();
    return json({ token, serverUrl: LIVEKIT_URL, wsUrl: LIVEKIT_URL, roomId, identity: user.id, expiresIn: 600 }, 200, origin);
  } catch (error) {
    const err = error instanceof Error ? error : new Error(String(error));
    console.error("livekit-token failure:", err.name, err.message);
    return json({ error: "Unable to create room access token", detail: err.name + ": " + err.message }, 500, origin);
  }
});
