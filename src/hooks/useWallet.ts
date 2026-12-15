import { useCallback, useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';

export function useWallet(userId: string | undefined) {
  const [balance, setBalance] = useState<number | null>(null);
  const refresh = useCallback(async () => {
    if (!userId) return;
    const { data } = await supabase.from('wallets').select('balance').eq('user_id', userId).maybeSingle();
    setBalance(data ? Number(data.balance) : 0);
  }, [userId]);
  useEffect(() => {
    refresh();
    const on = () => refresh();
    window.addEventListener('focus', on);
    return () => window.removeEventListener('focus', on);
  }, [refresh]);
  return { balance, refresh };
}
