/*
  Market Floor: seller coordinates, multi-photo posts, basket checkout from wallet (escrow).
  Safe to run more than once.
*/

-- Seller / user location
ALTER TABLE users ADD COLUMN IF NOT EXISTS latitude double precision;
ALTER TABLE users ADD COLUMN IF NOT EXISTS longitude double precision;
ALTER TABLE users ADD COLUMN IF NOT EXISTS location_label text;

-- Multi-photo posts
ALTER TABLE videos ADD COLUMN IF NOT EXISTS image_urls text[] DEFAULT '{}';

-- Product extras (no-ops if earlier migrations already added them)
ALTER TABLE products ADD COLUMN IF NOT EXISTS weight_class text DEFAULT 'small';

-- Order extras
ALTER TABLE orders ADD COLUMN IF NOT EXISTS basket_id uuid;
ALTER TABLE orders ADD COLUMN IF NOT EXISTS unit_price numeric(15,2);
ALTER TABLE orders ADD COLUMN IF NOT EXISTS buyer_phone text;
ALTER TABLE orders ADD COLUMN IF NOT EXISTS delivery_lat double precision;
ALTER TABLE orders ADD COLUMN IF NOT EXISTS delivery_lng double precision;
ALTER TABLE orders ADD COLUMN IF NOT EXISTS escrow_status text DEFAULT 'none';
ALTER TABLE orders ADD COLUMN IF NOT EXISTS funds_released_at timestamptz;
ALTER TABLE orders ADD COLUMN IF NOT EXISTS delivered_at timestamptz;
ALTER TABLE orders ADD COLUMN IF NOT EXISTS weight_class text DEFAULT 'small';
ALTER TABLE orders ADD COLUMN IF NOT EXISTS rider_id uuid;
CREATE INDEX IF NOT EXISTS orders_basket_idx ON orders(basket_id);
CREATE INDEX IF NOT EXISTS users_geo_idx ON users(latitude, longitude);

-- Distance in km between two points
CREATE OR REPLACE FUNCTION geo_km(lat1 double precision, lon1 double precision, lat2 double precision, lon2 double precision)
RETURNS double precision LANGUAGE sql IMMUTABLE AS $$
  SELECT 2 * 6371 * asin(least(1, sqrt(
    power(sin(radians(lat2 - lat1) / 2), 2) +
    cos(radians(lat1)) * cos(radians(lat2)) * power(sin(radians(lon2 - lon1) / 2), 2)
  )))
$$;

-- Delivery price: community flat 1500 within 5 km, then per-km, plus weight surcharge
CREATE OR REPLACE FUNCTION delivery_fee_for(km double precision, weight text)
RETURNS numeric LANGUAGE plpgsql IMMUTABLE AS $$
DECLARE base numeric; extra numeric; total numeric;
BEGIN
  IF km IS NULL OR km <= 5 THEN base := 1500;
  ELSIF km <= 20 THEN base := 1500 + 200 * (km - 5);
  ELSE base := 3000 + 150 * (km - 5);
  END IF;
  extra := CASE weight WHEN 'heavy' THEN 1500 WHEN 'medium' THEN 500 ELSE 0 END;
  total := round((base + extra) / 50) * 50;
  RETURN least(total, 15000);
END $$;


-- Admin-defined delivery zones: a place, a radius around it, and a flat fee for deliveries INTO that area
CREATE TABLE IF NOT EXISTS delivery_zones (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  center_lat double precision NOT NULL,
  center_lng double precision NOT NULL,
  radius_km numeric(6,2) NOT NULL CHECK (radius_km > 0),
  fee numeric(15,2) NOT NULL CHECK (fee >= 0),
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz DEFAULT now()
);
ALTER TABLE delivery_zones ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "zones readable" ON delivery_zones;
CREATE POLICY "zones readable" ON delivery_zones FOR SELECT TO anon, authenticated USING (true);
DROP POLICY IF EXISTS "zones admin write" ON delivery_zones;
CREATE POLICY "zones admin write" ON delivery_zones FOR ALL TO authenticated
  USING (EXISTS (SELECT 1 FROM users u WHERE u.id = auth.uid() AND u.is_admin))
  WITH CHECK (EXISTS (SELECT 1 FROM users u WHERE u.id = auth.uid() AND u.is_admin));

-- Quote: if the drop-off point is inside an active zone, use that zone's fee (smallest matching zone wins);
-- otherwise fall back to the distance formula.
CREATE OR REPLACE FUNCTION delivery_quote(km double precision, weight text, buyer_lat double precision, buyer_lng double precision)
RETURNS numeric LANGUAGE plpgsql STABLE AS $$
DECLARE z delivery_zones%ROWTYPE; extra numeric;
BEGIN
  IF buyer_lat IS NOT NULL AND buyer_lng IS NOT NULL THEN
    SELECT * INTO z FROM delivery_zones
    WHERE active AND geo_km(center_lat, center_lng, buyer_lat, buyer_lng) <= radius_km
    ORDER BY radius_km ASC LIMIT 1;
    IF FOUND THEN
      extra := CASE weight WHEN 'heavy' THEN 1500 WHEN 'medium' THEN 500 ELSE 0 END;
      RETURN least(round((z.fee + extra) / 50) * 50, 50000);
    END IF;
  END IF;
  RETURN delivery_fee_for(km, weight);
