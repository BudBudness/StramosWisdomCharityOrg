interface FinancialEnv { DB: D1Database; ADMIN_API_TOKEN: string; }

const CATEGORIES = ["food","household_supplies","rent","electricity","water","education","other"] as const;
const PERIOD_TYPES = ["daily","weekly","monthly","term","custom"] as const;
const jsonResponse = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", "x-content-type-options": "nosniff" } });
const text = (value: unknown, max: number): string | null =>
  typeof value === "string" && value.trim().length > 0 && value.trim().length <= max ? value.trim() : null;
const dateOnly = (value: unknown): string | null => {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const parsed = new Date(value + "T00:00:00Z");
  return Number.isNaN(parsed.valueOf()) || parsed.toISOString().slice(0,10) !== value ? null : value;
};
const positiveAmount = (value: unknown): number | null =>
  typeof value === "number" && Number.isSafeInteger(value) && value > 0 ? value : null;
async function isAdmin(request: Request, env: FinancialEnv): Promise<boolean> {
  const supplied = request.headers.get("x-admin-token") ?? "";
  const expected = env.ADMIN_API_TOKEN ?? "";
  if (!expected || supplied.length !== expected.length) return false;
  const a = new TextEncoder().encode(supplied), b = new TextEncoder().encode(expected);
  let diff = 0;
  for (let i=0;i<a.length;i++) diff |= a[i] ^ b[i];
  return diff === 0;
}
async function readBody(request: Request): Promise<Record<string, unknown> | null> {
  try { const body: unknown = await request.json(); return body && typeof body === "object" && !Array.isArray(body) ? body as Record<string,unknown> : null; }
  catch { return null; }
}
const id = () => crypto.randomUUID();

