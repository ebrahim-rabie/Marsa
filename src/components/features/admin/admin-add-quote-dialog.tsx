'use client';

import React, { useState, useTransition } from 'react';
import { PlusCircle } from 'lucide-react';
import { Modal } from '@/components/ui/modal';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useToast } from '@/components/ui/toast';
import { adminSubmitQuoteAction } from '@/app/[locale]/admin/actions';

export interface AdminSupplierOption {
  id: string;
  companyName: string;
  country: string;
}

interface AdminAddQuoteDialogProps {
  rfqId: string;
  requestNumber: string;
  productName: string;
  quantity: number;
  suppliers: AdminSupplierOption[];
  locale: string;
}

export function AdminAddQuoteDialog({
  rfqId,
  requestNumber,
  productName,
  quantity,
  suppliers,
  locale,
}: AdminAddQuoteDialogProps) {
  const isAr = locale === 'ar';
  const { toast } = useToast();
  const [isOpen, setIsOpen] = useState(false);
  const [isPending, startTransition] = useTransition();

  const [supplierId, setSupplierId] = useState(suppliers[0]?.id || '');
  const [unitPrice, setUnitPrice] = useState('');
  const [currency, setCurrency] = useState<'USD' | 'EGP' | 'CNY'>('USD');
  const [moq, setMoq] = useState(String(quantity));
  const [leadTimeDays, setLeadTimeDays] = useState('20');
  const [incoterm, setIncoterm] = useState('FOB');
  const [shippingMethod, setShippingMethod] = useState('Sea Freight (FCL/LCL)');
  const [shippingCost, setShippingCost] = useState('0');
  const [estimatedCustoms, setEstimatedCustoms] = useState('0');
  const [paymentTerms, setPaymentTerms] = useState('30% Deposit / 70% After Inspection');
  const [notes, setNotes] = useState('');

  const parsedUnit = Number(unitPrice) || 0;
  const parsedShipping = Math.max(0, Number(shippingCost) || 0);
  const parsedCustoms = Math.max(0, Number(estimatedCustoms) || 0);
  const computedTotal = parsedUnit * quantity;
  const computedLanded = computedTotal + parsedShipping + parsedCustoms;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    startTransition(async () => {
      const res = await adminSubmitQuoteAction({
        buyRequestId: rfqId,
        supplierId,
        unitPrice: parsedUnit,
        currency,
        moq: Number(moq) || undefined,
        leadTimeDays: Number(leadTimeDays) || undefined,
        incoterm,
        shippingMethod,
        shippingCost: parsedShipping,
        estimatedCustoms: parsedCustoms,
        paymentTerms,
        notes,
        locale,
      });

      if (res.success) {
        toast({
          variant: 'success',
          title: isAr ? 'تمت إضافة عرض السعر وإشعار المشتري' : 'Quote Added & Buyer Notified',
        });
        setIsOpen(false);
        setUnitPrice('');
        setNotes('');
      } else {
        toast({
          variant: 'error',
          title: isAr ? 'تعذر إضافة العرض' : 'Failed to Add Quote',
          description: res.error,
        });
      }
    });
  };

  return (
    <>
      <Button
        size="sm"
        variant="primary"
        type="button"
        onClick={() => setIsOpen(true)}
        disabled={suppliers.length === 0}
        className="text-xs"
      >
        <PlusCircle className="w-3.5 h-3.5 me-1" />
        {isAr ? 'إدخال عرض سعر' : 'Add Quote'}
      </Button>

      <Modal
        isOpen={isOpen}
        onClose={() => setIsOpen(false)}
        title={isAr ? `إدخال عرض سعر — ${requestNumber}` : `Enter Concierge Quote — ${requestNumber}`}
        description={
          isAr
            ? `${productName} (${quantity.toLocaleString()} وحدة) — أدخل عرض المصنع الوارد عبر واتساب/وي تشات ليظهر للمشتري في جدول المقارنة.`
            : `${productName} (${quantity.toLocaleString()} units) — Enter the factory quote received over WhatsApp/WeChat to populate the buyer comparison table.`
        }
      >
        <form onSubmit={handleSubmit} className="space-y-3 pt-2">
          <div>
            <label className="text-xs font-semibold text-[#0F4C5C] block mb-1">
              {isAr ? 'المصنع / المورد الموثّق *' : 'Verified Factory / Supplier *'}
            </label>
            <select
              required
              value={supplierId}
              onChange={(e) => setSupplierId(e.target.value)}
              className="w-full h-10 rounded-md border border-[#D2DDDB] px-3 text-xs bg-white text-[#0F4C5C]"
            >
              {suppliers.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.country === 'EG' ? '🇪🇬' : '🇨🇳'} {s.companyName}
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-3 gap-3">
            <Input
              label={isAr ? 'سعر الوحدة *' : 'Unit Price *'}
              type="number"
              min={0.01}
              step="0.01"
              required
              value={unitPrice}
              onChange={(e) => setUnitPrice(e.target.value)}
              placeholder="12.50"
            />
            <div>
              <label className="text-xs font-semibold text-[#0F4C5C] block mb-1">
                {isAr ? 'العملة' : 'Currency'}
              </label>
              <select
                value={currency}
                onChange={(e) => setCurrency(e.target.value as 'USD' | 'EGP' | 'CNY')}
                className="w-full h-10 rounded-md border border-[#D2DDDB] px-2 text-xs bg-white text-[#0F4C5C]"
              >
                <option value="USD">USD ($)</option>
                <option value="EGP">EGP (ج.م)</option>
                <option value="CNY">CNY (¥)</option>
              </select>
            </div>
            <Input
              label={isAr ? 'أقل كمية (MOQ)' : 'MOQ'}
              type="number"
              min={1}
              value={moq}
              onChange={(e) => setMoq(e.target.value)}
            />
          </div>

          <div className="grid grid-cols-3 gap-3">
            <Input
              label={isAr ? 'مدة التصنيع (أيام)' : 'Lead Time (Days)'}
              type="number"
              min={1}
              value={leadTimeDays}
              onChange={(e) => setLeadTimeDays(e.target.value)}
            />
            <div>
              <label className="text-xs font-semibold text-[#0F4C5C] block mb-1">
                {isAr ? 'شرط التسليم' : 'Incoterm'}
              </label>
              <select
                value={incoterm}
                onChange={(e) => setIncoterm(e.target.value)}
                className="w-full h-10 rounded-md border border-[#D2DDDB] px-2 text-xs bg-white text-[#0F4C5C]"
              >
                <option value="FOB">FOB (China Port)</option>
                <option value="CIF">CIF (Alex / Sokhna)</option>
                <option value="EXW">EXW (Factory Gate)</option>
                <option value="DDP">DDP (Delivered Egypt)</option>
                <option value="LOCAL">Local Delivery (EG)</option>
              </select>
            </div>
            <Input
              label={isAr ? 'الشحن التقديري' : 'Est. Shipping'}
              type="number"
              min={0}
              step="0.01"
              value={shippingCost}
              onChange={(e) => setShippingCost(e.target.value)}
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <Input
              label={isAr ? 'الجمارك والتخليص التقديري' : 'Est. Customs & Clearance'}
              type="number"
              min={0}
              step="0.01"
              value={estimatedCustoms}
              onChange={(e) => setEstimatedCustoms(e.target.value)}
            />
            <Input
              label={isAr ? 'طريقة الشحن' : 'Shipping Method'}
              value={shippingMethod}
              onChange={(e) => setShippingMethod(e.target.value)}
            />
          </div>

          <Input
            label={isAr ? 'شروط الدفع' : 'Payment Terms'}
            value={paymentTerms}
            onChange={(e) => setPaymentTerms(e.target.value)}
          />

          <div>
            <label className="text-xs font-semibold text-[#0F4C5C] block mb-1">
              {isAr ? 'ملاحظات إضافية للمشتري' : 'Buyer-Facing Notes'}
            </label>
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder={
                isAr
                  ? 'يشمل طباعة الشعار وتعبئة كراتين التصدير...'
                  : 'Includes custom logo printing and export carton packing...'
              }
              className="w-full rounded-md border border-[#D2DDDB] p-2 text-xs resize-none"
            />
          </div>

          <div className="rounded-lg bg-sea-mist border border-[#D2DDDB] p-3 flex justify-between items-center text-xs">
            <span className="text-steel font-medium">
              {isAr ? 'التكلفة الإجمالية الواصلة التقديرية:' : 'Computed Est. Landed Total:'}
            </span>
            <span className="font-mono font-bold text-sm text-[#0F4C5C]">
              {currency} {computedLanded.toLocaleString(undefined, { maximumFractionDigits: 2 })}
            </span>
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-[#D2DDDB]">
            <Button type="button" variant="secondary" size="sm" onClick={() => setIsOpen(false)}>
              {isAr ? 'إلغاء' : 'Cancel'}
            </Button>
            <Button type="submit" variant="signal" size="sm" loading={isPending}>
              {isAr ? 'نشر العرض وإشعار المشتري' : 'Publish Quote & Notify Buyer'}
            </Button>
          </div>
        </form>
      </Modal>
    </>
  );
}
