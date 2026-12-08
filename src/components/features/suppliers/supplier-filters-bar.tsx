'use client';

import React, { useState } from 'react';
import { useRouter, usePathname } from 'next/navigation';
import { Search, RotateCcw, Factory } from 'lucide-react';
import { CATEGORIES, VERIFICATION_LEVELS } from '@/lib/constants';
import { Button } from '@/components/ui/button';

interface SupplierFiltersBarProps {
  initialQ: string;
  initialCountry: string;
  initialCategory: string;
  initialMinLevel: number;
  initialFactoriesOnly: boolean;
  resultCount: number;
  locale: string;
}

export function SupplierFiltersBar({
  initialQ,
  initialCountry,
  initialCategory,
  initialMinLevel,
  initialFactoriesOnly,
  resultCount,
  locale,
}: SupplierFiltersBarProps) {
  const isAr = locale === 'ar';
  const router = useRouter();
  const pathname = usePathname();

  const [q, setQ] = useState(initialQ);
  const [country, setCountry] = useState(initialCountry);
  const [category, setCategory] = useState(initialCategory);
  const [minLevel, setMinLevel] = useState(initialMinLevel);
  const [factoriesOnly, setFactoriesOnly] = useState(initialFactoriesOnly);

  const hasActiveFilters = Boolean(
    initialQ || initialCountry || initialCategory || initialMinLevel > 0 || initialFactoriesOnly
  );

  const pushFilters = (next: {
    q: string;
    country: string;
    category: string;
    minLevel: number;
    factoriesOnly: boolean;
  }) => {
    const params = new URLSearchParams();
    if (next.q.trim()) params.set('q', next.q.trim());
    if (next.country === 'EG' || next.country === 'CN') params.set('country', next.country);
    if (next.category) params.set('category', next.category);
    if (next.minLevel > 0) params.set('minLevel', String(next.minLevel));
    if (next.factoriesOnly) params.set('factoriesOnly', '1');

    const qs = params.toString();
    router.push(qs ? `${pathname}?${qs}` : pathname);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    pushFilters({ q, country, category, minLevel, factoriesOnly });
  };

  const handleReset = () => {
    setQ('');
    setCountry('');
    setCategory('');
    setMinLevel(0);
    setFactoriesOnly(false);
    router.push(pathname);
  };

  return (
    <form
      onSubmit={handleSubmit}
      className="bg-white border border-[#D2DDDB] rounded-xl p-4 mb-8 shadow-sm space-y-3"
    >
      <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
        {/* Search box */}
        <div className="md:col-span-4 relative">
          <Search className="w-4 h-4 text-steel absolute top-1/2 -translate-y-1/2 start-3 pointer-events-none" />
          <input
            type="search"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder={
              isAr
                ? 'ابحث باسم المصنع أو المدينة (مثل: قوانغتشو، العاشر)...'
                : 'Search factory name or city (e.g. Guangzhou, Cairo)...'
            }
            aria-label={isAr ? 'البحث في المصانع' : 'Search suppliers'}
            className="w-full h-10 ps-9 pe-3 rounded-lg border border-[#D2DDDB] text-xs text-[#0A2F38] bg-white focus:outline-none focus:border-[#0F4C5C]"
          />
        </div>

        {/* Country filter */}
        <div className="md:col-span-2">
          <select
            value={country}
            aria-label={isAr ? 'الدولة' : 'Country'}
            onChange={(e) => {
              const val = e.target.value;
              setCountry(val);
              pushFilters({ q, country: val, category, minLevel, factoriesOnly });
            }}
            className="w-full h-10 rounded-lg border border-[#D2DDDB] px-2.5 text-xs bg-white text-[#0F4C5C]"
          >
            <option value="">{isAr ? 'كل الدول (مصر + الصين)' : 'All Countries (EG + CN)'}</option>
            <option value="EG">🇪🇬 {isAr ? 'مصانع مصرية' : 'Egypt Factories'}</option>
            <option value="CN">🇨🇳 {isAr ? 'مصانع صينية' : 'China Factories'}</option>
          </select>
        </div>

        {/* Category filter */}
        <div className="md:col-span-3">
          <select
            value={category}
            aria-label={isAr ? 'القطاع' : 'Category'}
            onChange={(e) => {
              const val = e.target.value;
              setCategory(val);
              pushFilters({ q, country, category: val, minLevel, factoriesOnly });
            }}
            className="w-full h-10 rounded-lg border border-[#D2DDDB] px-2.5 text-xs bg-white text-[#0F4C5C]"
          >
            <option value="">{isAr ? 'كل القطاعات الصناعية' : 'All Categories'}</option>
            {CATEGORIES.map((c) => (
              <option key={c.id} value={c.id}>
                {isAr ? c.labelAr : c.labelEn}
              </option>
            ))}
          </select>
        </div>

        {/* Min verification level */}
        <div className="md:col-span-2">
          <select
            value={minLevel}
            aria-label={isAr ? 'مستوى التوثيق' : 'Verification level'}
            onChange={(e) => {
              const val = Number(e.target.value);
              setMinLevel(val);
              pushFilters({ q, country, category, minLevel: val, factoriesOnly });
            }}
            className="w-full h-10 rounded-lg border border-[#D2DDDB] px-2.5 text-xs bg-white text-[#0F4C5C]"
          >
            <option value={0}>{isAr ? 'أي مستوى توثيق' : 'Any Verification'}</option>
            {VERIFICATION_LEVELS.filter((v) => v.level > 0).map((v) => (
              <option key={v.level} value={v.level}>
                {isAr ? `مستوى ${v.level}+ (${v.labelAr})` : `Level ${v.level}+ (${v.labelEn})`}
              </option>
            ))}
          </select>
        </div>

        {/* Search submit */}
        <div className="md:col-span-1">
          <Button type="submit" variant="primary" size="sm" className="w-full h-10 text-xs">
            {isAr ? 'بحث' : 'Go'}
          </Button>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-gray-100 text-xs">
        <label className="inline-flex items-center gap-2 cursor-pointer text-[#0F4C5C] font-medium select-none">
          <input
            type="checkbox"
            checked={factoriesOnly}
            onChange={(e) => {
              const checked = e.target.checked;
              setFactoriesOnly(checked);
              pushFilters({ q, country, category, minLevel, factoriesOnly: checked });
            }}
            className="rounded border-[#D2DDDB] text-[#0F4C5C] focus:ring-[#0F4C5C]"
          />
          <Factory className="w-3.5 h-3.5 text-[#0F4C5C]" />
          <span>
            {isAr
              ? 'مصانع مباشرة فقط (استبعاد الوسطاء المعلنين)'
              : 'Direct Factories Only (exclude declared brokers)'}
          </span>
        </label>

        <div className="flex items-center gap-3">
          <span className="text-steel font-mono">
            {isAr ? `النتائج: ${resultCount} مصنع` : `${resultCount} supplier${resultCount === 1 ? '' : 's'} found`}
          </span>
          {hasActiveFilters && (
            <button
              type="button"
              onClick={handleReset}
              className="inline-flex items-center gap-1 text-[#0F4C5C] hover:underline font-semibold"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              {isAr ? 'إعادة تعيين' : 'Reset'}
            </button>
          )}
        </div>
      </div>
    </form>
  );
}