export async function handleFinancialRequest(request: Request, env: FinancialEnv, path: string): Promise<Response | null> {
  if (!path.startsWith("/api/admin/financial/")) return null;
  if (!(await isAdmin(request, env))) return jsonResponse({detail:"Unauthorized"},401);
  const method=request.method;
  try {
    if (path === "/api/admin/financial/reporting-periods" && method === "POST") {
      const b=await readBody(request); const type=text(b?.period_type,16); const label=text(b?.label,120);
      const start=dateOnly(b?.starts_on), end=dateOnly(b?.ends_on);
      if (!type || !(PERIOD_TYPES as readonly string[]).includes(type) || !label || !start || !end || start>end)
        return jsonResponse({detail:"Invalid reporting period"},422);
      const itemId=id();
      await env.DB.prepare("INSERT INTO reporting_periods (id,period_type,label,starts_on,ends_on) VALUES (?,?,?,?,?)")
        .bind(itemId,type,label,start,end).run();
      return jsonResponse({id:itemId,period_type:type,label,starts_on:start,ends_on:end,status:"open"},201);
    }
    if (path === "/api/admin/financial/reporting-periods" && method === "GET") {
      const result=await env.DB.prepare("SELECT * FROM reporting_periods ORDER BY starts_on DESC LIMIT 200").all();
      return jsonResponse(result.results ?? []);
    }
    if (path === "/api/admin/financial/beneficiary-snapshots" && method === "POST") {
      const b=await readBody(request); const snapshotDate=dateOnly(b?.snapshot_date);
      const count=b?.child_count;
      const note=b?.source_note===undefined || b?.source_note===null ? null : text(b.source_note,1000);
      if (!snapshotDate || typeof count!=="number" || !Number.isSafeInteger(count) || count<0 || (b?.source_note!=null && !note))
        return jsonResponse({detail:"Invalid beneficiary count snapshot"},422);
      const itemId=id();
      await env.DB.prepare("INSERT INTO beneficiary_count_snapshots (id,snapshot_date,child_count,source_note) VALUES (?,?,?,?)")
        .bind(itemId,snapshotDate,count,note).run();
      return jsonResponse({id:itemId,snapshot_date:snapshotDate,child_count:count,source_note:note},201);
    }
    if (path === "/api/admin/financial/beneficiary-snapshots" && method === "GET") {
      const result=await env.DB.prepare("SELECT id,snapshot_date,child_count,source_note,created_at FROM beneficiary_count_snapshots ORDER BY snapshot_date DESC,created_at DESC LIMIT 500").all();
      return jsonResponse(result.results ?? []);
    }
    if (path === "/api/admin/financial/budgets" && method === "POST") {
      const b=await readBody(request); const period=text(b?.reporting_period_id,36);
      const category=text(b?.category,40); const amount=positiveAmount(b?.amount_ugx);
      const description=b?.description===undefined || b?.description===null ? null : text(b.description,1000);
      if (!period || !category || !(CATEGORIES as readonly string[]).includes(category) || !amount || (b?.description!=null && !description))
        return jsonResponse({detail:"Invalid budget line"},422);
      const periodRow=await env.DB.prepare("SELECT id,status FROM reporting_periods WHERE id=?").bind(period).first<{id:string;status:string}>();
      if (!periodRow) return jsonResponse({detail:"Reporting period not found"},404);
      if (periodRow.status!=="open") return jsonResponse({detail:"Reporting period is closed"},409);
      const itemId=id();
      await env.DB.prepare("INSERT INTO budget_lines (id,reporting_period_id,category,amount_ugx,description) VALUES (?,?,?,?,?)")
        .bind(itemId,period,category,amount,description).run();
      return jsonResponse({id:itemId,reporting_period_id:period,category,amount_ugx:amount,description},201);
    }
    if (path === "/api/admin/financial/budgets" && method === "GET") {
      const result=await env.DB.prepare("SELECT b.*,p.label AS period_label,p.starts_on,p.ends_on FROM budget_lines b JOIN reporting_periods p ON p.id=b.reporting_period_id ORDER BY p.starts_on DESC,b.category").all();
      return jsonResponse(result.results ?? []);
    }
    if (path === "/api/admin/financial/funding" && method === "POST") {
      const b=await readBody(request); const amount=positiveAmount(b?.amount_ugx); const received=dateOnly(b?.received_on);
      const donor=b?.donor_label===undefined || b?.donor_label===null ? null : text(b.donor_label,160);
      const restriction=b?.restriction===undefined || b?.restriction===null ? null : text(b.restriction,500);
      const reference=b?.reference===undefined || b?.reference===null ? null : text(b.reference,160);
      const evidence=b?.evidence_key===undefined || b?.evidence_key===null ? null : text(b.evidence_key,500);
      if (!amount || !received || (b?.donor_label!=null && !donor) || (b?.restriction!=null && !restriction) || (b?.reference!=null && !reference) || (b?.evidence_key!=null && !evidence))
        return jsonResponse({detail:"Invalid confirmed funding record"},422);
      const itemId=id();
      await env.DB.prepare("INSERT INTO funding_received (id,donor_label,amount_ugx,received_on,restriction,reference,evidence_key) VALUES (?,?,?,?,?,?,?)")
        .bind(itemId,donor,amount,received,restriction,reference,evidence).run();
      return jsonResponse({id:itemId,donor_label:donor,amount_ugx:amount,received_on:received,restriction,reference,evidence_key:evidence},201);
    }
    if (path === "/api/admin/financial/funding" && method === "GET") {
      const result=await env.DB.prepare("SELECT * FROM funding_received ORDER BY received_on DESC,created_at DESC LIMIT 500").all();
      return jsonResponse(result.results ?? []);
    }
    if (path === "/api/admin/financial/expenses" && method === "POST") {
      const b=await readBody(request); const period=text(b?.reporting_period_id,36);
      const expenseDate=dateOnly(b?.expense_date); const category=text(b?.category,40);
      const amount=positiveAmount(b?.amount_ugx); const description=text(b?.description,2000);
      const vendor=b?.vendor_label===undefined || b?.vendor_label===null ? null : text(b.vendor_label,160);
      const evidence=b?.evidence_key===undefined || b?.evidence_key===null ? null : text(b.evidence_key,500);
      if (!period || !expenseDate || !category || !(CATEGORIES as readonly string[]).includes(category) || !amount || !description || (b?.vendor_label!=null && !vendor) || (b?.evidence_key!=null && !evidence))
        return jsonResponse({detail:"Invalid expense record"},422);
      const periodRow=await env.DB.prepare("SELECT id,starts_on,ends_on,status FROM reporting_periods WHERE id=?").bind(period).first<{id:string;starts_on:string;ends_on:string;status:string}>();
      if (!periodRow) return jsonResponse({detail:"Reporting period not found"},404);
      if (periodRow.status!=="open") return jsonResponse({detail:"Reporting period is closed"},409);
      if (expenseDate<periodRow.starts_on || expenseDate>periodRow.ends_on) return jsonResponse({detail:"Expense date is outside reporting period"},422);
      const itemId=id();
      await env.DB.prepare("INSERT INTO expenses (id,reporting_period_id,expense_date,category,amount_ugx,description,vendor_label,evidence_key) VALUES (?,?,?,?,?,?,?,?)")
        .bind(itemId,period,expenseDate,category,amount,description,vendor,evidence).run();
      return jsonResponse({id:itemId,reporting_period_id:period,expense_date:expenseDate,category,amount_ugx:amount,description,vendor_label:vendor,evidence_key:evidence},201);
    }
    if (path === "/api/admin/financial/expenses" && method === "GET") {
      const result=await env.DB.prepare("SELECT e.*,p.label AS period_label FROM expenses e JOIN reporting_periods p ON p.id=e.reporting_period_id ORDER BY e.expense_date DESC,e.created_at DESC LIMIT 500").all();
      return jsonResponse(result.results ?? []);
    }
    if (path === "/api/admin/financial/summary" && method === "GET") {
      const periodId=new URL(request.url).searchParams.get("reporting_period_id");
      if (!periodId) return jsonResponse({detail:"reporting_period_id is required"},422);
      const period=await env.DB.prepare("SELECT * FROM reporting_periods WHERE id=?").bind(periodId).first<Record<string,unknown>>();
      if (!period) return jsonResponse({detail:"Reporting period not found"},404);
      const [budget,expenses,population,funding]=await Promise.all([
        env.DB.prepare("SELECT category,SUM(amount_ugx) AS amount_ugx FROM budget_lines WHERE reporting_period_id=? GROUP BY category ORDER BY category").bind(periodId).all(),
        env.DB.prepare("SELECT category,SUM(amount_ugx) AS amount_ugx,COUNT(*) AS transaction_count,SUM(CASE WHEN evidence_key IS NULL THEN 1 ELSE 0 END) AS missing_evidence_count FROM expenses WHERE reporting_period_id=? GROUP BY category ORDER BY category").bind(periodId).all(),
        env.DB.prepare("SELECT child_count,snapshot_date FROM beneficiary_count_snapshots WHERE snapshot_date<=? ORDER BY snapshot_date DESC,created_at DESC LIMIT 1").bind(period.ends_on).first(),
        env.DB.prepare("SELECT COALESCE(SUM(amount_ugx),0) AS amount_ugx,COUNT(*) AS contribution_count FROM funding_received WHERE received_on>=? AND received_on<=?").bind(period.starts_on,period.ends_on).first()
      ]);
      return jsonResponse({period,beneficiary_snapshot:population ?? null,budget_by_category:budget.results ?? [],actual_expenses_by_category:expenses.results ?? [],confirmed_funding:funding});
    }
    return jsonResponse({detail:"Not found"},404);
  } catch {
    return jsonResponse({detail:"Financial request failed"},500);
  }
}
