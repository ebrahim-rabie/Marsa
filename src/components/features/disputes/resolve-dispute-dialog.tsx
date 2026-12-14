'use client';

import React, { useState, useTransition } from 'react';
import { Modal } from '@/components/ui/modal';
import { Button } from '@/components/ui/button';
import { useToast } from '@/components/ui/toast';
import { CheckCircle2, ShieldAlert } from 'lucide-react';
import { resolveDisputeAction } from '@/app/[locale]/admin/actions';

interface ResolveDisputeDialogProps {
  disputeId: string;
  orderUuid: string;
  orderId: string;
  reason: string;
  frozenBalance?: number;
  isUrgent?: boolean;
  locale: string;
}

export function ResolveDisputeDialog({
  disputeId,
  orderUuid,
  orderId,
  reason,
  frozenBalance = 0,
  isUrgent,
  locale,
}: ResolveDisputeDialogProps) {
  const isAr = locale === 'ar';
  const { toast } = useToast();
  const [isOpen, setIsOpen] = useState(false);
  const [isResolved, setIsResolved] = useState(false);
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [decision, setDecision] = useState<
    'refund_buyer' | 'release_supplier' | 'mediated_settlement'
  >('refund_buyer');
  const [settlementAmount, setSettlementAmount] = useState<string>(
    frozenBalance > 0 ? String(Math.round(frozenBalance * 0.15)) : ''
  );
  const [resolutionNotes, setResolutionNotes] = useState('');

  const handleResolve = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    startTransition(async () => {
      const parsedAmount = settlementAmount.trim() ? Number(settlementAmount) : undefined;
      const res = await resolveDisputeAction({
        disputeId,
        orderId: orderUuid,
        decision,
        settlementAmount:
          decision === 'release_supplier' ? undefined : parsedAmount,
        notes: resolutionNotes,
        locale,
      });

      if (res.success) {
        setIsResolved(true);
        toast({
          variant: 'success',
          title: isAr ? 'تم تنفيذ قرار التحكيم' : 'Arbitration Ruling Executed',
        });
      } else {
        setError(res.error || (isAr ? 'تعذر تنفيذ القرار' : 'Failed to execute ruling'));
      }
    });
  };

  const handleClose = () => {
    setIsOpen(false);
    setError(null);
    setTimeout(() => {
      setIsResolved(false);
    }, 300);
  };

  return (
    <>
      <Button
        variant="secondary"
        size="sm"
        onClick={() => setIsOpen(true)}
        className="w-full text-[#0F4C5C] border-[#0F4C5C] hover:bg-[#0F4C5C]/5 text-xs font-semibold"
      >
        {isAr ? 'متابعة وفض النزاع' : 'Resolve Dispute'}
      </Button>

      <Modal
        isOpen={isOpen}
        onClose={handleClose}
        title={isAr ? `فض نزاع الأوردر: ${orderId}` : `Arbitrate Dispute: ${orderId}`}
        description={
          isAr
            ? `السبب المسجل: ${reason} ${isUrgent ? '• (حالة عاجلة)' : ''}`
            : `Reason: ${reason} ${isUrgent ? '• (Urgent Case)' : ''}`
        }
      >
        {isResolved ? (
          <div className="py-8 text-center space-y-4">
            <CheckCircle2 className="w-16 h-16 text-[#1B7A50] mx-auto animate-in zoom-in" />
            <h3 className="text-xl font-bold text-[#0F4C5C]">
              {isAr
                ? 'تم تنفيذ قرار التحكيم وفك تجميد المستحقات'
                : 'Arbitration Ruling Executed!'}
            </h3>
            <p className="text-sm text-[#465A60] max-w-sm mx-auto">
              {isAr
                ? 'تم تسجيل القرار النهائي وتحديث حالة الصفقة في قاعدة البيانات.'
                : 'The final arbitration ruling has been recorded and the order state updated.'}
            </p>
            <div className="pt-2">
              <Button variant="primary" onClick={handleClose}>
                {isAr ? 'تم، إغلاق' : 'Done, Close'}
              </Button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleResolve} className="space-y-4 pt-2">
            {error && (
              <div
                role="alert"
                className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-[#B42318]"
              >
                {error}
              </div>
            )}

            <div className="bg-amber-50 border-s-4 border-amber-500 p-3 rounded-e-md text-xs text-amber-900">
              <p className="font-semibold flex items-center gap-1.5 mb-1">
                <ShieldAlert className="w-4 h-4 text-amber-600 shrink-0" />
                {isAr
                  ? `مستحقات مجمدة في الضمان المشروط: $${frozenBalance.toLocaleString()}`
                  : `Frozen Escrow Funds: $${frozenBalance.toLocaleString()}`}
              </p>
              <p className="text-amber-800">
                {isAr
                  ? 'تم تعليق الإفراج عن الدفعة النهائية لحين البت في النزاع.'
                  : 'Final disbursement frozen pending arbitration ruling.'}
              </p>
            </div>

            <div className="space-y-2">
              <label className="text-xs font-semibold text-[#0F4C5C] block">
                {isAr ? 'قرار لجنة التحكيم المعتمد' : 'Arbitration Decision'}
              </label>

              <div className="space-y-2">
                <label className="flex items-start gap-2.5 p-3 rounded-lg border border-[#D2DDDB] cursor-pointer hover:bg-[#F3F7F6] transition-colors">
                  <input
                    type="radio"
                    name="decision"
                    value="refund_buyer"
                    checked={decision === 'refund_buyer'}
                    onChange={() => setDecision('refund_buyer')}
                    className="mt-0.5 text-[#0F4C5C] focus:ring-[#0F4C5C]"
                  />
                  <div>
                    <div className="text-xs font-bold text-[#0F4C5C]">
                      {isAr
                        ? 'إعادة كامل المبلغ للمشتري (Refund Buyer)'
                        : 'Full Refund to Buyer'}
                    </div>
                    <div className="text-[11px] text-[#465A60]">
                      {isAr
                        ? 'بناءً على تجاوز نسبة العيوب المسموح بها في تقرير الفحص.'
                        : 'Defect rate exceeded contract tolerance per inspection audit.'}
                    </div>
                  </div>
                </label>

                <label className="flex items-start gap-2.5 p-3 rounded-lg border border-[#D2DDDB] cursor-pointer hover:bg-[#F3F7F6] transition-colors">
                  <input
                    type="radio"
                    name="decision"
                    value="mediated_settlement"
                    checked={decision === 'mediated_settlement'}
                    onChange={() => setDecision('mediated_settlement')}
                    className="mt-0.5 text-[#0F4C5C] focus:ring-[#0F4C5C]"
                  />
                  <div>
                    <div className="text-xs font-bold text-[#0F4C5C]">
                      {isAr
                        ? 'تسوية ودية بخصم مخصص (Mediated Settlement)'
                        : 'Mediated Settlement (Custom Rebate)'}
                    </div>
                    <div className="text-[11px] text-[#465A60]">
                      {isAr
                        ? 'تحديد مبلغ خصم/استرداد جزئي للمشتري والإفراج عن المتبقي للمصنع.'
                        : 'Set a custom rebate/refund for the buyer and release the remainder to the factory.'}
                    </div>
                  </div>
                </label>

                <label className="flex items-start gap-2.5 p-3 rounded-lg border border-[#D2DDDB] cursor-pointer hover:bg-[#F3F7F6] transition-colors">
                  <input
                    type="radio"
                    name="decision"
                    value="release_supplier"
                    checked={decision === 'release_supplier'}
                    onChange={() => setDecision('release_supplier')}
                    className="mt-0.5 text-[#0F4C5C] focus:ring-[#0F4C5C]"
                  />
                  <div>
                    <div className="text-xs font-bold text-[#0F4C5C]">
                      {isAr
                        ? 'رفض النزاع والإفراج عن المبلغ للمصنع'
                        : 'Release Balance to Supplier'}
                    </div>
                    <div className="text-[11px] text-[#465A60]">
                      {isAr
                        ? 'التحقق من أن البضاعة مطابقة للعينة المعتمدة هندسياً.'
                        : 'Goods verified compliant with signed master specs.'}
                    </div>
                  </div>
                </label>
              </div>
            </div>

            {(decision === 'mediated_settlement' || decision === 'refund_buyer') && (
              <div>
                <label className="text-xs font-semibold text-[#0F4C5C] mb-1 block">
                  {decision === 'refund_buyer'
                    ? isAr
                      ? 'قيمة الاسترداد للمشتري (اختياري — الافتراضي كامل المقدم)'
                      : 'Refund Amount to Buyer (optional — defaults to full deposit)'
                    : isAr
                    ? 'قيمة الخصم / التسوية للمشتري'
                    : 'Mediated Rebate Amount to Buyer'}
                </label>
                <input
                  type="number"
                  min={0}
                  step="0.01"
                  value={settlementAmount}
                  onChange={(e) => setSettlementAmount(e.target.value)}
                  placeholder={frozenBalance > 0 ? String(frozenBalance) : '0.00'}
                  className="w-full rounded-md border border-[#D2DDDB] p-2 text-xs font-mono focus:ring-[#0F4C5C] focus:border-[#0F4C5C]"
                />
              </div>
            )}

            <div>
              <label className="text-xs font-semibold text-[#0F4C5C] mb-1 block">
                {isAr ? 'ملاحظات وتوجيهات لجنة التحكيم' : 'Arbitration Order Notes'}
              </label>
              <textarea
                rows={2}
                value={resolutionNotes}
                onChange={(e) => setResolutionNotes(e.target.value)}
                placeholder={
                  isAr
                    ? 'اكتب حيثيات القرار لإرسالها للطرفين...'
                    : 'Add formal order notes for both parties...'
                }
                className="w-full rounded-md border border-[#D2DDDB] p-2 text-xs focus:ring-[#0F4C5C] focus:border-[#0F4C5C] resize-none"
              />
            </div>

            <div className="flex justify-end gap-2 pt-3 border-t border-[#D2DDDB]">
              <Button type="button" variant="secondary" size="sm" onClick={handleClose}>
                {isAr ? 'إلغاء' : 'Cancel'}
              </Button>
              <Button type="submit" variant="destructive" size="sm" loading={isPending}>
                {isAr ? 'تنفيذ القرار وتسوية الحساب' : 'Execute Ruling'}
              </Button>
            </div>
          </form>
        )}
      </Modal>
    </>
  );
}
