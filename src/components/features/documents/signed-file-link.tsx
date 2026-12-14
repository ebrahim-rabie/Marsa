'use client';

import { useState } from 'react';
import { ExternalLink, FileText, Loader2 } from 'lucide-react';
import { useToast } from '@/components/ui/toast';

interface SignedFileLinkProps {
  storageRef: string;
  label: string;
  locale: string;
  className?: string;
}

export function SignedFileLink({
  storageRef,
  label,
  locale,
  className = '',
}: SignedFileLinkProps) {
  const isAr = locale === 'ar';
  const { toast } = useToast();
  const [loading, setLoading] = useState(false);

  const handleOpen = async () => {
    const trimmed = storageRef.trim();
    if (!trimmed) return;

    // Direct external URL (legacy or already signed)
    if (trimmed.startsWith('https://') || trimmed.startsWith('http://')) {
      window.open(trimmed, '_blank', 'noopener,noreferrer');
      return;
    }

    const slashIdx = trimmed.indexOf('/');
    if (slashIdx <= 0) return;

    const bucket = trimmed.slice(0, slashIdx);
    const objectPath = trimmed.slice(slashIdx + 1);

    setLoading(true);
    try {
      const res = await fetch(
        `/api/storage/signed-url?bucket=${encodeURIComponent(bucket)}&path=${encodeURIComponent(objectPath)}`
      );
      const data = (await res.json()) as { signedUrl?: string; error?: string };
      if (!res.ok || !data.signedUrl) {
        toast({
          variant: 'error',
          title: isAr ? 'تعذر فتح الملف' : 'Unable to open file',
          description:
            data.error ||
            (isAr ? 'غير مصرح لك بعرض هذا المستند' : 'You are not authorized to view this file'),
        });
        return;
      }
      window.open(data.signedUrl, '_blank', 'noopener,noreferrer');
    } catch {
      toast({
        variant: 'error',
        title: isAr ? 'خطأ في الاتصال' : 'Network error',
        description: isAr ? 'يرجى المحاولة مرة أخرى' : 'Please try again',
      });
    } finally {
      setLoading(false);
    }
  };

  return (
    <button
      type="button"
      onClick={handleOpen}
      disabled={loading}
      className={`inline-flex items-center gap-1.5 rounded-md border border-[#D2DDDB] bg-white px-2.5 py-1.5 text-xs font-medium text-[#0F4C5C] hover:bg-[#F3F7F6] disabled:opacity-50 transition-colors ${className}`}
    >
      {loading ? (
        <Loader2 className="h-3.5 w-3.5 animate-spin shrink-0" />
      ) : (
        <FileText className="h-3.5 w-3.5 shrink-0" />
      )}
      <span className="truncate max-w-[200px]">{label}</span>
      <ExternalLink className="h-3 w-3 shrink-0 opacity-70" />
    </button>
  );
}
