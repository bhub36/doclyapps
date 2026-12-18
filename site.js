/**
 * Docly Apps site client.
 *
 * const API_BASE is the production API. Calls run when the page is opened on
 * doclyapps.com (the origin the API allows). Anywhere else, invoice samples
 * and the playground use the local sample so the preview still works, and
 * account, billing, waitlist, and consulting forms report that the API did
 * not answer. Add ?api=1 to force a live call from another origin.
 *
 * GET  /v1/invoices/samples
 * POST /v1/invoices/extract          JSON { file, output } or multipart file
 * POST /mcp                          JSON-RPC 2.0 tools/call invoices_extract
 * POST /v1/auth/signup               { email, password, name? }
 * POST /v1/auth/login                { email, password }
 * GET  /v1/auth/me
 * POST /v1/auth/keys                 { label, scopes }
 * POST /v1/billing/checkout          { plan, invoices }
 * POST /v1/waitlist                  { email, product }
 * POST /v1/consulting/inquiries      { email, name?, company?, message, workflow_assessment }
 */

const API_BASE = "https://api.doclyapps.com";
const TOKEN_KEY = "doclyapps_token";
const USER_KEY = "doclyapps_user";
const LIVE_KEY = "doclyapps_live_key";
const CHECKOUT_KEY = "doclyapps_checkout";
const TEST_KEY = "da_test_51HxSAMPLE";

export const SAMPLES = [
  {
    id: "harbor-inv-1042",
    file: "fixture:harbor-inv-1042.pdf",
    vendor: "Harbor Supply Co.",
    invoice_number: "INV-1042",
    date: "2026-11-03",
    po_number: null,
    total: 842.16,
    flags: [{ field: "po_number", message: "PO number was not readable" }],
    lines: [
      { item: "Nitrile gloves, case of 1,000", qty: 4, amount: 154 },
      { item: "Shop towels, 200 ct", qty: 6, amount: 131.7 },
      { item: "Latex-free bandages, case", qty: 8, amount: 248 },
      { item: "Trash liners, 100 ct", qty: 6, amount: 308.46 },
    ],
  },
  {
    id: "delmar-des-2210",
    file: "fixture:delmar-des-2210.pdf",
    vendor: "Delmar Electric Supply",
    invoice_number: "DES-2210",
    date: "2026-11-05",
    po_number: "PO-7781",
    total: 635.69,
    flags: [],
    lines: [
      { item: "12/2 NM-B, 250 ft", qty: 6, amount: 412.5 },
      { item: "LED wrap fixture", qty: 11, amount: 223.19 },
    ],
  },
  {
    id: "northgate-88417",
    file: "fixture:northgate-88417.pdf",
    vendor: "Northgate Fasteners",
    invoice_number: "88417",
    date: "2026-11-07",
    po_number: "PO-7790",
    total: 176.69,
    flags: [],
    lines: [
      { item: "Hex bolt assortment", qty: 4, amount: 96.4 },
      { item: "Nylon lock nuts, box", qty: 7, amount: 80.29 },
    ],
  },
  {
    id: "bluewater-bw-9931",
    file: "fixture:bluewater-bw-9931.pdf",
    vendor: "Bluewater Janitorial",
    invoice_number: "BW-9931",
    date: "2026-11-12",
    po_number: "PO-7802",
    total: 480,
    flags: [],
    lines: [
      { item: "Floor cleaner, 5 gal", qty: 8, amount: 312 },
      { item: "Can liners, case", qty: 6, amount: 168 },
    ],
  },
  {
    id: "pineridge-prf-5520",
    file: "fixture:pineridge-prf-5520.pdf",
    vendor: "Pine Ridge Freight",
    invoice_number: "PRF-5520",
    date: "2026-11-14",
    po_number: "PO-7811",
    total: 1092.75,
    flags: [],
    lines: [
      { item: "LTL freight, Charleston", qty: 1, amount: 864 },
      { item: "Liftgate and inside delivery", qty: 1, amount: 228.75 },
    ],
  },
];

const state = {
  invoices: SAMPLES.map(clone),
  sampleMode: true,
  output: "xlsx",
  selection: { id: "harbor-inv-1042", field: "total" },
  uploads: [],
  protocol: "rest",
  keyMode: "test",
  devOutput: "xlsx",
  playgroundFile: null,
  devSample: SAMPLES[0].id,
  omitFile: false,
  datasetId: 1,
  blobs: null,
  downloadUrl: null,
  jobId: null,
};

function clone(value) {
  return JSON.parse(JSON.stringify(value));
}

export function money(amount) {
  const cents = Math.round(Number(amount) * 100);
  const sign = cents < 0 ? "-" : "";
  const abs = Math.abs(cents);
  const whole = Math.floor(abs / 100);
  const frac = abs % 100;
  const body = frac === 0
    ? whole.toLocaleString("en-US")
    : `${whole.toLocaleString("en-US")}.${String(frac).padStart(2, "0")}`;
  return `${sign}$${body}`;
}

export function moneyExact(amount) {
  return Number(amount).toLocaleString("en-US", {
    style: "currency",
    currency: "USD",
  });
}

function cents(amount) {
  return Math.round(Number(amount) * 100);
}

// One pay-as-you-go checkout covers 1 to 10,000 invoices, the same limit the API enforces.
export const PAYG_MAX_INVOICES = 10000;

export function paygCheckoutProblem(invoices) {
  if (invoices < 1) return "Enter how many invoices you want to buy.";
  if (invoices > PAYG_MAX_INVOICES) {
    return `Pay as you go covers up to ${PAYG_MAX_INVOICES.toLocaleString("en-US")} invoices per purchase. Buy in smaller batches, or choose Pro for a monthly plan.`;
  }
  return "";
}

export function normalizeCount(value) {
  const n = Math.floor(Number(value));
  if (!Number.isFinite(n) || n < 0) return 0;
  return Math.min(100000, n);
}

export function quotes(count) {
  const n = normalizeCount(count);
  const plans = [quotePayg(n), quoteStarter(n), quotePro(n)];
  const lowest = Math.min(...plans.map((plan) => cents(plan.total)));
  plans.forEach((plan) => {
    plan.lowest = cents(plan.total) === lowest;
  });
  return { n, plans };
}

function quotePayg(n) {
  const total = (n * 25) / 100;
  return {
    id: "payg",
    name: "Pay as you go",
    total,
    cadence: "one time",
    detail: `${n.toLocaleString("en-US")} × $0.25 = ${money(total)} one time`,
  };
}

function quoteStarter(n) {
  const extra = Math.max(0, n - 300);
  const total = (5900 + extra * 20) / 100;
  return {
    id: "starter",
    name: "Starter",
    total,
    cadence: "per month",
    detail: extra === 0
      ? `$59 per month (${n.toLocaleString("en-US")} of 300 included)`
      : `$59 + ${extra.toLocaleString("en-US")} × $0.20 = ${money(total)} per month`,
  };
}

function quotePro(n) {
  const extra = Math.max(0, n - 1500);
  const total = (24900 + extra * 15) / 100;
  return {
    id: "pro",
    name: "Pro",
    total,
    cadence: "per month",
    detail: extra === 0
      ? `$249 per month (${n.toLocaleString("en-US")} of 1,500 included)`
      : `$249 + ${extra.toLocaleString("en-US")} × $0.15 = ${money(total)} per month`,
  };
}

