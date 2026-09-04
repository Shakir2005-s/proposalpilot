"use client";
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/lib/auth-context';

export default function Navbar() {
  const { user, isAuthenticated, isAdmin, loading, logout } = useAuth();
  const router = useRouter();

  const handleLogout = async () => {
    try {
      await logout();
      router.push('/login');
    } catch {
      router.push('/login');
    }
  };

  return (
    <header className="border-b border-gray-200">
      <div className="max-w-4xl mx-auto px-4 py-3 flex items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <Link href="/" className="text-lg font-bold tracking-tight">
            ProposalPilot
          </Link>
          {isAuthenticated && (
            <nav className="hidden sm:flex gap-4 text-sm text-gray-600">
              <Link href="/jobs" className="hover:text-gray-900 transition-colors">
                Jobs
              </Link>
              <Link href="/profile" className="hover:text-gray-900 transition-colors">
                Profile
              </Link>
              {isAdmin && (
                <Link href="/admin" className="hover:text-gray-900 transition-colors">
                  Admin
                </Link>
              )}
            </nav>
          )}
        </div>

        <div className="flex items-center gap-4">
          {!loading && !isAuthenticated && (
            <nav className="flex gap-3 text-sm">
              <Link href="/login" className="text-gray-600 hover:text-gray-900 transition-colors">
                Login
              </Link>
              <Link
                href="/register"
                className="px-3 py-1.5 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors"
              >
                Sign up
              </Link>
            </nav>
          )}

          {isAuthenticated && user && (
            <div className="flex items-center gap-3 text-sm">
              <span className="hidden sm:inline text-gray-600">{user.name}</span>
              <span className="hidden sm:inline text-xs px-2 py-0.5 bg-gray-100 text-gray-600 rounded-full">
                {user.role === 'ADMIN' ? 'Admin' : 'User'}
              </span>
              <button
                onClick={handleLogout}
                className="px-3 py-1.5 bg-gray-100 text-gray-700 rounded-lg hover:bg-gray-200 transition-colors"
              >
                Logout
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Mobile nav */}
      {isAuthenticated && (
        <nav className="sm:hidden border-t border-gray-100 px-4 py-2 flex gap-4 text-sm text-gray-600">
          <Link href="/jobs" className="hover:text-gray-900 transition-colors">
            Jobs
          </Link>
          <Link href="/profile" className="hover:text-gray-900 transition-colors">
            Profile
          </Link>
          {isAdmin && (
            <Link href="/admin" className="hover:text-gray-900 transition-colors">
              Admin
            </Link>
          )}
        </nav>
      )}
    </header>
  );
}
