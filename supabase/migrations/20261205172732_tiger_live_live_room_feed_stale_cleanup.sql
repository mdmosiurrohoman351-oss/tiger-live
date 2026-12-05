-- TIGER LIVE active room feed and stale room cleanup
CREATE OR REPLACE FUNCTION public.tiger_live_list_active_rooms()
RETURNS TABLE (
  id uuid, host_user_id uuid, room_id text, room_type text, room_title text,
  host_display_name text, host_username text, host_avatar text, host_avatar_url text,
  host_tiger_id text, host_serial_id bigint, vip_frame_name text, vip_frame_path text,
  location_city text, location_country text, created_at timestamptz
)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = ''
AS $function$
BEGIN
  IF (SELECT auth.uid()) IS NULL THEN RAISE EXCEPTION 'Authentication required'; END IF;
  RETURN QUERY
  SELECT lr.id, lr.host_user_id, lr.room_id, lr.room_type, lr.room_title,
    COALESCE(NULLIF(p.display_name,''),NULLIF(p.full_name,''),NULLIF(lr.host_display_name,''),'TIGER LIVE User'),
    COALESCE(NULLIF(p.username,''),NULLIF(lr.host_username,''),'user'),
    lr.host_avatar, p.avatar_url, COALESCE(NULLIF(p.tiger_id,''),p.tiger_serial_id::text),
    p.tiger_serial_id, vf.frame_name, vf.storage_path, lr.location_city, lr.location_country, lr.created_at
  FROM public.tiger_live_live_rooms lr
  LEFT JOIN public.profiles p ON p.id=lr.host_user_id
  LEFT JOIN LATERAL (
    SELECT f.frame_name,f.storage_path
    FROM public.tiger_live_user_vip_frames a
    JOIN public.tiger_live_vip_frames f ON f.id=a.frame_id
    WHERE a.user_id=lr.host_user_id AND a.is_active=true AND f.is_active=true
    ORDER BY a.updated_at DESC NULLS LAST LIMIT 1
  ) vf ON true
  WHERE lr.is_live=true
    AND lr.updated_at > pg_catalog.now()-interval '2 minutes'
    AND COALESCE(p.is_banned,false)=false
  ORDER BY lr.created_at DESC LIMIT 60;
END;
$function$;
REVOKE ALL ON FUNCTION public.tiger_live_list_active_rooms() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.tiger_live_list_active_rooms() FROM anon;
GRANT EXECUTE ON FUNCTION public.tiger_live_list_active_rooms() TO authenticated;
CREATE INDEX IF NOT EXISTS tiger_live_live_rooms_active_updated_idx
ON public.tiger_live_live_rooms(updated_at DESC) WHERE is_live=true;
UPDATE public.tiger_live_live_rooms
SET is_live=false, ended_at=COALESCE(ended_at,updated_at,pg_catalog.now()), updated_at=pg_catalog.now()
WHERE is_live=true AND updated_at<=pg_catalog.now()-interval '2 minutes';
