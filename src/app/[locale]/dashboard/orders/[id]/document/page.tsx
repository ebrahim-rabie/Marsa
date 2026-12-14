import { notFound } from 'next/navigation';
import {
  PrintableDocument,
  type DocumentType,
} from '@/components/features/documents/printable-document';
import { getOrderDetailByNumber } from '@/lib/database';
import { isDemoModeEnabledServer } from '@/lib/config';

interface DocumentPageProps {
  params: Promise<{ locale: string; id: string }>;
  searchParams: Promise<{ type?: string }>;
}

export default async function DocumentViewerPage({
  params,
  searchParams,
}: DocumentPageProps) {
  const { locale, id } = await params;
  const { type } = await searchParams;

  const validTypes: DocumentType[] = ['po', 'proforma', 'escrow'];
  const docType =
    type && validTypes.includes(type as DocumentType) ? (type as DocumentType) : 'po';

  const detail = await getOrderDetailByNumber(id);
  if (!detail && !isDemoModeEnabledServer()) {
    notFound();
  }

  const order = detail?.order;
  const rfq = detail?.buyRequest;
  const quote = detail?.quote;
  const buyerCompany = detail?.buyerCompany;
  const supplier = detail?.supplier;
  const supplierCompany = detail?.supplierCompany;

  const specsObj =
    rfq?.specifications &&
    typeof rfq.specifications === 'object' &&
    !Array.isArray(rfq.specifications)
      ? (rfq.specifications as Record<string, unknown>)
      : null;

  return (
    <PrintableDocument
      documentType={docType}
      orderNumber={order?.order_number || id}
      orderDate={order?.created_at ? order.created_at.split('T')[0] : undefined}
      buyerName={rfq?.contact_name || undefined}
      buyerCompany={buyerCompany?.name || rfq?.contact_company || undefined}
      buyerTaxId={buyerCompany?.tax_card || undefined}
      supplierCompany={supplierCompany?.name || undefined}
      supplierCountry={supplierCompany?.country || undefined}
      supplierVerificationLevel={supplier?.verification_level ?? 0}
      productName={rfq?.product_name || undefined}
      specifications={
        typeof specsObj?.description === 'string' ? specsObj.description : undefined
      }
      quantity={rfq?.quantity || undefined}
      unitPrice={quote?.unit_price ? Number(quote.unit_price) : undefined}
      totalAmount={order?.total_value ? Number(order.total_value) : undefined}
      currency={order?.currency || undefined}
      incoterm={quote?.incoterm || undefined}
      acidNumber={order?.acid_number || undefined}
      escrowDepositPaid={order?.deposit_paid ?? false}
      locale={locale}
    />
  );
}