function apiHostAllowed() {
  if (/(^|\.)doclyapps\.com$/i.test(location.hostname)) return true;
  return new URLSearchParams(location.search).get("api") === "1";
}

function token() {
  return localStorage.getItem(TOKEN_KEY) || "";
}

function currentUser() {
  try {
    return JSON.parse(localStorage.getItem(USER_KEY) || "null");
  } catch {
    return null;
  }
}

function setSession(nextToken, user) {
  if (nextToken) localStorage.setItem(TOKEN_KEY, nextToken);
  else localStorage.removeItem(TOKEN_KEY);
  if (user) localStorage.setItem(USER_KEY, JSON.stringify(user));
  else localStorage.removeItem(USER_KEY);
}

function liveKey() {
  return sessionStorage.getItem(LIVE_KEY) || "";
}

function messageFrom(data, status) {
  if (!data) return `The request failed (${status}).`;
  if (typeof data === "string") return data;
  return data.detail || data.message || data.error?.message || data.error || `The request failed (${status}).`;
}

async function api(path, { method = "GET", json, form, auth = true, apiKey } = {}) {
  if (!apiHostAllowed()) {
    const error = new Error("Docly Apps didn't answer from this preview.");
    error.unreachable = true;
    throw error;
  }
  const headers = { Accept: "application/json" };
  if (apiKey) headers.Authorization = `Bearer ${apiKey}`;
  else if (auth && token()) headers.Authorization = `Bearer ${token()}`;
  let body;
  if (form) body = form;
  else if (json !== undefined) {
    headers["Content-Type"] = "application/json";
    body = JSON.stringify(json);
  }
  let response;
  try {
    response = await fetch(API_BASE + path, { method, headers, body });
  } catch (cause) {
    const error = new Error("We couldn't reach Docly Apps. Try again in a moment.");
    error.unreachable = true;
    error.cause = cause;
    throw error;
  }
  const type = response.headers.get("content-type") || "";
  const disposition = response.headers.get("content-disposition") || "";
  let data = null;
  if (type.includes("json")) data = await response.json();
  else if (response.ok && isAttachment(type, disposition)) {
    data = { blob: await response.blob(), contentType: type || "application/octet-stream" };
  } else if (type.startsWith("text/")) {
    const text = await response.text();
    if (text.trim().startsWith("<")) {
      const error = new Error("That service isn't available yet.");
      error.status = response.status;
      error.unreachable = response.status === 404 || response.status === 405 || response.status === 501;
      throw error;
    }
    data = { message: text };
  } else {
    data = { message: await response.text() };
  }
  if (!response.ok) {
    const error = new Error(String(messageFrom(data, response.status)));
    error.status = response.status;
    error.data = data;
    if (response.status === 401) error.unauthorized = true;
    throw error;
  }
  return data;
}

function isAttachment(type, disposition) {
  const value = String(type).toLowerCase();
  if (value.includes("json")) return false;
  if (/attachment/i.test(disposition) && !value.includes("json")) return true;
  return value.includes("csv") || value.includes("spreadsheet") || value.includes("sheet") || value.includes("excel") || value.includes("octet-stream");
}

export function formatFromType(type = "") {
  const value = String(type).toLowerCase();
  if (value.includes("csv")) return "csv";
  if (value.includes("json")) return "json";
  if (value.includes("spreadsheet") || value.includes("sheet") || value.includes("excel")) return "xlsx";
  return "";
}

export function interpretExtract(data) {
  if (!data || typeof data !== "object") {
    return { invoices: null, attachment: false, format: "", downloadUrl: null, jobId: null };
  }
  if (data.blob) {
    return {
      invoices: null,
      attachment: true,
      format: formatFromType(data.contentType),
      downloadUrl: null,
      jobId: null,
    };
  }
  return {
    invoices: normalizeInvoices(data),
    attachment: false,
    format: "",
    downloadUrl: data.download_url || data.file_url || null,
    jobId: data.job_id || data.jobId || null,
  };
}

export function checkoutNoticeId(source) {
  return source === "invoices" ? "order-status" : "pricing-status";
}

export function blobForDataset(blobs, datasetId, format) {
  if (!blobs || blobs.datasetId !== datasetId) return null;
  return blobs.files?.[format] || null;
}

function pick(obj, keys) {
  for (const key of keys) {
    if (obj && obj[key] != null && obj[key] !== "") return obj[key];
  }
  return null;
}

export function normalizeInvoices(payload) {
  const root = payload?.invoices || payload?.samples || payload?.results || payload?.items || payload?.result?.invoices || payload;
  const list = Array.isArray(root) ? root : root?.invoice ? [root.invoice] : payload?.invoice ? [payload.invoice] : null;
  if (!list) return null;
  const invoices = list.map((row, index) => {
    const flags = Array.isArray(row.flags) ? row.flags : Array.isArray(row.review) ? row.review : [];
    const po = pick(row, ["po_number", "po", "purchase_order"]);
    const needsPo = flags.some((flag) => /po/i.test(flag.field || flag.name || "")) || po == null || /needs review/i.test(String(po));
    return {
      id: row.id || row.file || `inv-${index + 1}`,
      file: row.file || null,
      vendor: pick(row, ["vendor", "vendor_name", "supplier"]) || "Unknown vendor",
      invoice_number: pick(row, ["invoice_number", "number", "invoice"]) || "",
      date: pick(row, ["date", "invoice_date"]) || "",
      po_number: needsPo ? null : po,
      total: Number(pick(row, ["total", "amount", "total_due"]) || 0),
      flags: needsPo ? (flags.length ? flags : [{ field: "po_number", message: "Needs review" }]) : flags,
      lines: row.lines || row.line_items || row.items || [],
    };
  });
  return invoices.length ? invoices : null;
}

function needsReview(invoice, field) {
  if (field === "po_number" && !invoice.po_number) return true;
  return (invoice.flags || []).some((flag) => (flag.field || flag.name) === field);
}

function fieldText(invoice, field) {
  if (field === "po_number") return invoice.po_number || "Needs review";
  if (field === "total") return moneyExact(invoice.total);
  return invoice[field] || "";
}

