import { createClient as createBrowserClient } from '@/lib/supabase/client';
import { createClient as createServerSupabaseClient } from '@/lib/supabase/server';
import { createAdminClient as createSupabaseAdminClient } from '@/lib/supabase/admin';
import { logError } from '@/lib/logger';
import type {
  Database,
  User,
  Company,
  Supplier,
  SupplierVerification,
  BuyRequest,
  BuyRequestStatus,
  Quote,
  Order,
  OrderStage,
  InspectionReport,
  OrderMessage,
  Review,
  Dispute,
  Document,
  Payment,
  CustomsStatus,
  TradeCreditApplication,
  Json,
} from '@/types/database';

export * from '@/types/database';
export { createBrowserClient, createServerSupabaseClient, createSupabaseAdminClient };

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isValidUuid(value: string): boolean {
  return UUID_REGEX.test(value);
}

function hasPublicSupabaseEnv(): boolean {
  return Boolean(
    process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  );
}

// ==========================================
// 1. User & Company Repository
// ==========================================

export async function getCurrentAuthContext(): Promise<{
  userId: string;
  email: string | null;
  profile: User | null;
} | null> {
  if (!hasPublicSupabaseEnv()) return null;
  try {
    const supabase = await createServerSupabaseClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return null;
    const profile = await getUserProfile(user.id);
    return {
      userId: user.id,
      email: user.email ?? null,
      profile,
    };
  } catch {
    return null;
  }
}

export async function getUserProfile(userId: string): Promise<User | null> {
  if (!hasPublicSupabaseEnv() || !isValidUuid(userId)) return null;
  const supabase = await createServerSupabaseClient();
  const { data, error } = await supabase
    .from('users')
    .select('*')
    .eq('id', userId)
    .single();

  if (error || !data) return null;
  return data;
}

export async function createCompanyRecord(
  company: Database['public']['Tables']['companies']['Insert']
): Promise<Company | null> {
  const adminClient = createSupabaseAdminClient();
  const { data, error } = await adminClient
    .from('companies')
    .insert(company)
    .select('*')
    .single();

  if (error || !data) {
    logError('db_create_company_failed', { error: error?.message });
    return null;
  }
  return data;
}

export async function createUserRecord(
  user: Database['public']['Tables']['users']['Insert']
): Promise<User | null> {
  const adminClient = createSupabaseAdminClient();
  const { data, error } = await adminClient
    .from('users')
    .insert(user)
    .select('*')
    .single();

  if (error || !data) {
    logError('db_create_user_failed', { error: error?.message });
    return null;
  }
  return data;
}

// ==========================================
// 2. Buy Requests / RFQ Repository
// ==========================================

export async function createBuyRequestRecord(
  rfq: Database['public']['Tables']['buy_requests']['Insert']
): Promise<{ success: boolean; data?: BuyRequest; requestNumber?: string; error?: string }> {
  try {
    const adminClient = createSupabaseAdminClient();

    const requestNumber =
      rfq.request_number || `RFQ-${Math.floor(1000 + Math.random() * 9000)}`;
    const payload = {
      ...rfq,
      request_number: requestNumber,
    };

    const { data, error } = await adminClient
      .from('buy_requests')
      .insert(payload)
      .select('*')
      .single();

    if (error) {
      logError('db_insert_buy_request_failed', { error: error.message });
      return { success: false, error: error.message };
    }

    return { success: true, data, requestNumber };
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Unknown database error';
    return { success: false, error: message };
  }
}

export async function getBuyRequests(options?: {
  buyerId?: string;
  status?: BuyRequestStatus;
  limit?: number;
}): Promise<BuyRequest[]> {
  if (!hasPublicSupabaseEnv()) return [];
  const supabase = await createServerSupabaseClient();
  let query = supabase
    .from('buy_requests')
    .select('*')
    .order('created_at', { ascending: false });

  if (options?.buyerId) query = query.eq('buyer_id', options.buyerId);
  if (options?.status) query = query.eq('status', options.status);
  if (options?.limit) query = query.limit(options.limit);

  const { data, error } = await query;
  if (error || !data) return [];
  return data;
}

// ==========================================
// 3. Suppliers & Verification Repository
// ==========================================

export interface PublicSupplierRecord {
  supplier: Supplier;
  company: Company | null;
}

export interface PublicSupplierProfileData {
  supplier: Supplier;
  company: Company | null;
  reviews: Array<{
    review: Review;
    orderNumber: string | null;
    reviewerName: string;
  }>;
  verifications: SupplierVerification[];
}

export async function createSupplierRecord(
  supplier: Database['public']['Tables']['suppliers']['Insert']
): Promise<Supplier | null> {
  const adminClient = createSupabaseAdminClient();
  const { data, error } = await adminClient
    .from('suppliers')
    .insert(supplier)
    .select('*')
    .single();

  if (error || !data) {
    logError('db_create_supplier_failed', { error: error?.message });
    return null;
  }
  return data;
}

export interface SupplierDirectoryFilters {
  q?: string;
  country?: 'EG' | 'CN';
  category?: string;
  minLevel?: number;
  factoriesOnly?: boolean;
}

