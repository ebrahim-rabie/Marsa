'use client';

import React, { useEffect, useState } from 'react';
import { Download, X } from 'lucide-react';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

interface PwaInstallBannerProps {
  locale: string;
}

export function PwaInstallBanner({ locale }: PwaInstallBannerProps) {
  const isAr = locale === 'ar';
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => {
    // Register lightweight offline shell service worker in production builds
    if (
      typeof window !== 'undefined' &&
      'serviceWorker' in navigator &&
      process.env.NODE_ENV === 'production'
    ) {
      navigator.serviceWorker.register('/sw.js').catch(() => {});
    }

    const handleBeforeInstallPrompt = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    };
  }, []);

  if (!deferredPrompt || dismissed) return null;

  const handleInstall = async () => {
    try {
      await deferredPrompt.prompt();
      await deferredPrompt.userChoice;
    } finally {
      setDeferredPrompt(null);
    }
  };

  return (
    <div
      role="region"
      aria-label={isAr ? 'تثبيت تطبيق مرسى' : 'Install Marsa App'}
      className="fixed bottom-4 end-4 z-40 max-w-sm bg-[#0F4C5C] text-white rounded-xl shadow-xl border border-white/15 p-3.5 flex items-center gap-3"
    >
      <div className="flex-1 min-w-0">
        <p className="text-xs font-bold">
          {isAr ? 'ثبّت تطبيق مرسى على هاتفك' : 'Install Marsa on Your Device'}
        </p>
        <p className="text-[11px] text-white/80 mt-0.5">
          {isAr
            ? 'وصول أسرع لحاسبة الجمارك وتتبع شحناتك حتى مع ضعف الشبكة.'
            : 'Faster access to the customs calculator and order tracking on the go.'}
        </p>
      </div>
      <button
        type="button"
        onClick={() => void handleInstall()}
        className="shrink-0 inline-flex items-center gap-1 bg-[#F2B01E] text-[#0A2F38] hover:bg-yellow-400 font-bold text-xs px-3 py-2 rounded-lg transition-colors"
      >
        <Download className="w-3.5 h-3.5" />
        {isAr ? 'تثبيت' : 'Install'}
      </button>
      <button
        type="button"
        onClick={() => setDismissed(true)}
        aria-label={isAr ? 'إغلاق' : 'Dismiss'}
        className="text-white/70 hover:text-white p-1"
      >
        <X className="w-4 h-4" />
      </button>
    </div>
  );
}
