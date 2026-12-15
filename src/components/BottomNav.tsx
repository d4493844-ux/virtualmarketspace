import { Store, Compass, Plus, ShoppingBasket, User } from 'lucide-react';
import { useNavigate, useLocation } from 'react-router-dom';
import '../styles/floor.css';
import { useBasket } from '../contexts/BasketContext';

const ITEMS = [
  { icon: Store, label: 'Floor', path: '/' },
  { icon: Compass, label: 'Nearby', path: '/nearby' },
  { icon: Plus, label: 'Post', path: '/create' },
  { icon: ShoppingBasket, label: 'Basket', path: '/basket' },
  { icon: User, label: 'Me', path: '/profile' },
];

export default function BottomNav() {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const { count } = useBasket();

  return (
    <nav className="mf-bnav" aria-label="Main">
      {ITEMS.map(({ icon: Icon, label, path }) => {
        const active = path === '/' ? pathname === '/' : pathname.startsWith(path);
        if (label === 'Post') {
          return (
            <button key={path} className="mf-bplus" onClick={() => navigate(path)} aria-label="Create post">
              <Icon size={24} strokeWidth={2.6} />
            </button>
          );
        }
        return (
          <button key={path} className={active ? 'on' : ''} onClick={() => navigate(path)}>
            <Icon size={20} strokeWidth={active ? 2.5 : 1.8} />
            <span>{label}</span>
            {label === 'Basket' && count > 0 && <span className="mf-bbadge">{count}</span>}
          </button>
        );
      })}
    </nav>
  );
}