export async function getSuppliersList(options?: {
  activeOnly?: boolean;
  minLevel?: number;
  factoriesOnly?: boolean;
  limit?: number;
}): Promise<Supplier[]> {
  if (!hasPublicSupabaseEnv()) return [];
  const supabase = await createServerSupabaseClient();
  let query = supabase
    .from('suppliers')
    .select('*')
    .order('verification_level', { ascending: false })
    .order('avg_rating', { ascending: false })
    .order('total_deals', { ascending: false });

  if (options?.activeOnly ?? true) query = query.eq('active', true);
  if (options?.minLevel && options.minLevel > 0) {
    query = query.gte('verification_level', options.minLevel);
  }
  if (options?.factoriesOnly) query = query.eq('is_middleman', false);
  if (options?.limit) query = query.limit(options.limit);

  const { data, error } = await query;
  if (error || !data) return [];
  return data;
}

export async function getPublicSuppliers(
  filters?: SupplierDirectoryFilters
): Promise<PublicSupplierRecord[]> {
  if (!hasPublicSupabaseEnv()) return [];
  try {
    const supabase = await createServerSupabaseClient();
    const suppliers = await getSuppliersList({
      activeOnly: true,
      minLevel: filters?.minLevel,
      factoriesOnly: filters?.factoriesOnly,
    });
    if (suppliers.length === 0) return [];

    const companyIds = Array.from(new Set(suppliers.map((s) => s.company_id)));
    const { data: companies } = await supabase
      .from('companies')
      .select('*')
      .in('id', companyIds);

    const companyMap = new Map<string, Company>(
      (companies || []).map((c) => [c.id, c])
    );

    const qNormalized = filters?.q?.trim().toLowerCase() || '';
    const categoryNormalized = filters?.category?.trim().toLowerCase() || '';

    return suppliers
      .map((supplier) => ({
        supplier,
        company: companyMap.get(supplier.company_id) ?? null,
      }))
      .filter(({ supplier, company }) => {
        if (filters?.country && company?.country !== filters.country) {
          return false;
        }
        if (categoryNormalized) {
          const cats = (supplier.categories || []).map((c) => c.toLowerCase());
          if (!cats.includes(categoryNormalized)) {
            return false;
          }
        }
        if (qNormalized) {
          const haystack = [
            company?.name,
            company?.name_ar,
            company?.city,
            supplier.profile_bio,
            supplier.profile_bio_ar,
            ...(supplier.categories || []),
          ]
            .filter(Boolean)
            .join(' ')
            .toLowerCase();
          if (!haystack.includes(qNormalized)) {
            return false;
          }
        }
        return true;
      });
  } catch {
    return [];
  }
}

export async function getSupplierById(id: string): Promise<Supplier | null> {
  if (!hasPublicSupabaseEnv() || !isValidUuid(id)) return null;
  const supabase = await createServerSupabaseClient();
  const { data, error } = await supabase
    .from('suppliers')
    .select('*')
    .eq('id', id)
    .single();

  if (error || !data) return null;
  return data;
}

export async function getPublicSupplierProfile(
  id: string
): Promise<PublicSupplierProfileData | null> {
  if (!hasPublicSupabaseEnv() || !isValidUuid(id)) return null;
  try {
    const supabase = await createServerSupabaseClient();
    const supplier = await getSupplierById(id);
    if (!supplier) return null;

    const [{ data: company }, { data: reviews }, { data: verifications }] =
      await Promise.all([
        supabase.from('companies').select('*').eq('id', supplier.company_id).maybeSingle(),
        supabase
          .from('reviews')
          .select('*')
          .eq('supplier_id', supplier.id)
          .order('created_at', { ascending: false }),
        supabase
          .from('supplier_verifications')
          .select('*')
          .eq('supplier_id', supplier.id)
          .order('created_at', { ascending: false }),
      ]);

    const reviewList = reviews || [];

    return {
      supplier,
      company: company ?? null,
      reviews: reviewList.map((review) => ({
        review,
        orderNumber: null,
        reviewerName: 'Verified Marsa Buyer',
      })),
      verifications: verifications || [],
    };
  } catch {
    return null;
  }
}

// ==========================================
// 4. Orders, Escrow & Stages Repository
// ==========================================

export async function getOrderByNumber(orderNumber: string): Promise<Order | null> {
  if (!hasPublicSupabaseEnv()) return null;
  const supabase = await createServerSupabaseClient();
  const { data, error } = await supabase
    .from('orders')
    .select('*')
    .eq('order_number', orderNumber)
    .single();

  if (error || !data) return null;
  return data;
}

/**
 * Privileged order lookup for server-to-server webhooks (e.g. Paymob) where no
 * browser session cookie is present. Caller MUST verify cryptographic webhook auth first.
 */
export async function getOrderByNumberAdmin(orderNumber: string): Promise<Order | null> {
  const adminClient = createSupabaseAdminClient();
  const { data, error } = await adminClient
    .from('orders')
    .select('*')
    .eq('order_number', orderNumber)
    .single();

  if (error || !data) return null;
  return data;
}

export interface OrderDetailData {
  order: Order;
  buyRequest: BuyRequest | null;
  quote: Quote | null;
  buyerCompany: Company | null;
  supplier: Supplier | null;
  supplierCompany: Company | null;
  stages: OrderStage[];
  latestInspection: InspectionReport | null;
  messages: OrderMessage[];
  payments: Payment[];
  documents: Document[];
  disputes: Dispute[];
}

