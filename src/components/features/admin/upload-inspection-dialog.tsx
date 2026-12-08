'use client';

import React, { useState, useTransition } from 'react';
import { Modal } from '@/components/ui/modal';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { FileUploader, type UploadedFileItem } from '@/components/ui/file-uploader';
import { useToast } from '@/components/ui/toast';
import { uploadInspectionReportAction } from '@/app/[locale]/admin/actions';
import type { InspectionResult } from '@/types/database';

interface UploadInspectionDialogProps {
  orderId: string;
  orderNumber: string;
  locale: string;
}

export function UploadInspectionDialog({
  orderId,
  orderNumber,
  locale,
}: UploadInspectionDialogProps) {
  const isAr = locale === 'ar';
  const { toast } = useToast();
  const [isOpen, setIsOpen] = useState(false);
  const [isPending, startTransition] = useTransition();

  const [inspector, setInspector] = useState('SGS Inspection Services');
  const [inspectionDate, setInspectionDate] = useState(
    new Date().toISOString().split('T')[0]
  );
  const [result, setResult] = useState<InspectionResult>('passed');
  const [totalUnits, setTotalUnits] = useState('1000');
  const [defectiveUnits, setDefectiveUnits] = useState('0');
  const [notes, setNotes] = useState('');
  const [uploadedFiles, setUploadedFiles] = useState<UploadedFileItem[]>([]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    startTransition(async () => {
      const res = await uploadInspectionReportAction({
        orderId,
        orderNumber,
        inspector,
        inspectionDate,
        result,
        totalUnits: Number(totalUnits) || 0,
        defectiveUnits: Number(defectiveUnits) || 0,
        reportUrl: uploadedFiles[0]?.storageRef || uploadedFiles[0]?.url,
        notes,
        locale,
      });

      if (res.success) {
        toast({
          variant: 'success',
          title: isAr ? 'تم رفع تقرير الفحص وإشعار المشتري' : 'QC Report Uploaded & Buyer Notified',
        });
        setIsOpen(false);
        setNotes('');
        setUploadedFiles([]);
      } else {
        toast({
          variant: 'error',
          title: isAr ? 'تعذر حفظ التقرير' : 'Failed to Upload Report',
          description: res.error,
        });
      }
    });
  };

  return (
    <>
      <Button
        size="sm"
        variant="secondary"
        onClick={() => setIsOpen(true)}
        className="text-xs"
      >
        {isAr ? 'رفع فحص QC' : 'Upload QC'}
      </Button>

      <Modal
        isOpen={isOpen}
        onClose={() => setIsOpen(false)}
        title={isAr ? `رفع تقرير الفحص: ${orderNumber}` : `Upload QC Report: ${orderNumber}`}
        description={
          isAr
            ? 'أدخل نتائج فحص الجودة الميداني قبل الشحن لإشعار المشتري ومراجعة الإفراج عن الرصيد.'
            : 'Record pre-shipment inspection findings and notify the buyer for balance release approval.'
        }
      >
        <form onSubmit={handleSubmit} className="space-y-4 pt-2">
          <div className="grid grid-cols-2 gap-3">
            <Input
              label={isAr ? 'جهة الفحص *' : 'Inspection Agency *'}
              required
              value={inspector}
              onChange={(e) => setInspector(e.target.value)}
            />
            <Input
              label={isAr ? 'تاريخ الفحص *' : 'Inspection Date *'}
              type="date"
              required
              value={inspectionDate}
              onChange={(e) => setInspectionDate(e.target.value)}
            />
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="text-xs font-semibold text-[#0F4C5C] block mb-1">
                {isAr ? 'النتيجة' : 'Result'}
              </label>
              <select
                value={result}
                onChange={(e) => setResult(e.target.value as InspectionResult)}
                className="w-full h-10 rounded-md border border-[#D2DDDB] px-2 text-xs bg-white text-[#0F4C5C]"
              >
                <option value="passed">{isAr ? 'ناجح (Passed)' : 'Passed'}</option>
                <option value="conditional">{isAr ? 'مشروط (Conditional)' : 'Conditional'}</option>
                <option value="failed">{isAr ? 'مرفوض (Failed)' : 'Failed'}</option>
              </select>
            </div>
            <Input
              label={isAr ? 'إجمالي الوحدات' : 'Total Units'}
              type="number"
              min={0}
              value={totalUnits}
              onChange={(e) => setTotalUnits(e.target.value)}
            />
            <Input
              label={isAr ? 'الوحدات المعيبة' : 'Defective'}
              type="number"
              min={0}
              value={defectiveUnits}
              onChange={(e) => setDefectiveUnits(e.target.value)}
            />
          </div>

          <div>
            <label className="text-xs font-semibold text-[#0F4C5C] block mb-1">
              {isAr ? 'ملاحظات التقرير' : 'Inspection Notes'}
            </label>
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="w-full rounded-md border border-[#D2DDDB] p-2 text-xs resize-none"
            />
          </div>

          <FileUploader
            label={isAr ? 'ملف التقرير أو الصور (اختياري)' : 'Report PDF / Photos (Optional)'}
            bucket="inspection-media"
            documentType="inspection_report"
            orderId={orderId}
            maxFiles={3}
            onFilesChange={setUploadedFiles}
            locale={locale}
          />

          <div className="flex justify-end gap-2 pt-3 border-t border-[#D2DDDB]">
            <Button type="button" variant="secondary" size="sm" onClick={() => setIsOpen(false)}>
              {isAr ? 'إلغاء' : 'Cancel'}
            </Button>
            <Button type="submit" variant="signal" size="sm" loading={isPending}>
              {isAr ? 'حفظ وإشعار المشتري' : 'Save & Notify Buyer'}
            </Button>
          </div>
        </form>
      </Modal>
    </>
  );
}
