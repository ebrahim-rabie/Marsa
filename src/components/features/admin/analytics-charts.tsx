'use client';

import React from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import type { TradeAnalyticsData } from '@/lib/database';

interface AnalyticsChartsProps {
  data: TradeAnalyticsData;
  locale: string;
}

export function AnalyticsCharts({ data, locale }: AnalyticsChartsProps) {
  const isAr = locale === 'ar';

  const totalCorridorGmv = Math.max(1, data.corridorSplit.eg.gmv + data.corridorSplit.cn.gmv);
  const egShare = Math.round((data.corridorSplit.eg.gmv / totalCorridorGmv) * 100);
  const cnShare = data.corridorSplit.eg.gmv + data.corridorSplit.cn.gmv === 0 ? 0 : 100 - egShare;

  const maxMonthlyGmv = Math.max(1, ...data.monthlyTrend.map((m) => m.gmv));
  const maxFunnel = Math.max(1, data.funnel.rfqs);
  const maxCat = Math.max(1, ...data.categoryBreakdown.map((c) => c.count));

  const funnelSteps = [
    { labelEn: 'RFQs Submitted', labelAr: 'طلبات الشراء', value: data.funnel.rfqs },
    { labelEn: 'RFQs Quoted', labelAr: 'طلبات مسعّرة', value: data.funnel.quotedRfqs },
    { labelEn: 'Orders Created', labelAr: 'صفقات نشطة/منفذة', value: data.funnel.orders },
    { labelEn: 'Completed Deals', labelAr: 'صفقات مكتملة', value: data.funnel.completedOrders },
  ];

  return (
    <div className="space-y-6">
      {/* Row 1: Monthly GMV Trend + Corridor Split */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <Card className="lg:col-span-7 bg-white shadow-sm">
          <CardHeader>
            <CardTitle className="text-base text-[#0F4C5C]">
              {isAr ? 'حجم التداول الشهري (GMV — آخر 6 أشهر)' : 'Monthly GMV Trend (Last 6 Months)'}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-6 gap-3 items-end h-44 pt-4">
              {data.monthlyTrend.map((m) => {
                const heightPct = m.gmv === 0 ? 6 : Math.max(14, Math.round((m.gmv / maxMonthlyGmv) * 100));
                return (
                  <div key={m.month} className="flex flex-col items-center justify-end h-full gap-1.5">
                    <span className="text-[10px] font-mono text-[#0F4C5C] font-bold">
                      ${m.gmv.toLocaleString()}
                    </span>
                    <div className="w-full flex items-end justify-center h-28 bg-sea-mist rounded-md overflow-hidden p-1">
                      <div
                        className="w-full rounded bg-[#0F4C5C] transition-all"
                        style={{ height: `${heightPct}%` }}
                      />
                    </div>
                    <span className="text-[10px] font-mono text-steel">{m.month}</span>
                  </div>
                );
              })}
            </div>
          </CardContent>
        </Card>

        <Card className="lg:col-span-5 bg-white shadow-sm">
          <CardHeader>
            <CardTitle className="text-base text-[#0F4C5C]">
              {isAr ? 'توزيع الممرات التجارية (مصر 🇪🇬 مقابل الصين 🇨🇳)' : 'Trade Corridor Split (Egypt vs. China)'}
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="h-4 w-full rounded-full bg-sea-mist overflow-hidden flex">
              <div
                className="bg-[#1B7A50] h-full transition-all"
                style={{ width: `${egShare}%` }}
              />
              <div
                className="bg-[#F2B01E] h-full transition-all"
                style={{ width: `${cnShare}%` }}
              />
            </div>

            <div className="grid grid-cols-2 gap-3 text-xs">
              <div className="p-3 rounded-lg bg-sea-mist/70 border border-[#D2DDDB] space-y-1">
                <div className="font-bold text-[#0F4C5C] flex items-center justify-between">
                  <span>🇪🇬 {isAr ? 'مصانع مصر' : 'Egypt Local'}</span>
                  <Badge variant="outline" className="font-mono text-[10px]">{egShare}%</Badge>
                </div>
                <p className="font-mono text-sm font-bold text-[#0A2F38]">
                  ${data.corridorSplit.eg.gmv.toLocaleString()}
                </p>
                <p className="text-steel">
                  {data.corridorSplit.eg.deals} {isAr ? 'صفقة' : 'deals'} • {isAr ? 'متوسط' : 'Avg'} $
                  {data.corridorSplit.eg.avgDeal.toLocaleString()}
                </p>
              </div>

              <div className="p-3 rounded-lg bg-sea-mist/70 border border-[#D2DDDB] space-y-1">
                <div className="font-bold text-[#0F4C5C] flex items-center justify-between">
                  <span>🇨🇳 {isAr ? 'استيراد الصين' : 'China Import'}</span>
                  <Badge variant="outline" className="font-mono text-[10px]">{cnShare}%</Badge>
                </div>
                <p className="font-mono text-sm font-bold text-[#0A2F38]">
                  ${data.corridorSplit.cn.gmv.toLocaleString()}
                </p>
                <p className="text-steel">
                  {data.corridorSplit.cn.deals} {isAr ? 'صفقة' : 'deals'} • {isAr ? 'متوسط' : 'Avg'} $
                  {data.corridorSplit.cn.avgDeal.toLocaleString()}
                </p>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Row 2: Conversion Funnel + Category Demand */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card className="bg-white shadow-sm">
          <CardHeader>
            <CardTitle className="text-base text-[#0F4C5C]">
              {isAr ? 'مسار تحويل الصفقات (RFQ ← Completed)' : 'Deal Conversion Funnel'}
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {funnelSteps.map((step) => {
              const pct = Math.round((step.value / maxFunnel) * 100);
              return (
                <div key={step.labelEn} className="space-y-1 text-xs">
                  <div className="flex justify-between font-medium">
                    <span className="text-[#0A2F38]">{isAr ? step.labelAr : step.labelEn}</span>
                    <span className="font-mono font-bold text-[#0F4C5C]">
                      {step.value} ({data.funnel.rfqs > 0 ? `${pct}%` : '0%'})
                    </span>
                  </div>
                  <div className="h-2.5 w-full rounded bg-sea-mist overflow-hidden">
                    <div
                      className="h-full rounded bg-[#F2B01E]"
                      style={{ width: `${step.value === 0 ? 0 : Math.max(4, pct)}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </CardContent>
        </Card>

        <Card className="bg-white shadow-sm">
          <CardHeader>
            <CardTitle className="text-base text-[#0F4C5C]">
              {isAr ? 'الطلب حسب القطاع الصناعي' : 'Demand by Industrial Category'}
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {data.categoryBreakdown.length === 0 ? (
              <p className="text-xs text-steel py-6 text-center">
                {isAr ? 'لا توجد طلبات مسجلة بعد.' : 'No category data recorded yet.'}
              </p>
            ) : (
              data.categoryBreakdown.map((item) => {
                const pct = Math.round((item.count / maxCat) * 100);
                return (
                  <div key={item.category} className="space-y-1 text-xs">
                    <div className="flex justify-between">
                      <span className="font-medium text-[#0A2F38] capitalize">
                        {item.category.replace(/_/g, ' ')}
                      </span>
                      <span className="font-mono font-bold text-[#0F4C5C]">{item.count}</span>
                    </div>
                    <div className="h-2 w-full rounded bg-sea-mist overflow-hidden">
                      <div
                        className="h-full rounded bg-[#0F4C5C]"
                        style={{ width: `${Math.max(6, pct)}%` }}
                      />
                    </div>
                  </div>
                );
              })
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
