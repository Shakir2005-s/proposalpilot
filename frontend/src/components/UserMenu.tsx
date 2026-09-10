"use client";
import { useEffect, useId, useRef, useState } from 'react';
import type { KeyboardEvent as ReactKeyboardEvent } from 'react';
import type { User } from '@/lib/types';

type UserMenuProps = {
  user: User;
  onLogout: () => void;
};

export default function UserMenu({ user, onLogout }: UserMenuProps) {
  const [isOpen, setIsOpen] = useState(false);

  const containerRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);

  const menuId = useId();
  const buttonId = useId();

  const displayName = user?.name?.trim() || user?.email?.trim() || '';
  const firstName = displayName ? displayName.split(/\s+/)[0] : '';
  const email = user?.email?.trim() || '';
  const avatarLabel = (user?.name || user?.email || '?').trim().charAt(0).toUpperCase();

  const closeMenu = () => setIsOpen(false);

  // Close on outside click
  useEffect(() => {
    if (!isOpen) return;
    const handlePointerDown = (event: PointerEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        closeMenu();
      }
    };
    document.addEventListener('pointerdown', handlePointerDown);
    return () => document.removeEventListener('pointerdown', handlePointerDown);
  }, [isOpen]);

  // Close on Escape (bubbles from trigger and menu items) and return focus
  const handleKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    if (event.key === 'Escape') {
      closeMenu();
      triggerRef.current?.focus();
    }
  };

  return (
    <div ref={containerRef} className="relative flex items-center" onKeyDown={handleKeyDown}>
      <button
        ref={triggerRef}
        type="button"
        id={buttonId}
        aria-haspopup="menu"
        aria-expanded={isOpen}
        aria-controls={menuId}
        aria-label={displayName ? `Open user menu for ${displayName}` : 'Open user menu'}
        onClick={() => setIsOpen((prev) => !prev)}
        className="flex items-center gap-2 rounded-md py-1 pl-1 pr-2 text-sm font-medium text-ink hover:bg-accent/10 focus:outline-none focus-visible:ring-2 focus-visible:ring-accent/40 transition-colors"
      >
        <span
          aria-hidden="true"
          className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-accent text-white text-xs font-medium"
        >
          {avatarLabel}
        </span>
        <span className="min-w-0 truncate">{firstName}</span>
      </button>

      {isOpen && (
        <div
          id={menuId}
          role="menu"
          aria-labelledby={buttonId}
          className="absolute right-0 top-full mt-2 w-64 rounded-md border border-gray-200 bg-white shadow-sm"
        >
          <div className="border-b border-gray-100 px-4 py-3">
            <p className="truncate font-display text-sm font-semibold text-ink">{displayName}</p>
            {email && <p className="mt-0.5 truncate text-xs text-muted">{email}</p>}
          </div>
          <button
            type="button"
            role="menuitem"
            onClick={onLogout}
            className="block w-full px-4 py-2.5 text-left text-sm font-medium text-accent hover:bg-accent/10 focus:bg-accent/10 focus:outline-none transition-colors"
          >
            Logout
          </button>
        </div>
      )}
    </div>
  );
}