"use client";
import { useEffect, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/lib/auth-context';

export default function Protected({
  children,
  adminOnly = false,
}: {
  children: React.ReactNode;
  adminOnly?: boolean;
}) {
  const router = useRouter();
  const { isAuthenticated, isAdmin, loading } = useAuth();
  const navigating = useRef(false);

  useEffect(() => {
    if (loading || navigating.current) return;
    if (!isAuthenticated) {
      navigating.current = true;
      const returnTo = typeof window !== 'undefined' ? window.location.pathname + window.location.search : '/';
      router.replace(`/login?next=${encodeURIComponent(returnTo)}`);
      return;
    }
    if (adminOnly && !isAdmin) {
      navigating.current = true;
      router.replace('/jobs');
      return;
    }
  }, [isAuthenticated, isAdmin, adminOnly, loading, router]);

  if (loading) {
    return <LoadingState />;
  }

  if (!isAuthenticated || (adminOnly && !isAdmin)) {
    return <LoadingState />;
  }

  return <>{children}</>;
}

function LoadingState() {
  return (
    <div className="flex items-center justify-center min-h-[60vh]">
      <div className="flex items-center gap-3 text-gray-500">
        <svg className="animate-spin h-5 w-5" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
          <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
        </svg>
        <span>Loading…</span>
      </div>
    </div>
  );
}