export async function getOrderDetailByNumber(
  orderNumber: string
): Promise<OrderDetailData | null> {
  if (!hasPublicSupabaseEnv()) return null;
  try {
    const supabase = await createServerSupabaseClient();
    const order = await getOrderByNumber(orderNumber);
    if (!order) return null;

    const [
      { data: buyRequest },
      { data: quote },
      { data: supplier },
      { data: stages },
      { data: inspections },
      { data: messages },
      { data: payments },
      { data: documents },
      { data: disputes },
    ] = await Promise.all([
      supabase.from('buy_requests').select('*').eq('id', order.buy_request_id).maybeSingle(),
      supabase.from('quotes').select('*').eq('id', order.quote_id).maybeSingle(),
      supabase.from('suppliers').select('*').eq('id', order.supplier_id).maybeSingle(),
      supabase
        .from('order_stages')
        .select('*')
        .eq('order_id', order.id)
        .order('stage', { ascending: true }),
      supabase
        .from('inspection_reports')
        .select('*')
        .eq('order_id', order.id)
        .order('inspection_date', { ascending: false })
        .limit(1),
      supabase
        .from('order_messages')
        .select('*')
        .eq('order_id', order.id)
        .order('created_at', { ascending: true }),
      supabase
        .from('payments')
        .select('*')
        .eq('order_id', order.id)
        .order('created_at', { ascending: false }),
      supabase
        .from('documents')
        .select('*')
        .eq('order_id', order.id)
        .order('created_at', { ascending: false }),
      supabase
        .from('disputes')
        .select('*')
        .eq('order_id', order.id)
        .order('created_at', { ascending: false }),
    ]);

    const companyIds: string[] = [];
    if (supplier?.company_id) companyIds.push(supplier.company_id);
    if (buyRequest?.company_id) companyIds.push(buyRequest.company_id);

    const companyMap = new Map<string, Company>();
    if (companyIds.length > 0) {
      const { data: companies } = await supabase
        .from('companies')
        .select('*')
        .in('id', Array.from(new Set(companyIds)));
      (companies || []).forEach((c) => companyMap.set(c.id, c));
    }

    return {
      order,
      buyRequest: buyRequest ?? null,
      quote: quote ?? null,
      buyerCompany: buyRequest?.company_id
        ? (companyMap.get(buyRequest.company_id) ?? null)
        : null,
      supplier: supplier ?? null,
      supplierCompany: supplier?.company_id
        ? (companyMap.get(supplier.company_id) ?? null)
        : null,
      stages: stages || [],
      latestInspection: inspections?.[0] ?? null,
      messages: messages || [],
      payments: payments || [],
      documents: documents || [],
      disputes: disputes || [],
    };
  } catch {
    return null;
  }
}

export async function updateOrderPaymentState(
  orderNumber: string,
  params: {
    depositPaid?: boolean;
    stage?: number;
    balanceReleased?: boolean;
  }
): Promise<boolean> {
  const adminClient = createSupabaseAdminClient();
  const updatePayload: Database['public']['Tables']['orders']['Update'] = {
    updated_at: new Date().toISOString(),
  };

  if (params.depositPaid !== undefined) updatePayload.deposit_paid = params.depositPaid;
  if (params.stage !== undefined) updatePayload.current_stage = params.stage;
  if (params.balanceReleased !== undefined)
    updatePayload.balance_released = params.balanceReleased;

  const { error } = await adminClient
    .from('orders')
    .update(updatePayload)
    .eq('order_number', orderNumber);

  if (error) {
    logError('db_update_order_payment_state_failed', { error: error.message });
    return false;
  }
  return true;
}

export async function updateOrderCustomsInfo(
  orderNumber: string,
  customsData: {
    acidNumber?: string;
    portOfEntry?: string;
    blNumber?: string;
    shippingCarrier?: string;
    customsStatus?: CustomsStatus;
    fxRatesSnapshot?: Json;
  }
): Promise<boolean> {
  const adminClient = createSupabaseAdminClient();
  const updatePayload: Database['public']['Tables']['orders']['Update'] = {
    updated_at: new Date().toISOString(),
  };

  if (customsData.acidNumber !== undefined) updatePayload.acid_number = customsData.acidNumber;
  if (customsData.portOfEntry !== undefined)
    updatePayload.port_of_entry = customsData.portOfEntry;
  if (customsData.blNumber !== undefined) updatePayload.bl_number = customsData.blNumber;
  if (customsData.shippingCarrier !== undefined)
    updatePayload.shipping_carrier = customsData.shippingCarrier;
  if (customsData.customsStatus !== undefined)
    updatePayload.customs_status = customsData.customsStatus;
  if (customsData.fxRatesSnapshot !== undefined)
    updatePayload.fx_rates_snapshot = customsData.fxRatesSnapshot;

  const { error } = await adminClient
    .from('orders')
    .update(updatePayload)
    .eq('order_number', orderNumber);

  if (error) {
    logError('db_update_order_customs_failed', { error: error.message });
    return false;
  }
  return true;
}

// ==========================================
// 5. Dashboard Composite Queries (Buyer / Supplier / Admin)
// ==========================================

export interface EnrichedQuoteItem {
  quote: Quote;
  supplier: Supplier | null;
  company: Company | null;
}

export interface BuyerDashboardData {
  activeRequestsCount: number;
  quotesReadyCount: number;
  inProgressOrdersCount: number;
  completedDealsCount: number;
  activeOrder: {
    order: Order;
    productName: string;
    supplierName: string;
    supplierCountry: string;
  } | null;
  comparisonRfq: {
    rfq: BuyRequest;
    quotes: EnrichedQuoteItem[];
  } | null;
}

