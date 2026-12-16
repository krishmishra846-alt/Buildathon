export type LeadSource = "telegram" | "manual" | "csv" | "website" | "whatsapp_future";
export type LeadStatus = "New" | "Contacted" | "Qualified" | "Converted" | "Lost";
export type ScoreBand = "Hot" | "Warm" | "Cold";
export type UrgencyLevel = "immediate" | "this_week" | "this_month" | "exploring";
export type AgentMode = "ai" | "human";
export type ConversationStatus = "open" | "resolved" | "archived";
export type MessageDirection = "inbound" | "outbound";
export type SenderType = "customer" | "ai" | "owner" | "automation" | "human" | "system";
export type PaymentMethod = "Cash" | "UPI" | "Bank transfer" | "Card" | "Other";
export type PaymentStatus =
  | "pending"
  | "partially_paid"
  | "paid"
  | "overdue"
  | "failed"
  | "refunded";
export type InstallmentStatus = "pending" | "partially_paid" | "paid" | "overdue";

export interface ScoreBreakdown {
  purchase_intent: number; // 0-30
  urgency: number; // 0-20
  budget_fit: number; // 0-20
  engagement: number; // 0-20
  information_completeness: number; // 0-10
  evidence?: string[];
  model_note?: string;
}

export interface Business {
  id: string;
  owner_id: string | null;
  name: string;
  industry: string;
  services: string[];
  target_customers: string | null;
  location: string | null;
  preferred_language: string;
  preferred_tone: string;
  typical_min_value: number;
  typical_max_value: number;
  currency: string;
  entry_token: string | null;
  is_demo: boolean;
  is_system_managed?: boolean;
  is_active?: boolean;
  created_at: string;
  updated_at: string;
}

