# LeadPulse AI — Financial Reconciliation Report

**Workspace Verified:** `Ac wala` (`6b58813f-b23d-4630-8743-81bf3d680c3e`)

## Live Supabase SQL vs. Production Dashboard Comparison

| Metric | Direct Supabase Query | Production Dashboard (`/app/dashboard`) | Match |
|---|---:|---:|:---:|
| Total Leads | `14` | `14` | **EXACT** |
| Open Pipeline (Estimated: New, Contacted, Qualified) | `₹1,28,000` | `₹1,28,000` | **EXACT** |
| Confirmed Deal Value (Converted only) | `₹97,200` | `₹97,200` | **EXACT** |
| Amount Collected (Verified `paid` ledger) | `₹65,200` | `₹65,200` | **EXACT** |
| Outstanding Balance (`Confirmed - Collected`) | `₹32,000` | `₹32,000` | **EXACT** |
| Payment Collection Progress | `67.08%` | `67.08%` | **EXACT** |
| Breakdown — Cash | `₹15,000` | `₹15,000` | **EXACT** |
| Breakdown — UPI | `₹8,200` | `₹8,200` | **EXACT** |
| Breakdown — Bank transfer | `₹42,000` | `₹42,000` | **EXACT** |

## Verification Queue & Ledger Integrity
- **Approved Verification (`e3dfec5a-...`):** `₹5,000` UPI corresponds to 1 verified ledger payment (`judge_pay_wg_upi`); double-approval prevented by atomic RPC.
- **Pending Verification (`5404ff6f-...`):** `₹5,000` (`SAMPLE-NOT-REAL-9911`) is **excluded** from `Amount Collected` (`₹65,200`) until owner approval.
- **Isolated E2E Fixture (`tests/e2e/authenticated-multi-tenant.spec.ts`):** Also verified `₹24,000` deal with `₹5,000` Cash + `₹5,000` UPI displays `₹24,000` confirmed, `₹10,000` collected, and `₹14,000` outstanding.
