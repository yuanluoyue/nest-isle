import { useEffect, useState } from 'react';
import { Link, NavLink } from 'react-router-dom';
import { BRAND } from '@/lib/config';
import { getOrgName, useTenantStore } from '@/lib/tenant';
import { useIsAuthed } from '@/stores/auth';
import { ButtonLink } from './ui/Button';

export function Logo({ className = '' }: { className?: string }) {
  const profile = useTenantStore((s) => s.profile);
  const fetchProfile = useTenantStore((s) => s.fetch);
  useEffect(() => {
    void fetchProfile();
  }, [fetchProfile]);

  const orgName = getOrgName(profile);
  const initial = Array.from(orgName)[0]?.toUpperCase() ?? 'A';

  return (
    <Link to="/" className={`flex items-center gap-2.5 ${className}`}>
      {profile?.logo ? (
        <img
          src={profile.logo}
          alt={orgName}
          className="h-8 w-8 rounded-lg object-cover"
        />
      ) : (
        <span className="relative flex h-8 w-8 items-center justify-center rounded-lg bg-gradient-to-br from-brand-400 to-brand-600 text-sm font-bold text-white">
          {initial}
        </span>
      )}
      <span className="text-[15px] font-semibold tracking-tight text-slate-900">
        {orgName}
      </span>
    </Link>
  );
}

const navItems = [
  { to: '/', label: '首页' },
  { to: '/pricing', label: '定价' },
  { to: '/#features', label: '功能' },
  { to: '/#faq', label: '常见问题' },
];

export function SiteHeader() {
  const authed = useIsAuthed();
  const [menuOpen, setMenuOpen] = useState(false);

  return (
    <header className="sticky top-0 z-50 border-b border-slate-200 bg-white/80 backdrop-blur-xl">
      <div className="mx-auto flex h-16 w-full max-w-6xl items-center justify-between px-6">
        <div className="flex items-center gap-8">
          <Logo />
          <nav className="hidden items-center gap-1 md:flex">
            {navItems.map((item) => {
              // 锚点链接不是页面，不要参与 NavLink 的 active 判定
              if (item.to.includes('#')) {
                return (
                  <Link
                    key={item.to}
                    to={item.to}
                    className="rounded-lg px-3 py-2 text-sm text-slate-600 transition-colors hover:text-slate-900"
                  >
                    {item.label}
                  </Link>
                );
              }
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.to === '/'}
                  className={({ isActive }) =>
                    `rounded-lg px-3 py-2 text-sm transition-colors ${
                      isActive
                        ? 'font-medium text-slate-900'
                        : 'text-slate-600 hover:text-slate-900'
                    }`
                  }
                >
                  {item.label}
                </NavLink>
              );
            })}
          </nav>
        </div>

        <div className="flex items-center gap-2">
          {authed ? (
            <ButtonLink to="/dashboard" size="sm">
              进入控制台
            </ButtonLink>
          ) : (
            <>
              <ButtonLink to="/login" variant="ghost" size="sm">
                登录
              </ButtonLink>
              <ButtonLink to="/register" size="sm">
                免费开始
              </ButtonLink>
            </>
          )}
          <button
            type="button"
            aria-label="菜单"
            className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-600 transition hover:bg-slate-100 hover:text-slate-900 md:hidden"
            onClick={() => setMenuOpen((value) => !value)}
          >
            <svg
              viewBox="0 0 24 24"
              className="h-5 w-5"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.8"
            >
              {menuOpen ? (
                <path d="M6 6l12 12M18 6L6 18" strokeLinecap="round" />
              ) : (
                <path d="M4 7h16M4 12h16M4 17h16" strokeLinecap="round" />
              )}
            </svg>
          </button>
        </div>
      </div>
      {menuOpen ? (
        <nav className="border-t border-slate-200 px-6 py-2 md:hidden">
          {navItems.map((item) => (
            <Link
              key={item.to}
              to={item.to}
              onClick={() => setMenuOpen(false)}
              className="block rounded-lg px-2 py-2.5 text-sm text-slate-700 transition-colors hover:text-slate-900"
            >
              {item.label}
            </Link>
          ))}
        </nav>
      ) : null}
    </header>
  );
}

export function SiteFooter() {
  const profile = useTenantStore((s) => s.profile);
  const orgName = getOrgName(profile);
  const contactEmail = profile?.contactEmail || BRAND.email;

  return (
    <footer className="border-t border-slate-200 bg-white">
      <div className="mx-auto grid w-full max-w-6xl gap-10 px-6 py-14 sm:grid-cols-2 lg:grid-cols-3">
        <div className="space-y-3">
          <Logo />
          <p className="max-w-xs text-sm leading-relaxed text-slate-500">
            {BRAND.description}
          </p>
        </div>

        <FooterColumn
          title="产品"
          links={[
            { label: '功能', to: '/#features' },
            { label: '定价', to: '/pricing' },
          ]}
        />

        <div className="space-y-3 text-sm">
          <p className="font-medium text-slate-900">联系我们</p>
          <a
            href={`mailto:${contactEmail}`}
            className="block text-slate-500 transition hover:text-slate-900"
          >
            {contactEmail}
          </a>
          <a
            href={BRAND.github}
            className="block text-slate-500 transition hover:text-slate-900"
          >
            GitHub
          </a>
        </div>
      </div>

      <div className="border-t border-slate-200">
        <div className="mx-auto flex w-full max-w-6xl flex-col gap-2 px-6 py-6 text-xs text-slate-500 sm:flex-row sm:items-center sm:justify-between">
          <span>
            © {new Date().getFullYear()} {orgName}
          </span>
          <span>NestJS · React · PostgreSQL</span>
        </div>
      </div>
    </footer>
  );
}

function FooterColumn({
  title,
  links,
}: {
  title: string;
  links: Array<{ label: string; to: string }>;
}) {
  return (
    <div className="space-y-3 text-sm">
      <p className="font-medium text-slate-900">{title}</p>
      {links.map((link) => (
        <Link
          key={link.label}
          to={link.to}
          className="block text-slate-500 transition hover:text-slate-900"
        >
          {link.label}
        </Link>
      ))}
    </div>
  );
}
