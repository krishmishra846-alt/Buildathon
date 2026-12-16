import { describe, expect, it } from "vitest";
import {
  formatFinalThankYouMessage,
  formatPaymentReminderMessage,
  getDateInTimezone,
  getReminderTypeForDueDate,
} from "@/lib/payments/reminders";
import { calculateDealFinancials } from "@/lib/metrics/payments";

describe("Automated Payment Reminders, Proof & Final Thank-You (Scenarios A-F)", () => {
  it("Scenario A: formats ₹24,000 deal, ₹5,000 received, ₹19,000 remaining, next installment ₹5,000 due 27 Jan 2027 with UPI & Bank details", () => {
    const msg = formatPaymentReminderMessage({
      customerName: "Whiteghost",
      businessName: "Ac wala",
      serviceInterest: "Split AC Installation",
      currency: "INR",
      finalDealValue: 24000,
      amountCollected: 5000,
      outstandingBalance: 19000,
      installment: {
        installment_number: 2,
        amount_due: 5000,
        amount_paid: 0,
        due_date: "2027-01-27",
      },
      settings: {
        upi_enabled: true,
        include_upi_in_reminders: true,
        upi_id: "acwala@upi",
        bank_enabled: true,
        include_bank_in_reminders: true,
        bank_account_holder: "Ac wala Services",
        bank_name: "HDFC Bank",
        bank_account_number: "1234567890",
        bank_ifsc_code: "HDFC0001234",
      },
    });

    expect(msg).toContain("Hi Whiteghost!");
    expect(msg).toContain("Split AC Installation");
    expect(msg).toContain("24,000");
    expect(msg).toContain("5,000");
    expect(msg).toContain("19,000");
    expect(msg).toContain("Next Installment (#2)");
    expect(msg).toContain("27 January 2027");
    expect(msg).toContain("UPI ID: acwala@upi");
    expect(msg).toContain("IFSC: HDFC0001234");
  });

  it("Scenario A2: omits unconfigured/disabled UPI and Bank sections", () => {
    const msg = formatPaymentReminderMessage({
      customerName: "Whiteghost",
      businessName: "Ac wala",
      serviceInterest: "Split AC Installation",
      currency: "INR",
      finalDealValue: 24000,
      amountCollected: 5000,
      outstandingBalance: 19000,
      settings: {
        upi_enabled: false,
        bank_enabled: false,
      },
    });

    expect(msg).not.toContain("UPI ID:");
    expect(msg).not.toContain("Bank Details:");
  });

  it("Scenario B: schedules daily reminders strictly from D-4 through D0 in business timezone", () => {
    expect(getReminderTypeForDueDate("2027-01-27", "2027-01-22", false)).toBeNull();
    expect(getReminderTypeForDueDate("2027-01-27", "2027-01-23", false)).toBe("D-4");
    expect(getReminderTypeForDueDate("2027-01-27", "2027-01-24", false)).toBe("D-3");
    expect(getReminderTypeForDueDate("2027-01-27", "2027-01-25", false)).toBe("D-2");
    expect(getReminderTypeForDueDate("2027-01-27", "2027-01-26", false)).toBe("D-1");
    expect(getReminderTypeForDueDate("2027-01-27", "2027-01-27", false)).toBe("D0");
    expect(getReminderTypeForDueDate("2027-01-27", "2027-01-28", true)).toBe("overdue");
    expect(getReminderTypeForDueDate("2027-01-27", "2027-01-28", false)).toBeNull();
  });

  it("Scenario C: partial installment payment updates remaining installment balance in next reminder", () => {
    const msg = formatPaymentReminderMessage({
      customerName: "Whiteghost",
      businessName: "Ac wala",
      serviceInterest: "Split AC Installation",
      currency: "INR",
      finalDealValue: 24000,
      amountCollected: 7000,
      outstandingBalance: 17000,
      installment: {
        installment_number: 2,
        amount_due: 5000,
        amount_paid: 2000, // ₹3,000 remaining on installment #2
        due_date: "2027-01-27",
      },
      settings: null,
    });

    expect(msg).toContain("Next Installment (#2): ₹3,000");
    expect(msg).toContain("Remaining Balance: ₹17,000");
  });

  it("Scenario D: formats final thank-you message when deal is fully paid", () => {
    const fin = calculateDealFinancials(
      { estimated_value: 24000, final_deal_value: 24000 },
      [
        {
          id: "p1",
          business_id: "b1",
          lead_id: "l1",
          installment_id: null,
          amount: 19000,
          payment_method: "UPI",
          payment_date: "2027-01-20T10:00:00Z",
          transaction_reference: "UTR1",
          status: "paid",
          notes: null,
          created_by: null,
          created_at: "2027-01-20T10:00:00Z",
        },
        {
          id: "p2",
          business_id: "b1",
          lead_id: "l1",
          installment_id: null,
          amount: 5000,
          payment_method: "UPI",
          payment_date: "2027-01-27T10:00:00Z",
          transaction_reference: "UTR2",
          status: "paid",
          notes: null,
          created_by: null,
          created_at: "2027-01-27T10:00:00Z",
        },
      ],
      []
    );

    expect(fin.outstandingBalance).toBe(0);
    expect(fin.derivedPaymentStatus).toBe("paid");

    const ty = formatFinalThankYouMessage({
      customerName: "Whiteghost",
      businessName: "Ac wala",
      serviceInterest: "Split AC Installation",
      currency: "INR",
      finalPaymentAmount: 5000,
      finalDealValue: fin.finalDealValue,
      amountCollected: fin.amountCollected,
    });

    expect(ty).toContain("🎉 Thank You, Whiteghost!");
    expect(ty).toContain("final payment of ₹5,000");
    expect(ty).toContain("Total Deal Amount: ₹24,000");
    expect(ty).toContain("Total Received: ₹24,000");
    expect(ty).toContain("Outstanding Balance: ₹0");
  });

  it("respects Asia/Kolkata timezone conversion for daily scheduler", () => {
    // 2027-01-26T20:00:00Z is 2027-01-27 01:30 AM IST
    const utcDate = new Date("2027-01-26T20:00:00.000Z");
    expect(getDateInTimezone(utcDate, "Asia/Kolkata")).toBe("2027-01-27");
  });
});