export async function getBuyerDashboardData(userId: string): Promise<BuyerDashboardData> {
  const empty: BuyerDashboardData = {
    activeRequestsCount: 0,
    quotesReadyCount: 0,
    inProgressOrdersCount: 0,
    completedDealsCount: 0,
    activeOrder: null,
    comparisonRfq: null,
  };
  if (!hasPublicSupabaseEnv() || !isValidUuid(userId)) return empty;

  try {
    const supabase = await createServerSupabaseClient();
    const [{ data: requests }, { data: orders }] = await Promise.all([
      supabase
        .from('buy_requests')
        .select('*')
        .eq('buyer_id', userId)
        .order('created_at', { ascending: false }),
      supabase
        .from('orders')
        .select('*')
        .eq('buyer_id', userId)
        .order('created_at', { ascending: false }),
    ]);

    const rfqList = requests || [];
    const orderList = orders || [];

    const rfqIds = rfqList.map((r) => r.id);
    const { data: quotes } =
      rfqIds.length > 0
        ? await supabase
            .from('quotes')
            .select('*')
            .in('buy_request_id', rfqIds)
            .order('estimated_total', { ascending: true })
        : { data: [] as Quote[] };

    const quoteList = quotes || [];

    const supplierIds = Array.from(
      new Set([
        ...orderList.map((o) => o.supplier_id),
        ...quoteList.map((q) => q.supplier_id),
      ])
    );

    const supplierMap = new Map<string, Supplier>();
    const companyMap = new Map<string, Company>();

    if (supplierIds.length > 0) {
      const { data: suppliers } = await supabase
        .from('suppliers')
        .select('*')
        .in('id', supplierIds);
      (suppliers || []).forEach((s) => supplierMap.set(s.id, s));

      const companyIds = Array.from(
        new Set((suppliers || []).map((s) => s.company_id))
      );
      if (companyIds.length > 0) {
        const { data: companies } = await supabase
          .from('companies')
          .select('*')
          .in('id', companyIds);
        (companies || []).forEach((c) => companyMap.set(c.id, c));
      }
    }

    const rfqMap = new Map<string, BuyRequest>(rfqList.map((r) => [r.id, r]));
    const activeOrders = orderList.filter((o) => o.status === 'active' || o.status === 'disputed');
    const completedOrders = orderList.filter((o) => o.status === 'completed');

    let activeOrder: BuyerDashboardData['activeOrder'] = null;
    if (activeOrders[0]) {
      const ord = activeOrders[0];
      const rfq = rfqMap.get(ord.buy_request_id);
      const sup = supplierMap.get(ord.supplier_id);
      const comp = sup ? companyMap.get(sup.company_id) : undefined;
      activeOrder = {
        order: ord,
        productName: rfq?.product_name || ord.order_number || 'Active Order',
        supplierName: comp?.name || 'Verified Marsa Factory',
        supplierCountry: comp?.country || 'CN',
      };
    }

    // Pick first open RFQ that has quotes for the side-by-side comparison table
    let comparisonRfq: BuyerDashboardData['comparisonRfq'] = null;
    for (const rfq of rfqList) {
      if (rfq.status === 'cancelled' || rfq.status === 'expired') continue;
      const rfqQuotes = quoteList.filter(
        (q) => q.buy_request_id === rfq.id && q.status === 'pending'
      );
      if (rfqQuotes.length > 0) {
        comparisonRfq = {
          rfq,
          quotes: rfqQuotes.map((q) => {
            const sup = supplierMap.get(q.supplier_id) ?? null;
            const comp = sup ? (companyMap.get(sup.company_id) ?? null) : null;
            return { quote: q, supplier: sup, company: comp };
          }),
        };
        break;
      }
    }

    return {
      activeRequestsCount: rfqList.filter(
        (r) => !['accepted', 'expired', 'cancelled'].includes(r.status)
      ).length,
      quotesReadyCount: quoteList.filter((q) => q.status === 'pending').length,
      inProgressOrdersCount: activeOrders.length,
      completedDealsCount: completedOrders.length,
      activeOrder,
      comparisonRfq,
    };
  } catch {
    return empty;
  }
}

export interface SupplierPortalData {
  supplier: Supplier | null;
  company: Company | null;
  verifications: SupplierVerification[];
  matchingRfqs: BuyRequest[];
  activeOrders: Array<{
    order: Order;
    productName: string;
    buyerName: string;
  }>;
}

