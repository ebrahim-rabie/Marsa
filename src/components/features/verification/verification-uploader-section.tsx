'use client';

import { useState } from 'react';
import { FileUploader, type UploadedFileItem } from '@/components/ui/file-uploader';

interface VerificationUploaderSectionProps {
  label: string;
  description?: string;
  locale: string;
}

export function VerificationUploaderSection({
  label,
  description,
  locale,
}: VerificationUploaderSectionProps) {
  const [files, setFiles] = useState<UploadedFileItem[]>([]);

  return (
    <div className="mt-3">
      <FileUploader
        label={label}
        description={description}
        initialFiles={files}
        onFilesChange={setFiles}
        locale={locale}
      />
    </div>
  );
}
