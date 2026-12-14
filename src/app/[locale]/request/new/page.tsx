'use client';

import { useEffect, useRef, useState } from 'react';
import { useParams } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { insertBuyRequest, type BuyRequestFormData } from './actions';
import { AlertCircle, CheckCircle2, Upload, X } from 'lucide-react';
import { cn } from '@/lib/utils';
import { getWhatsAppUrl } from '@/lib/config';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Select } from '@/components/ui/select';

const STEPS = 4;

interface PreviewImage {
  file: File;
  url: string;
}

export default function BuyRequestForm() {
  const params = useParams();
  const locale = (params?.locale as string) === 'en' ? 'en' : 'ar';
  const t = useTranslations('BuyRequestForm');
  const tCat = useTranslations('Categories');

  const [step, setStep] = useState(1);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isSuccess, setIsSuccess] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [requestNumber, setRequestNumber] = useState('');
  const [images, setImages] = useState<PreviewImage[]>([]);
  const previewUrlsRef = useRef<string[]>([]);

  const [formData, setFormData] = useState<BuyRequestFormData>({
    productName: '',
    category: 'packaging',
    specifications: '',
    quantity: '',
    unit: 'units',
    budgetMin: '',
    budgetMax: '',
    currency: 'USD',
    supplierPreference: 'both',
    importCardStatus: 'unsure',
    deliveryDate: '',
    notes: '',
    fullName: '',
    companyName: '',
    phone: '',
    email: '',
    source: '',
    locale,
  });

  useEffect(() => {
    return () => {
      previewUrlsRef.current.forEach((url) => URL.revokeObjectURL(url));
    };
  }, []);

  const categoryOptions = [
    { value: 'packaging', label: tCat('packaging') },
    { value: 'lighting', label: tCat('lighting') },
    { value: 'spare_parts', label: tCat('spareParts') },
    { value: 'electrical', label: tCat('electrical') },
    { value: 'textiles', label: tCat('textiles') },
    { value: 'raw_materials', label: tCat('rawMaterials') },
    { value: 'other', label: tCat('other') },
  ];

  const unitOptions = [
    { value: 'units', label: t('unitUnits') },
    { value: 'kg', label: t('unitKg') },
    { value: 'meters', label: t('unitMeters') },
    { value: 'rolls', label: t('unitRolls') },
    { value: 'boxes', label: t('unitBoxes') },
    { value: 'pallets', label: t('unitPallets') },
    { value: 'other', label: t('unitOther') },
  ];

  const currencyOptions = [
    { value: 'USD', label: t('currencyUsd') },
    { value: 'EGP', label: t('currencyEgp') },
    { value: 'CNY', label: t('currencyCny') },
  ];

  const sourceOptions = [
    { value: '', label: t('sourcePlaceholder') },
    { value: 'facebook', label: t('sourceFacebook') },
    { value: 'whatsapp', label: t('sourceWhatsapp') },
    { value: 'telegram', label: t('sourceTelegram') },
    { value: 'friend', label: t('sourceFriend') },
    { value: 'search', label: t('sourceSearch') },
    { value: 'other', label: t('sourceOther') },
  ];

  const handleInputChange = (
    e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>
  ) => {
    const { name, value } = e.target;
    setSubmitError(null);
    setFormData((prev) => ({ ...prev, [name]: value }));
  };

  const handleSelectChange = (name: keyof BuyRequestFormData, value: string) => {
    setSubmitError(null);
    setFormData((prev) => ({ ...prev, [name]: value }));
  };

  const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files) {
      const remaining = Math.max(0, 5 - images.length);
      const selected = Array.from(e.target.files).slice(0, remaining);
      const nextItems = selected.map((file) => {
        const url = URL.createObjectURL(file);
        previewUrlsRef.current.push(url);
        return { file, url };
      });
      setImages((prev) => [...prev, ...nextItems]);
    }
  };

  const removeImage = (index: number) => {
    setImages((prev) => {
      const target = prev[index];
      if (target) {
        URL.revokeObjectURL(target.url);
        previewUrlsRef.current = previewUrlsRef.current.filter((u) => u !== target.url);
      }
      return prev.filter((_, i) => i !== index);
    });
  };

  const validateStep = () => {
    switch (step) {
      case 1:
        return Boolean(
          formData.productName.trim() &&
            formData.category &&
            formData.specifications.trim()
        );
      case 2:
        return Boolean(
          formData.quantity.trim() &&
            Number(formData.quantity) > 0 &&
            formData.unit
        );
      case 3:
        return true;
      case 4:
        return Boolean(
          formData.fullName.trim() &&
            formData.companyName.trim() &&
            formData.phone.trim()
        );
      default:
        return false;
    }
  };

  const handleNext = () => {
    if (validateStep() && step < STEPS) {
      setSubmitError(null);
      setStep((prev) => prev + 1);
    }
  };

  const handlePrev = () => {
    if (step > 1) {
      setSubmitError(null);
      setStep((prev) => prev - 1);
    }
  };

  const handleSubmit = async () => {
    if (!validateStep()) return;

    setIsSubmitting(true);
    setSubmitError(null);
    try {
      const uploadedAttachments: string[] = [];
      for (const item of images) {
        try {
          const uploadBody = new FormData();
          uploadBody.append('file', item.file);
          uploadBody.append('bucket', 'rfq-attachments');
          const res = await fetch('/api/storage/upload', {
            method: 'POST',
            body: uploadBody,
          });
          if (res.ok) {
            const payload = (await res.json()) as { storageRef?: string };
            if (payload.storageRef) uploadedAttachments.push(payload.storageRef);
          }
        } catch {
          // Non-blocking: still submit the RFQ if storage bucket is not provisioned yet
        }
      }

      const result = await insertBuyRequest({
        ...formData,
        attachments: uploadedAttachments,
        locale,
      });
      if (result.success && result.requestNumber) {
        setRequestNumber(result.requestNumber);
        setIsSuccess(true);
      } else {
        setSubmitError(
          result.error ||
            (locale === 'ar'
              ? 'تعذر إرسال طلب الشراء. يرجى المحاولة مرة أخرى.'
              : 'Could not submit your buy request. Please try again.')
        );
      }
    } catch {
      setSubmitError(
        locale === 'ar'
          ? 'حدث خطأ في الاتصال. يرجى التحقق من الإنترنت والمحاولة مجدداً.'
          : 'Network error. Please check your connection and try again.'
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  if (isSuccess) {
    const whatsappHref = getWhatsAppUrl(
      `${t('whatsappMessagePrefix')} ${requestNumber}`
    );

    return (
      <div className="max-w-md mx-auto my-16 p-8 bg-[#F3F7F6] rounded-2xl shadow-sm text-center border border-[#D2DDDB]">
        <CheckCircle2 className="w-16 h-16 text-[#1B7A50] mx-auto mb-4" />
        <h2 className="text-2xl font-bold text-[#0F4C5C] mb-2 font-display">
          {t('successTitle')}
        </h2>
        <p className="text-[#465A60] mb-6">{t('successDesc')}</p>
        <div className="bg-white p-4 rounded-xl mb-6 border border-[#D2DDDB]">
          <p className="text-xs text-[#465A60] mb-1">{t('requestNumberLabel')}</p>
          <p className="font-bold text-2xl text-[#0F4C5C] font-mono" dir="ltr">
            {requestNumber}
          </p>
        </div>
        <a
          href={whatsappHref}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center justify-center w-full bg-[#1B7A50] hover:bg-[#15606F] text-white py-3 px-4 rounded-lg font-bold transition-colors"
        >
          {t('whatsappFollowUp')}
        </a>
      </div>
    );
  }

  return (
    <div className="max-w-2xl mx-auto py-12 px-4 sm:px-6">
      <div className="text-center mb-8">
        <h1 className="text-3xl font-bold font-display text-[#0F4C5C] mb-2">
          {t('pageTitle')}
        </h1>
        <p className="text-[#465A60] text-sm">{t('pageSubtitle')}</p>
      </div>

      {/* Progress Indicator */}
      <div className="mb-8">
        <div className="flex justify-between items-center relative">
          <div className="absolute top-1/2 start-0 end-0 h-1 bg-[#D2DDDB] -z-10 -translate-y-1/2" />
          <div
            className="absolute top-1/2 start-0 h-1 bg-[#0F4C5C] -z-10 -translate-y-1/2 transition-all duration-300"
            style={{ width: `${((step - 1) / (STEPS - 1)) * 100}%` }}
          />

          {[
            { num: 1, label: t('step1Label') },
            { num: 2, label: t('step2Label') },
            { num: 3, label: t('step3Label') },
            { num: 4, label: t('step4Label') },
          ].map((s) => (
            <div key={s.num} className="flex flex-col items-center">
              <div
                className={cn(
                  'w-9 h-9 rounded-full flex items-center justify-center text-sm font-bold transition-all shadow-sm',
                  step === s.num
                    ? 'bg-[#F2B01E] text-[#2E2200] ring-4 ring-[#E3EEED]'
                    : step > s.num
                    ? 'bg-[#0F4C5C] text-white'
                    : 'bg-white text-[#465A60] border border-[#D2DDDB]'
                )}
              >
                {s.num}
              </div>
              <span className="text-xs mt-1 font-medium text-[#465A60] hidden sm:block">
                {s.label}
              </span>
            </div>
          ))}
        </div>
      </div>

      <div className="bg-white rounded-2xl shadow-sm border border-[#D2DDDB] p-6 md:p-8">
        {submitError && (
          <div
            role="alert"
            className="mb-5 flex items-start gap-2.5 p-3.5 rounded-xl bg-red-50 border border-red-200 text-[#B42318] text-xs font-medium"
          >
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{submitError}</span>
          </div>
        )}

        {/* Step 1: Product Details */}
        {step === 1 && (
          <div className="space-y-5">
            <div>
              <h2 className="text-xl font-bold font-display text-[#0F4C5C] mb-1">
                {t('step1Title')}
              </h2>
              <p className="text-xs text-[#465A60]">{t('step1Desc')}</p>
            </div>

            <Input
              id="productName"
              name="productName"
              label={`${t('productName')} *`}
              placeholder={t('productNamePlaceholder')}
              value={formData.productName}
              onChange={handleInputChange}
              required
            />

            <Select
              id="category"
              label={`${t('category')} *`}
              value={formData.category}
              onChange={(e) => handleSelectChange('category', e.target.value)}
              options={categoryOptions}
            />

            <Textarea
              id="specifications"
              name="specifications"
              label={`${t('specifications')} *`}
              placeholder={t('specificationsPlaceholder')}
              value={formData.specifications}
              onChange={handleInputChange}
              rows={4}
              required
            />

            <div>
              <label className="text-sm font-medium text-[#465A60] block mb-2">
                {t('attachments')}
              </label>
              <div className="flex items-center justify-center w-full">
                <label className="flex flex-col items-center justify-center w-full h-28 border-2 border-dashed border-[#D2DDDB] rounded-xl cursor-pointer hover:bg-[#F3F7F6] transition-colors px-4 text-center">
                  <div className="flex flex-col items-center justify-center pt-4 pb-4">
                    <Upload className="w-6 h-6 text-[#465A60] mb-1" />
                    <p className="text-xs text-[#465A60]">{t('attachmentsHint')}</p>
                  </div>
                  <input
                    type="file"
                    className="hidden"
                    accept="image/*"
                    multiple
                    onChange={handleImageUpload}
                    disabled={images.length >= 5}
                  />
                </label>
              </div>
              {images.length > 0 && (
                <div className="flex flex-wrap gap-2 mt-3">
                  {images.map((item, idx) => (
                    <div
                      key={item.url}
                      className="relative w-14 h-14 rounded-lg overflow-hidden bg-gray-100 border border-[#D2DDDB]"
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={item.url}
                        alt={item.file.name}
                        className="object-cover w-full h-full"
                      />
                      <button
                        type="button"
                        onClick={() => removeImage(idx)}
                        className="absolute top-1 end-1 bg-white/90 rounded-full p-0.5 shadow-sm hover:bg-red-50"
                        aria-label="Remove image"
                      >
                        <X className="w-3 h-3 text-[#B42318]" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* Step 2: Quantity & Budget */}
        {step === 2 && (
          <div className="space-y-5">
            <div>
              <h2 className="text-xl font-bold font-display text-[#0F4C5C] mb-1">
                {t('step2Title')}
              </h2>
              <p className="text-xs text-[#465A60]">{t('step2Desc')}</p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Input
                id="quantity"
                name="quantity"
                label={`${t('quantity')} *`}
                placeholder={t('quantityPlaceholder')}
                type="number"
                min={1}
                value={formData.quantity}
                onChange={handleInputChange}
                required
              />
              <Select
                id="unit"
                label={`${t('unit')} *`}
                value={formData.unit}
                onChange={(e) => handleSelectChange('unit', e.target.value)}
                options={unitOptions}
              />
            </div>

            <div className="pt-2">
              <label className="text-sm font-medium text-[#465A60] block mb-2">
                {t('budget')}
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <Input
                  placeholder={t('budgetMinPlaceholder')}
                  name="budgetMin"
                  type="number"
                  min={0}
                  value={formData.budgetMin}
                  onChange={handleInputChange}
                />
                <Input
                  placeholder={t('budgetMaxPlaceholder')}
                  name="budgetMax"
                  type="number"
                  min={0}
                  value={formData.budgetMax}
                  onChange={handleInputChange}
                />
                <Select
                  value={formData.currency}
                  onChange={(e) => handleSelectChange('currency', e.target.value)}
                  options={currencyOptions}
                />
              </div>
            </div>
          </div>
        )}

        {/* Step 3: Preferences */}
        {step === 3 && (
          <div className="space-y-5">
            <div>
              <h2 className="text-xl font-bold font-display text-[#0F4C5C] mb-1">
                {t('step3Title')}
              </h2>
              <p className="text-xs text-[#465A60]">{t('step3Desc')}</p>
            </div>

            <div>
              <label className="text-sm font-medium text-[#465A60] block mb-2.5">
                {t('supplierPreference')}
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                {(
                  [
                    { value: 'both', title: t('both'), desc: t('bothDesc') },
                    { value: 'egyptian', title: t('egyptian'), desc: t('egyptianDesc') },
                    { value: 'chinese', title: t('chinese'), desc: t('chineseDesc') },
                  ] as const
                ).map((pref) => (
                  <button
                    key={pref.value}
                    type="button"
                    onClick={() => handleSelectChange('supplierPreference', pref.value)}
                    className={cn(
                      'p-3.5 rounded-xl border text-start transition-all',
                      formData.supplierPreference === pref.value
                        ? 'border-[#0F4C5C] bg-[#E3EEED] ring-2 ring-[#0F4C5C]/20'
                        : 'border-[#D2DDDB] bg-white hover:bg-gray-50'
                    )}
                  >
                    <div className="font-semibold text-sm text-[#0F4C5C] mb-1">
                      {pref.title}
                    </div>
                    <div className="text-xs text-[#465A60]">{pref.desc}</div>
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="text-sm font-medium text-[#465A60] block mb-2.5">
                {locale === 'ar'
                  ? 'هل تمتلك بطاقة استيرادية مصرية (IOR)؟'
                  : 'Do you hold an Egyptian Import Card (IOR)?'}
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                {(
                  [
                    {
                      value: 'has_card',
                      title: locale === 'ar' ? 'نعم، لدي بطاقة استيرادية' : 'Yes, I have an Import Card',
                      desc: locale === 'ar' ? 'تخليص مباشر باسم شركتي على نافذة' : 'Direct Nafeza clearance under my company',
                    },
                    {
                      value: 'needs_ior',
                      title: locale === 'ar' ? 'أحتاج شريك استيراد (IOR)' : 'Need an IOR Partner',
                      desc: locale === 'ar' ? 'استيراد لحساب الغير عبر شريك مرسى المعتمد' : 'Import via vetted Marsa IOR partner',
                    },
                    {
                      value: 'unsure',
                      title: locale === 'ar' ? 'غير متأكد / محلي فقط' : 'Unsure / Local Only',
                      desc: locale === 'ar' ? 'أحتاج استشارة فريق مرسى' : 'Advise me during quote comparison',
                    },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => handleSelectChange('importCardStatus', opt.value)}
                    className={cn(
                      'p-3 rounded-xl border text-start transition-all',
                      formData.importCardStatus === opt.value
                        ? 'border-[#0F4C5C] bg-[#E3EEED] ring-2 ring-[#0F4C5C]/20'
                        : 'border-[#D2DDDB] bg-white hover:bg-gray-50'
                    )}
                  >
                    <div className="font-semibold text-xs text-[#0F4C5C] mb-1">
                      {opt.title}
                    </div>
                    <div className="text-[11px] text-[#465A60]">{opt.desc}</div>
                  </button>
                ))}
              </div>
            </div>

            <Input
              id="deliveryDate"
              name="deliveryDate"
              label={t('deliveryDate')}
              type="date"
              value={formData.deliveryDate}
              onChange={handleInputChange}
            />

            <Textarea
              id="notes"
              name="notes"
              label={t('notes')}
              placeholder={t('notesPlaceholder')}
              value={formData.notes}
              onChange={handleInputChange}
              rows={3}
            />
          </div>
        )}

        {/* Step 4: Contact Info */}
        {step === 4 && (
          <div className="space-y-5">
            <div>
              <h2 className="text-xl font-bold font-display text-[#0F4C5C] mb-1">
                {t('step4Title')}
              </h2>
              <p className="text-xs text-[#465A60]">{t('step4Desc')}</p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Input
                id="fullName"
                name="fullName"
                label={`${t('fullName')} *`}
                placeholder={t('fullNamePlaceholder')}
                value={formData.fullName}
                onChange={handleInputChange}
                required
              />
              <Input
                id="companyName"
                name="companyName"
                label={`${t('companyName')} *`}
                placeholder={t('companyNamePlaceholder')}
                value={formData.companyName}
                onChange={handleInputChange}
                required
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Input
                id="phone"
                name="phone"
                label={`${t('phone')} *`}
                placeholder={t('phonePlaceholder')}
                type="tel"
                dir="ltr"
                className="text-start"
                value={formData.phone}
                onChange={handleInputChange}
                required
              />
              <Input
                id="email"
                name="email"
                label={t('email')}
                placeholder={t('emailPlaceholder')}
                type="email"
                dir="ltr"
                className="text-start"
                value={formData.email}
                onChange={handleInputChange}
              />
            </div>

            <Select
              id="source"
              label={t('source')}
              value={formData.source}
              onChange={(e) => handleSelectChange('source', e.target.value)}
              options={sourceOptions}
            />
          </div>
        )}

        {/* Navigation Buttons */}
        <div className="mt-8 flex items-center justify-between pt-5 border-t border-[#D2DDDB]">
          <Button
            variant="ghost"
            onClick={handlePrev}
            disabled={step === 1 || isSubmitting}
          >
            {t('previous')}
          </Button>

          {step < STEPS ? (
            <Button variant="primary" onClick={handleNext} disabled={!validateStep()}>
              {t('continue')}
            </Button>
          ) : (
            <Button
              variant="signal"
              onClick={handleSubmit}
              disabled={!validateStep() || isSubmitting}
              loading={isSubmitting}
            >
              {isSubmitting ? t('submitting') : t('submitRequest')}
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}