export async function getSupplierPortalData(userId: string): Promise<SupplierPortalData> {
  const empty: SupplierPortalData = {
    supplier: null,
    company: null,
    verifications: [],
    matchingRfqs: [],
    activeOrders: [],
  };
  if (!hasPublicSupabaseEnv() || !isValidUuid(userId)) return empty;

  try {
    const supabase = await createServerSupabaseClient();
    const profile = await getUserProfile(userId);
    if (!profile?.company_id) return empty;

    const [{ data: company }, { data: supplier }] = await Promise.all([
      supabase.from('companies').select('*').eq('id', profile.company_id).maybeSingle(),
      supabase.from('suppliers').select('*').eq('company_id', profile.company_id).maybeSingle(),
    ]);

    if (!supplier) {
      return { ...empty, company: company ?? null };
    }

    const [{ data: verifications }, { data: rfqs }, { data: orders }] = await Promise.all([
      supabase
        .from('supplier_verifications')
        .select('*')
        .eq('supplier_id', supplier.id)
        .order('created_at', { ascending: false }),
      supabase
        .from('buy_requests')
        .select('*')
        .in('status', ['sourcing', 'quotes_ready'])
        .order('created_at', { ascending: false })
        .limit(10),
      supabase
        .from('orders')
        .select('*')
        .eq('supplier_id', supplier.id)
        .in('status', ['active', 'disputed'])
        .order('created_at', { ascending: false })
        .limit(10),
    ]);

    const orderList = orders || [];
    const rfqIds = Array.from(new Set(orderList.map((o) => o.buy_request_id)));
    const rfqMap = new Map<string, BuyRequest>();
    if (rfqIds.length > 0) {
      const { data: orderRfqs } = await supabase
        .from('buy_requests')
        .select('*')
        .in('id', rfqIds);
      (orderRfqs || []).forEach((r) => rfqMap.set(r.id, r));
    }

    return {
      supplier,
      company: company ?? null,
      verifications: verifications || [],
      matchingRfqs: rfqs || [],
      activeOrders: orderList.map((order) => {
        const rfq = rfqMap.get(order.buy_request_id);
        return {
          order,
          productName: rfq?.product_name || order.order_number || 'Order',
          buyerName: rfq?.contact_company || rfq?.contact_name || 'Egyptian Buyer',
        };
      }),
    };
  } catch {
    return empty;
  }
}

export interface AdminDashboardData {
  totalGmv: number;
  activeDealsCount: number;
  sourcingPipelineCount: number;
  preShipmentInspectionsCount: number;
  totalCommission: number;
  stageCounts: number[];
  orders: Array<{
    order: Order;
    productName: string;
    buyerName: string;
    supplierName: string;
    supplierCountry: string;
  }>;
  openDisputes: Array<{
    dispute: Dispute;
    orderNumber: string;
    frozenBalance: number;
  }>;
  incomingRfqs: BuyRequest[];
  suppliersQueue: Array<{
    supplier: Supplier;
    companyName: string;
    country: string;
  }>;
  pendingPayments: Array<{
    payment: Payment;
    orderNumber: string;
    buyerName: string;
    proofStorageRef: string | null;
  }>;
  creditApplications: Array<{
    application: TradeCreditApplication;
    applicantName: string;
    companyName: string;
  }>;
}

