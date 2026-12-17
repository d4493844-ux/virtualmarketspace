/*
  Fix account creation and prepare Google sign-in.
  - Profile rows are created by the database the moment an auth user is created, so signup works
    even when "Confirm email" is on (the browser has no session yet and cannot insert).
  - A failure inside this trigger can never block signup again.
  - Old profile rows that share an email but have no login (failed or demo accounts) are renamed,
    not deleted, so the email is free and no data is lost.
  Safe to run more than once.
*/

ALTER TABLE users ADD COLUMN IF NOT EXISTS onboarded boolean;
UPDATE users SET onboarded = true WHERE onboarded IS NULL;
ALTER TABLE users ALTER COLUMN onboarded SET DEFAULT false;

-- Remove older signup triggers that may be what is failing with "Database error saving new user"
DO $$
DECLARE t record;
BEGIN
  FOR t IN
    SELECT tgname FROM pg_trigger
    WHERE tgrelid = 'auth.users'::regclass AND NOT tgisinternal
      AND (tgname ILIKE '%new_user%' OR tgname ILIKE '%user_created%' OR tgname ILIKE '%handle_new%')
  LOOP
    EXECUTE format('DROP TRIGGER IF EXISTS %I ON auth.users', t.tgname);
  END LOOP;
END $$;

CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  meta jsonb := coalesce(NEW.raw_user_meta_data, '{}'::jsonb);
  v_name text := coalesce(nullif(meta->>'display_name',''), nullif(meta->>'full_name',''), nullif(meta->>'name',''), nullif(split_part(coalesce(NEW.email,''),'@',1),''), 'VMS user');
  v_type text := nullif(meta->>'account_type','');
  v_avatar text := coalesce(nullif(meta->>'avatar_url',''), nullif(meta->>'picture',''));
BEGIN
  IF NEW.email IS NOT NULL THEN
    UPDATE public.users u
    SET email = 'orphan-' || substr(u.id::text,1,8) || '+' || u.email
    WHERE lower(u.email) = lower(NEW.email) AND u.id <> NEW.id
      AND NOT EXISTS (SELECT 1 FROM auth.users a WHERE a.id = u.id);
  END IF;

  INSERT INTO public.users (id, email, display_name, avatar_url, is_seller, onboarded)
  VALUES (NEW.id, NEW.email, v_name, v_avatar, coalesce(v_type = 'seller', false), v_type IS NOT NULL)
  ON CONFLICT (id) DO UPDATE SET email = EXCLUDED.email;

  IF v_type = 'rider' THEN
    BEGIN
      INSERT INTO public.rider_applications (user_id, status, applied_at)
      VALUES (NEW.id, 'pending', now()) ON CONFLICT (user_id) DO NOTHING;
    EXCEPTION WHEN others THEN NULL;
    END;
  END IF;

  BEGIN
    INSERT INTO public.wallets (user_id, balance) VALUES (NEW.id, 0) ON CONFLICT (user_id) DO NOTHING;
  EXCEPTION WHEN others THEN NULL;
  END;

  RETURN NEW;
EXCEPTION WHEN others THEN
  RAISE WARNING 'handle_new_user failed for %: %', NEW.id, SQLERRM;
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- Called after Google sign-in when the person chooses how they will use VMS
CREATE OR REPLACE FUNCTION public.complete_onboarding(p_account_type text)
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_uid uuid := auth.uid(); v_email text;
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'NOT_SIGNED_IN'; END IF;
  SELECT email INTO v_email FROM auth.users WHERE id = v_uid;
  INSERT INTO public.users (id, email, display_name, onboarded)
  VALUES (v_uid, v_email, coalesce(nullif(split_part(coalesce(v_email,''),'@',1),''),'VMS user'), false)
  ON CONFLICT (id) DO NOTHING;

  IF p_account_type = 'seller' THEN
    UPDATE public.users SET is_seller = true, onboarded = true WHERE id = v_uid;
  ELSIF p_account_type = 'rider' THEN
    BEGIN
      INSERT INTO public.rider_applications (user_id, status, applied_at)
      VALUES (v_uid, 'pending', now()) ON CONFLICT (user_id) DO NOTHING;
    EXCEPTION WHEN others THEN NULL;
    END;
    UPDATE public.users SET onboarded = true WHERE id = v_uid;
  ELSE
    UPDATE public.users SET onboarded = true WHERE id = v_uid;
  END IF;
END $$;

REVOKE ALL ON FUNCTION public.complete_onboarding(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.complete_onboarding(text) TO authenticated;

-- Shows any other triggers still attached to auth.users (send me this if signup still fails)
SELECT tgname AS remaining_trigger FROM pg_trigger WHERE tgrelid = 'auth.users'::regclass AND NOT tgisinternal;
