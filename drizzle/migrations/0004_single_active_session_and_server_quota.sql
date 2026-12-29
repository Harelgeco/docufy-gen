ALTER TABLE public.profiles ADD COLUMN active_session_at timestamptz;
COMMENT ON COLUMN public.profiles.active_session_at IS 'Creation time of the newest sign-in; older sessions are refused. No device or IP data.';

CREATE TABLE public.issue_reservations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  document_count integer NOT NULL,
  released boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX issue_reservations_user_id_idx ON public.issue_reservations (user_id, created_at DESC);
REVOKE ALL ON public.issue_reservations FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.issue_reservations TO service_role;
ALTER TABLE public.issue_reservations ENABLE ROW LEVEL SECURITY;
COMMENT ON TABLE public.issue_reservations IS 'Reached only through reserve_documents and release_documents; no direct client access.';

CREATE FUNCTION public.free_monthly_limit() RETURNS integer
LANGUAGE sql IMMUTABLE SET search_path = public AS $$ SELECT 3 $$;

-- Internal: 'active', 'replaced' (a newer sign-in exists) or 'ended'. Locks the caller's profile row.
CREATE FUNCTION public.current_session_state() RETURNS text
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  uid uuid := auth.uid();
  sid uuid := nullif(auth.jwt() ->> 'session_id', '')::uuid;
  stored timestamptz;
  mine timestamptz;
  newest timestamptz;
BEGIN
  IF uid IS NULL OR sid IS NULL THEN RETURN 'ended'; END IF;
  SELECT p.active_session_at INTO stored FROM public.profiles p WHERE p.id = uid FOR UPDATE;
  IF NOT FOUND THEN RETURN 'ended'; END IF;
  SELECT s.created_at INTO mine FROM auth.sessions s WHERE s.id = sid AND s.user_id = uid;
  IF mine IS NULL THEN RETURN 'ended'; END IF;
  SELECT max(s.created_at) INTO newest FROM auth.sessions s WHERE s.user_id = uid;
  IF mine < greatest(stored, newest) THEN RETURN 'replaced'; END IF;
  IF stored IS DISTINCT FROM mine THEN
    UPDATE public.profiles SET active_session_at = mine WHERE id = uid;
  END IF;
  RETURN 'active';
END; $$;

CREATE FUNCTION public.get_account_status()
RETURNS TABLE(status text, tier text, used integer, monthly_limit integer)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE st text := public.current_session_state();
BEGIN
  IF st <> 'active' THEN
    RETURN QUERY SELECT st, NULL::text, NULL::integer, NULL::integer;
    RETURN;
  END IF;
  RETURN QUERY
  SELECT st, p.tier::text,
    CASE WHEN p.usage_month = date_trunc('month', now())::date THEN p.month_issued ELSE 0 END,
    CASE WHEN p.tier = 'free' THEN public.free_monthly_limit() END
  FROM public.profiles p WHERE p.id = auth.uid();
END; $$;

CREATE FUNCTION public.reserve_documents(_count integer)
RETURNS TABLE(status text, reservation_id uuid, remaining integer)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  uid uuid := auth.uid();
  m date := date_trunc('month', now())::date;
  st text := public.current_session_state();
  t public.subscription_tier;
  used_now integer;
  left_now integer;
  rid uuid;
BEGIN
  IF st <> 'active' THEN RETURN QUERY SELECT st, NULL::uuid, NULL::integer; RETURN; END IF;
  IF _count IS NULL OR _count < 1 OR _count > 10000 THEN
    RETURN QUERY SELECT 'invalid'::text, NULL::uuid, NULL::integer; RETURN;
  END IF;
  SELECT p.tier, CASE WHEN p.usage_month = m THEN p.month_issued ELSE 0 END
    INTO t, used_now FROM public.profiles p WHERE p.id = uid;
  IF t = 'free' THEN
    left_now := greatest(0, public.free_monthly_limit() - used_now);
    IF _count > left_now THEN
      RETURN QUERY SELECT 'over_limit'::text, NULL::uuid, left_now; RETURN;
    END IF;
    left_now := left_now - _count;
  END IF;
  UPDATE public.profiles SET documents_issued = documents_issued + _count,
    month_issued = used_now + _count, usage_month = m WHERE id = uid;
  DELETE FROM public.issue_reservations r WHERE r.user_id = uid AND r.created_at < now() - interval '1 day';
  INSERT INTO public.issue_reservations (user_id, document_count) VALUES (uid, _count) RETURNING id INTO rid;
  RETURN QUERY SELECT 'ok'::text, rid, left_now;
END; $$;

-- Gives back documents that failed to generate; each reservation can be released once.
CREATE FUNCTION public.release_documents(_reservation_id uuid, _count integer) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE reserved_at timestamptz;
BEGIN
  IF _count IS NULL OR _count < 1 THEN RETURN; END IF;
  UPDATE public.issue_reservations r SET released = true
  WHERE r.id = _reservation_id AND r.user_id = auth.uid() AND NOT r.released
    AND _count <= r.document_count AND r.created_at > now() - interval '1 day'
  RETURNING r.created_at INTO reserved_at;
  IF NOT FOUND THEN RETURN; END IF;
  UPDATE public.profiles SET documents_issued = greatest(0, documents_issued - _count),
    month_issued = CASE WHEN usage_month = date_trunc('month', reserved_at)::date
      THEN greatest(0, month_issued - _count) ELSE month_issued END
  WHERE id = auth.uid();
END; $$;

REVOKE EXECUTE ON FUNCTION public.current_session_state(), public.free_monthly_limit() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.get_account_status(), public.reserve_documents(integer), public.release_documents(uuid, integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_account_status(), public.reserve_documents(integer), public.release_documents(uuid, integer) TO authenticated, service_role;
COMMENT ON FUNCTION public.record_documents_issued(integer) IS 'DEPRECATED: replaced by reserve_documents; kept for already-open older pages.';
COMMENT ON FUNCTION public.get_issue_usage() IS 'DEPRECATED: replaced by get_account_status; kept for already-open older pages.';