import React, { useState } from 'react';
import { Link, NavLink } from 'react-router-dom';
import { Menu, X, UserPlus } from 'lucide-react';
import { BIOPULSE_LOGO } from '../lib/logo';

const NAV_LINKS = [
  { to: '/', label: 'Home' },
  { to: '/about', label: 'About' },
  { to: '/projects', label: 'Projects' },
  { to: '/team', label: 'Team' },
  { to: '/gallery', label: 'Gallery' },
  { to: '/customer', label: 'Customer Portal' },
  { to: '/contact', label: 'Contact' },
];

export const Navbar: React.FC = () => {
  const [mobileOpen, setMobileOpen] = useState(false);

  return (
    <header className="sticky top-0 z-40 border-b border-slate-200/80 bg-white/95 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
        {/* Brand */}
        <Link to="/" className="flex items-center gap-3 group" onClick={() => setMobileOpen(false)}>
          <img
            src={BIOPULSE_LOGO}
            alt="BioPulse Logo"
            className="h-10 w-10 rounded-full object-cover ring-2 ring-[#164a75]/15 transition group-hover:ring-[#48a583]/40"
          />
          <div className="leading-tight">
            <span className="text-lg font-extrabold tracking-tight bp-gradient-text">BIOPULSE</span>
            <p className="hidden text-[10px] font-medium tracking-wider text-slate-500 uppercase sm:block">
              Pulse of Innovation
            </p>
          </div>
        </Link>

        {/* Desktop Links */}
        <nav className="hidden items-center gap-1 md:flex">
          {NAV_LINKS.map((link) => (
            <NavLink
              key={link.to}
              to={link.to}
              end={link.to === '/'}
              className={({ isActive }) =>
                `rounded-lg px-3 py-2 text-sm font-medium transition ${
                  isActive
                    ? 'bg-[#164a75]/10 text-[#164a75]'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`
              }
            >
              {link.label}
            </NavLink>
          ))}
        </nav>

        {/* Desktop Actions */}
        <div className="hidden items-center gap-2.5 md:flex">
          <Link
            to="/join"
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#d9786c] px-4 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-[#c8665a]"
          >
            <UserPlus className="h-4 w-4" />
            Join With Us
          </Link>
        </div>

        {/* Mobile Menu Toggle */}
        <button
          type="button"
          onClick={() => setMobileOpen((prev) => !prev)}
          className="inline-flex items-center justify-center rounded-lg p-2 text-slate-600 hover:bg-slate-100 md:hidden"
          aria-label="Toggle navigation menu"
        >
          {mobileOpen ? <X className="h-6 w-6" /> : <Menu className="h-6 w-6" />}
        </button>
      </div>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="border-t border-slate-200 bg-white px-4 py-4 md:hidden">
          <nav className="flex flex-col gap-1">
            {NAV_LINKS.map((link) => (
              <NavLink
                key={link.to}
                to={link.to}
                end={link.to === '/'}
                onClick={() => setMobileOpen(false)}
                className={({ isActive }) =>
                  `rounded-lg px-3 py-2.5 text-sm font-medium ${
                    isActive
                      ? 'bg-[#164a75]/10 text-[#164a75]'
                      : 'text-slate-700 hover:bg-slate-100'
                  }`
                }
              >
                {link.label}
              </NavLink>
            ))}
          </nav>
          <div className="mt-4 flex flex-col gap-2 border-t border-slate-100 pt-4">
            <Link
              to="/join"
              onClick={() => setMobileOpen(false)}
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#d9786c] px-4 py-2.5 text-sm font-semibold text-white"
            >
              <UserPlus className="h-4 w-4" />
              Join With Us
            </Link>
          </div>
        </div>
      )}
    </header>
  );
};
