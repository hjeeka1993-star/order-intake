export type StepParticipantIds = {
  agentId: string;
  techId: string;
};

export type ServiceabilityDraft = {
  address: string;
  market: string;
} & StepParticipantIds;

export type ContactDraft = {
  phone: string;
  email: string;
  callbackPreference: 'phone' | 'email' | 'none';
  marketingOptIn: boolean;
  socialHandles: string;
};

export type PlanDraft = {
  planId: string;
  name: string;
  speedMbps: number;
};

export type FulfillmentDraft = {
  // Stored as UTC iso date string (YYYY-MM-DD interpreted as UTC by JS).
  installDateUtcIso: string;
  slotId: string;
  slotStartUtcIso: string;
  slotEndUtcIso: string;
  waitlist: boolean;
  specialInstructions: string;
};

export type ProductOrder = {
  orderId: string;
  description: string;
  status: string;
};

export type WorkOrder = {
  workOrderId: string;
  jobType: 'ResDropInstall';
  region: string;
  slotId: string;
  status: string;
  techId: string;
};

export type OrderDraft = {
  serviceability: ServiceabilityDraft | null;
  contact: ContactDraft | null;
  plan: PlanDraft | null;
  fulfillment: FulfillmentDraft | null;
  productOrders: ProductOrder[];
  workOrders: WorkOrder[];
};

