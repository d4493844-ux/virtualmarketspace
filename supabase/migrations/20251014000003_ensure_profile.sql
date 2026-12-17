/*
  Self-repair for profiles. If someone has a login but no profile row (a failed earlier signup, or a
  Google sign-in whose profile could not be created), the app calls ensure_profile() and the row is
  created on the spot. If it still cannot be created, the REAL database error is returned and shown,
  instead of the app silently sending the person back to the sign-up page.
  Safe to run more than once.
*/

CREATE OR REPLACE FUNCTION public.ensure_profile()
RETURNS public.users
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_uid uuid := auth.uid();
  a auth.users%ROWTYPE;
  meta jsonb;
  v_name text;
  v_type text;
  r public.users;
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'NOT_SIGNED_IN'; END IF;

  SELECT * INTO r FROM public.users WHERE id = v_uid;
  IF FOUND THEN RETURN r; END IF;

  SELECT * INTO a FROM auth.users WHERE id = v_uid;
  meta := coalesce(a.raw_user_meta_data, '{}'::jsonb);
  v_name := coalesce(nullif(meta->>'display_name',''), nullif(meta->>'full_name',''), nullif(meta->>'name',''), nullif(split_part(coalesce(a.email,''),'@',1),''), 'VMS user');
  v_type := nullif(meta->>'account_type','');

  -- Free the email if an old profile with no login is holding it
  IF a.email IS NOT NULL THEN
    UPDATE public.users u
    SET email = 'orphan-' || substr(u.id::text,1,8) || '+' || u.email
    WHERE lower(u.email) = lower(a.email) AND u.id <> v_uid
      AND NOT EXISTS (SELECT 1 FROM auth.users x WHERE x.id = u.id);
  END IF;

  INSERT INTO public.users (id, email, display_name, avatar_url, is_seller, onboarded)
  VALUES (v_uid, a.email, v_name, coalesce(nullif(meta->>'avatar_url',''), nullif(meta->>'picture','')), coalesce(v_type = 'seller', false), v_type IS NOT NULL)
  ON CONFLICT (id) DO NOTHING;

  BEGIN
    INSERT INTO public.wallets (user_id, balance) VALUES (v_uid, 0) ON CONFLICT (user_id) DO NOTHING;
  EXCEPTION WHEN others THEN NULL;
  END;

  SELECT * INTO r FROM public.users WHERE id = v_uid;
  RETURN r;
END $$;

REVOKE ALL ON FUNCTION public.ensure_profile() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.ensure_profile() TO authenticated;

-- Repair everyone who already has a login but no profile (best effort, one by one)
DO $$
DECLARE a record; v_type text; v_name text;
BEGIN
  FOR a IN SELECT * FROM auth.users x WHERE NOT EXISTS (SELECT 1 FROM public.users u WHERE u.id = x.id) LOOP
    BEGIN
      v_type := nullif(coalesce(a.raw_user_meta_data,'{}'::jsonb)->>'account_type','');
      v_name := coalesce(nullif(a.raw_user_meta_data->>'display_name',''), nullif(a.raw_user_meta_data->>'full_name',''), nullif(a.raw_user_meta_data->>'name',''), nullif(split_part(coalesce(a.email,''),'@',1),''), 'VMS user');
      UPDATE public.users u SET email = 'orphan-' || substr(u.id::text,1,8) || '+' || u.email
      WHERE lower(u.email) = lower(a.email) AND u.id <> a.id AND NOT EXISTS (SELECT 1 FROM auth.users y WHERE y.id = u.id);
      INSERT INTO public.users (id, email, display_name, avatar_url, is_seller, onboarded)
      VALUES (a.id, a.email, v_name, coalesce(nullif(a.raw_user_meta_data->>'avatar_url',''), nullif(a.raw_user_meta_data->>'picture','')), coalesce(v_type = 'seller', false), v_type IS NOT NULL)
      ON CONFLICT (id) DO NOTHING;
      BEGIN INSERT INTO public.wallets (user_id, balance) VALUES (a.id, 0) ON CONFLICT (user_id) DO NOTHING;
      EXCEPTION WHEN others THEN NULL; END;
    EXCEPTION WHEN others THEN
      RAISE NOTICE 'could not repair %: %', a.id, SQLERRM;
    END;
  END LOOP;
END $$;

-- Should return no rows. Any row here is a login that still has no profile.
SELECT a.id, a.email, a.created_at FROM auth.users a
WHERE NOT EXISTS (SELECT 1 FROM public.users u WHERE u.id = a.id)
ORDER BY a.created_at DESC;
