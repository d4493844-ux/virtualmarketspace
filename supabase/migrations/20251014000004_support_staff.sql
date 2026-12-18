/*
  Support desk: staff roles, AI to human handover, and safe staff actions.
  - Admin can make any user "support staff" (users.is_support).
  - Staff see every support chat, including ones the AI assistant is still handling.
  - Staff take over a chat, reply, hand it back to the AI, or resolve it, through safe functions.
  - If the AI assistant fails to answer twice in a row, the chat is sent to the human queue automatically.
  - Closes a hole: the old agent table exposed password hashes to any signed-in user.
  Safe to run more than once.
*/

ALTER TABLE users ADD COLUMN IF NOT EXISTS is_support boolean DEFAULT false;

ALTER TABLE support_sessions ADD COLUMN IF NOT EXISTS agent_user_id uuid REFERENCES users(id) ON DELETE SET NULL;
ALTER TABLE support_sessions ADD COLUMN IF NOT EXISTS needs_human boolean DEFAULT false;
ALTER TABLE support_sessions ADD COLUMN IF NOT EXISTS escalation_reason text;
ALTER TABLE support_sessions ADD COLUMN IF NOT EXISTS bot_misses integer DEFAULT 0;
ALTER TABLE support_sessions ADD COLUMN IF NOT EXISTS last_user_message_at timestamptz;
CREATE INDEX IF NOT EXISTS idx_support_sessions_agent_user ON support_sessions(agent_user_id);
UPDATE support_sessions SET needs_human = true WHERE status = 'waiting' AND needs_human IS NOT TRUE;

-- Is the signed-in person support staff or an admin?
CREATE OR REPLACE FUNCTION public.is_support_staff()
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.users WHERE id = auth.uid() AND (coalesce(is_support,false) OR coalesce(is_admin,false)))
$$;
GRANT EXECUTE ON FUNCTION public.is_support_staff() TO authenticated;

-- Staff can read all chats and the customer's orders (writes go through the functions below)
DROP POLICY IF EXISTS "Staff can view all support sessions" ON support_sessions;
CREATE POLICY "Staff can view all support sessions" ON support_sessions FOR SELECT TO authenticated USING (public.is_support_staff());
DROP POLICY IF EXISTS "Staff can view all support messages" ON support_messages;
CREATE POLICY "Staff can view all support messages" ON support_messages FOR SELECT TO authenticated USING (public.is_support_staff());
DROP POLICY IF EXISTS "Staff can view orders for support" ON orders;
CREATE POLICY "Staff can view orders for support" ON orders FOR SELECT TO authenticated USING (public.is_support_staff());

-- The old agent table let any signed-in user read every agent's password hash. Close it.
DROP POLICY IF EXISTS "Agents can view own record" ON support_agents;

-- Admin: make or remove support staff
CREATE OR REPLACE FUNCTION public.admin_set_support_staff(p_user uuid, p_on boolean)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.users WHERE id = auth.uid() AND coalesce(is_admin,false)) THEN
    RAISE EXCEPTION 'NOT_ADMIN';
  END IF;
  UPDATE public.users SET is_support = p_on WHERE id = p_user;
  IF NOT p_on THEN
    -- chats the removed person was handling go back to the human queue
    UPDATE public.support_sessions SET status = 'waiting', agent_user_id = NULL, needs_human = true,
      escalation_reason = 'Agent was removed from support', updated_at = now()
    WHERE agent_user_id = p_user AND status = 'active';
  END IF;
END $$;