export interface Lead {
  id: string;
  business_id: string;
  full_name: string;
  phone: string | null;
  email: string | null;
  telegram_username: string | null;
  telegram_user_id: string | null;
  source: LeadSource;
  service_interest: string;
  notes: string | null;
  location: string | null;
  urgency: UrgencyLevel | null;
  timeline: string | null;
  stated_budget: string | null;
  estimated_value: number;
  initial_estimated_value?: number | null;
  quoted_amount?: number | null;
  final_deal_value?: number | null;
  discount_amount?: number | null;
  discount_reason?: string | null;
  payment_status?: PaymentStatus | null;
  payment_notifications_consent?: boolean;
  status: LeadStatus;
  lead_score: number;
  score_band: ScoreBand;
  score_breakdown: ScoreBreakdown;
  ai_summary: string | null;
  recommended_action: string | null;
  is_demo: boolean;
  next_follow_up_at: string | null;
  last_contacted_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface LeadActivity {
  id: string;
  business_id: string;
  lead_id: string;
  activity_type: string;
  title: string;
  description: string | null;
  metadata: Record<string, unknown>;
  created_at: string;
}

export interface IntakeState {
  step?: string;
  service_interest?: string | null;
  problem_description?: string | null;
  urgency?: UrgencyLevel | null;
  location?: string | null;
  budget?: string | null;
  customer_name?: string | null;
  phone?: string | null;
  human_requested?: boolean;
  lead_created?: boolean;
  awaiting_payment_proof?: {
    lead_id: string;
    installment_id?: string | null;
    step?: "amount" | "method" | "utr" | "screenshot";
    claimed_amount?: number;
    payment_method?: PaymentMethod;
    transaction_reference?: string;
  } | null;
}

export interface Conversation {
  id: string;
  business_id: string;
  lead_id: string | null;
  channel: "telegram" | "whatsapp";
  external_chat_id: string;
  external_user_id: string | null;
  external_username: string | null;
  customer_name: string | null;
  agent_mode: AgentMode;
  status: ConversationStatus;
  intake_state: IntakeState;
  unread_count: number;
  last_message_at: string;
  created_at: string;
  updated_at: string;
  lead?: Lead | null;
}

export interface ConversationMessage {
  id: string;
  business_id: string;
  conversation_id: string;
  direction: MessageDirection;
  sender_type: SenderType;
  content: string;
  external_message_id: string | null;
  external_update_id: number | null;
  delivery_status: "received" | "sent" | "failed" | "pending";
  metadata: Record<string, unknown>;
  created_at: string;
}

export interface FollowUpDraft {
  id: string;
  business_id: string;
  lead_id: string;
  channel: "telegram" | "whatsapp" | "phone" | "email";
  message_text: string;
  status: "pending" | "sent" | "completed" | "cancelled";
  due_at: string;
  completed_at: string | null;
  created_at: string;
  updated_at: string;
  lead?: Lead | null;
}

export interface CampaignDraft {
  id: string;
  business_id: string;
  service_name: string;
  campaign_goal: string;
  target_audience: string;
  offer_details: string | null;
  platform: string;
  language: string;
  tone: string;
  generated_content: {
    instagram_caption?: string;
    facebook_post?: string;
    whatsapp_message?: string;
    headlines?: string[];
    ctas?: string[];
    schedule_suggestions?: string[];
  };
  created_at: string;
  updated_at: string;
}

export interface ChannelConnection {
  id: string;
  business_id: string;
  channel: "telegram" | "whatsapp";
  account_name: string | null;
  is_active: boolean;
  config_metadata: Record<string, unknown>;
  last_checked_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface PaymentRecord {
  id: string;
  business_id: string;
  lead_id: string;
  installment_id: string | null;
  amount: number;
  payment_method: PaymentMethod;
  payment_date: string;
  transaction_reference: string | null;
  status: PaymentStatus;
  notes: string | null;
  created_by: string | null;
  created_at: string;
}

export interface PaymentInstallment {
  id: string;
  business_id: string;
  lead_id: string;
  installment_number: number;
  due_date: string;
  amount_due: number;
  amount_paid: number;
  status: InstallmentStatus;
  notes: string | null;
  paid_at: string | null;
  created_at: string;
  lead?: Lead | null;
}

export interface BusinessPaymentSettings {
  id: string;
  business_id: string;
  upi_enabled: boolean;
  upi_id: string | null;
  upi_payee_name: string | null;
  upi_qr_path: string | null;
  include_upi_in_reminders: boolean;
  attach_upi_qr_in_reminders: boolean;
  bank_enabled: boolean;
  bank_account_holder: string | null;
  bank_name: string | null;
  bank_account_number: string | null;
  bank_ifsc_code: string | null;
  bank_branch: string | null;
  bank_account_type: string | null;
  include_bank_in_reminders: boolean;
  auto_reminders_enabled: boolean;
  final_thank_you_enabled: boolean;
  overdue_reminders_enabled: boolean;
  reminder_time: string;
  timezone: string;
  created_at: string;
  updated_at: string;
}

export interface PaymentReminderLog {
  id: string;
  business_id: string;
  lead_id: string;
  installment_id: string | null;
  reminder_date: string;
  reminder_type: string;
  channel: string;
  status: "pending" | "sent" | "failed" | "skipped" | "cancelled";
  telegram_message_id: string | null;
  sent_at: string | null;
  error_message: string | null;
  retry_count: number;
  created_at: string;
}

export interface PaymentVerificationEvidence {
  id: string;
  verification_request_id: string;
  business_id: string;
  storage_bucket: string;
  storage_path: string;
  original_filename: string;
  mime_type: string;
  file_size: number;
  telegram_file_id: string;
  created_at: string;
  signedUrl?: string | null;
}

export interface PaymentAuditLog {
  id: string;
  business_id: string;
  lead_id: string;
  verification_request_id: string | null;
  payment_id: string | null;
  event_type: string;
  actor_type: "customer" | "owner" | "system";
  actor_id: string | null;
  details: Record<string, unknown>;
  created_at: string;
}

export interface PaymentVerificationRequest {
  id: string;
  business_id: string;
  lead_id: string;
  installment_id: string | null;
  conversation_id: string | null;
  telegram_chat_id: string | null;
  telegram_user_id?: string | null;
  payment_method?: PaymentMethod | null;
  transaction_reference: string | null;
  screenshot_file_id: string | null;
  screenshot_storage_path: string | null;
  claimed_amount: number | null;
  status: "pending_verification" | "approved" | "rejected" | "cancelled";
  rejection_reason?: string | null;
  reviewed_by: string | null;
  reviewed_at: string | null;
  notes: string | null;
  created_at: string;
  lead?: Lead | null;
  installment?: PaymentInstallment | null;
  evidence?: PaymentVerificationEvidence[];
}

export interface DealThankYouLog {
  id: string;
  business_id: string;
  lead_id: string;
  notification_type: string;
  channel: string;
  status: "sent" | "failed";
  sent_at: string;
  telegram_message_id: string | null;
  error_message: string | null;
  created_at: string;
}
