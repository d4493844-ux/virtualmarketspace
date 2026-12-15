import { createContext, useContext, useEffect, useMemo, useState, ReactNode } from 'react';

export type BasketItem = {
  productId: string;
  title: string;
  price: number;
  image: string | null;
  sellerId: string;
  sellerName: string;
  sellerLat: number | null;
  sellerLng: number | null;
  weightClass: string;
  stock: number;
  qty: number;
};

type Ctx = {
  items: BasketItem[];
  count: number;
  subtotal: number;
  qtyOf: (productId: string) => number;
  add: (item: Omit<BasketItem, 'qty'>) => void;
  setQty: (productId: string, qty: number) => void;
  remove: (productId: string) => void;
  clear: () => void;
};

const BasketContext = createContext<Ctx | undefined>(undefined);
const KEY = 'vms-basket';

export function BasketProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<BasketItem[]>(() => {
    try { return JSON.parse(localStorage.getItem(KEY) || '[]'); } catch { return []; }
  });

  useEffect(() => {
    try { localStorage.setItem(KEY, JSON.stringify(items)); } catch { /* ignore */ }
  }, [items]);

  const value = useMemo<Ctx>(() => ({
    items,
    count: items.reduce((n, i) => n + i.qty, 0),
    subtotal: items.reduce((n, i) => n + i.qty * i.price, 0),
    qtyOf: (id) => items.find((i) => i.productId === id)?.qty || 0,
    add: (item) =>
      setItems((cur) => {
        const found = cur.find((i) => i.productId === item.productId);
        if (found) {
          return cur.map((i) =>
            i.productId === item.productId ? { ...i, qty: Math.min(i.qty + 1, Math.max(1, item.stock || 99)) } : i
          );
        }
        return [...cur, { ...item, qty: 1 }];
      }),
    setQty: (id, qty) =>
      setItems((cur) =>
        qty <= 0
          ? cur.filter((i) => i.productId !== id)
          : cur.map((i) => (i.productId === id ? { ...i, qty: Math.min(qty, Math.max(1, i.stock || 99)) } : i))
      ),
    remove: (id) => setItems((cur) => cur.filter((i) => i.productId !== id)),
    clear: () => setItems([]),
  }), [items]);

  return <BasketContext.Provider value={value}>{children}</BasketContext.Provider>;
}

export function useBasket() {
  const c = useContext(BasketContext);
  if (!c) throw new Error('useBasket must be used inside BasketProvider');
  return c;
}