export async function getAdminDashboardData(): Promise<AdminDashboardData> {
  const empty: AdminDashboardData = {
    totalGmv: 0,
    activeDealsCount: 0,
    sourcingPipelineCount: 0,
    preShipmentInspectionsCount: 0,
    totalCommission: 0,
    stageCounts: [0, 0, 0, 0, 0, 0, 0],
    orders: [],
    openDisputes: [],
    incomingRfqs: [],
    suppliersQueue: [],
    pendingPayments: [],
    creditApplications: [],
  };
  if (!hasPublicSupabaseEnv()) return empty;

  try {
    const supabase = await createServerSupabaseClient();
    const [
      { data: orders },
      { data: rfqs },
      { data: disputes },
      { data: allSuppliers },
      { data: pendingPaymentsRaw },
      { data: creditAppsRaw },
    ] = await Promise.all([
      supabase.from('orders').select('*').order('created_at', { ascending: false }).limit(50),
      supabase
        .from('buy_requests')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(100),
      supabase
        .from('disputes')
        .select('*')
        .in('status', ['open', 'investigating', 'escalated'])
        .order('created_at', { ascending: false })
        .limit(20),
      supabase
        .from('suppliers')
        .select('*')
        .order('verification_level', { ascending: true })
        .order('created_at', { ascending: false })
        .limit(50),
      supabase
        .from('payments')
        .select('*')
        .eq('status', 'pending')
        .order('created_at', { ascending: false })
        .limit(20),
      supabase
        .from('trade_credit_applications')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(20),
    ]);

    const orderList = orders || [];
    const rfqList = rfqs || [];
    const disputeList = disputes || [];
    const queueSuppliers = allSuppliers || [];
    const pendingPaymentList = pendingPaymentsRaw || [];
    const creditAppList = creditAppsRaw || [];

    const pendingPaymentOrderIds = Array.from(
      new Set(pendingPaymentList.map((p) => p.order_id))
    );
    const proofDocByOrderId = new Map<string, string>();
    if (pendingPaymentOrderIds.length > 0) {
      const { data: proofDocs } = await supabase
        .from('documents')
        .select('order_id, file_url')
        .in('order_id', pendingPaymentOrderIds)
        .eq('type', 'invoice')
        .order('created_at', { ascending: false });
      for (const doc of proofDocs || []) {
        if (doc.order_id && !proofDocByOrderId.has(doc.order_id)) {
          proofDocByOrderId.set(doc.order_id, doc.file_url);
        }
      }
    }

    const supplierIds = Array.from(
      new Set([
        ...orderList.map((o) => o.supplier_id),
        ...queueSuppliers.map((s) => s.id),
      ])
    );
    const buyerIds = Array.from(
      new Set([
        ...orderList.map((o) => o.buyer_id),
        ...creditAppList.map((a) => a.applicant_id),
      ])
    );

    const supplierMap = new Map<string, Supplier>();
    const companyMap = new Map<string, Company>();
    const userMap = new Map<string, User>();

    if (supplierIds.length > 0) {
      const { data: suppliers } = await supabase
        .from('suppliers')
        .select('*')
        .in('id', supplierIds);
      (suppliers || []).forEach((s) => supplierMap.set(s.id, s));

      const companyIds = Array.from(new Set((suppliers || []).map((s) => s.company_id)));
      if (companyIds.length > 0) {
        const { data: companies } = await supabase
          .from('companies')
          .select('*')
          .in('id', companyIds);
        (companies || []).forEach((c) => companyMap.set(c.id, c));
      }
    }

    if (buyerIds.length > 0) {
      const { data: users } = await supabase.from('users').select('*').in('id', buyerIds);
      (users || []).forEach((u) => userMap.set(u.id, u));
    }

    const rfqMap = new Map<string, BuyRequest>(rfqList.map((r) => [r.id, r]));
    const orderMap = new Map<string, Order>(orderList.map((o) => [o.id, o]));

    const stageCounts = [0, 0, 0, 0, 0, 0, 0];
    let totalGmv = 0;
    let totalCommission = 0;
    let activeDealsCount = 0;
    let preShipmentInspectionsCount = 0;

    for (const o of orderList) {
      if (o.status !== 'cancelled') {
        totalGmv += Number(o.total_value || 0);
        totalCommission += Number(o.commission_amount || 0);
      }
      if (o.status === 'active' || o.status === 'disputed') {
        activeDealsCount += 1;
        const idx = Math.min(7, Math.max(1, o.current_stage)) - 1;
        stageCounts[idx] += 1;
        if (o.current_stage === 5) preShipmentInspectionsCount += 1;
      }
    }

    const sourcingPipelineCount = rfqList.filter((r) =>
      ['pending', 'sourcing', 'quotes_ready', 'buyer_reviewing'].includes(r.status)
    ).length;

    return {
      totalGmv,
      activeDealsCount,
      sourcingPipelineCount,
      preShipmentInspectionsCount,
      totalCommission,
      stageCounts,
      orders: orderList.slice(0, 15).map((order) => {
        const rfq = rfqMap.get(order.buy_request_id);
        const buyer = userMap.get(order.buyer_id);
        const sup = supplierMap.get(order.supplier_id);
        const comp = sup ? companyMap.get(sup.company_id) : undefined;
        return {
          order,
          productName: rfq?.product_name || order.order_number || 'Order',
          buyerName: buyer?.full_name || rfq?.contact_company || 'Buyer',
          supplierName: comp?.name || 'Verified Supplier',
          supplierCountry: comp?.country || 'CN',
        };
      }),
      openDisputes: disputeList.map((dispute) => {
        const ord = orderMap.get(dispute.order_id);
        return {
          dispute,
          orderNumber: ord?.order_number || dispute.order_id.slice(0, 8),
          frozenBalance: Number(
            ord?.balance_amount ?? (ord ? ord.total_value * 0.7 : 0)
          ),
        };
      }),
      incomingRfqs: rfqList
        .filter((r) => ['pending', 'sourcing', 'quotes_ready'].includes(r.status))
        .slice(0, 15),
      suppliersQueue: queueSuppliers.map((supplier) => {
        const comp = companyMap.get(supplier.company_id);
        return {
          supplier,
          companyName: comp?.name || 'Registered Factory',
          country: comp?.country || 'EG',
        };
      }),
      pendingPayments: pendingPaymentList.map((payment) => {
        const ord = orderMap.get(payment.order_id);
        const rfq = ord ? rfqMap.get(ord.buy_request_id) : undefined;
        const buyer = ord ? userMap.get(ord.buyer_id) : undefined;
        return {
          payment,
          orderNumber: ord?.order_number || payment.order_id.slice(0, 8),
          buyerName: buyer?.full_name || rfq?.contact_company || 'Buyer',
          proofStorageRef: proofDocByOrderId.get(payment.order_id) ?? null,
        };
      }),
      creditApplications: creditAppList.map((application) => {
        const applicant = userMap.get(application.applicant_id);
        const comp = application.company_id
          ? companyMap.get(application.company_id)
          : undefined;
        return {
          application,
          applicantName: applicant?.full_name || applicant?.email || 'Buyer',
          companyName: comp?.name || application.commercial_reg_ref || 'Registered Buyer',
        };
      }),
    };
  } catch {
    return empty;
  }
}

export interface BuyerTradeCreditData {
  completedDealsCount: number;
  activeOrders: Order[];
  applications: TradeCreditApplication[];
  company: Company | null;
}

export async function getBuyerTradeCreditData(
  userId: string
): Promise<BuyerTradeCreditData> {
  const empty: BuyerTradeCreditData = {
    completedDealsCount: 0,
    activeOrders: [],
    applications: [],
    company: null,
  };
  if (!hasPublicSupabaseEnv() || !isValidUuid(userId)) return empty;

  try {
    const supabase = await createServerSupabaseClient();
    const profile = await getUserProfile(userId);

    const [{ data: orders }, { data: applications }, { data: company }] = await Promise.all([
      supabase
        .from('orders')
        .select('*')
        .eq('buyer_id', userId)
        .order('created_at', { ascending: false }),
      supabase
        .from('trade_credit_applications')
        .select('*')
        .eq('applicant_id', userId)
        .order('created_at', { ascending: false }),
      profile?.company_id
        ? supabase.from('companies').select('*').eq('id', profile.company_id).maybeSingle()
        : Promise.resolve({ data: null }),
    ]);

    const orderList = orders || [];
    return {
      completedDealsCount: orderList.filter((o) => o.status === 'completed').length,
      activeOrders: orderList.filter((o) => o.status === 'active'),
      applications: applications || [],
      company: company ?? null,
    };
  } catch {
    return empty;
  }
}