END $$;
GRANT EXECUTE ON FUNCTION delivery_quote(double precision, text, double precision, double precision) TO anon, authenticated;

/*
  pay_basket: atomic checkout from the buyer's wallet.
  - Identity comes ONLY from auth.uid(). The client cannot choose who pays.
  - Prices, stock and delivery fees are computed here, never trusted from the browser.
  - Money is held in escrow on each order until release_order_funds() runs.
  p_items: [{"product_id": "...", "qty": 2}, ...]
*/
CREATE OR REPLACE FUNCTION pay_basket(
  p_items jsonb,
  p_delivery_address text,
  p_buyer_lat double precision DEFAULT NULL,
  p_buyer_lng double precision DEFAULT NULL,
  p_buyer_phone text DEFAULT NULL
) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_buyer uuid := auth.uid();
  v_wallet wallets%ROWTYPE;
  v_basket uuid := gen_random_uuid();
  v_total numeric := 0;
  v_line record;
  v_group record;
  v_p products%ROWTYPE;
  v_km double precision;
  v_fee numeric;
  v_order_id uuid;
  v_order_ids uuid[] := '{}';
  v_first boolean;
  v_seller_lat double precision;
  v_seller_lng double precision;
  v_weight text;
BEGIN
  IF v_buyer IS NULL THEN
    RAISE EXCEPTION 'NOT_SIGNED_IN: sign in with your email and password to pay from your wallet';
  END IF;
  IF p_items IS NULL OR jsonb_typeof(p_items) <> 'array' OR jsonb_array_length(p_items) = 0 THEN
    RAISE EXCEPTION 'EMPTY_BASKET';
  END IF;
  IF coalesce(trim(p_delivery_address), '') = '' THEN
    RAISE EXCEPTION 'ADDRESS_REQUIRED';
  END IF;

  INSERT INTO wallets(user_id, balance) VALUES (v_buyer, 0) ON CONFLICT (user_id) DO NOTHING;
  SELECT * INTO v_wallet FROM wallets WHERE user_id = v_buyer FOR UPDATE;

  -- Group lines by seller so delivery is charged once per seller
  FOR v_group IN
    SELECT p.seller_id
    FROM jsonb_to_recordset(p_items) AS i(product_id uuid, qty int)
    JOIN products p ON p.id = i.product_id
    GROUP BY p.seller_id
  LOOP
    IF v_group.seller_id = v_buyer THEN
      RAISE EXCEPTION 'OWN_PRODUCT: you cannot buy from your own stall';
    END IF;

    SELECT latitude, longitude INTO v_seller_lat, v_seller_lng FROM users WHERE id = v_group.seller_id;

    SELECT coalesce(max(CASE p.weight_class WHEN 'heavy' THEN 3 WHEN 'medium' THEN 2 ELSE 1 END), 1)
      INTO v_km  -- reuse as temp numeric
    FROM jsonb_to_recordset(p_items) AS i(product_id uuid, qty int)
    JOIN products p ON p.id = i.product_id WHERE p.seller_id = v_group.seller_id;
    v_weight := CASE v_km::int WHEN 3 THEN 'heavy' WHEN 2 THEN 'medium' ELSE 'small' END;

    IF v_seller_lat IS NOT NULL AND v_seller_lng IS NOT NULL AND p_buyer_lat IS NOT NULL AND p_buyer_lng IS NOT NULL THEN
      v_km := geo_km(v_seller_lat, v_seller_lng, p_buyer_lat, p_buyer_lng);
    ELSE
      v_km := NULL;
    END IF;
    v_fee := delivery_quote(v_km, v_weight, p_buyer_lat, p_buyer_lng);
    v_first := true;

    FOR v_line IN
      SELECT i.product_id, i.qty
      FROM jsonb_to_recordset(p_items) AS i(product_id uuid, qty int)
      JOIN products p ON p.id = i.product_id
      WHERE p.seller_id = v_group.seller_id
    LOOP
      IF v_line.qty IS NULL OR v_line.qty < 1 OR v_line.qty > 99 THEN
        RAISE EXCEPTION 'BAD_QUANTITY';
      END IF;
      SELECT * INTO v_p FROM products WHERE id = v_line.product_id FOR UPDATE;
      IF v_p.stock IS NOT NULL AND v_p.stock < v_line.qty THEN
        RAISE EXCEPTION 'OUT_OF_STOCK: % has only % left', v_p.title, v_p.stock;
      END IF;

      INSERT INTO orders(
        buyer_id, seller_id, product_id, quantity, unit_price, total_amount,
        delivery_address, delivery_fee, status, basket_id, buyer_phone,
        delivery_lat, delivery_lng, escrow_status, weight_class
      ) VALUES (
        v_buyer, v_group.seller_id, v_p.id, v_line.qty, v_p.price,
        v_p.price * v_line.qty + CASE WHEN v_first THEN v_fee ELSE 0 END,
        p_delivery_address, CASE WHEN v_first THEN v_fee ELSE 0 END, 'paid', v_basket, p_buyer_phone,
        p_buyer_lat, p_buyer_lng, 'held', v_weight
      ) RETURNING id INTO v_order_id;

      v_order_ids := v_order_ids || v_order_id;
      v_total := v_total + v_p.price * v_line.qty + CASE WHEN v_first THEN v_fee ELSE 0 END;
      v_first := false;

      IF v_p.stock IS NOT NULL THEN
        UPDATE products SET stock = stock - v_line.qty, purchase_count = coalesce(purchase_count,0) + v_line.qty WHERE id = v_p.id;
      END IF;
    END LOOP;
  END LOOP;

  IF v_total = 0 THEN
    RAISE EXCEPTION 'EMPTY_BASKET';
  END IF;
  IF v_wallet.balance < v_total THEN
    RAISE EXCEPTION 'INSUFFICIENT_FUNDS: you need % but have %', v_total, v_wallet.balance;
  END IF;

  UPDATE wallets SET balance = balance - v_total, updated_at = now() WHERE id = v_wallet.id;
  INSERT INTO transactions(wallet_id, type, amount, description, reference, status)
  VALUES (v_wallet.id, 'payment_sent', v_total, 'Basket payment (held until delivery)', 'basket_' || v_basket, 'completed');

  RETURN jsonb_build_object(
    'basket_id', v_basket,
    'total', v_total,
    'balance', v_wallet.balance - v_total,
    'order_ids', to_jsonb(v_order_ids)
  );