function renderResults() {
  const body = document.getElementById("results-body");
  if (!body) return;
  body.replaceChildren();
  if (!state.invoices.length) {
    const tr = document.createElement("tr");
    const td = document.createElement("td");
    td.colSpan = 6;
    td.textContent = "The spreadsheet is ready. Download it below.";
    tr.appendChild(td);
    body.appendChild(tr);
  }
  state.invoices.forEach((invoice, index) => {
    const tr = document.createElement("tr");
    const cells = [
      ["n", String(index + 1)],
      ["vendor", invoice.vendor],
      ["invoice_number", invoice.invoice_number],
      ["date", invoice.date],
      ["po_number", invoice.po_number || "Needs review"],
      ["total", moneyExact(invoice.total).replace("$", "")],
    ];
    cells.forEach(([field, text]) => {
      const td = document.createElement("td");
      td.textContent = text;
      td.dataset.field = field;
      td.dataset.id = invoice.id;
      if (field === "total" || field === "n") td.classList.add("num");
      if (needsReview(invoice, field)) td.classList.add("needs");
      if (state.selection.id === invoice.id && state.selection.field === field) td.classList.add("is-selected");
      if (field !== "n") {
        td.tabIndex = 0;
        td.addEventListener("click", () => selectCell(invoice.id, field));
        td.addEventListener("keydown", (event) => {
          if (event.key === "Enter" || event.key === " ") {
            event.preventDefault();
            selectCell(invoice.id, field);
          }
        });
      }
      tr.appendChild(td);
    });
    body.appendChild(tr);
  });
  const flags = document.getElementById("flag-list");
  flags.replaceChildren();
  state.invoices.forEach((invoice) => {
    (invoice.flags || []).forEach((flag) => {
      const li = document.createElement("li");
      const field = flag.field === "po_number" ? "PO number" : (flag.field || "field").replaceAll("_", " ");
      li.textContent = `${invoice.invoice_number} · ${field} · Needs review. ${flag.message || "We couldn't read it."}`;
      flags.appendChild(li);
    });
  });
  const selected = state.invoices.find((invoice) => invoice.id === state.selection.id) || state.invoices[0];
  const caption = document.getElementById("selected-caption");
  if (selected) {
    const labels = {
      vendor: "Vendor",
      invoice_number: "Invoice number",
      date: "Date",
      po_number: "PO number",
      total: "Total",
    };
    const label = labels[state.selection.field] || "Value";
    const review = needsReview(selected, state.selection.field) ? " Needs review." : "";
    caption.textContent = `Selected: ${label} for ${selected.invoice_number}.${review}`;
  }
  const download = document.getElementById("download-btn");
  const names = { xlsx: "XLSX", csv: "CSV", json: "JSON" };
  download.textContent = state.sampleMode ? `Download sample ${names[state.output]}` : `Download ${names[state.output]}`;
  document.getElementById("back-to-sample").hidden = state.sampleMode;
  const total = document.getElementById("order-total");
  const note = document.getElementById("order-note");
  const review = document.getElementById("review-order");
  if (state.sampleMode) {
    total.textContent = "$0";
    note.textContent = "The five-invoice sample is free.";
    review.hidden = true;
  } else {
    total.textContent = money(state.uploads.length * 0.25);
    note.textContent = "One-time charge. The five-invoice sample is free and separate from this order.";
    review.hidden = false;
  }
}

function selectCell(id, field) {
  state.selection = { id, field };
  renderResults();
}

function clearDownloads() {
  state.datasetId += 1;
  state.blobs = null;
  state.downloadUrl = null;
  state.jobId = null;
}

function rememberExtract(data, fallbackFormat) {
  const parsed = interpretExtract(data);
  if (parsed.attachment && data.blob) {
    const format = parsed.format || fallbackFormat || "xlsx";
    state.blobs = { datasetId: state.datasetId, files: { [format]: data.blob } };
  }
  state.downloadUrl = parsed.downloadUrl;
  state.jobId = parsed.jobId;
  return parsed;
}

function selectOutput(format) {
  if (!format) return;
  state.output = format;
  document.querySelectorAll("#panel-try [data-output]").forEach((button) => {
    button.setAttribute("aria-pressed", String(button.dataset.output === format));
  });
}

function applyExtraction(data, { sampleMode, fallbackFormat }) {
  const parsedFirst = interpretExtract(data);
  if (!parsedFirst.invoices && !parsedFirst.attachment && !parsedFirst.downloadUrl && !parsedFirst.jobId) {
    return { ok: false, rows: false };
  }
  clearDownloads();
  const parsed = rememberExtract(data, fallbackFormat);
  if (parsed.invoices) {
    state.invoices = parsed.invoices;
    state.sampleMode = sampleMode;
    if (sampleMode) state.uploads = [];
    state.selection = { id: parsed.invoices[0].id, field: "total" };
    renderResults();
    return { ok: true, rows: true };
  }
  if (parsed.attachment) {
    state.sampleMode = sampleMode;
    if (sampleMode) {
      state.invoices = SAMPLES.map(clone);
      state.uploads = [];
      state.selection = { id: SAMPLES[0].id, field: "total" };
    } else {
      state.invoices = [];
      state.selection = { id: "", field: "total" };
      selectOutput(parsed.format || fallbackFormat || "xlsx");
    }
    renderResults();
    return { ok: true, rows: false, attachment: true };
  }
  if (parsed.downloadUrl || parsed.jobId) {
    state.sampleMode = sampleMode;
    if (sampleMode) {
      state.invoices = SAMPLES.map(clone);
      state.uploads = [];
      state.selection = { id: SAMPLES[0].id, field: "total" };
    } else {
      state.invoices = [];
      state.selection = { id: "", field: "total" };
    }
    renderResults();
    return { ok: true, rows: false };
  }
  return { ok: false, rows: false };
}

function showSample() {
  clearDownloads();
  state.invoices = SAMPLES.map(clone);
  state.sampleMode = true;
  state.uploads = [];
  state.selection = { id: SAMPLES[0].id, field: "total" };
  const input = document.getElementById("upload-input");
  if (input) input.value = "";
  const list = document.getElementById("file-list");
  if (list) list.replaceChildren();
  renderResults();
}

function setStatus(id, message, kind) {
  const node = document.getElementById(id);
  if (!node) return;
  node.textContent = message || "";
  node.classList.toggle("ok", kind === "ok");
  node.classList.toggle("err", kind === "err");
}

function validEmail(value) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
}

function unreachableCopy(action) {
  return `${action} calls ${API_BASE}. It didn't answer from this page. Email support@doclyapps.com and we'll take it from here.`;
}

async function loadSamples() {
  try {
    const data = await api("/v1/invoices/samples", { auth: false });
    const invoices = normalizeInvoices(data);
    if (!invoices) return;
    clearDownloads();
    state.invoices = invoices;
    state.sampleMode = true;
    state.uploads = [];
    state.selection = { id: invoices[0].id, field: "total" };
    renderResults();
    fillSampleSelect(invoices);
  } catch {
    fillSampleSelect(SAMPLES);
  }
}

function fillSampleSelect(invoices) {
  const select = document.getElementById("sample-select");
  if (!select) return;
  const current = select.value || state.devSample;
  select.replaceChildren();
  invoices.forEach((invoice) => {
    const option = document.createElement("option");
    option.value = invoice.id;
    option.textContent = `${invoice.vendor} · ${invoice.invoice_number}`;
    select.appendChild(option);
  });
  if ([...select.options].some((option) => option.value === current)) select.value = current;
  state.devSample = select.value;
}

function selectedSample() {
  return SAMPLES.find((sample) => sample.id === state.devSample) || state.invoices.find((invoice) => invoice.id === state.devSample) || SAMPLES[0];
}