-- Staff: take over a chat from the AI (or from the waiting queue)
CREATE OR REPLACE FUNCTION public.support_take_over(p_session uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_uid uuid := auth.uid(); s public.support_sessions%ROWTYPE; v_name text; v_admin boolean;
BEGIN
  IF NOT public.is_support_staff() THEN RAISE EXCEPTION 'NOT_STAFF'; END IF;
  SELECT * INTO s FROM public.support_sessions WHERE id = p_session FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'NOT_FOUND'; END IF;
  IF s.status IN ('resolved','closed') THEN RAISE EXCEPTION 'ALREADY_CLOSED'; END IF;
  SELECT display_name, coalesce(is_admin,false) INTO v_name, v_admin FROM public.users WHERE id = v_uid;
  IF s.status = 'active' AND s.agent_user_id IS NOT NULL AND s.agent_user_id <> v_uid AND NOT v_admin THEN
    RAISE EXCEPTION 'ALREADY_TAKEN';
  END IF;
  IF s.status = 'active' AND s.agent_user_id = v_uid THEN RETURN; END IF;
  UPDATE public.support_sessions
  SET status = 'active', agent_user_id = v_uid, needs_human = false, escalation_reason = NULL,
      agent_joined_at = coalesce(agent_joined_at, now()), updated_at = now()
  WHERE id = p_session;
  INSERT INTO public.support_messages (session_id, sender_type, sender_id, content)
  VALUES (p_session, 'system', 'system', 'Support agent ' || coalesce(v_name, '') || ' has joined the chat. You are now talking to a person.');
END $$;

-- Staff: reply in a chat they have taken over
CREATE OR REPLACE FUNCTION public.support_send(p_session uuid, p_text text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_uid uuid := auth.uid(); s public.support_sessions%ROWTYPE; v_admin boolean;
BEGIN
  IF NOT public.is_support_staff() THEN RAISE EXCEPTION 'NOT_STAFF'; END IF;
  IF coalesce(btrim(p_text),'') = '' THEN RETURN; END IF;
  SELECT * INTO s FROM public.support_sessions WHERE id = p_session;
  IF NOT FOUND THEN RAISE EXCEPTION 'NOT_FOUND'; END IF;
  SELECT coalesce(is_admin,false) INTO v_admin FROM public.users WHERE id = v_uid;
  IF s.status <> 'active' OR (s.agent_user_id IS DISTINCT FROM v_uid AND NOT v_admin) THEN RAISE EXCEPTION 'NOT_YOUR_CHAT'; END IF;
  INSERT INTO public.support_messages (session_id, sender_type, sender_id, content)
  VALUES (p_session, 'agent', v_uid::text, btrim(p_text));
  UPDATE public.support_sessions SET updated_at = now() WHERE id = p_session;
END $$;

-- Staff: give the chat back to the AI assistant
CREATE OR REPLACE FUNCTION public.support_hand_back(p_session uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT public.is_support_staff() THEN RAISE EXCEPTION 'NOT_STAFF'; END IF;
  UPDATE public.support_sessions
  SET status = 'bot', agent_user_id = NULL, needs_human = false, escalation_reason = NULL, bot_misses = 0, updated_at = now()
  WHERE id = p_session AND status IN ('active','waiting');
  IF FOUND THEN
    INSERT INTO public.support_messages (session_id, sender_type, sender_id, content)
    VALUES (p_session, 'system', 'system', 'You are back with the VMS assistant. If you need a person again, just type "agent".');
  END IF;
END $$;

-- Staff: mark a chat resolved
CREATE OR REPLACE FUNCTION public.support_resolve(p_session uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT public.is_support_staff() THEN RAISE EXCEPTION 'NOT_STAFF'; END IF;
  UPDATE public.support_sessions SET status = 'resolved', resolved_at = now(), needs_human = false, updated_at = now()
  WHERE id = p_session AND status IN ('bot','waiting','active');
  IF FOUND THEN
    INSERT INTO public.support_messages (session_id, sender_type, sender_id, content)
    VALUES (p_session, 'system', 'system', 'This support chat has been marked as resolved. Thank you for contacting VMS Support. You can start a new chat any time.');
  END IF;
END $$;

REVOKE ALL ON FUNCTION public.admin_set_support_staff(uuid, boolean) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.support_take_over(uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.support_send(uuid, text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.support_hand_back(uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.support_resolve(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.admin_set_support_staff(uuid, boolean) TO authenticated;
GRANT EXECUTE ON FUNCTION public.support_take_over(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.support_send(uuid, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.support_hand_back(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.support_resolve(uuid) TO authenticated;

-- Automatic handover: when the AI assistant cannot answer twice in a row, send the chat to the human queue
CREATE OR REPLACE FUNCTION public.support_message_after_insert()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE s public.support_sessions%ROWTYPE;
BEGIN
  IF NEW.sender_type = 'user' THEN
    UPDATE public.support_sessions SET last_user_message_at = now(), updated_at = now() WHERE id = NEW.session_id;
  ELSIF NEW.sender_type = 'bot' THEN
    IF NEW.content ILIKE '%not sure about that specific question%' THEN
      UPDATE public.support_sessions SET bot_misses = coalesce(bot_misses,0) + 1
      WHERE id = NEW.session_id AND status = 'bot' RETURNING * INTO s;
      IF FOUND AND s.bot_misses >= 2 THEN
        UPDATE public.support_sessions
        SET status = 'waiting', needs_human = true, escalation_reason = 'The AI assistant could not answer twice in a row', updated_at = now()
        WHERE id = NEW.session_id;
        INSERT INTO public.support_messages (session_id, sender_type, sender_id, content)
        VALUES (NEW.session_id, 'system', 'system', 'I could not fully answer that, so I have passed you to our support team. You can keep typing. An agent will see everything and reply here.');
      END IF;
    ELSE
      UPDATE public.support_sessions SET bot_misses = 0 WHERE id = NEW.session_id AND coalesce(bot_misses,0) <> 0;
    END IF;
  END IF;
  RETURN NEW;
EXCEPTION WHEN others THEN
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS trg_support_message_after_insert ON support_messages;
CREATE TRIGGER trg_support_message_after_insert AFTER INSERT ON support_messages
  FOR EACH ROW EXECUTE FUNCTION public.support_message_after_insert();

-- Any chat that moves to the waiting queue is flagged as needing a person
CREATE OR REPLACE FUNCTION public.support_session_before_update()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.status = 'waiting' AND OLD.status IS DISTINCT FROM 'waiting' THEN
    NEW.needs_human := true;
    NEW.escalation_reason := coalesce(NEW.escalation_reason, 'The customer asked for a person');
  END IF;
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS trg_support_session_before_update ON support_sessions;
CREATE TRIGGER trg_support_session_before_update BEFORE UPDATE ON support_sessions
  FOR EACH ROW EXECUTE FUNCTION public.support_session_before_update();

-- Confirmation: should list the new functions
SELECT proname FROM pg_proc WHERE proname IN ('is_support_staff','admin_set_support_staff','support_take_over','support_send','support_hand_back','support_resolve') ORDER BY 1;