END $$;

/*
  release_order_funds: buyer confirms receipt (or an admin releases) and the seller is paid.
  The delivery fee goes to the assigned rider if they have a wallet, otherwise it stays
  recorded on the order as unsettled so it can be paid out by the rider payout step.
*/
CREATE OR REPLACE FUNCTION release_order_funds(p_order_id uuid)
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_uid uuid := auth.uid();
  o orders%ROWTYPE;
  v_is_admin boolean := false;
  v_seller_wallet uuid;
  v_rider_wallet uuid;
  v_goods numeric;
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'NOT_SIGNED_IN'; END IF;
  SELECT * INTO o FROM orders WHERE id = p_order_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'ORDER_NOT_FOUND'; END IF;
  SELECT coalesce(is_admin, false) INTO v_is_admin FROM users WHERE id = v_uid;
  IF o.buyer_id <> v_uid AND NOT v_is_admin THEN RAISE EXCEPTION 'NOT_ALLOWED'; END IF;
  IF o.escrow_status <> 'held' THEN RAISE EXCEPTION 'NOTHING_TO_RELEASE'; END IF;

  v_goods := o.total_amount - coalesce(o.delivery_fee, 0);

  INSERT INTO wallets(user_id, balance) VALUES (o.seller_id, 0) ON CONFLICT (user_id) DO NOTHING;
  SELECT id INTO v_seller_wallet FROM wallets WHERE user_id = o.seller_id FOR UPDATE;
  UPDATE wallets SET balance = balance + v_goods, updated_at = now() WHERE id = v_seller_wallet;
  INSERT INTO transactions(wallet_id, type, amount, description, reference, status)
  VALUES (v_seller_wallet, 'payment_received', v_goods, 'Order payment released', 'order_' || o.id, 'completed');

  IF coalesce(o.delivery_fee, 0) > 0 AND o.rider_id IS NOT NULL THEN
    SELECT id INTO v_rider_wallet FROM wallets WHERE user_id = o.rider_id FOR UPDATE;
    IF v_rider_wallet IS NOT NULL THEN
      UPDATE wallets SET balance = balance + o.delivery_fee, updated_at = now() WHERE id = v_rider_wallet;
      INSERT INTO transactions(wallet_id, type, amount, description, reference, status)
      VALUES (v_rider_wallet, 'payment_received', o.delivery_fee, 'Delivery fee', 'delivery_' || o.id, 'completed');
    END IF;
  END IF;

  UPDATE orders
  SET escrow_status = 'released', funds_released_at = now(), status = 'delivered',
      delivered_at = coalesce(delivered_at, now()), updated_at = now()
  WHERE id = o.id;

  RETURN jsonb_build_object('released', v_goods);
END $$;

REVOKE ALL ON FUNCTION pay_basket(jsonb, text, double precision, double precision, text) FROM PUBLIC;
REVOKE ALL ON FUNCTION release_order_funds(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION pay_basket(jsonb, text, double precision, double precision, text) TO authenticated;
GRANT EXECUTE ON FUNCTION release_order_funds(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION geo_km(double precision, double precision, double precision, double precision) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION delivery_fee_for(double precision, text) TO anon, authenticated;