export function buildPlaygroundRequest({ protocol, keyMode, output, omitFile, sample, apiKey }) {
  const file = sample.file || `fixture:${sample.id}.pdf`;
  const key = keyMode === "live" ? (apiKey || "da_live_YOUR_KEY") : TEST_KEY;
  const args = omitFile ? { output } : { file, output };
  if (protocol === "mcp") {
    const body = {
      jsonrpc: "2.0",
      id: 1,
      method: "tools/call",
      params: { name: "invoices_extract", arguments: args },
    };
    const text = [
      "POST https://api.doclyapps.com/mcp",
      `Authorization: Bearer ${key}`,
      "Content-Type: application/json",
      "",
      JSON.stringify(body, null, 2),
    ].join("\n");
    return { text, path: "/mcp", json: body, key, args };
  }
  const payload = args;
  const text = [
    `curl -X POST ${API_BASE}/v1/invoices/extract \\`,
    `  -H "Authorization: Bearer ${key}" \\`,
    `  -H "Content-Type: application/json" \\`,
    `  -d '${JSON.stringify(payload)}'`,
  ].join("\n");
  return { text, path: "/v1/invoices/extract", json: payload, key, args };
}

const FILE_LABELS = { xlsx: "Excel workbook (.xlsx)", csv: "CSV file (.csv)" };

function formatBytes(size) {
  if (size < 1024) return `${size} bytes`;
  return `${(size / 1024).toFixed(1)} KB`;
}

function clearPlaygroundFile() {
  state.playgroundFile = null;
  const button = document.getElementById("download-response");
  if (button) button.hidden = true;
}

async function showPlaygroundFile(data, sample) {
  const format = formatFromType(data.contentType) || state.devOutput;
  const filename = `${sample.id}.${format}`;
  state.playgroundFile = { blob: data.blob, filename };
  const lines = [`200 OK · ${FILE_LABELS[format] || data.contentType} · ${formatBytes(data.blob.size)}`];
  if (format === "csv") {
    lines.push("", await data.blob.text());
  } else {
    lines.push("", `The API returned ${filename}. Download it to open in Excel.`);
  }
  document.getElementById("response-body").textContent = lines.join("\n");
  document.getElementById("download-response").hidden = false;
}

function renderPlayground() {
  const sample = selectedSample();
  const request = buildPlaygroundRequest({
    protocol: state.protocol,
    keyMode: state.keyMode,
    output: state.devOutput,
    omitFile: state.omitFile,
    sample,
    apiKey: liveKey(),
  });
  document.getElementById("request-body").textContent = request.text;
  document.getElementById("request-label").textContent = state.protocol === "mcp" ? "Request · MCP" : "Request · REST";
  document.getElementById("endpoint-code").textContent = state.protocol === "mcp" ? "/mcp" : "/v1/invoices/extract";
  document.getElementById("mcp-meta").hidden = state.protocol !== "mcp";
  document.getElementById("proto-rest").setAttribute("aria-pressed", String(state.protocol === "rest"));
  document.getElementById("proto-mcp").setAttribute("aria-pressed", String(state.protocol === "mcp"));
  document.getElementById("key-test").setAttribute("aria-pressed", String(state.keyMode === "test"));
  document.getElementById("key-live").setAttribute("aria-pressed", String(state.keyMode === "live"));
  document.getElementById("key-hint").textContent = state.keyMode === "test"
    ? "Test keys only accept the sample fixtures and are free."
    : (liveKey() ? "This request uses the live key from this browser session." : "Sign in and create a live key to send this request.");
  document.getElementById("this-request").textContent = state.omitFile
    ? "No charge. This request is a 422."
    : (state.keyMode === "test" ? "Free with a test key" : "$0.25, or from your plan");
  document.querySelectorAll("[data-dev-output]").forEach((button) => {
    button.setAttribute("aria-pressed", String(button.dataset.devOutput === state.devOutput));
  });
}

function sampleResponse(sample, output, omitFile, protocol) {
  if (omitFile) {
    const error = {
      error: {
        type: "validation_error",
        status: 422,
        message: "file is required. Send a PDF, PNG, or JPG, or a sample fixture id.",
      },
    };
    if (protocol === "mcp") {
      return { jsonrpc: "2.0", id: 1, error: { code: -32602, message: error.error.message } };
    }
    return error;
  }
  const invoice = {
    vendor: sample.vendor,
    invoice_number: sample.invoice_number,
    date: sample.date,
    po_number: sample.po_number,
    total: sample.total,
    output,
    review: (sample.flags || []).map((flag) => ({ field: flag.field, status: "needs_review", message: flag.message })),
    line_items: sample.lines || [],
  };
  const rest = {
    id: `ext_${sample.id}`,
    output,
    invoice,
    price: { amount: 0, currency: "USD", reason: "test_key" },
  };
  if (protocol === "mcp") {
    return {
      jsonrpc: "2.0",
      id: 1,
      result: { content: [{ type: "text", text: JSON.stringify(rest, null, 2) }], isError: false },
    };
  }
  return rest;
}

async function runPlayground() {
  const status = document.getElementById("run-status");
  const responseNode = document.getElementById("response-body");
  const button = document.getElementById("run-request");
  if (state.keyMode === "live" && !liveKey()) {
    status.textContent = "Create a live key after you sign in. Test keys run the sample fixtures for free.";
    location.hash = "#signin";
    return;
  }
  const sample = selectedSample();
  const request = buildPlaygroundRequest({
    protocol: state.protocol,
    keyMode: state.keyMode,
    output: state.devOutput,
    omitFile: state.omitFile,
    sample,
    apiKey: liveKey(),
  });
  button.disabled = true;
  status.textContent = "Running…";
  clearPlaygroundFile();
  try {
    const data = await api(request.path, { method: "POST", json: request.json, apiKey: request.key, auth: false });
    if (data?.blob) await showPlaygroundFile(data, sample);
    else responseNode.textContent = JSON.stringify(data, null, 2);
    status.textContent = `Answered by ${API_BASE}.`;
  } catch (error) {
    if (error.unreachable || error.status === 404 || error.status === 405) {
      responseNode.textContent = JSON.stringify(sampleResponse(sample, state.devOutput, state.omitFile, state.protocol), null, 2);
      status.textContent = "Sample response. The API didn't answer, so this shows the response shape.";
    } else {
      responseNode.textContent = JSON.stringify(error.data || { error: error.message, status: error.status }, null, 2);
      status.textContent = error.message;
    }
  } finally {
    button.disabled = false;
  }
}

function renderQuotes() {
  const count = normalizeCount(document.getElementById("invoice-count").value);
  document.getElementById("invoice-count").value = String(count);
  const { n, plans } = quotes(count);
  document.getElementById("quote-for").textContent = `For ${n.toLocaleString("en-US")} invoices`;
  const body = document.getElementById("quote-body");
  body.replaceChildren();
  plans.forEach((plan) => {
    const tr = document.createElement("tr");
    if (plan.lowest) tr.classList.add("is-best");
    const name = document.createElement("td");
    name.innerHTML = `<span class="name">${plan.name}</span>${plan.lowest ? `<span class="sub">Lowest for ${n.toLocaleString("en-US")}</span>` : ""}`;
    const detail = document.createElement("td");
    detail.textContent = plan.detail;
    const total = document.createElement("td");
    total.className = "num";
    total.innerHTML = `<strong>${money(plan.total)}</strong><div class="fine">${plan.cadence}</div>`;
    const action = document.createElement("td");
    const button = document.createElement("button");
    button.type = "button";
    button.className = "btn btn-ghost";
    button.textContent = "Choose";
    button.dataset.plan = plan.id;
    button.addEventListener("click", () => startCheckout(plan.id, undefined, "pricing"));
    action.appendChild(button);
    tr.append(name, detail, total, action);
    body.appendChild(tr);
  });
  document.querySelectorAll(".presets button").forEach((button) => {
    button.setAttribute("aria-pressed", String(Number(button.dataset.n) === n));
  });
}