// ==========================================
// 6. Payments Repository
// ==========================================

export async function getPaymentByReferenceAdmin(reference: string): Promise<Payment | null> {
  const adminClient = createSupabaseAdminClient();
  const { data, error } = await adminClient
    .from('payments')
    .select('*')
    .eq('reference', reference)
    .maybeSingle();

  if (error || !data) return null;
  return data;
}

export async function recordPaymentTransaction(
  payment: Database['public']['Tables']['payments']['Insert']
): Promise<Payment | null> {
  const adminClient = createSupabaseAdminClient();
  const { data, error } = await adminClient
    .from('payments')
    .insert(payment)
    .select('*')
    .single();

  if (error || !data) {
    logError('db_record_payment_failed', { error: error?.message });
    return null;
  }
  return data;
}

// ==========================================
// 7. Disputes Repository
// ==========================================

export async function createDisputeRecord(
  dispute: Database['public']['Tables']['disputes']['Insert']
): Promise<Dispute | null> {
  const supabase = await createServerSupabaseClient();
  const { data, error } = await supabase
    .from('disputes')
    .insert(dispute)
    .select('*')
    .single();

  if (error || !data) {
    logError('db_create_dispute_failed', { error: error?.message });
    return null;
  }
  return data;
}

export async function resolveDisputeRecord(
  orderId: string,
  resolution: string,
  status: 'resolved' = 'resolved'
): Promise<boolean> {
  const adminClient = createSupabaseAdminClient();
  const { error } = await adminClient
    .from('disputes')
    .update({
      resolution,
      status,
      resolved_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    })
    .eq('order_id', orderId);

  return !error;
}

// ==========================================
// 8. Reviews Repository
// ==========================================

export async function submitReviewRecord(
  review: Database['public']['Tables']['reviews']['Insert']
): Promise<Review | null> {
  const supabase = await createServerSupabaseClient();
  const { data, error } = await supabase
    .from('reviews')
    .insert(review)
    .select('*')
    .single();

  if (error || !data) {
    logError('db_submit_review_failed', { error: error?.message });
    return null;
  }
  return data;
}

// ==========================================
// 9. Order Negotiation Messages Repository
// ==========================================

export async function getOrderMessages(orderId: string): Promise<OrderMessage[]> {
  if (!hasPublicSupabaseEnv() || !isValidUuid(orderId)) return [];
  const supabase = await createServerSupabaseClient();
  const { data, error } = await supabase
    .from('order_messages')
    .select('*')
    .eq('order_id', orderId)
    .order('created_at', { ascending: true });

  if (error || !data) return [];
  return data;
}

export async function sendOrderMessage(
  message: Database['public']['Tables']['order_messages']['Insert']
): Promise<OrderMessage | null> {
  const supabase = await createServerSupabaseClient();
  const { data, error } = await supabase
    .from('order_messages')
    .insert(message)
    .select('*')
    .single();

  if (error || !data) {
    logError('db_insert_order_message_failed', { error: error?.message });
    return null;
  }
  return data;
}

// ==========================================
// 10. Maintenance / Keepalive
// ==========================================

export async function pingSupabaseKeepalive(): Promise<{
  success: boolean;
  rowsChecked: number;
  error?: string;
}> {
  if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.SUPABASE_SERVICE_ROLE_KEY) {
    return { success: true, rowsChecked: 0 };
  }

  const adminClient = createSupabaseAdminClient();
  const { data, error } = await adminClient.from('companies').select('id').limit(1);

  if (error) {
    return { success: false, rowsChecked: 0, error: error.message };
  }

  return { success: true, rowsChecked: data?.length ?? 0 };
}

// ==========================================
// 11. Executive Trade & Corridor Analytics
// ==========================================

export interface TradeAnalyticsData {
  corridorSplit: {
    eg: { gmv: number; deals: number; avgDeal: number };
    cn: { gmv: number; deals: number; avgDeal: number };
  };
  funnel: {
    rfqs: number;
    quotedRfqs: number;
    orders: number;
    completedOrders: number;
  };
  monthlyTrend: Array<{
    month: string;
    gmv: number;
    commission: number;
    orders: number;
  }>;
  categoryBreakdown: Array<{
    category: string;
    count: number;
  }>;
  qcStats: {
    totalInspections: number;
    passRatePercent: number;
    avgDefectRatePercent: number;
  };
  topSuppliers: Array<{
    id: string;
    companyName: string;
    country: string;
    verificationLevel: number;
    totalDeals: number;
    avgRating: number;
  }>;
}

