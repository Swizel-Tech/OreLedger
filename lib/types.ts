export type PartyRole = "customer" | "supplier" | "buyer" | "investor" | "staff" | "other";
export type LotSource = "customer" | "own_purchase";
export type LotSettlement = "separation_fee" | "company_buyout" | "raw_buyout" | "company_own";
export type LotStatus = "received" | "processing" | "separated" | "settled" | "closed" | "void";
export type OutputDestination = "returned_to_customer" | "company_stock" | "discarded";

export type Party = {
  id: string;
  name: string;
  roles: PartyRole[];
  phone: string | null;
  other_phones?: string[] | null;
  bank_accounts?: { bank: string; account_number: string; account_name: string }[] | null;
  email: string | null;
  address: string | null;
  notes: string | null;
  is_active: boolean;
};

export type Mineral = {
  id: string;
  name: string;
  symbol: string | null;
  can_be_input: boolean;
  can_be_output: boolean;
  is_waste: boolean;
  is_active: boolean;
};

export type Lot = {
  id: string;
  lot_no: string;
  arrival_date: string;
  arrival_time: string | null;
  source: LotSource;
  settlement: LotSettlement | null;
  customer_id: string | null;
  purchase_id: string | null;
  truck_plate: string | null;
  driver_name: string | null;
  driver_phone: string | null;
  input_mineral_id: string;
  gross_kg: number;
  tare_kg: number;
  net_kg: number;
  input_grade_pct: number | null;
  input_grade_note: string | null;
  separation_rate_per_tonne: number;
  separation_fee_waived: boolean;
  separation_fee: number;
  raw_price_per_kg: number | null;
  /** What Wendish paid per tonne for goods it bought itself. */
  goods_price_per_tonne?: number | null;
  /** For goods Wendish bought: who it bought from. */
  supplier_id?: string | null;
  /** When the customer took their goods away. */
  collected_at?: string | null;
  collected_note?: string | null;
  /** How much of the delivery went into separation. Blank means all of it. */
  separation_input_kg?: number | null;
  raw_buy_amount: number;
  separated_on: string | null;
  separated_at: string | null;
  status: LotStatus;
  created_at: string;
  notes: string | null;
  voided_at: string | null;
  void_reason: string | null;
};

export type LotOutput = {
  id: string;
  lot_id: string;
  mineral_id: string;
  weight_kg: number;
  destination: OutputDestination;
  buy_price_per_kg: number | null;
  buy_amount: number;
  notes: string | null;
  voided_at: string | null;
  created_at: string;
};

export type WeightCheck = {
  lot_id: string;
  net_kg: number;
  /** What went into separation; missing until the latest database update is run. */
  input_kg?: number;
  minerals_kg: number;
  waste_kg: number;
  accounted_kg: number;
  variance_kg: number;
  variance_pct: number;
  recovery_pct: number;
  flagged: boolean | null;
};

export type SettlementSummary = {
  lot_id: string;
  net_tonnes: number;
  separation_fee: number;
  purchase_value: number;
  customer_owes: number;
  company_owes: number;
};

/** Result of a form's server action. */
export type FormState = { ok?: boolean; error?: string; fieldErrors?: Record<string, string[] | undefined> };

export const settlementLabels: Record<LotSettlement, string> = {
  separation_fee: "Customer pays separation fee",
  company_buyout: "Wendish buys some or all of the minerals",
  raw_buyout: "Wendish buys raw ore",
  company_own: "Wendish stock",
};

export const statusLabels: Record<LotStatus, string> = {
  received: "Received",
  processing: "In separation",
  separated: "Separated",
  settled: "Settled",
  closed: "Closed",
  void: "Void",
};

export const destinationLabels: Record<OutputDestination, string> = {
  returned_to_customer: "Returned to customer",
  company_stock: "Wendish stock",
  discarded: "Discarded",
};

export const roleTone: Record<PartyRole, "info" | "copper" | "ok" | "plum" | "brand" | "neutral"> = {
  staff: "brand",
  other: "neutral",
  customer: "info",
  supplier: "copper",
  buyer: "ok",
  investor: "plum",
};

export const roleLabels: Record<PartyRole, string> = {
  staff: "Staff",
  other: "Other",
  customer: "Customer",
  supplier: "Supplier",
  buyer: "Buyer",
  investor: "Investor",
};

export const statusTone: Record<LotStatus, "neutral" | "info" | "ok" | "warn" | "danger"> = {
  received: "warn",
  processing: "info",
  separated: "info",
  settled: "ok",
  closed: "neutral",
  void: "danger",
};

export type InvoiceKind = "separation_fee" | "buyout_settlement" | "raw_purchase" | "sale" | "investment" | "investor_statement" | "custom";
export type InvoiceStatus = "draft" | "issued" | "part_paid" | "paid" | "void";
export type Direction = "in" | "out";

