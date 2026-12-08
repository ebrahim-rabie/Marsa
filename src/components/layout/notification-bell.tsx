'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Bell, CheckCheck } from 'lucide-react';
import type { Notification } from '@/types/database';

interface NotificationBellProps {
  locale: string;
}

export function NotificationBell({ locale }: NotificationBellProps) {
  const isAr = locale === 'ar';
  const [authenticated, setAuthenticated] = useState(false);
  const [items, setItems] = useState<Notification[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [isOpen, setIsOpen] = useState(false);

  useEffect(() => {
    let active = true;
    const load = async () => {
      try {
        const res = await fetch('/api/notifications');
        if (!res.ok || !active) return;
        const data = (await res.json()) as {
          authenticated?: boolean;
          notifications?: Notification[];
          unreadCount?: number;
        };
        if (!active) return;
        setAuthenticated(Boolean(data.authenticated));
        setItems(data.notifications || []);
        setUnreadCount(data.unreadCount || 0);
      } catch {
        // Silent fail when offline
      }
    };
    void load();
    return () => {
      active = false;
    };
  }, []);

  if (!authenticated) return null;

  const handleMarkAllRead = async () => {
    try {
      const res = await fetch('/api/notifications', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ markAll: true }),
      });
      if (res.ok) {
        setItems((prev) => prev.map((n) => ({ ...n, read: true })));
        setUnreadCount(0);
      }
    } catch {
      // ignore
    }
  };

  const handleMarkOne = async (id: string) => {
    try {
      await fetch('/api/notifications', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id }),
      });
      setItems((prev) =>
        prev.map((n) => (n.id === id ? { ...n, read: true } : n))
      );
      setUnreadCount((c) => Math.max(0, c - 1));
    } catch {
      // ignore
    }
  };

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setIsOpen((prev) => !prev)}
        className="relative p-2 rounded-lg text-white/90 hover:text-[#F2B01E] hover:bg-white/10 transition-colors"
        aria-label={isAr ? 'الإشعارات' : 'Notifications'}
      >
        <Bell className="w-4 h-4" />
        {unreadCount > 0 && (
          <span className="absolute -top-0.5 -end-0.5 min-w-[16px] h-4 px-1 rounded-full bg-[#F2B01E] text-[#2E2200] text-[10px] font-bold flex items-center justify-center font-mono">
            {unreadCount > 9 ? '9+' : unreadCount}
          </span>
        )}
      </button>

      {isOpen && (
        <div className="absolute end-0 mt-2 w-80 max-w-[90vw] rounded-xl bg-white text-[#0A2F38] border border-[#D2DDDB] shadow-2xl z-50 overflow-hidden">
          <div className="px-4 py-3 bg-[#F3F7F6] border-b border-[#D2DDDB] flex items-center justify-between">
            <span className="text-xs font-bold text-[#0F4C5C]">
              {isAr ? 'الإشعارات' : 'Notifications'}
            </span>
            {unreadCount > 0 && (
              <button
                type="button"
                onClick={handleMarkAllRead}
                className="text-[11px] font-semibold text-[#0F4C5C] hover:underline flex items-center gap-1"
              >
                <CheckCheck className="w-3.5 h-3.5" />
                {isAr ? 'تحديد الكل كمقروء' : 'Mark all read'}
              </button>
            )}
          </div>

          <div className="max-h-80 overflow-y-auto divide-y divide-gray-100">
            {items.length === 0 ? (
              <p className="p-6 text-center text-xs text-[#465A60]">
                {isAr ? 'لا توجد إشعارات جديدة.' : 'No notifications yet.'}
              </p>
            ) : (
              items.map((item) => {
                const content = (
                  <div
                    className={`p-3.5 hover:bg-[#F3F7F6] transition-colors ${
                      item.read ? 'opacity-75' : 'bg-[#E3EEED]/40'
                    }`}
                  >
                    <p className="text-xs font-bold text-[#0F4C5C]">
                      {isAr ? item.title_ar || item.title : item.title}
                    </p>
                    {(item.body_ar || item.body) && (
                      <p className="text-[11px] text-[#465A60] mt-0.5 line-clamp-2">
                        {isAr ? item.body_ar || item.body : item.body}
                      </p>
                    )}
                  </div>
                );

                return item.link ? (
                  <Link
                    key={item.id}
                    href={item.link}
                    onClick={() => {
                      if (!item.read) void handleMarkOne(item.id);
                      setIsOpen(false);
                    }}
                    className="block"
                  >
                    {content}
                  </Link>
                ) : (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      if (!item.read) void handleMarkOne(item.id);
                    }}
                    className="w-full text-start"
                  >
                    {content}
                  </button>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
}
