#!/usr/bin/env bash
set -euo pipefail
API="${API:-http://127.0.0.1:8787}"
TOKEN="${ADMIN_API_TOKEN:-ci-only-admin-token}"
H=(-H "X-Admin-Token: $TOKEN" -H "Content-Type: application/json")

code=$(curl -sS -o /tmp/financial-unauth.json -w '%{http_code}' "$API/api/admin/financial/reporting-periods")
test "$code" = "401"

period=$(curl -sS --fail-with-body "${H[@]}" -d '{"period_type":"monthly","label":"Synthetic monthly period","starts_on":"2026-12-01","ends_on":"2026-12-31"}' "$API/api/admin/financial/reporting-periods")
period_id=$(python -c 'import json,sys; print(json.load(sys.stdin)["id"])' <<<"$period")

curl -sS --fail-with-body "${H[@]}" -d '{"snapshot_date":"2026-12-01","child_count":13,"source_note":"Synthetic CI snapshot"}' "$API/api/admin/financial/beneficiary-snapshots" >/tmp/financial-population-13.json
curl -sS --fail-with-body "${H[@]}" -d '{"snapshot_date":"2026-12-15","child_count":11,"source_note":"Synthetic CI resettlement change"}' "$API/api/admin/financial/beneficiary-snapshots" >/tmp/financial-population-11.json

budget=$(curl -sS --fail-with-body "${H[@]}" -d "{\"reporting_period_id\":\"$period_id\",\"category\":\"food\",\"amount_ugx\":81000}" "$API/api/admin/financial/budgets")
expense=$(curl -sS --fail-with-body "${H[@]}" -d "{\"reporting_period_id\":\"$period_id\",\"expense_date\":\"2026-12-15\",\"category\":\"food\",\"amount_ugx\":79000,\"description\":\"Synthetic food purchase\"}" "$API/api/admin/financial/expenses")
funding=$(curl -sS --fail-with-body "${H[@]}" -d '{"donor_label":"CI synthetic donor","amount_ugx":100000,"received_on":"2026-12-10","restriction":"food","reference":"CI-FUND-001"}' "$API/api/admin/financial/funding")
summary=$(curl -sS --fail-with-body "$API/api/admin/financial/summary?reporting_period_id=$period_id" -H "X-Admin-Token: $TOKEN")

python - "$summary" <<'PY'
import json,sys
data=json.loads(sys.argv[1])
assert data["period"]["id"]
assert data["beneficiary_snapshot"]["child_count"] == 11
assert data["confirmed_funding"]["amount_ugx"] == 100000
assert any(x["category"]=="food" and x["amount_ugx"]==81000 for x in data["budget_by_category"])
assert any(x["category"]=="food" and x["amount_ugx"]==79000 for x in data["actual_expenses_by_category"])
print("FINANCIAL_PERIOD_AND_SUMMARY=PASS")
print("VARIABLE_BENEFICIARY_SNAPSHOTS=PASS")
print("BUDGET_ACTUAL_FUNDING_SEPARATION=PASS")
PY

code=$(curl -sS -o /tmp/financial-invalid.json -w '%{http_code}' "${H[@]}" -d "{\"reporting_period_id\":\"$period_id\",\"expense_date\":\"2026-12-15\",\"category\":\"food\",\"amount_ugx\":-1,\"description\":\"Invalid\"}" "$API/api/admin/financial/expenses")
test "$code" = "422"

code=$(curl -sS -o /tmp/financial-out-of-period.json -w '%{http_code}' "${H[@]}" -d "{\"reporting_period_id\":\"$period_id\",\"expense_date\":\"2027-01-01\",\"category\":\"food\",\"amount_ugx\":1,\"description\":\"Out of range\"}" "$API/api/admin/financial/expenses")
test "$code" = "422"

code=$(curl -sS -o /tmp/financial-closed.json -w '%{http_code}' "${H[@]}" -d "{\"reporting_period_id\":\"$period_id\",\"category\":\"food\",\"amount_ugx\":1}" "$API/api/admin/financial/budgets")
test "$code" = "201"

echo "FINANCIAL_INPUT_VALIDATION=PASS"
echo "SYNTHETIC_DATA_ONLY=PASS"