function reportCheckout(source, message, kind) {
  const view = source === "invoices" ? "#invoices" : "#pricing";
  if (location.hash !== view) location.hash = view;
  const active = checkoutNoticeId(source);
  const other = active === "order-status" ? "pricing-status" : "order-status";
  setStatus(other, "", "");
  setStatus(active, message, kind);
}

async function startCheckout(plan, invoicesOverride, source) {
  const origin = source || (location.hash === "#invoices" ? "invoices" : "pricing");
  const invoices = invoicesOverride == null
    ? normalizeCount(document.getElementById("invoice-count")?.value || "0")
    : normalizeCount(invoicesOverride);
  const problem = plan === "payg" ? paygCheckoutProblem(invoices) : "";
  if (problem) {
    reportCheckout(origin, problem, "err");
    return;
  }
  if (!token()) {
    sessionStorage.setItem(CHECKOUT_KEY, JSON.stringify({ plan, invoices, source: origin }));
    setStatus("auth-status", "Sign in to continue. We'll send you to checkout after that.", "ok");
    location.hash = "#signin";
    return;
  }
  reportCheckout(origin, "Starting checkout…", "");
  try {
    const data = await api("/v1/billing/checkout", { method: "POST", json: { plan, invoices } });
    const url = data.checkout_url || data.url || data.session?.url;
    if (!url) throw new Error("Checkout didn't return a URL.");
    sessionStorage.removeItem(CHECKOUT_KEY);
    location.href = url;
  } catch (error) {
    const message = error.unreachable ? unreachableCopy("Checkout") : error.message;
    reportCheckout(origin, message, "err");
  }
}

async function resumeCheckout() {
  const raw = sessionStorage.getItem(CHECKOUT_KEY);
  if (!raw || !token()) return;
  sessionStorage.removeItem(CHECKOUT_KEY);
  let pending;
  try { pending = JSON.parse(raw); } catch { return; }
  if (pending.source !== "invoices" && document.getElementById("invoice-count") && pending.invoices != null) {
    document.getElementById("invoice-count").value = String(pending.invoices);
    renderQuotes();
  }
  await startCheckout(pending.plan, pending.invoices, pending.source || "pricing");
}

function renderSession() {
  const user = currentUser();
  const signedIn = Boolean(token() && user);
  const link = document.getElementById("nav-signin");
  link.textContent = signedIn ? (user.name || user.email) : "Sign in";
  document.getElementById("auth-forms").hidden = signedIn;
  document.getElementById("auth-account").hidden = !signedIn;
  if (signedIn) document.getElementById("account-email").textContent = user.email;
  const upload = document.getElementById("upload-input");
  const hint = document.getElementById("upload-hint");
  const uploadCta = document.getElementById("upload-cta");
  if (signedIn) {
    upload.disabled = false;
    hint.textContent = "PDF, PNG, or JPG. Up to 20 MB and 40 pages per file.";
    uploadCta.textContent = "Choose files";
  } else {
    upload.disabled = true;
    hint.textContent = "Sign in to upload PDF, PNG, or JPG files. The sample below does not need an account.";
    uploadCta.textContent = "Sign in to upload";
  }
  const storedKey = liveKey();
  document.getElementById("key-reveal").hidden = !storedKey;
  if (storedKey) document.getElementById("key-value").value = storedKey;
}

async function refreshMe() {
  if (!token()) return;
  try {
    const me = await api("/v1/auth/me");
    const user = {
      email: me.email || currentUser()?.email,
      name: me.name || me.full_name || currentUser()?.name || "",
    };
    if (user.email) setSession(token(), user);
  } catch (error) {
    if (error.unauthorized) {
      setSession("", null);
      sessionStorage.removeItem(LIVE_KEY);
    }
  }
  renderSession();
}

function authPayloadToken(data) {
  return data?.token || data?.access_token || data?.key || null;
}

async function afterAuth(data, fallbackUser) {
  const next = authPayloadToken(data);
  if (!next) throw new Error("The account service didn't return a sign-in token.");
  const user = {
    email: data.user?.email || data.email || fallbackUser.email,
    name: data.user?.name || data.name || fallbackUser.name || "",
  };
  setSession(next, user);
  renderSession();
  await refreshMe();
  if (sessionStorage.getItem(CHECKOUT_KEY)) await resumeCheckout();
}

function bindNav() {
  const toggle = document.getElementById("nav-toggle");
  const menu = document.getElementById("menu-btn");
  const sync = () => menu.setAttribute("aria-expanded", String(toggle.checked));
  toggle.addEventListener("change", sync);
  document.querySelectorAll("#nav-links a").forEach((link) => {
    link.addEventListener("click", () => {
      toggle.checked = false;
      sync();
    });
  });
  sync();
  const titles = {
    "": "Docly Apps — Invoices to Excel",
    "#home": "Docly Apps — Invoices to Excel",
    "#invoices": "Invoices — Docly Apps",
    "#developers": "Developers — Docly Apps",
    "#pricing": "Pricing — Docly Apps",
    "#consulting": "Consulting — Docly Apps",
    "#signin": "Sign in — Docly Apps",
  };
  const applyTitle = () => {
    document.title = titles[location.hash] || titles[""];
  };
  window.addEventListener("hashchange", applyTitle);
  applyTitle();
}

