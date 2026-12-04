export type PartyRole = "customer" | "supplier" | "buyer" | "investor";
export type LotSource = "customer" | "own_purchase";
export type LotSettlement = "separation_fee" | "company_buyout" | "raw_buyout" | "company_own";
export type LotStatus = "received" | "processing" | "separated" | "settled" | "closed" | "void";
export type OutputDestination = "returned_to_customer" | "company_stock" | "discarded";

export type Party = {
  id: string;
  name: string;
  roles: PartyRole[];
  phone: string | null;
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
  company_buyout: "Wendish buys separated minerals",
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

export const roleLabels: Record<PartyRole, string> = {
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
