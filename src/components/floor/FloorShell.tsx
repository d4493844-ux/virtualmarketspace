import { ReactNode } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Store, Users, ShoppingBasket, MapPin, MessageCircle, Film, Search, PlusSquare, Truck, Wallet, User as UserIcon, Headphones, UserCog } from 'lucide-react';
import '../../styles/floor.css';
import { useAuth } from '../../contexts/AuthContext';
import { useBasket } from '../../contexts/BasketContext';
import { useLocationCtx } from '../../contexts/LocationContext';
import { useMediaQuery } from '../../hooks/useMediaQuery';
import BottomNav from '../BottomNav';
import FloorRail from './FloorRail';

export function useIsDesktop() {
  return useMediaQuery('(min-width: 1024px)');
}

function LocationBlock() {
  const { label, status, request, coords } = useLocationCtx();
  return (
    <div className="mf-card">
      <div className="mf-label">Your location</div>
      <div style={{ marginTop: 8, fontWeight: 700, fontSize: 15 }}>
        {coords ? label || 'Your area' : status === 'asking' ? 'Finding you...' : 'Not shared yet'}
      </div>
      <div className="mf-muted" style={{ fontSize: 12.5, marginTop: 4, lineHeight: 1.4 }}>
        {coords
          ? 'Shared from this device, used to sort sellers by distance'
          : status === 'denied'
          ? 'Location is blocked. Allow it in your browser or phone settings.'
          : 'Share it to see sellers nearest to you first'}
      </div>
      {!coords && status !== 'asking' && (
        <button className="mf-btn amber" style={{ marginTop: 10, padding: '8px 14px' }} onClick={request}>Share location</button>
      )}
    </div>
  );
}

export default function FloorShell({ children }: { children: ReactNode }) {
  const desktop = useIsDesktop();
  const { pathname } = useLocation();
  const nav = useNavigate();
  const { user } = useAuth();
  const { count } = useBasket();
  const { label, radius, coords } = useLocationCtx();

  if (desktop) {
    const item = (to: string, text: string, Icon: any, badge?: number) => (
      <Link to={to} className={pathname === to ? 'on' : ''}>
        <Icon size={18} /> {text}
        {badge ? <span className="mf-badge">{badge}</span> : null}
      </Link>
    );
    return (
      <div className="mf-root">
        <div className="mf-desktop">
          <aside className="mf-side">
            <div className="mf-logo">
              <div className="mf-logo-mark">VMS</div>
              <div>
                <div style={{ fontWeight: 700, fontSize: 14 }}>Virtual Market Space</div>
                <div className="mf-muted" style={{ fontSize: 11.5 }}>Sellers become brands</div>
              </div>
            </div>

            <div>
              <div className="mf-label" style={{ marginBottom: 8 }}>I am here to</div>
              <div className="mf-seg">
                <button className="on" onClick={() => nav('/')}>Buy</button>
                <button onClick={() => nav('/catalogue')}>Sell</button>
                <button onClick={() => nav(user?.is_rider ? '/rider' : '/rider/apply')}>Deliver</button>
              </div>
            </div>

            <nav className="mf-nav">
              {item('/', 'Market Floor', Store)}
              {item('/nearby', 'Sellers near you', Users)}
              {item('/basket', 'Basket and pay', ShoppingBasket, count)}
            </nav>

            <LocationBlock />

            <nav className="mf-nav" style={{ marginTop: 'auto' }}>
              {item('/create', 'Post', PlusSquare)}
              {item('/messages', 'Messages', MessageCircle)}
              {item('/reels', 'Reels', Film)}
              {item('/explore', 'Explore', Search)}
              {item('/wallet', 'Wallet', Wallet)}
              {item('/profile', 'Me', UserIcon)}
              {user?.is_admin && item('/admin/delivery-zones', 'Delivery fees', Truck)}
              {(user?.is_admin || (user as any)?.is_support) && item('/support', 'Support desk', Headphones)}
              {user?.is_admin && item('/admin/support-staff', 'Support staff', UserCog)}
            </nav>
          </aside>

          <main className="mf-main">{children}</main>

          <aside className="mf-rail"><FloorRail /></aside>
        </div>
      </div>
    );
  }

  return (
    <div className="mf-root">
      <header className="mf-mhead">
        <div className="mf-logo-mark" style={{ width: 34, height: 34, borderRadius: 10 }}>VMS</div>
        <div style={{ fontWeight: 700, fontSize: 16, whiteSpace: 'nowrap' }}>Market Floor</div>
        <button className="mf-iconbtn" style={{ marginLeft: 'auto' }} onClick={() => nav('/reels')} aria-label="Reels">
          <Film size={18} />
        </button>
        {(user?.is_admin || (user as any)?.is_support) && (
          <button className="mf-iconbtn" onClick={() => nav('/support')} aria-label="Support desk">
            <Headphones size={18} />
          </button>
        )}
        <button className="mf-iconbtn" onClick={() => nav('/messages')} aria-label="Messages">
          <MessageCircle size={18} />
        </button>
        <button className="mf-loc-pill" style={{ marginLeft: 0 }} onClick={() => nav('/nearby')}>
          <MapPin size={13} color="#f5a524" />
          {coords ? `${(label || 'Nearby').split(',')[0]} · ${radius} km` : 'Set location'}
        </button>
      </header>
      <div className="mf-main-m">{children}</div>
      <BottomNav />
    </div>
  );
}
