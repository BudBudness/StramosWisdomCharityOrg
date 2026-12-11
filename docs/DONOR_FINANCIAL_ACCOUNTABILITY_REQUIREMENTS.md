# Donor Financial Accountability Requirements

## Purpose and scope

Stramos is a charity financial-accountability and donor-transparency platform. It must help Stramos demonstrate to donors, funders, sponsors and other stakeholders:

- the population supported during a defined reporting period;
- the funds and in-kind support received;
- the expenditure incurred and its purpose;
- the evidence supporting recorded receipts and expenditure; and
- the reconciliation of funding, expenditure and remaining balances.

This is not an online orphanage-management system. Do not build daily care, feeding-supervision, staff-attendance, household-management or other operational workflow modules.

## Variable beneficiary population

The number of children supported changes over time as children enter the home or are resettled with their families. A count of 13 in the supplied budget is a point-in-time planning/reporting quantity, not a permanent system constant.

Requirements:

- Store dated aggregate beneficiary-count snapshots for reporting periods.
- Never hardcode 13 as the current or historical population.
- Do not require identifiable child records to produce aggregate donor reports.
- Preserve historical counts and closed reporting periods when the current population changes.
- Calculate per-child/per-beneficiary costs only against the relevant period's recorded population and state the denominator used.
- Do not rewrite historical reports when a child is resettled or the population changes.

## Corrected expenditure baseline from supplied handwritten records

Currency: UGX. These figures are transcription and arithmetic corrections from the supplied photographs, not verified bank transactions or receipts.

### Daily food

| Item | Quantity | Amount (UGX) |
|---|---:|---:|
| Posho | 6 kg | 18,000 |
| Bananas | 1 bunch | 20,000 |
| Irish potatoes | Small basin | 10,000 |
| Rice | 2 kg | 8,000 |
| Beans | 3 kg | 12,000 |
| Greens | 3 bundles | 3,000 |
| Charcoal | 1 basin | 10,000 |
| **Correct arithmetic total** | | **81,000** |

The handwritten total says UGX 86,000. The seven listed line items sum to UGX 81,000, so the recorded total is corrected to UGX 81,000 for this baseline. The unexplained UGX 5,000 difference is retained as a source discrepancy note; do not create an unlisted item to force the handwritten total.

### Weekly household supplies

| Item | Quantity | Amount (UGX) |
|---|---:|---:|
| Salt | 2 packets | 2,000 |
| Soap | 1 bar | 7,000 |
| Vaseline | 1 large tin | 5,000 |
| Liquid soap | 5 litres | 15,000 |
| Shoe polish | 1 tin | 5,000 |
| Toothpaste | Not specified | 10,000 |
| Toothbrushes | 20 | 20,000 |
| Bathing soap | Geisha (2) | 10,000 |
| Onions | Not specified | 5,000 |
| Tomatoes | 1 small basin | 10,000 |
| **Total** | | **89,000** |

### Monthly fixed expenses

| Item | Quantity / period | Amount (UGX) |
|---|---|---:|
| Rent | 1 month | 650,000 |
| Electricity | Monthly | 20,000 |
| Water | Monthly bill | 35,000 |
| **Total** | | **705,000** |

### Education expenditure per child per school term

| Item | Amount per child (UGX) |
|---|---:|
| School fees | 180,000 |
| Breakfast | 30,000 |
| Lunch | 80,000 |
| Books | 36,000 |
| Uniforms (all) | 70,000 |
| Shoes (2 pairs) | 40,000 |
| Pens and pencils | 15,000 |
| File | 2,000 |
| Bag | 15,000 |
| **Correct total per child** | **468,000** |

For the 13 children stated in the supplied record, the corrected term total is **UGX 6,084,000** (UGX 468,000 × 13). The handwritten per-child total of UGX 373,000 and aggregate total of UGX 4,849,000 do not equal the sum of the listed line items and are superseded for arithmetic purposes. The 13-child multiplier applies only to that stated snapshot; future and historical reporting must use the actual count recorded for each period.

## Financial data boundaries

Keep these concepts distinct:

1. **Budget** — an approved or recorded estimate for a defined period.
2. **Actual expense** — an incurred expense supported by a transaction record.
3. **Funding received** — a confirmed donation, grant, sponsorship or other contribution; a public donation intent is not proof of receipt.
4. **Allocation** — the assignment of received funding to a purpose or restriction.
5. **Evidence** — receipt, invoice, payment confirmation or other supporting document.
6. **Balance** — derived from confirmed receipts, allocations and actual expenditure; never treat an estimate as cash.

A budget entry must not be presented as proof that money was spent. A donation intent must not be presented as money received. Preserve source, date, reporting period, currency, amount, creator and audit timestamps for financial records.

## Reporting requirements

Reports must support daily, weekly, monthly and school-term periods as applicable. They must show:

- opening and closing dates;
- aggregate beneficiary count applicable to the period;
- budgeted versus actual expenditure by category;
- confirmed funding received and any donor restrictions;
- expenditure supported by evidence and expenditure awaiting evidence;
- unallocated and remaining restricted/unrestricted balances; and
- explicit reconciliation exceptions.

Closed historical periods must remain reproducible. Corrections must be recorded with an audit trail rather than silently overwriting the original value or evidence.

## Implementation constraints

- Keep the existing Stramos application and its public-facing volunteer, partner, donation-intent and outreach capabilities unless a separate verified need requires a change.
- Implement financial accountability in the Cloudflare Worker + D1 migration path; do not introduce a parallel database or a second application backend.
- Use versioned D1 migrations. Do not rely on SQLAlchemy `create_all()` as the migration strategy for the Cloudflare runtime.
- Protect all financial writes and donor-sensitive records behind administrative authorization. Public endpoints must not expose individual donor, beneficiary or transaction data.
- Do not expose identifiable child information in donor reports. Use aggregate counts and appropriately minimized evidence.
- Store evidence as controlled references (for example, private object-storage keys); do not make receipts or sensitive documents publicly accessible by default.
- Use parameterized SQL, strict input validation, explicit CORS allowlists, and abuse controls.
- No production deployment, production data migration, or real payment execution is authorized by this requirements document.

## Acceptance criteria

1. The system can record a changing aggregate beneficiary count for each reporting period without hardcoding a fixed number.
2. It can record budgets separately from actual expenses.
3. It can record confirmed funding separately from donation intents.
4. It can associate actual expenses with categories, dates, periods and evidence references.
5. It can represent donor restrictions and track allocations without double-counting funds.
6. It can generate reproducible donor-facing summaries with period-specific beneficiary denominators.
7. It preserves historical values and provides an auditable correction trail.
8. Automated tests cover arithmetic examples above, period boundaries, changing beneficiary counts, access control, invalid amounts, funding/expense reconciliation and evidence access boundaries.
9. Staging verification uses synthetic data only and does not create or alter production Cloudflare resources.
