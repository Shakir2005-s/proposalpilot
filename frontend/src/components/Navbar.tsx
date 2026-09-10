"use client";
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useAuth } from '@/lib/auth-context';
import UserMenu from '@/components/UserMenu';

export default function Navbar() {
  const { user, isAuthenticated, isAdmin, loading, logout } = useAuth();
  const router = useRouter();
  const pathname = usePathname();

  const isActive = (href: string) => pathname === href || pathname?.startsWith(href + '/');

  const onLogin = pathname === '/login';
  const onRegister = pathname === '/register';

  const handleLogout = async () => {
    try {
      await logout();
      router.push('/login');
    } catch {
      router.push('/login');
    }
  };

  return (
    <header className="sticky top-0 z-50 bg-page border-b border-gray-200">
      <div className="max-w-4xl mx-auto px-4 py-3 flex items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <Link href="/" className="text-lg font-bold tracking-tight">
            ProposalPilot
          </Link>
          {isAuthenticated && (
            <nav className="hidden sm:flex items-center gap-4 text-sm">
              <Link href="/jobs" className={isActive('/jobs') ? 'text-accent font-medium border-b-2 border-accent pb-0.5' : 'text-muted hover:text-ink transition-colors'}>
                Jobs
              </Link>
              <Link href="/profile" className={isActive('/profile') ? 'text-accent font-medium border-b-2 border-accent pb-0.5' : 'text-muted hover:text-ink transition-colors'}>
                Profile
              </Link>
              {isAdmin && (
                <Link href="/admin" className={isActive('/admin') ? 'text-accent font-medium border-b-2 border-accent pb-0.5' : 'text-muted hover:text-ink transition-colors'}>
                  Admin
                </Link>
              )}
            </nav>
          )}
        </div>

        <div className="flex items-center gap-4">
          {!loading && !isAuthenticated && (
            <nav className="flex gap-3 text-sm">
              {!onLogin && (
                <Link href="/login" className="text-muted hover:text-ink transition-colors">
                  Login
                </Link>
              )}
              {!onRegister && (
                <Link
                  href="/register"
                  className="px-3 py-1.5 bg-accent text-white font-medium rounded-md hover:bg-accent/90 transition-colors"
                >
                  Sign up
                </Link>
              )}
            </nav>
          )}

          {isAuthenticated && user && <UserMenu user={user} onLogout={handleLogout} />}
        </div>
      </div>

      {/* Mobile nav */}
      {isAuthenticated && (
        <nav className="sm:hidden border-t border-gray-100 px-4 py-2 flex gap-4 text-sm">
          <Link href="/jobs" className={isActive('/jobs') ? 'text-accent font-medium border-b-2 border-accent pb-0.5' : 'text-muted hover:text-ink transition-colors'}>
            Jobs
          </Link>
          <Link href="/profile" className={isActive('/profile') ? 'text-accent font-medium border-b-2 border-accent pb-0.5' : 'text-muted hover:text-ink transition-colors'}>
            Profile
          </Link>
          {isAdmin && (
            <Link href="/admin" className={isActive('/admin') ? 'text-accent font-medium border-b-2 border-accent pb-0.5' : 'text-muted hover:text-ink transition-colors'}>
              Admin
            </Link>
          )}
        </nav>
      )}
    </header>
  );
}
