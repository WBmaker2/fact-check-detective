import { NavLink } from 'react-router-dom';
import { Icon, type IconName } from '../ui/Icon';

const items: Array<{ to: string; label: string; icon: IconName }> = [
  { to: '/admin/teachers', label: '교사 계정 관리', icon: 'users' },
  { to: '/admin/ops', label: '운영 상태', icon: 'chart' },
];

export function AdminNav() {
  return (
    <nav className="admin-nav" aria-label="관리자 메뉴">
      {items.map((item) => (
        <NavLink
          key={item.to}
          to={item.to}
          className={({ isActive }) => `admin-nav__item${isActive ? ' is-active' : ''}`}
        >
          <Icon name={item.icon} width={17} height={17} />
          {item.label}
        </NavLink>
      ))}
    </nav>
  );
}