export type InvoiceSummary = {
  id: string;
  invoice_no: string;
  kind: InvoiceKind;
  party_id: string;
  party_name: string;
  lot_id: string | null;
  lot_no: string | null;
  sale_id: string | null;
  issue_date: string;
  due_date: string | null;
  status: InvoiceStatus;
  notes: string | null;
  voided_at: string | null;
  void_reason: string | null;
  created_at: string;
  direction: Direction;
  total: number;
  paid: number;
  balance: number;
  /** Set once the investors database update has been run. */
  investment_id?: string | null;
};

export type InvoiceItem = {
  id: string;
  description: string;
  quantity: number;
  unit: string | null;
  unit_price: number;
  amount: number;
};

export type Payment = {
  id: string;
  payment_date: string;
  direction: Direction;
  amount: number;
  method: string | null;
  reference: string | null;
  notes: string | null;
  invoice_id: string | null;
  purchase_id: string | null;
  /** Set once the receipts database update has been run. */
  receipt_no?: string | null;
  created_at: string;
};

export type PurchaseSummary = {
  id: string;
  purchase_no: string;
  purchase_date: string;
  supplier_id: string | null;
  supplier_name: string | null;
  site_location: string | null;
  mineral_id: string;
  mineral_name: string;
  quantity_kg: number;
  purchase_amount: number;
  transport_cost: number;
  other_costs: number;
  total_cost: number;
  paid: number;
  balance: number;
  notes: string | null;
  voided_at: string | null;
  void_reason: string | null;
  created_at: string;
  lot_id: string | null;
  lot_no: string | null;
};

/** The heading printed on each kind of document. */
export const invoiceTitles: Record<InvoiceKind, string> = {
  separation_fee: "Invoice",
  buyout_settlement: "Settlement statement",
  raw_purchase: "Purchase statement",
  sale: "Sales invoice",
  investment: "Investment invoice",
  investor_statement: "Investor statement",
  custom: "Invoice",
};

export const invoiceKindLabels: Record<InvoiceKind, string> = {
  separation_fee: "Separation fee",
  buyout_settlement: "Buy-out",
  raw_purchase: "Raw ore purchase",
  sale: "Sale",
  investment: "Investment",
  investor_statement: "Investor statement",
  custom: "Other",
};

export const invoiceStatusLabels: Record<InvoiceStatus, string> = {
  draft: "Draft",
  issued: "Unpaid",
  part_paid: "Part paid",
  paid: "Paid",
  void: "Void",
};

export const invoiceStatusTone: Record<InvoiceStatus, "neutral" | "info" | "ok" | "warn" | "danger"> = {
  draft: "neutral",
  issued: "warn",
  part_paid: "info",
  paid: "ok",
  void: "danger",
};

export const methodLabels: Record<string, string> = {
  transfer: "Bank transfer",
  cash: "Cash",
  pos: "POS",
  cheque: "Cheque",
  other: "Other",
};

export type Staff = {
  id: string;
  full_name: string;
  job_title: string | null;
  phone: string | null;
  other_phones?: string[] | null;
  bank_accounts?: { bank: string; account_number: string; account_name: string }[] | null;
  monthly_salary: number;
  start_date: string | null;
  active: boolean;
  notes: string | null;
};

export type SalaryPayment = {
  id: string;
  staff_id: string;
  /** First day of the month the pay is for. */
  period: string;
  kind: "salary" | "advance" | "bonus";
  amount: number;
  payment_date: string;
  method: string;
  reference: string | null;
  notes: string | null;
  voided_at: string | null;
  created_at: string;
};

export type LabourEntry = {
  id: string;
  work_date: string;
  worker_name: string;
  phone: string | null;
  task: string;
  lot_id: string | null;
  time_in: string | null;
  time_out: string | null;
  amount: number;
  method: string;
  reference: string | null;
  notes: string | null;
  /** Who handed over the money. Set once the "paid by" database update has been run. */
  paid_by?: string | null;
  /** Paid by the tonne: the tonnes and the rate used. Empty for a fixed amount. */
  tonnes?: number | null;
  rate_per_tonne?: number | null;
  logged_at: string;
  voided_at: string | null;
};

export const salaryKindLabels: Record<SalaryPayment["kind"], string> = { salary: "Salary", advance: "Advance", bonus: "Bonus" };

/** The name of a document. A free-form invoice that pays money out is a payment request. */
export function invoiceTitle(inv: { kind: keyof typeof invoiceTitles; direction?: "in" | "out" }) {
  return inv.kind === "custom" && inv.direction === "out" ? "Payment request" : invoiceTitles[inv.kind];
}