export async function getTradeAnalyticsData(): Promise<TradeAnalyticsData> {
  const now = new Date();
  const emptyMonths = Array.from({ length: 6 }, (_, i) => {
    const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - (5 - i), 1));
    return {
      month: `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`,
      gmv: 0,
      commission: 0,
      orders: 0,
    };
  });

  const empty: TradeAnalyticsData = {
    corridorSplit: {
      eg: { gmv: 0, deals: 0, avgDeal: 0 },
      cn: { gmv: 0, deals: 0, avgDeal: 0 },
    },
    funnel: { rfqs: 0, quotedRfqs: 0, orders: 0, completedOrders: 0 },
    monthlyTrend: emptyMonths,
    categoryBreakdown: [],
    qcStats: { totalInspections: 0, passRatePercent: 0, avgDefectRatePercent: 0 },
    topSuppliers: [],
  };

  if (!hasPublicSupabaseEnv()) return empty;

  try {
    const supabase = await createServerSupabaseClient();
    const [
      { data: orders },
      { data: rfqs },
      { data: quotes },
      { data: inspections },
      { data: suppliers },
      { data: companies },
    ] = await Promise.all([
      supabase.from('orders').select('*').limit(500),
      supabase.from('buy_requests').select('*').limit(500),
      supabase.from('quotes').select('id, buy_request_id').limit(1000),
      supabase.from('inspection_reports').select('*').limit(500),
      supabase
        .from('suppliers')
        .select('*')
        .eq('active', true)
        .order('total_deals', { ascending: false })
        .order('avg_rating', { ascending: false })
        .limit(50),
      supabase.from('companies').select('id, name, country').limit(500),
    ]);

    const orderList = orders || [];
    const rfqList = rfqs || [];
    const quoteList = quotes || [];
    const inspectionList = inspections || [];
    const supplierList = suppliers || [];
    const companyMap = new Map<string, { id: string; name: string; country: string | null }>(
      (companies || []).map((c) => [c.id, c])
    );
    const supplierMap = new Map<string, Supplier>(supplierList.map((s) => [s.id, s]));

    // 1. Corridor Split & Monthly Trend
    let egGmv = 0;
    let egDeals = 0;
    let cnGmv = 0;
    let cnDeals = 0;
    const monthBucketMap = new Map(emptyMonths.map((m) => [m.month, { ...m }]));

    for (const o of orderList) {
      if (o.status === 'cancelled') continue;
      const val = Number(o.total_value || 0);
      const comm = Number(o.commission_amount || 0);
      const sup = supplierMap.get(o.supplier_id);
      const comp = sup ? companyMap.get(sup.company_id) : undefined;
      if (comp?.country === 'EG') {
        egGmv += val;
        egDeals += 1;
      } else {
        cnGmv += val;
        cnDeals += 1;
      }

      const monthKey = (o.created_at || '').slice(0, 7);
      const bucket = monthBucketMap.get(monthKey);
      if (bucket) {
        bucket.gmv += val;
        bucket.commission += comm;
        bucket.orders += 1;
      }
    }

    // 2. Conversion Funnel
    const quotedRfqIds = new Set(quoteList.map((q) => q.buy_request_id));
    const funnel = {
      rfqs: rfqList.length,
      quotedRfqs: quotedRfqIds.size,
      orders: orderList.filter((o) => o.status !== 'cancelled').length,
      completedOrders: orderList.filter((o) => o.status === 'completed').length,
    };

    // 3. Category Breakdown
    const catCounts = new Map<string, number>();
    for (const r of rfqList) {
      const cat = r.category || 'other';
      catCounts.set(cat, (catCounts.get(cat) || 0) + 1);
    }
    const categoryBreakdown = Array.from(catCounts.entries())
      .map(([category, count]) => ({ category, count }))
      .sort((a, b) => b.count - a.count);

    // 4. Pre-Shipment QC Stats
    const totalInspections = inspectionList.length;
    const passedCount = inspectionList.filter((i) => i.result === 'passed').length;
    let totalUnits = 0;
    let totalDefective = 0;
    for (const i of inspectionList) {
      totalUnits += Number(i.total_units || 0);
      totalDefective += Number(i.defective_units || 0);
    }

    const qcStats = {
      totalInspections,
      passRatePercent:
        totalInspections > 0 ? Math.round((passedCount / totalInspections) * 1000) / 10 : 0,
      avgDefectRatePercent:
        totalUnits > 0 ? Math.round((totalDefective / totalUnits) * 10000) / 100 : 0,
    };

    // 5. Top Verified Suppliers
    const topSuppliers = supplierList.slice(0, 6).map((s) => {
      const comp = companyMap.get(s.company_id);
      return {
        id: s.id,
        companyName: comp?.name || 'Verified Factory',
        country: comp?.country || 'CN',
        verificationLevel: s.verification_level,
        totalDeals: s.total_deals || 0,
        avgRating: Number(s.avg_rating || 0),
      };
    });

    return {
      corridorSplit: {
        eg: {
          gmv: Math.round(egGmv),
          deals: egDeals,
          avgDeal: egDeals > 0 ? Math.round(egGmv / egDeals) : 0,
        },
        cn: {
          gmv: Math.round(cnGmv),
          deals: cnDeals,
          avgDeal: cnDeals > 0 ? Math.round(cnGmv / cnDeals) : 0,
        },
      },
      funnel,
      monthlyTrend: Array.from(monthBucketMap.values()).map((m) => ({
        ...m,
        gmv: Math.round(m.gmv),
        commission: Math.round(m.commission),
      })),
      categoryBreakdown,
      qcStats,
      topSuppliers,
    };
  } catch {
    return empty;
  }
}
