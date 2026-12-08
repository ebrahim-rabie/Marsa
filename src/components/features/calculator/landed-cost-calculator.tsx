'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import {
  Calculator,
  AlertTriangle,
  ArrowRight,
  Scale,
  Ship,
  Info,
  TrendingDown,
} from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  EGYPT_HS_PRESETS,
  FREIGHT_BENCHMARKS_USD,
  calculateEgyptLandedCost,
  getHsPresetByCategory,
  type FreightMode,
} from '@/lib/landed-cost';
import type { LiveFxResponse } from '@/lib/fx';

interface LandedCostCalculatorProps {
  initialFx: LiveFxResponse;
  locale: string;
}

export function LandedCostCalculator({
  initialFx,
  locale,
}: LandedCostCalculatorProps) {
  const isAr = locale === 'ar';

  const [categoryId, setCategoryId] = useState<string>('lighting');
  const preset = getHsPresetByCategory(categoryId);

  const [unitPriceUsd, setUnitPriceUsd] = useState<string>('12.50');
  const [quantity, setQuantity] = useState<string>('1000');
  const [freightMode, setFreightMode] = useState<FreightMode>('sea_20ft');
  const [customFreightUsd, setCustomFreightUsd] = useState<string>('2600');
  const [dutyPercent, setDutyPercent] = useState<string>(String(preset.dutyRate * 100));
  const [vatPercent, setVatPercent] = useState<string>('14');
  const [clearanceEgp, setClearanceEgp] = useState<string>('18500');
  const [usdToEgp, setUsdToEgp] = useState<string>(String(initialFx.rates.EGP));
  const [localEgyptPriceEgp, setLocalEgyptPriceEgp] = useState<string>('');

  const handleCategoryChange = (nextCat: string) => {
    setCategoryId(nextCat);
    const nextPreset = getHsPresetByCategory(nextCat);
    setDutyPercent(String(Math.round(nextPreset.dutyRate * 100)));
    setVatPercent(String(Math.round(nextPreset.vatRate * 100)));
  };

  const handleFreightModeChange = (mode: FreightMode) => {
    setFreightMode(mode);
    if (mode !== 'custom') {
      setCustomFreightUsd(String(FREIGHT_BENCHMARKS_USD[mode]));
    }
  };

  const effectiveFreightUsd =
    freightMode === 'custom'
      ? Math.max(0, Number(customFreightUsd) || 0)
      : FREIGHT_BENCHMARKS_USD[freightMode];

  const result = useMemo(
    () =>
      calculateEgyptLandedCost({
        unitPriceUsd: Number(unitPriceUsd) || 0,
        quantity: Number(quantity) || 1,
        freightUsd: effectiveFreightUsd,
        dutyRate: (Number(dutyPercent) || 0) / 100,
        vatRate: (Number(vatPercent) || 0) / 100,
        clearanceAndPortEgp: Number(clearanceEgp) || 0,
        usdToEgpRate: Number(usdToEgp) || initialFx.rates.EGP,
        localEgyptUnitPriceEgp: Number(localEgyptPriceEgp) || 0,
      }),
    [
      unitPriceUsd,
      quantity,
      effectiveFreightUsd,
      dutyPercent,
      vatPercent,
      clearanceEgp,
      usdToEgp,
      localEgyptPriceEgp,
      initialFx.rates.EGP,
    ]
  );

  const rfqHref = `/${locale}/request/new?category=${encodeURIComponent(categoryId)}`;

  return (
    <div className="space-y-6">
      {/* Live FX Strip */}
      <div className="bg-[#E3EEED] border border-[#D2DDDB] rounded-xl px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs">
        <div className="flex items-center gap-2 text-[#0F4C5C] font-semibold">
          <Calculator className="w-4 h-4" />
          <span>
            {isAr
              ? `سعر الصرف الاسترشادي: 1 دولار = ${initialFx.rates.EGP} ج.م | 1 دولار = ${initialFx.rates.CNY} يوان`
              : `Indicative FX: 1 USD = EGP ${initialFx.rates.EGP} | 1 USD = CNY ${initialFx.rates.CNY}`}
          </span>
        </div>
        <Badge variant={initialFx.isLive ? 'success' : 'default'} className="text-[11px]">
          {initialFx.isLive
            ? isAr
              ? 'محدّث تلقائياً'
              : 'Live FX Feed'
            : isAr
            ? 'سعر مرجعي'
            : 'Benchmark Rate'}
        </Badge>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left: Inputs Panel */}
        <Card className="lg:col-span-7 bg-white shadow-sm">
          <CardHeader className="border-b border-[#D2DDDB]">
            <CardTitle className="text-lg text-[#0F4C5C]">
              {isAr ? 'بيانات الشحنة والتعريفة الجمركية (مصر)' : 'Shipment & Egyptian Customs Inputs'}
            </CardTitle>
            <CardDescription>
              {isAr
                ? 'اختر القطاع الصناعي لتحميل البند الجمركي (HS Code) المقترح ويمكنك تعديل أي رقم بدقة.'
                : 'Pick your product category to pre-load indicative Egyptian HS Code duty rates, or override any value.'}
            </CardDescription>
          </CardHeader>
          <CardContent className="pt-5 space-y-5">
            {/* Category & HS Code preset */}
            <div>
              <label className="text-xs font-semibold text-[#0F4C5C] block mb-1.5">
                {isAr ? 'القطاع الصناعي / البند الجمركي (HS Code)' : 'Industry Category / HS Code Preset'}
              </label>
              <select
                value={categoryId}
                onChange={(e) => handleCategoryChange(e.target.value)}
                aria-label={isAr ? 'القطاع الصناعي' : 'Industry category'}
                className="w-full h-10 rounded-lg border border-[#D2DDDB] px-3 text-sm bg-white text-[#0A2F38]"
              >
                {EGYPT_HS_PRESETS.map((p) => (
                  <option key={p.categoryId} value={p.categoryId}>
                    HS {p.hsCode} — {isAr ? p.labelAr : p.labelEn} ({Math.round(p.dutyRate * 100)}%)
                  </option>
                ))}
              </select>
            </div>

            {/* Decree 43 / GOEIC Alert */}
            {preset.decree43Applies && (
              <div className="rounded-lg bg-amber-50 border border-amber-200 p-3 flex items-start gap-2.5 text-xs text-amber-950">
                <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                <div>
                  <p className="font-bold">
                    {isAr
                      ? 'تنبيه قرار 43 لسنة 2016 (تسجيل المصانع بالهيئة العامة للرقابة على الصادرات والواردات GOEIC)'
                      : 'Egypt Ministerial Decree 43/2016 Notice (GOEIC Factory Registration)'}
                  </p>
                  <p className="mt-0.5 text-amber-900/90">
                    {isAr
                      ? 'قد تتطلب منتجات هذا البند تسجيل المصنع الصيني مسبقاً في سجل المصانع المؤهلة للتصدير لمصر. يتحقق فريق مرسى من ذلك قبل دفع أي مقدم.'
                      : 'Finished goods in this HS heading often require the overseas factory to be registered with GOEIC under Decree 43. Marsa verifies compliance before any deposit.'}
                  </p>
                </div>
              </div>
            )}

            {/* FOB Unit Price & Quantity */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Input
                label={isAr ? 'سعر الوحدة FOB الصين (دولار USD)' : 'China FOB Unit Price (USD)'}
                type="number"
                min={0.01}
                step="0.01"
                value={unitPriceUsd}
                onChange={(e) => setUnitPriceUsd(e.target.value)}
              />
              <Input
                label={isAr ? 'الكمية الإجمالية (وحدة / قطعة)' : 'Order Quantity (Units)'}
                type="number"
                min={1}
                step="1"
                value={quantity}
                onChange={(e) => setQuantity(e.target.value)}
              />
            </div>

            {/* Freight Selector */}
            <div className="space-y-2">
              <label className="text-xs font-semibold text-[#0F4C5C] flex items-center gap-1.5">
                <Ship className="w-3.5 h-3.5" />
                {isAr ? 'طريقة الشحن (الصين ← السخنة / الإسكندرية)' : 'Freight Mode (China → Sokhna / Alexandria)'}
              </label>
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                {(
                  [
                    { id: 'sea_lcl', labelEn: 'Sea LCL', labelAr: 'بحري جزئي LCL' },
                    { id: 'sea_20ft', labelEn: '20ft FCL', labelAr: 'حاوية 20 قدم' },
                    { id: 'sea_40ft', labelEn: '40ft FCL', labelAr: 'حاوية 40 قدم' },
                    { id: 'air', labelEn: 'Air Cargo', labelAr: 'شحن جوي' },
                    { id: 'custom', labelEn: 'Custom $', labelAr: 'مبلغ مخصص' },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => handleFreightModeChange(opt.id)}
                    className={`py-2 px-2 rounded-lg text-xs font-semibold border transition-colors ${
                      freightMode === opt.id
                        ? 'bg-[#0F4C5C] text-white border-[#0F4C5C]'
                        : 'bg-white text-[#0F4C5C] border-[#D2DDDB] hover:bg-sea-mist'
                    }`}
                  >
                    {isAr ? opt.labelAr : opt.labelEn}
                  </button>
                ))}
              </div>
              {freightMode === 'custom' && (
                <Input
                  label={isAr ? 'تكلفة الشحن المخصصة (USD)' : 'Custom Freight Cost (USD)'}
                  type="number"
                  min={0}
                  step="10"
                  value={customFreightUsd}
                  onChange={(e) => setCustomFreightUsd(e.target.value)}
                />
              )}
            </div>

            {/* Duty, VAT, Port Fees, FX */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <Input
                label={isAr ? 'الرسوم الجمركية (%)' : 'Customs Duty (%)'}
                type="number"
                min={0}
                max={100}
                step="0.5"
                value={dutyPercent}
                onChange={(e) => setDutyPercent(e.target.value)}
              />
              <Input
                label={isAr ? 'ضريبة القيمة المضافة (%)' : 'Egypt VAT (%)'}
                type="number"
                min={0}
                max={30}
                step="0.5"
                value={vatPercent}
                onChange={(e) => setVatPercent(e.target.value)}
              />
              <Input
                label={isAr ? 'تخليص + ACID (ج.م)' : 'Clearance/ACID (EGP)'}
                type="number"
                min={0}
                step="500"
                value={clearanceEgp}
                onChange={(e) => setClearanceEgp(e.target.value)}
              />
              <Input
                label={isAr ? 'سعر الدولار (ج.م)' : 'USD → EGP Rate'}
                type="number"
                min={1}
                step="0.1"
                value={usdToEgp}
                onChange={(e) => setUsdToEgp(e.target.value)}
              />
            </div>

            {/* Optional Local Egypt Factory Price for Comparison */}
            <div className="pt-3 border-t border-gray-100">
              <Input
                label={
                  isAr
                    ? 'قارن مع عرض مصنع مصري محلي (اختياري — سعر الوحدة الواصل بالجنيه المصري)'
                    : 'Compare vs. Local Egyptian Factory Quote (Optional — Delivered EGP / Unit)'
                }
                type="number"
                min={0}
                step="1"
                value={localEgyptPriceEgp}
                onChange={(e) => setLocalEgyptPriceEgp(e.target.value)}
                placeholder={isAr ? 'مثال: 950 ج.م للقطعة' : 'e.g. 950 EGP per unit'}
              />
            </div>
          </CardContent>
        </Card>

        {/* Right: Results Breakdown Panel */}
        <div className="lg:col-span-5 space-y-4">
          <Card className="bg-white border-[#0F4C5C]/25 shadow-sm overflow-hidden">
            <CardHeader className="bg-[#0F4C5C] text-white">
              <CardDescription className="text-white/75 text-xs">
                {isAr ? 'التكلفة التقديرية الواصلة لمخزنك في مصر' : 'Estimated Landed Cost to Your Warehouse in Egypt'}
              </CardDescription>
              <CardTitle
                data-testid="landed-total-egp"
                className="text-3xl font-bold font-mono text-[#F2B01E]"
                style={{ fontVariantNumeric: 'tabular-nums' }}
              >
                EGP {result.totalLandedEgp.toLocaleString(undefined, { maximumFractionDigits: 0 })}
              </CardTitle>
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-white/90 pt-1">
                <span className="font-mono">
                  ≈ USD {result.totalLandedUsd.toLocaleString(undefined, { maximumFractionDigits: 2 })}
                </span>
                <span
                  data-testid="landed-unit-egp"
                  className="bg-white/15 px-2.5 py-0.5 rounded font-mono font-bold"
                >
                  {isAr ? 'تكلفة الوحدة:' : 'Unit:'} EGP{' '}
                  {result.landedUnitCostEgp.toLocaleString(undefined, { maximumFractionDigits: 2 })}
                </span>
              </div>
            </CardHeader>

            <CardContent className="pt-4 space-y-2.5 text-xs">
              <div className="flex justify-between py-1.5 border-b border-gray-100">
                <span className="text-steel">{isAr ? 'قيمة البضاعة FOB الصين' : 'China FOB Goods Value'}</span>
                <span className="font-mono font-semibold text-[#0A2F38]">
                  ${result.fobUsd.toLocaleString()}
                </span>
              </div>
              <div className="flex justify-between py-1.5 border-b border-gray-100">
                <span className="text-steel">
                  {isAr ? 'الشحن الدولي + التأمين البحري (0.5%)' : 'International Freight + Insurance (0.5%)'}
                </span>
                <span className="font-mono font-semibold text-[#0A2F38]">
                  ${(result.freightUsd + result.insuranceUsd).toLocaleString(undefined, { maximumFractionDigits: 2 })}
                </span>
              </div>
              <div className="flex justify-between py-1.5 border-b border-gray-100 bg-sea-mist/60 px-2 rounded">
                <span className="font-semibold text-[#0F4C5C]">
                  {isAr ? 'الوعاء الجمركي (CIF)' : 'Customs Base (CIF)'}
                </span>
                <span className="font-mono font-bold text-[#0F4C5C]">
                  EGP {result.cifEgp.toLocaleString(undefined, { maximumFractionDigits: 0 })}
                </span>
              </div>
              <div className="flex justify-between py-1.5 border-b border-gray-100">
                <span className="text-steel">
                  {isAr ? `الرسوم الجمركية (${dutyPercent}%)` : `Customs Duty (${dutyPercent}%)`}
                </span>
                <span className="font-mono text-[#0A2F38]">
                  EGP {result.customsDutyEgp.toLocaleString(undefined, { maximumFractionDigits: 0 })}
                </span>
              </div>
              <div className="flex justify-between py-1.5 border-b border-gray-100">
                <span className="text-steel">
                  {isAr ? `ضريبة القيمة المضافة (${vatPercent}%)` : `Egyptian VAT (${vatPercent}%)`}
                </span>
                <span className="font-mono text-[#0A2F38]">
                  EGP {result.vatEgp.toLocaleString(undefined, { maximumFractionDigits: 0 })}
                </span>
              </div>
              <div className="flex justify-between py-1.5 border-b border-gray-100">
                <span className="text-steel">
                  {isAr ? 'أرباح تجارية وصناعية (1%)' : 'Commercial Profits Tax (1%)'}
                </span>
                <span className="font-mono text-[#0A2F38]">
                  EGP {result.commercialTaxEgp.toLocaleString(undefined, { maximumFractionDigits: 0 })}
                </span>
              </div>
              <div className="flex justify-between py-1.5 border-b border-gray-100">
                <span className="text-steel">
                  {isAr ? 'تخليص جمركي + نافذة ACID + مصاريف ميناء' : 'Customs Broker + Nafeza ACID + Port Fees'}
                </span>
                <span className="font-mono text-[#0A2F38]">
                  EGP {result.clearanceAndPortEgp.toLocaleString(undefined, { maximumFractionDigits: 0 })}
                </span>
              </div>

              <div className="flex justify-between items-center pt-2 text-xs">
                <span className="text-steel font-medium">
                  {isAr ? 'معامل التكلفة الواصلة إلى FOB:' : 'Landed / FOB Multiplier:'}
                </span>
                <Badge variant="outline" className="font-mono text-[#0F4C5C]">
                  {result.effectiveMultiplier}x
                </Badge>
              </div>

              <div className="pt-3">
                <Link href={rfqHref} className="block">
                  <Button variant="signal" className="w-full font-bold">
                    {isAr ? 'اطلب عروض أسعار حقيقية بهذه المواصفات' : 'Request Verified Quotes with These Specs'}
                    <ArrowRight className="w-4 h-4 ms-2 rtl:rotate-180" />
                  </Button>
                </Link>
              </div>
            </CardContent>
          </Card>

          {/* Side-by-side Egypt vs China Breakeven Card */}
          {result.comparison && (
            <Card className="bg-white border-[#1B7A50]/30 shadow-sm">
              <CardHeader className="pb-2">
                <CardTitle className="text-sm text-[#0F4C5C] flex items-center gap-2">
                  <Scale className="w-4 h-4" />
                  {isAr ? 'مقارنة المصري المحلي مقابل الاستيراد من الصين' : 'Egypt Local vs. China Import Verdict'}
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-2 text-xs">
                <div className="flex justify-between">
                  <span className="text-steel">🇪🇬 {isAr ? 'إجمالي المصنع المصري:' : 'Egypt Local Total:'}</span>
                  <span className="font-mono font-bold">
                    EGP {result.comparison.localTotalEgp.toLocaleString()}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-steel">🇨🇳 {isAr ? 'إجمالي الاستيراد الواصل:' : 'China Landed Total:'}</span>
                  <span className="font-mono font-bold">
                    EGP {result.totalLandedEgp.toLocaleString()}
                  </span>
                </div>
                <div className="rounded-lg p-2.5 bg-sea-mist flex items-center gap-2 font-semibold text-[#0F4C5C]">
                  <TrendingDown className="w-4 h-4 shrink-0 text-[#1B7A50]" />
                  {result.comparison.recommendedCorridor === 'china' ? (
                    <span>
                      {isAr
                        ? `الاستيراد من الصين يوفر حوالي ${Math.abs(result.comparison.savingsEgp).toLocaleString()} ج.م (${Math.abs(result.comparison.savingsPercent)}%)`
                        : `Importing from China saves ~EGP ${Math.abs(result.comparison.savingsEgp).toLocaleString()} (${Math.abs(result.comparison.savingsPercent)}%)`}
                    </span>
                  ) : result.comparison.recommendedCorridor === 'egypt' ? (
                    <span>
                      {isAr
                        ? `التصنيع المحلي في مصر أوفر بحوالي ${Math.abs(result.comparison.savingsEgp).toLocaleString()} ج.م (${Math.abs(result.comparison.savingsPercent)}%) وأسرع في التسليم!`
                        : `Local Egyptian factory is ~EGP ${Math.abs(result.comparison.savingsEgp).toLocaleString()} (${Math.abs(result.comparison.savingsPercent)}%) cheaper with faster turnaround!`}
                    </span>
                  ) : (
                    <span>
                      {isAr
                        ? 'التكلفة متقاربة (±3%) — التوريد المحلي في مصر يختصر مدة الشحن ومخاطر العملة.'
                        : 'Landed cost is nearly identical (±3%) — Egypt local sourcing avoids shipping lead time & FX risk.'}
                    </span>
                  )}
                </div>
              </CardContent>
            </Card>
          )}

          {/* Indicative Disclaimer */}
          <div className="rounded-lg bg-white border border-[#D2DDDB] p-3 flex items-start gap-2 text-[11px] text-steel">
            <Info className="w-4 h-4 shrink-0 text-[#0F4C5C] mt-0.5" />
            <p>
              {isAr
                ? 'جميع الأرقام استرشادية للتخطيط التجاري وتخضع للتثمين النهائي بمصلحة الجمارك المصرية وأسعار الشحن الفعلية وقت إصدار رقم ACID.'
                : 'All figures are indicative planning estimates subject to final Egyptian Customs HS valuation and live carrier rates at ACID issuance.'}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