export type ReturnType = "fixed_rate" | "profit_share";
export type RatePeriod = "per_week" | "per_month" | "per_annum" | "whole_term";
export type PayoutFrequency = "weekly" | "monthly" | "at_maturity";

export type InvestmentSummary = {
  id: string;
  investment_no: string;
  investor_id: string;
  investor_name: string;
  amount: number;
  start_date: string;
  end_date: string | null;
  purpose: string | null;
  return_type: ReturnType;
  rate_pct: number | null;
  rate_period: RatePeriod | null;
  profit_share_pct: number | null;
  payout_frequency: PayoutFrequency;
  status: "active" | "matured" | "closed" | "void";
  notes: string | null;
  voided_at: string | null;
  invoice_id: string | null;
  invoice_no: string | null;
  /** Money the investor has actually paid in. */
  paid_in: number;
  /** Principal handed back to the investor. */
  principal_back: number;
  payouts_paid: number;
  payouts_total: number;
  /** Payouts whose date has passed and are not fully paid. */
  due_now: number;
  next_due: string | null;
  /** Flexible agreements only: a rough figure noted at the start. Set once the latest database update has been run. */
  estimated_profit?: number | null;
  /** Which plan it was taken under. Empty on agreements made before plans were added. */
  plan?: "fixed" | "profit_share" | "flexible" | null;
  term_months?: number | null;
  wht_pct?: number | null;
};

export type Dividend = {
  id: string;
  investment_id: string;
  period_start: string;
  period_end: string;
  due_date: string;
  amount_due: number;
  status: "due" | "paid" | "void";
  notes: string | null;
};

export const ratePeriodLabels: Record<RatePeriod, string> = { per_week: "a week", per_month: "a month", per_annum: "a year", whole_term: "for the whole term" };
export const frequencyLabels: Record<PayoutFrequency, string> = { weekly: "Weekly", monthly: "Monthly", at_maturity: "Once, at the end" };

/** "40% a year for 6 months, paid once, at the end" or "Profit sharing: share announced when profit is declared". */
export function returnTerms(i: Pick<InvestmentSummary, "return_type" | "rate_pct" | "rate_period" | "profit_share_pct" | "payout_frequency" | "plan" | "term_months">) {
  const when = `paid ${frequencyLabels[i.payout_frequency].toLowerCase()}`;
  const term = i.term_months ? ` for ${i.term_months} ${i.term_months === 1 ? "month" : "months"}` : "";
  if (i.plan === "flexible") return `Flexible${term}: rate set by market forces, high risk, high reward`;
  if (i.plan === "profit_share" && i.profit_share_pct == null) return `Profit sharing${term}: share announced when profit is declared`;
  if (i.return_type === "fixed_rate") return `${Number(i.rate_pct)}% ${ratePeriodLabels[i.rate_period ?? "per_month"]}${term}, ${when}`;
  // No share fixed: a flexible agreement, settled when the actual profit is known.
  if (i.profit_share_pct == null) return "Flexible: profit recorded when it is known";
  return `${Number(i.profit_share_pct)}% of the profit, ${when}`;
}

export type Expense = {
  id: string;
  expense_date: string;
  category: string;
  description: string | null;
  amount: number;
  lot_id: string | null;
  paid_to: string | null;
  method?: string | null;
  reference?: string | null;
  voided_at: string | null;
  void_reason?: string | null;
  created_at: string;
};

/** One rise or fall in Wendish stock, and why. */
export type StockMovement = {
  moved_on: string;
  moved_at: string | null;
  mineral_id: string;
  mineral_name: string;
  kg: number;
  kind: "bought" | "bought_raw_from_customer" | "into_separation" | "from_separation" | "bought_from_customer" | "sold" | "adjusted";
  lot_id: string | null;
  lot_no: string | null;
  own_goods: boolean | null;
  sale_id: string | null;
  sale_no: string | null;
  party_name: string | null;
  note: string | null;
};

export const movementLabels: Record<StockMovement["kind"], string> = {
  bought: "Bought",
  bought_raw_from_customer: "Bought raw from a customer",
  into_separation: "Went into separation",
  from_separation: "Came out of separation",
  bought_from_customer: "Bought from a customer",
  sold: "Sold",
  adjusted: "Adjusted",
};

/** Goods a customer has in the shed until they collect them. */
export type CustomerStock = {
  lot_id: string;
  lot_no: string | null;
  customer_id: string | null;
  customer_name: string | null;
  state: "raw" | "separated";
  mineral_id: string;
  mineral_name: string;
  kg: number;
  since: string;
};

/** Where a delivery's pages live: customers' goods under Goods in, Wendish's own under Purchases. */
export function goodsHref(lot: { id: string; source: LotSource }, tail = "") {
  return `${lot.source === "own_purchase" ? "/purchases" : "/lots"}/${lot.id}${tail}`;
}
