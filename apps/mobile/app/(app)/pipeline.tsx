import { useRouter } from 'expo-router';
import { useEffect } from 'react';
import { useLeadsView } from '@/leads/leads-view.store';

// MOB-14: the board lives in the Leads tab (with the tab bar). This route stays for deep links and
// sends them there, already on the board.
export default function Pipeline(): null {
  const router = useRouter();
  useEffect(() => {
    useLeadsView.getState().setView('board');
    router.replace('/leads');
  }, [router]);
  return null;
}