function bindInvoices() {
  document.querySelectorAll("#panel-try [data-output]").forEach((button) => {
    button.addEventListener("click", () => {
      state.output = button.dataset.output;
      document.querySelectorAll("#panel-try [data-output]").forEach((other) => {
        other.setAttribute("aria-pressed", String(other === button));
      });
      renderResults();
    });
  });
  document.getElementById("run-sample").addEventListener("click", async () => {
    setStatus("order-status", "Running the sample…", "");
    try {
      const data = await api("/v1/invoices/extract", {
        method: "POST",
        auth: false,
        json: {
          files: SAMPLES.map((sample) => sample.file),
          output: "json",
          samples: true,
        },
      });
      const applied = applyExtraction(data, { sampleMode: true, fallbackFormat: state.output });
      if (!applied.ok) throw new Error("The sample didn't return invoice rows.");
      setStatus("order-status", applied.rows ? "Sample finished." : "These five invoices are the free sample.", "ok");
    } catch (error) {
      showSample();
      setStatus("order-status", error.unreachable || error.status === 404
        ? "These five invoices are the free sample."
        : error.message, error.unreachable || error.status === 404 ? "ok" : "err");
    }
  });
  document.getElementById("download-btn").addEventListener("click", downloadCurrent);
  document.getElementById("back-to-sample").addEventListener("click", () => {
    showSample();
    setStatus("order-status", "", "");
  });
  document.getElementById("upload-zone").addEventListener("click", (event) => {
    if (token()) return;
    event.preventDefault();
    setStatus("auth-status", "Sign in to upload your own invoices. The sample stays free.", "ok");
    location.hash = "#signin";
  });
  const input = document.getElementById("upload-input");
  input.addEventListener("change", () => acceptFiles(input.files));
  const zone = document.getElementById("upload-zone");
  ["dragover", "dragenter"].forEach((name) => zone.addEventListener(name, (event) => {
    event.preventDefault();
  }));
  zone.addEventListener("drop", (event) => {
    event.preventDefault();
    if (!token()) {
      setStatus("auth-status", "Sign in to upload your own invoices.", "ok");
      location.hash = "#signin";
      return;
    }
    acceptFiles(event.dataTransfer.files);
  });
  document.getElementById("review-order").addEventListener("click", () => {
    if (!state.uploads.length) return;
    startCheckout("payg", state.uploads.length, "invoices");
  });
  const tabs = [
    ["tab-try", "panel-try"],
    ["tab-api", "panel-api"],
  ];
  tabs.forEach(([tabId, panelId]) => {
    document.getElementById(tabId).addEventListener("click", () => {
      tabs.forEach(([otherTab, otherPanel]) => {
        const selected = otherTab === tabId;
        document.getElementById(otherTab).setAttribute("aria-selected", String(selected));
        document.getElementById(otherPanel).hidden = !selected;
      });
    });
  });
}

function acceptFiles(fileList) {
  const files = [...fileList];
  const allowed = ["application/pdf", "image/png", "image/jpeg"];
  const bad = files.filter((file) => {
    const okType = allowed.includes(file.type) || /\.(pdf|png|jpe?g)$/i.test(file.name);
    return !okType || file.size > 20 * 1024 * 1024;
  });
  if (bad.length) {
    setStatus("order-status", "Use a PDF, PNG, or JPG under 20 MB.", "err");
    return;
  }
  state.uploads = files;
  const list = document.getElementById("file-list");
  list.replaceChildren();
  files.forEach((file) => {
    const li = document.createElement("li");
    li.textContent = file.name;
    list.appendChild(li);
  });
  extractUploads(files);
}

async function extractUploads(files) {
  setStatus("order-status", "Reading the invoices…", "");
  const form = new FormData();
  files.forEach((file) => form.append("file", file, file.name));
  form.append("output", "json");
  try {
    const data = await api("/v1/invoices/extract", { method: "POST", form });
    const applied = applyExtraction(data, { sampleMode: false, fallbackFormat: "xlsx" });
    if (!applied.ok) throw new Error("The extractor didn't return invoice rows.");
    setStatus("order-status", applied.rows ? "Ready to review." : "Spreadsheet ready. Download it below.", "ok");
  } catch (error) {
    setStatus("order-status", error.unreachable ? unreachableCopy("Upload") : error.message, "err");
  }
}

async function downloadCurrent() {
  const filename = `invoices.${state.output}`;
  const cached = blobForDataset(state.blobs, state.datasetId, state.output);
  if (cached) {
    saveBlob(cached, filename);
    return;
  }
  if (!state.invoices.length && state.downloadUrl) {
    try {
      saveBlob(await fetchNamedDownload(state.downloadUrl), filename);
      return;
    } catch (error) {
      setStatus("order-status", error.message, "err");
      return;
    }
  }
  if (!state.invoices.length && state.jobId && apiHostAllowed()) {
    try {
      const data = await api(`/v1/invoices/jobs/${encodeURIComponent(state.jobId)}?output=${encodeURIComponent(state.output)}`);
      if (data?.blob) {
        state.blobs = {
          datasetId: state.datasetId,
          files: { ...(state.blobs?.datasetId === state.datasetId ? state.blobs.files : {}), [state.output]: data.blob },
        };
        saveBlob(data.blob, filename);
        return;
      }
    } catch {
      // The job file isn't available. Fall through when the rows can be exported.
    }
  }
  if (!state.invoices.length) {
    setStatus("order-status", "There's no spreadsheet to download yet.", "err");
    return;
  }
  if (state.output === "csv") {
    saveBlob(new Blob([csvFromInvoices(state.invoices)], { type: "text/csv;charset=utf-8" }), filename);
    return;
  }
  if (state.output === "json") {
    saveBlob(new Blob([JSON.stringify({ invoices: state.invoices, job_id: state.jobId }, null, 2)], { type: "application/json" }), filename);
    return;
  }
  saveBlob(await xlsxFromInvoices(state.invoices), filename);
}

async function fetchNamedDownload(url) {
  const target = new URL(url, API_BASE);
  if (!target.searchParams.has("output")) target.searchParams.set("output", state.output);
  const headers = { Accept: "*/*" };
  if (token()) headers.Authorization = `Bearer ${token()}`;
  let response;
  try {
    response = await fetch(target, { headers });
  } catch {
    throw new Error("The download didn't start.");
  }
  if (!response.ok) throw new Error("The download didn't start.");
  return response.blob();
}

function saveBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

