'use client';

import { useState } from 'react';
import { FileUploader, type UploadedFileItem } from '@/components/ui/file-uploader';
import type { DocumentType } from '@/types/database';

interface VerificationUploaderSectionProps {
  label: string;
  description?: string;
  documentType?: DocumentType;
  locale: string;
}

export function VerificationUploaderSection({
  label,
  description,
  documentType = 'commercial_reg',
  locale,
}: VerificationUploaderSectionProps) {
  const [files, setFiles] = useState<UploadedFileItem[]>([]);

  return (
    <div className="mt-3">
      <FileUploader
        label={label}
        description={description}
        bucket="verification-docs"
        documentType={documentType}
        maxSizeMb={15}
        initialFiles={files}
        onFilesChange={setFiles}
        locale={locale}
      />
    </div>
  );
}
