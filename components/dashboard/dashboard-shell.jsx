'use client';

import { useState, useRef, useEffect } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { signOut as firebaseSignOut } from 'firebase/auth';
import {
  Activity,
  Award,
  BarChart3,
  Bell,
  BookOpen,
  FileText,
  Headphones,
  LayoutDashboard,
  LogOut,
  Menu,
  Mic,
  PenTool,
  Settings,
  ShieldCheck,
  User,
  X,
  CheckCheck,
} from 'lucide-react';
import { getFirebaseAuth, isFirebaseConfigured } from '@/lib/firebase/client';
import { BrandLogo } from '@/components/ui/brand-logo';
import { ThemeToggle } from '@/components/ui/theme-toggle';
import { Avatar } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils/format';
import {
  signOutAction,
  markAllNotificationsReadAction,
  markNotificationReadAction,
} from '@/lib/actions/profile.actions';

const PRIMARY_NAV = [
  { label: 'Overview', href: '/dashboard', icon: LayoutDashboard, exact: true },
  { label: 'Reading', href: '/dashboard/reading', icon: BookOpen },
  { label: 'Writing', href: '/dashboard/writing', icon: PenTool },
  { label: 'Resource Library', href: '/dashboard/resources', icon: FileText },
];

const FUTURE_NAV = [
  { label: 'Listening', href: '/dashboard/listening', icon: Headphones, badge: 'Soon' },
  { label: 'Speaking', href: '/dashboard/speaking', icon: Mic, badge: 'Soon' },
];

const PROGRESS_NAV = [
  { label: 'Analytics', href: '/dashboard/analytics', icon: BarChart3 },
  { label: 'Activity', href: '/dashboard/activity', icon: Activity },
  { label: 'Achievements', href: '/dashboard/achievements', icon: Award },
];

const ACCOUNT_NAV = [
  { label: 'Profile', href: '/dashboard/profile', icon: User },
  { label: 'Settings', href: '/dashboard/settings', icon: Settings },
];