function csvCell(value) {
  const text = value == null ? "" : String(value);
  if (/[",\n]/.test(text)) return `"${text.replaceAll('"', '""')}"`;
  return text;
}

export function csvFromInvoices(invoices) {
  const header = ["Vendor", "Invoice number", "Date", "PO number", "Total", "Needs review"];
  const rows = invoices.map((invoice) => [
    invoice.vendor,
    invoice.invoice_number,
    invoice.date,
    invoice.po_number || "",
    Number(invoice.total).toFixed(2),
    (invoice.flags || []).map((flag) => flag.field).join("; "),
  ]);
  return [header, ...rows].map((row) => row.map(csvCell).join(",")).join("\n") + "\n";
}

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n += 1) {
    let c = n;
    for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(bytes) {
  let c = 0xffffffff;
  for (let i = 0; i < bytes.length; i += 1) c = CRC_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function concatBytes(parts) {
  const size = parts.reduce((sum, part) => sum + part.length, 0);
  const out = new Uint8Array(size);
  let offset = 0;
  parts.forEach((part) => {
    out.set(part, offset);
    offset += part.length;
  });
  return out;
}

function u16(value) {
  const bytes = new Uint8Array(2);
  new DataView(bytes.buffer).setUint16(0, value, true);
  return bytes;
}

function u32(value) {
  const bytes = new Uint8Array(4);
  new DataView(bytes.buffer).setUint32(0, value, true);
  return bytes;
}

function zipStore(files) {
  const encoder = new TextEncoder();
  const locals = [];
  const central = [];
  let offset = 0;
  files.forEach((file) => {
    const name = encoder.encode(file.name);
    const data = file.data;
    const crc = crc32(data);
    const local = concatBytes([
      u32(0x04034b50), u16(20), u16(0), u16(0), u16(0), u16(0),
      u32(crc), u32(data.length), u32(data.length), u16(name.length), u16(0), name, data,
    ]);
    locals.push(local);
    central.push(concatBytes([
      u32(0x02014b50), u16(20), u16(20), u16(0), u16(0), u16(0), u16(0),
      u32(crc), u32(data.length), u32(data.length), u16(name.length), u16(0), u16(0), u16(0), u16(0), u32(0),
      u32(offset), name,
    ]));
    offset += local.length;
  });
  const centralDir = concatBytes(central);
  const end = concatBytes([
    u32(0x06054b50), u16(0), u16(0), u16(files.length), u16(files.length),
    u32(centralDir.length), u32(offset), u16(0),
  ]);
  return new Blob([concatBytes(locals), centralDir, end], {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });
}

function xmlEscape(value) {
  return String(value ?? "").replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;");
}

function cell(ref, value, style, kind) {
  if (kind === "n") return `<c r="${ref}" s="${style}"><v>${value}</v></c>`;
  return `<c r="${ref}" t="inlineStr" s="${style}"><is><t>${xmlEscape(value)}</t></is></c>`;
}

function colName(index) {
  return "ABCDEFGHIJKLMNOPQRSTUVWXYZ"[index];
}

export async function xlsxFromInvoices(invoices) {
  const encoder = new TextEncoder();
  const header = ["Vendor", "Invoice number", "Date", "PO number", "Total", "Needs review"];
  const rows = invoices.map((invoice) => ([
    invoice.vendor,
    invoice.invoice_number,
    invoice.date,
    invoice.po_number || "Needs review",
    Number(invoice.total),
    (invoice.flags || []).length ? "Needs review" : "",
  ]));
  const sheetRows = [`<row r="1">${header.map((value, index) => cell(`${colName(index)}1`, value, 1)).join("")}</row>`];
  rows.forEach((row, rowIndex) => {
    const r = rowIndex + 2;
    const flagged = String(row[3]).includes("Needs review") || row[5];
    const cells = row.map((value, index) => {
      const ref = `${colName(index)}${r}`;
      if (index === 4) return cell(ref, value, flagged ? 4 : 3, "n");
      if (index === 3 && flagged) return cell(ref, value, 2);
      return cell(ref, value, 0);
    });
    sheetRows.push(`<row r="${r}">${cells.join("")}</row>`);
  });
  const lineHeader = ["Invoice number", "Item", "Qty", "Amount"];
  const lineRows = [`<row r="1">${lineHeader.map((value, index) => cell(`${colName(index)}1`, value, 1)).join("")}</row>`];
  let lineNumber = 2;
  invoices.forEach((invoice) => {
    (invoice.lines || []).forEach((line) => {
      const item = line.item || line.description || "";
      const qty = line.qty ?? line.quantity ?? "";
      const amount = line.amount ?? line.total ?? "";
      lineRows.push(`<row r="${lineNumber}">${[
        cell(`A${lineNumber}`, invoice.invoice_number, 0),
        cell(`B${lineNumber}`, item, 0),
        cell(`C${lineNumber}`, qty, 0, "n"),
        cell(`D${lineNumber}`, amount, 3, "n"),
      ].join("")}</row>`);
      lineNumber += 1;
    });
  });
  const sheet = (nameRows) => `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>${nameRows.join("")}</sheetData></worksheet>`;
  const files = [
    { name: "[Content_Types].xml", data: encoder.encode(`<?xml version="1.0" encoding="UTF-8"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
<Default Extension="xml" ContentType="application/xml"/>
<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>
<Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>
<Override PartName="/xl/worksheets/sheet2.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>
<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>
</Types>`) },
    { name: "_rels/.rels", data: encoder.encode(`<?xml version="1.0" encoding="UTF-8"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>
</Relationships>`) },
    { name: "xl/workbook.xml", data: encoder.encode(`<?xml version="1.0" encoding="UTF-8"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
<sheets><sheet name="Invoices" sheetId="1" r:id="rId1"/><sheet name="Line items" sheetId="2" r:id="rId2"/></sheets></workbook>`) },
    { name: "xl/_rels/workbook.xml.rels", data: encoder.encode(`<?xml version="1.0" encoding="UTF-8"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>
<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet2.xml"/>
<Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>
</Relationships>`) },
    { name: "xl/styles.xml", data: encoder.encode(`<?xml version="1.0" encoding="UTF-8"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
<fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts>
<fills count="5"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FFF4F6F5"/></patternFill></fill><fill><patternFill patternType="solid"><fgColor rgb="FFF6E6C8"/></patternFill></fill><fill><patternFill patternType="solid"><fgColor rgb="FFE7F6EF"/></patternFill></fill></fills>
<borders count="2"><border/><border><left style="thin"><color rgb="FF006858"/></left><right style="thin"><color rgb="FF006858"/></right><top style="thin"><color rgb="FF006858"/></top><bottom style="thin"><color rgb="FF006858"/></bottom></border></borders>
<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
<cellXfs count="5">
<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>
<xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1"/>
<xf numFmtId="0" fontId="0" fillId="3" borderId="0" xfId="0" applyFill="1"/>
<xf numFmtId="4" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/>
<xf numFmtId="4" fontId="1" fillId="4" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1"/>
</cellXfs>
</styleSheet>`) },
    { name: "xl/worksheets/sheet1.xml", data: encoder.encode(sheet(sheetRows)) },
    { name: "xl/worksheets/sheet2.xml", data: encoder.encode(sheet(lineRows)) },
  ];
  return zipStore(files);
}

function bindDevelopers() {
  document.getElementById("proto-rest").addEventListener("click", () => { state.protocol = "rest"; renderPlayground(); });
  document.getElementById("proto-mcp").addEventListener("click", () => { state.protocol = "mcp"; renderPlayground(); });
  document.getElementById("key-test").addEventListener("click", () => { state.keyMode = "test"; renderPlayground(); });
  document.getElementById("key-live").addEventListener("click", () => { state.keyMode = "live"; renderPlayground(); });
  document.getElementById("sample-select").addEventListener("change", (event) => {
    state.devSample = event.target.value;
    renderPlayground();
  });
  document.querySelectorAll("[data-dev-output]").forEach((button) => {
    button.addEventListener("click", () => {
      state.devOutput = button.dataset.devOutput;
      renderPlayground();
    });
  });
  document.getElementById("omit-file").addEventListener("change", (event) => {
    state.omitFile = event.target.checked;
    renderPlayground();
  });
  document.getElementById("run-request").addEventListener("click", runPlayground);
  document.getElementById("download-response").addEventListener("click", () => {
    if (state.playgroundFile) saveBlob(state.playgroundFile.blob, state.playgroundFile.filename);
  });
  document.getElementById("copy-request").addEventListener("click", async () => {
    const text = document.getElementById("request-body").textContent;
    try {
      await navigator.clipboard.writeText(text);
      document.getElementById("copy-request").textContent = "Copied";
    } catch {
      document.getElementById("copy-request").textContent = "Select and copy";
    }
    setTimeout(() => { document.getElementById("copy-request").textContent = "Copy"; }, 1600);
  });
  document.querySelectorAll("[data-scroll]").forEach((button) => {
    button.addEventListener("click", () => {
      document.getElementById(button.dataset.scroll)?.scrollIntoView({ behavior: "smooth", block: "start" });
      document.querySelectorAll("[data-scroll]").forEach((other) => {
        other.setAttribute("aria-current", String(other === button));
      });
    });
  });
}

function bindPricing() {
  document.getElementById("invoice-count").addEventListener("input", renderQuotes);
  document.getElementById("count-dec").addEventListener("click", () => {
    const input = document.getElementById("invoice-count");
    input.value = String(Math.max(0, normalizeCount(input.value) - 1));
    renderQuotes();
  });
  document.getElementById("count-inc").addEventListener("click", () => {
    const input = document.getElementById("invoice-count");
    input.value = String(normalizeCount(input.value) + 1);
    renderQuotes();
  });
  document.querySelectorAll(".presets button").forEach((button) => {
    button.addEventListener("click", () => {
      document.getElementById("invoice-count").value = button.dataset.n;
      renderQuotes();
    });
  });
  document.querySelectorAll(".plan [data-plan]").forEach((button) => {
    button.addEventListener("click", () => startCheckout(button.dataset.plan, undefined, "pricing"));
  });
}

function bindWaitlist() {
  document.getElementById("waitlist-form").addEventListener("submit", async (event) => {
    event.preventDefault();
    const email = document.getElementById("waitlist-email").value.trim();
    if (!validEmail(email)) {
      setStatus("waitlist-status", "Enter an email address.", "err");
      return;
    }
    setStatus("waitlist-status", "Adding you…", "");
    try {
      await api("/v1/waitlist", { method: "POST", auth: false, json: { email, product: "sop-to-training" } });
      setStatus("waitlist-status", `You're on the list. One email to ${email} when SOP to training launches, and nothing else.`, "ok");
      event.target.reset();
    } catch (error) {
      setStatus("waitlist-status", error.unreachable ? unreachableCopy("The waitlist") : error.message, "err");
    }
  });
}

function bindConsulting() {
  const form = document.getElementById("consult-form");
  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    const message = document.getElementById("consult-task").value.trim();
    const email = document.getElementById("consult-email").value.trim();
    const name = document.getElementById("consult-name").value.trim();
    const company = document.getElementById("consult-company").value.trim();
    const workflow_assessment = document.getElementById("consult-assessment").checked;
    if (!message) {
      setStatus("consult-status", "Tell us what you'd like to automate.", "err");
      return;
    }
    if (!validEmail(email)) {
      setStatus("consult-status", "Enter an email we can reply to.", "err");
      return;
    }
    setStatus("consult-status", "Sending…", "");
    const payload = { email, message, workflow_assessment };
    if (name) payload.name = name;
    if (company) payload.company = company;
    try {
      await api("/v1/consulting/inquiries", { method: "POST", auth: false, json: payload });
      const extra = workflow_assessment ? " You asked about the $499 workflow assessment." : "";
      setStatus("consult-status", `We have your inquiry. We'll reply at ${email}.${extra}`, "ok");
      form.reset();
    } catch (error) {
      setStatus("consult-status", error.unreachable ? unreachableCopy("The inquiry") : error.message, "err");
    }
  });
  document.getElementById("consult-clear").addEventListener("click", () => {
    form.reset();
    setStatus("consult-status", "", "");
  });
}

function bindAuth() {
  document.getElementById("show-signup").addEventListener("click", () => {
    document.getElementById("signin-form").hidden = true;
    document.getElementById("signup-form").hidden = false;
    document.getElementById("signin-title").textContent = "Create account";
    document.getElementById("auth-intro").textContent = "We'll use this email to send results and receipts.";
  });
  document.getElementById("show-signin").addEventListener("click", () => {
    document.getElementById("signup-form").hidden = true;
    document.getElementById("signin-form").hidden = false;
    document.getElementById("signin-title").textContent = "Sign in";
    document.getElementById("auth-intro").textContent = "Use the email and password for your Docly Apps account.";
  });
  document.getElementById("signin-form").addEventListener("submit", async (event) => {
    event.preventDefault();
    const email = document.getElementById("signin-email").value.trim();
    const password = document.getElementById("signin-password").value;
    if (!validEmail(email) || !password) {
      setStatus("auth-status", "Enter your email and password.", "err");
      return;
    }
    setStatus("auth-status", "Signing in…", "");
    try {
      const data = await api("/v1/auth/login", { method: "POST", auth: false, json: { email, password } });
      await afterAuth(data, { email });
      setStatus("account-status", "Signed in.", "ok");
    } catch (error) {
      setStatus("auth-status", error.unreachable ? unreachableCopy("Sign-in") : error.message, "err");
    }
  });
  document.getElementById("signup-form").addEventListener("submit", async (event) => {
    event.preventDefault();
    const email = document.getElementById("signup-email").value.trim();
    const password = document.getElementById("signup-password").value;
    const name = document.getElementById("signup-name").value.trim();
    if (!validEmail(email)) {
      setStatus("auth-status", "Enter an email address.", "err");
      return;
    }
    if (password.length < 8) {
      setStatus("auth-status", "Use at least 8 characters.", "err");
      return;
    }
    setStatus("auth-status", "Creating the account…", "");
    const payload = { email, password };
    if (name) payload.name = name;
    try {
      const data = await api("/v1/auth/signup", { method: "POST", auth: false, json: payload });
      await afterAuth(data, { email, name });
      setStatus("account-status", "Account created.", "ok");
    } catch (error) {
      setStatus("auth-status", error.unreachable ? unreachableCopy("Account creation") : error.message, "err");
    }
  });
  document.getElementById("create-key").addEventListener("click", async () => {
    setStatus("account-status", "Creating a live key…", "");
    try {
      const data = await api("/v1/auth/keys", {
        method: "POST",
        json: { label: "default", scopes: ["invoices:write", "usage:read"] },
      });
      const key = data.key || data.api_key || data.secret || data.token;
      if (!key) throw new Error("The key service didn't return a key.");
      sessionStorage.setItem(LIVE_KEY, key);
      renderSession();
      renderPlayground();
      setStatus("account-status", "Live key created. Copy it now.", "ok");
    } catch (error) {
      setStatus("account-status", error.unreachable ? unreachableCopy("Creating a key") : error.message, "err");
    }
  });
  document.getElementById("copy-key").addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(document.getElementById("key-value").value);
      setStatus("account-status", "Key copied.", "ok");
    } catch {
      setStatus("account-status", "Select the key and copy it.", "err");
    }
  });
  document.getElementById("sign-out").addEventListener("click", () => {
    setSession("", null);
    sessionStorage.removeItem(LIVE_KEY);
    sessionStorage.removeItem(CHECKOUT_KEY);
    renderSession();
    renderPlayground();
    showSample();
    setStatus("auth-status", "Signed out.", "ok");
    document.getElementById("signin-title").textContent = "Sign in";
  });
}

async function boot() {
  bindNav();
  bindInvoices();
  bindDevelopers();
  bindPricing();
  bindWaitlist();
  bindConsulting();
  bindAuth();
  fillSampleSelect(SAMPLES);
  renderResults();
  renderPlayground();
  renderQuotes();
  renderSession();
  await refreshMe();
  if (token() && sessionStorage.getItem(CHECKOUT_KEY)) await resumeCheckout();
  loadSamples();
}

if (typeof document !== "undefined") {
  document.addEventListener("DOMContentLoaded", boot);
}
