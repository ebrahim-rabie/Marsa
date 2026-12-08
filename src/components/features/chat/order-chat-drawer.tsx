'use client';

import { useState, useRef, useEffect } from 'react';
import {
  X,
  Send,
  Sparkles,
  Paperclip,
  Building2,
  User,
  CheckCheck,
  Globe2,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useToast } from '@/components/ui/toast';
import { cn } from '@/lib/utils';
import { createClient as createBrowserSupabaseClient } from '@/lib/supabase/client';
import type { OrderMessage } from '@/types/database';
import type { ChatMessage, LanguageCode, UserRole } from '@/types/chat';
import { QUICK_TRADE_REPLIES, translateTradeMessage } from '@/lib/translation';
import { sendOrderMessageAction } from '@/app/[locale]/dashboard/actions';

interface OrderChatDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  orderNumber: string;
  orderUuid?: string;
  partnerName: string;
  partnerRole?: 'supplier' | 'buyer';
  currentRole?: UserRole;
  initialMessages?: ChatMessage[];
  locale: string;
}

export function OrderChatDrawer({
  isOpen,
  onClose,
  orderNumber,
  orderUuid,
  partnerName,
  partnerRole = 'supplier',
  currentRole = 'buyer',
  initialMessages = [],
  locale,
}: OrderChatDrawerProps) {
  const isArabic = locale === 'ar';
  const { toast } = useToast();
  const [messages, setMessages] = useState<ChatMessage[]>(initialMessages);
  const [inputText, setInputText] = useState('');
  const [isTranslating, setIsTranslating] = useState(false);
  const [showTranslatedMap, setShowTranslatedMap] = useState<Record<string, boolean>>(
    () => Object.fromEntries(initialMessages.map((m) => [m.id, true]))
  );
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const messageSeqRef = useRef(initialMessages.length + 1);

  useEffect(() => {
    if (isOpen) {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [isOpen, messages]);

  // Subscribe to live incoming order_messages via Supabase Realtime
  useEffect(() => {
    if (
      !isOpen ||
      !orderUuid ||
      !process.env.NEXT_PUBLIC_SUPABASE_URL ||
      !process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
    ) {
      return;
    }

    const supabase = createBrowserSupabaseClient();
    const channel = supabase
      .channel(`order-chat-${orderUuid}`)
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'order_messages',
          filter: `order_id=eq.${orderUuid}`,
        },
        (payload) => {
          const row = payload.new as OrderMessage;
          if (!row?.id) return;

          const incomingRole: UserRole =
            row.sender_role === 'agent' ? 'admin' : row.sender_role;

          const incoming: ChatMessage = {
            id: row.id,
            orderId: orderNumber,
            senderId: row.sender_id,
            senderName:
              incomingRole === currentRole
                ? currentRole === 'buyer'
                  ? isArabic
                    ? 'أنا (المشتري)'
                    : 'Me (Buyer)'
                  : isArabic
                  ? 'أنا (المصنع)'
                  : 'Me (Factory)'
                : partnerName,
            senderRole: incomingRole,
            originalText: row.original_text,
            translatedText: row.translated_text ?? undefined,
            sourceLanguage: row.source_language as LanguageCode,
            targetLanguage: row.target_language as LanguageCode,
            createdAt: new Date(row.created_at).toLocaleTimeString([], {
              hour: '2-digit',
              minute: '2-digit',
            }),
          };

          setMessages((prev) =>
            prev.some((m) => m.id === incoming.id) ? prev : [...prev, incoming]
          );
          setShowTranslatedMap((prev) => ({ ...prev, [incoming.id]: true }));
        }
      )
      .subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [isOpen, orderUuid, orderNumber, currentRole, isArabic, partnerName]);

  const toggleTranslate = (msgId: string) => {
    setShowTranslatedMap((prev) => ({
      ...prev,
      [msgId]: !prev[msgId],
    }));
  };

  const handleSendMessage = async (textToSend?: string) => {
    const text = (textToSend ?? inputText).trim();
    if (!text) return;

    setIsTranslating(true);
    setInputText('');

    const res = await sendOrderMessageAction({
      orderNumber,
      text,
      currentRole,
      locale,
    });

    if (res.success && res.data) {
      const saved = res.data;
      const persistedMsg: ChatMessage = {
        id: saved.id,
        orderId: orderNumber,
        senderId: saved.sender_id,
        senderName:
          currentRole === 'buyer'
            ? isArabic
              ? 'أنا (المشتري)'
              : 'Me (Buyer)'
            : isArabic
            ? 'أنا (المصنع)'
            : 'Me (Factory)',
        senderRole: currentRole,
        originalText: saved.original_text,
        translatedText: saved.translated_text ?? undefined,
        sourceLanguage: saved.source_language as LanguageCode,
        targetLanguage: saved.target_language as LanguageCode,
        createdAt: new Date(saved.created_at).toLocaleTimeString([], {
          hour: '2-digit',
          minute: '2-digit',
        }),
      };

      setMessages((prev) => [...prev, persistedMsg]);
      setShowTranslatedMap((prev) => ({ ...prev, [persistedMsg.id]: true }));
      setIsTranslating(false);
      return;
    }

    // Fallback translation preview if order is a local preview without DB persistence
    const sourceLang: LanguageCode = currentRole === 'buyer' ? 'ar' : 'zh';
    const targetLang: LanguageCode = currentRole === 'buyer' ? 'zh' : 'ar';
    const { translatedText } = await translateTradeMessage({
      text,
      sourceLang,
      targetLang,
    });

    const localId = `local-msg-${messageSeqRef.current++}`;
    setMessages((prev) => [
      ...prev,
      {
        id: localId,
        orderId: orderNumber,
        senderId: 'local',
        senderName:
          currentRole === 'buyer'
            ? isArabic
              ? 'أنا (المشتري)'
              : 'Me (Buyer)'
            : isArabic
            ? 'أنا (المصنع)'
            : 'Me (Factory)',
        senderRole: currentRole,
        originalText: text,
        translatedText,
        sourceLanguage: sourceLang,
        targetLanguage: targetLang,
        createdAt: new Date().toLocaleTimeString([], {
          hour: '2-digit',
          minute: '2-digit',
        }),
      },
    ]);
    setShowTranslatedMap((prev) => ({ ...prev, [localId]: true }));

    toast({
      variant: 'warning',
      title: isArabic ? 'لم يتم حفظ الرسالة بالسيرفر' : 'Message not saved to server',
      description: res.error,
    });
    setIsTranslating(false);
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/50 backdrop-blur-sm animate-in fade-in duration-200">
      <div
        className={cn(
          'w-full max-w-lg bg-white dark:bg-slate-900 h-full shadow-2xl flex flex-col justify-between border-s border-slate-200 dark:border-slate-800 transition-transform duration-300',
          isArabic ? 'font-cairo' : ''
        )}
      >
        {/* Header */}
        <div className="p-4 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-full bg-emerald-100 dark:bg-emerald-950 text-emerald-600 dark:text-emerald-400 flex items-center justify-center font-bold">
              {partnerRole === 'supplier' ? (
                <Building2 className="w-5 h-5" />
              ) : (
                <User className="w-5 h-5" />
              )}
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="font-bold text-slate-900 dark:text-white text-base">
                  {partnerName}
                </h3>
                <span className="text-[11px] bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300 px-2 py-0.5 rounded-full font-medium">
                  {orderNumber}
                </span>
              </div>
              <div className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                <Sparkles className="w-3.5 h-3.5 text-amber-500" />
                <span>
                  {isArabic
                    ? 'ترجمة فورية (عربي 🇪🇬 ⟷ صيني 🇨🇳)'
                    : 'Instant Trade Translation (AR 🇪🇬 ⟷ ZH 🇨🇳)'}
                </span>
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            aria-label="Close chat"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Translation Banner */}
        <div className="px-4 py-2 bg-gradient-to-r from-blue-50 to-indigo-50 dark:from-slate-800/80 dark:to-slate-800/40 border-b border-blue-100 dark:border-slate-700/60 flex items-center justify-between text-xs text-blue-900 dark:text-blue-300">
          <div className="flex items-center gap-2">
            <Globe2 className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
            <span>
              {isArabic
                ? 'اكتب بالعربية وسيتم ترجمة رسائلك تلقائياً للمصنع بالصينية'
                : 'Type in English/Arabic, automatically translated to Chinese for the factory'}
            </span>
          </div>
          <span className="text-[10px] bg-blue-100 dark:bg-blue-900/50 text-blue-700 dark:text-blue-200 px-1.5 py-0.5 rounded font-mono">
            SYNCED
          </span>
        </div>

        {/* Message Stream */}
        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          {messages.length === 0 ? (
            <div className="text-center py-12 text-xs text-slate-500">
              {isArabic
                ? 'ابدأ المحادثة مع المصنع أو اختر أحد قوالب المفاوضات السريعة أدناه.'
                : 'Start negotiating with the factory or pick a quick trade template below.'}
            </div>
          ) : (
            messages.map((msg) => {
              const isMe = msg.senderRole === currentRole;
              const isTranslatedShown = showTranslatedMap[msg.id];

              return (
                <div
                  key={msg.id}
                  className={cn(
                    'flex flex-col max-w-[85%] space-y-1.5',
                    isMe ? 'ms-auto items-end' : 'me-auto items-start'
                  )}
                >
                  <div className="flex items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400 px-1">
                    <span>{msg.senderName}</span>
                    <span>•</span>
                    <span>{msg.createdAt}</span>
                  </div>

                  <div
                    className={cn(
                      'p-3.5 rounded-2xl text-sm shadow-sm relative group',
                      isMe
                        ? 'bg-emerald-600 text-white rounded-br-none'
                        : 'bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-white rounded-bl-none border border-slate-200 dark:border-slate-700'
                    )}
                  >
                    <p className="leading-relaxed">
                      {isTranslatedShown && msg.translatedText
                        ? msg.translatedText
                        : msg.originalText}
                    </p>

                    {msg.translatedText && (
                      <div
                        className={cn(
                          'mt-2 pt-2 border-t text-xs opacity-90',
                          isMe
                            ? 'border-emerald-500/50 text-emerald-100'
                            : 'border-slate-300 dark:border-slate-700 text-slate-500 dark:text-slate-400'
                        )}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="italic font-sans text-[11px]">
                            {isTranslatedShown
                              ? `[${isArabic ? 'الأصل' : 'Original'}: ${msg.originalText}]`
                              : `[${isArabic ? 'مترجم' : 'Translated'}: ${msg.translatedText}]`}
                          </span>
                          <button
                            type="button"
                            onClick={() => toggleTranslate(msg.id)}
                            className={cn(
                              'text-[10px] font-semibold underline hover:opacity-80 shrink-0',
                              isMe ? 'text-white' : 'text-emerald-600 dark:text-emerald-400'
                            )}
                          >
                            {isTranslatedShown
                              ? isArabic
                                ? 'إظهار الأصل'
                                : 'Show Original'
                              : isArabic
                              ? 'إظهار الترجمة'
                              : 'Show Translation'}
                          </button>
                        </div>
                      </div>
                    )}
                  </div>

                  {isMe && (
                    <div className="flex items-center gap-1 text-[11px] text-slate-400 px-1">
                      <CheckCheck className="w-3.5 h-3.5 text-emerald-500" />
                      <span>
                        {isArabic ? 'تم التسليم والترجمة' : 'Delivered & Translated'}
                      </span>
                    </div>
                  )}
                </div>
              );
            })
          )}
          <div ref={messagesEndRef} />
        </div>

        {/* Quick Trade Reply Chips */}
        <div className="p-2 border-t border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/40">
          <p className="text-[11px] text-slate-500 font-medium px-2 mb-1.5">
            {isArabic
              ? 'قوالب مفاوضات سريعة (ترجمة تلقائية للصينية):'
              : 'Quick Trade Phrases (Auto-translated to Chinese):'}
          </p>
          <div className="flex gap-1.5 overflow-x-auto pb-1 no-scrollbar">
            {QUICK_TRADE_REPLIES.map((reply) => (
              <button
                key={reply.id}
                type="button"
                onClick={() => handleSendMessage(isArabic ? reply.textAr : reply.textEn)}
                className="shrink-0 text-xs px-2.5 py-1 bg-white dark:bg-slate-800 hover:bg-emerald-50 dark:hover:bg-slate-700 hover:text-emerald-700 dark:hover:text-emerald-300 border border-slate-200 dark:border-slate-700 rounded-full transition-all text-slate-700 dark:text-slate-300 whitespace-nowrap"
              >
                {isArabic ? reply.labelAr : reply.labelEn}
              </button>
            ))}
          </div>
        </div>

        {/* Message Input Box */}
        <div className="p-3 border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex items-center gap-2">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 shrink-0 p-2"
            title={isArabic ? 'إرفاق ملف أو صورة عينة' : 'Attach file or sample image'}
          >
            <Paperclip className="w-5 h-5" />
          </Button>

          <Input
            value={inputText}
            onChange={(e) => setInputText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                handleSendMessage();
              }
            }}
            placeholder={
              isArabic
                ? 'اكتب رسالتك للتفاوض مع المصنع...'
                : 'Type message to negotiate with factory...'
            }
            className="flex-1 bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 focus-visible:ring-emerald-500"
            disabled={isTranslating}
          />

          <Button
            type="button"
            onClick={() => handleSendMessage()}
            disabled={!inputText.trim() || isTranslating}
            className="bg-emerald-600 hover:bg-emerald-700 text-white shrink-0"
          >
            <Send className={cn('w-4 h-4', isArabic && 'rotate-180')} />
          </Button>
        </div>
      </div>
    </div>
  );
}
