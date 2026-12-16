import { z } from "zod";

export const onboardingSchema = z.object({
  name: z.string().min(2, "Business name must be at least 2 characters"),
  industry: z.string().min(2, "Please select or enter an industry"),
  services: z.string().min(2, "Enter at least one service (comma-separated)"),
  target_customers: z.string().min(2, "Describe your target customers"),
  typical_min_value: z.coerce.number().min(0, "Minimum deal value must be 0 or more"),
  typical_max_value: z.coerce.number().min(1, "Maximum deal value must be greater than 0"),
  currency: z.string().min(1, "Select a currency"),
  preferred_language: z.string().min(2, "Select a preferred language"),
  preferred_tone: z.string().min(2, "Select a preferred tone"),
  location: z.string().min(2, "Enter your primary service location"),
});

export type OnboardingInput = z.infer<typeof onboardingSchema>;

export const leadFormSchema = z.object({
  full_name: z.string().min(2, "Customer name is required"),
  phone: z.string().optional().nullable(),
  email: z.string().email("Invalid email").optional().or(z.literal("")).nullable(),
  telegram_username: z.string().optional().nullable(),
  source: z.enum(["telegram", "manual", "csv", "website", "whatsapp_future"]).default("manual"),
  service_interest: z.string().min(2, "Service interest is required"),
  notes: z.string().optional().nullable(),
  location: z.string().optional().nullable(),
  urgency: z.enum(["immediate", "this_week", "this_month", "exploring"]).optional().nullable(),
  timeline: z.string().optional().nullable(),
  stated_budget: z.string().optional().nullable(),
  estimated_value: z.coerce.number().min(0).default(0),
  status: z.enum(["New", "Contacted", "Qualified", "Converted", "Lost"]).default("New"),
  next_follow_up_at: z.string().optional().nullable(),
});

export type LeadFormInput = z.infer<typeof leadFormSchema>;

export const agentOutputSchema = z.object({
  reply_text: z.string().min(1),
  detected_intent: z.enum([
    "service_enquiry",
    "price_enquiry",
    "urgent_repair",
    "booking_request",
    "human_handover",
    "greeting",
    "general_question",
    "other",
  ]),
  service_interest: z.string().nullable().optional(),
  urgency: z.enum(["immediate", "this_week", "this_month", "exploring"]).nullable().optional(),
  location: z.string().nullable().optional(),
  budget: z.string().nullable().optional(),
  estimated_value: z.number().nullable().optional(),
  customer_name: z.string().nullable().optional(),
  phone: z.string().nullable().optional(),
  missing_fields: z.array(z.string()).default([]),
  lead_summary: z.string().nullable().optional(),
  ready_to_create_lead: z.boolean().default(false),
  request_human: z.boolean().default(false),
  recommended_action: z.string().nullable().optional(),
  purchase_intent_signal: z.number().min(0).max(30).optional(),
  engagement_signal: z.number().min(0).max(20).optional(),
  evidence: z.array(z.string()).optional(),
});

export type AgentStructuredOutput = z.infer<typeof agentOutputSchema>;

export const campaignInputSchema = z.object({
  service_name: z.string().min(2, "Service name is required"),
  campaign_goal: z.string().min(2, "Campaign goal is required"),
  target_audience: z.string().min(2, "Target audience is required"),
  offer_details: z.string().optional().default(""),
  platform: z.string().min(2, "Platform is required"),
  language: z.string().min(2, "Language is required"),
  tone: z.string().min(2, "Tone is required"),
});

export type CampaignInput = z.infer<typeof campaignInputSchema>;

export const editDealSchema = z.object({
  initial_estimated_value: z.coerce.number().min(0).optional(),
  quoted_amount: z.coerce.number().min(0, "Quoted amount must be 0 or more"),
  final_deal_value: z.coerce.number().min(0, "Final deal value must be 0 or more"),
  discount_reason: z.string().max(240).optional().nullable(),
});

export const recordPaymentSchema = z.object({
  amount: z.coerce.number().positive("Payment amount must be greater than 0"),
  payment_method: z.enum(["Cash", "UPI", "Bank transfer", "Card", "Other"]),
  payment_date: z.string().optional(),
  transaction_reference: z.string().max(120).optional().nullable(),
  status: z.enum(["paid", "partially_paid", "pending", "failed", "refunded"]).default("paid"),
  notes: z.string().max(500).optional().nullable(),
  installment_id: z.string().uuid().optional().nullable(),
});

export const installmentPlanSchema = z.object({
  installments: z
    .array(
      z.object({
        installment_number: z.coerce.number().int().min(1),
        due_date: z.string().min(8, "Due date is required"),
        amount_due: z.coerce.number().positive("Installment amount must be greater than 0"),
        notes: z.string().max(200).optional().nullable(),
      })
    )
    .min(1, "At least one installment is required"),
});