export function DashboardShell({
  user,
  profile,
  isAdmin: isAdminProp = false,
  unreadNotifications = 0,
  recentNotifications = [],
  children,
}) {
  const pathname = usePathname();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);
  const [notifMenuOpen, setNotifMenuOpen] = useState(false);

  const profileRef = useRef(null);
  const notifRef = useRef(null);

  useEffect(() => {
    function handleClickOutside(event) {
      if (profileRef.current && !profileRef.current.contains(event.target)) {
        setProfileMenuOpen(false);
      }
      if (notifRef.current && !notifRef.current.contains(event.target)) {
        setNotifMenuOpen(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const isExamRoute =
    /^\/dashboard\/reading\/test\/[^/]+/.test(pathname || '') ||
    /^\/dashboard\/writing\/task\/[^/]+/.test(pathname || '');

  const isActive = (item) => {
    if (item.exact) return pathname === item.href;
    return pathname === item.href || pathname.startsWith(`${item.href}/`);
  };

  const displayName = profile?.full_name || user?.user_metadata?.full_name || user?.email || 'Student';
  const avatarUrl = profile?.avatar_url || user?.user_metadata?.avatar_url || null;
  const isAdmin = Boolean(isAdminProp || profile?.role === 'admin');

  const handleSignOut = async () => {
    try {
      if (isFirebaseConfigured()) {
        await firebaseSignOut(getFirebaseAuth()).catch(() => {});
      }
    } finally {
      await signOutAction();
    }
  };

  const renderNavSection = (title, items) => (
    <div className="space-y-1">
      {title && (
        <p className="px-3 pb-1 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
          {title}
        </p>
      )}
      {items.map((item) => {
        const Icon = item.icon;
        const active = isActive(item);
        return (
          <Link
            key={item.href}
            href={item.href}
            onClick={() => setSidebarOpen(false)}
            className={cn(
              'flex items-center justify-between gap-2.5 rounded-xl px-3 py-2 text-sm font-medium transition-colors',
              active
                ? 'bg-primary/10 text-primary'
                : 'text-muted-foreground hover:bg-muted hover:text-foreground'
            )}
          >
            <span className="flex items-center gap-2.5 min-w-0">
              <Icon className="h-4 w-4 shrink-0" />
              <span className="truncate">{item.label}</span>
            </span>
            {item.badge && (
              <span className="rounded-md bg-muted px-1.5 py-0.5 text-[10px] font-semibold text-muted-foreground">
                {item.badge}
              </span>
            )}
          </Link>
        );
      })}
    </div>
  );

  const SidebarContent = (
    <div className="flex h-full flex-col">
      <div className="flex h-16 items-center justify-between border-b border-border px-5">
        <BrandLogo href="/dashboard" />
        <button
          type="button"
          onClick={() => setSidebarOpen(false)}
          aria-label="Close menu"
          className="rounded-lg p-1.5 text-muted-foreground hover:bg-muted lg:hidden"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      <nav className="custom-scrollbar flex-1 space-y-6 overflow-y-auto px-3 py-5">
        {renderNavSection('Practice', PRIMARY_NAV)}
        {renderNavSection('Upcoming Skills', FUTURE_NAV)}
        {renderNavSection('Progress', PROGRESS_NAV)}
        {renderNavSection('Account', ACCOUNT_NAV)}

        {isAdmin && (
          <div className="border-t border-border pt-4">
            <Link
              href="/admin"
              onClick={() => setSidebarOpen(false)}
              className={cn(
                'flex items-center gap-2.5 rounded-xl px-3 py-2 text-sm font-semibold transition-colors',
                pathname.startsWith('/admin')
                  ? 'bg-accent/15 text-accent'
                  : 'text-accent hover:bg-accent/10'
              )}
            >
              <ShieldCheck className="h-4 w-4 shrink-0" />
              <span>Admin CMS</span>
            </Link>
          </div>
        )}
      </nav>

      <div className="border-t border-border p-3">
        <button
          type="button"
          onClick={handleSignOut}
          className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-sm font-medium text-muted-foreground transition hover:bg-danger/10 hover:text-danger"
        >
          <LogOut className="h-4 w-4" />
          Sign out
        </button>
      </div>
    </div>
  );

  // Distraction-free full-screen exam layout: auto-hide sidebar & top bar so
  // passages and questions have maximum horizontal and vertical space.
  if (isExamRoute) {
    return (
      <div className="min-h-screen w-full bg-background">
        {children}
      </div>
    );
  }

  return (
    <div className="flex min-h-screen bg-background">
      {/* Desktop Sidebar */}
      <aside className="hidden w-64 shrink-0 border-r border-border bg-card lg:sticky lg:top-0 lg:block lg:h-screen">
        {SidebarContent}
      </aside>

      {/* Mobile Drawer */}
      {sidebarOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-slate-950/50 backdrop-blur-sm"
            onClick={() => setSidebarOpen(false)}
          />
          <aside className="relative z-10 h-full w-72 max-w-[82vw] border-r border-border bg-card shadow-xl">
            {SidebarContent}
          </aside>
        </div>
      )}

      {/* Main Column */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top Bar */}
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-4 border-b border-border bg-card/85 px-4 backdrop-blur-md sm:px-6">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              aria-label="Open navigation menu"
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-border text-foreground hover:bg-muted lg:hidden"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="lg:hidden">
              <BrandLogo href="/dashboard" showText={false} />
            </div>
            {profile?.test_type && (
              <Badge variant="primary" className="hidden sm:inline-flex capitalize">
                {profile.test_type === 'general_training' ? 'General Training' : 'Academic'} Track
              </Badge>
            )}
          </div>

          <div className="flex items-center gap-2 sm:gap-3">
            <ThemeToggle />

            {/* Notifications Dropdown */}
            <div className="relative" ref={notifRef}>
              <button
                type="button"
                onClick={() => {
                  setNotifMenuOpen((prev) => !prev);
                  setProfileMenuOpen(false);
                }}
                aria-label="Notifications"
                className="relative inline-flex h-9 w-9 items-center justify-center rounded-lg border border-border bg-card text-foreground transition hover:bg-muted"
              >
                <Bell className="h-4 w-4" />
                {unreadNotifications > 0 && (
                  <span className="absolute -right-1 -top-1 flex h-4 min-w-[1rem] items-center justify-center rounded-full bg-primary px-1 text-[10px] font-bold text-primary-foreground">
                    {unreadNotifications > 9 ? '9+' : unreadNotifications}
                  </span>
                )}
              </button>

              {notifMenuOpen && (
                <div className="absolute right-0 mt-2 w-80 max-w-[90vw] overflow-hidden rounded-2xl border border-border bg-card shadow-elevated">
                  <div className="flex items-center justify-between border-b border-border px-4 py-3">
                    <span className="text-sm font-semibold">Notifications</span>
                    {unreadNotifications > 0 && (
                      <form action={markAllNotificationsReadAction}>
                        <button
                          type="submit"
                          className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
                        >
                          <CheckCheck className="h-3.5 w-3.5" />
                          Mark all read
                        </button>
                      </form>
                    )}
                  </div>
                  <div className="max-h-72 overflow-y-auto divide-y divide-border">
                    {recentNotifications.length === 0 ? (
                      <p className="px-4 py-6 text-center text-xs text-muted-foreground">
                        You&apos;re all caught up. No notifications yet.
                      </p>
                    ) : (
                      recentNotifications.map((notif) => (
                        <div
                          key={notif.id}
                          className={cn(
                            'px-4 py-3 text-xs transition hover:bg-muted/60',
                            !notif.is_read && 'bg-primary/5'
                          )}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <p className="font-semibold text-foreground">{notif.title}</p>
                            {!notif.is_read && (
                              <form action={() => markNotificationReadAction(notif.id)}>
                                <button
                                  type="submit"
                                  className="text-[10px] font-medium text-primary hover:underline"
                                >
                                  Read
                                </button>
                              </form>
                            )}
                          </div>
                          <p className="mt-1 text-muted-foreground">{notif.message}</p>
                        </div>
                      ))
                    )}
                  </div>
                  <Link
                    href="/dashboard/notifications"
                    onClick={() => setNotifMenuOpen(false)}
                    className="block border-t border-border px-4 py-2.5 text-center text-xs font-medium text-primary hover:bg-muted/50"
                  >
                    View all notifications
                  </Link>
                </div>
              )}
            </div>

            {/* Profile Dropdown */}
            <div className="relative" ref={profileRef}>
              <button
                type="button"
                onClick={() => {
                  setProfileMenuOpen((prev) => !prev);
                  setNotifMenuOpen(false);
                }}
                className="flex items-center gap-2.5 rounded-xl border border-border bg-card p-1 pr-2.5 transition hover:bg-muted"
              >
                <Avatar src={avatarUrl} name={displayName} email={user?.email} size="sm" />
                <span className="hidden max-w-[140px] truncate text-sm font-medium sm:inline">
                  {displayName}
                </span>
              </button>

              {profileMenuOpen && (
                <div className="absolute right-0 mt-2 w-56 overflow-hidden rounded-2xl border border-border bg-card shadow-elevated">
                  <div className="border-b border-border px-4 py-3">
                    <p className="truncate text-sm font-semibold text-foreground">{displayName}</p>
                    <p className="truncate text-xs text-muted-foreground">{user?.email}</p>
                    {isAdmin && (
                      <Badge variant="accent" className="mt-2">
                        Administrator
                      </Badge>
                    )}
                  </div>
                  <div className="p-1.5 space-y-0.5">
                    <Link
                      href="/dashboard/profile"
                      onClick={() => setProfileMenuOpen(false)}
                      className="flex items-center gap-2 rounded-lg px-3 py-2 text-sm text-foreground hover:bg-muted"
                    >
                      <User className="h-4 w-4 text-muted-foreground" />
                      Profile
                    </Link>
                    <Link
                      href="/dashboard/settings"
                      onClick={() => setProfileMenuOpen(false)}
                      className="flex items-center gap-2 rounded-lg px-3 py-2 text-sm text-foreground hover:bg-muted"
                    >
                      <Settings className="h-4 w-4 text-muted-foreground" />
                      Settings
                    </Link>
                    {isAdmin && (
                      <Link
                        href="/admin"
                        onClick={() => setProfileMenuOpen(false)}
                        className="flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium text-accent hover:bg-accent/10"
                      >
                        <ShieldCheck className="h-4 w-4" />
                        Admin CMS
                      </Link>
                    )}
                  </div>
                  <div className="border-t border-border p-1.5">
                    <button
                      type="button"
                      onClick={handleSignOut}
                      className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-sm text-danger hover:bg-danger/10"
                    >
                      <LogOut className="h-4 w-4" />
                      Sign out
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </header>

        {/* Page Content */}
        <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6 lg:px-8">
          {children}
        </main>
      </div>
    </div>
  );
}
