"use strict";

/* =====================================================================
 * Schema: welche Felder je Prober im Formular erscheinen.
 * key = Pfad im Modul (z. B. "http.method"). Werte, die dem Default
 * entsprechen oder leer sind, werden aus dem YAML entfernt.
 * ===================================================================== */

const ipFields = (p, withSource = false) => [
  { key: `${p}.preferred_ip_protocol`, label: "Bevorzugtes IP-Protokoll", type: "select", options: ["ip4", "ip6"], default: "ip6" },
  { key: `${p}.ip_protocol_fallback`, label: "Fallback auf anderes Protokoll", type: "bool", default: true },
  ...(withSource ? [{ key: `${p}.source_ip_address`, label: "Quell-IP", type: "text", placeholder: "automatisch" }] : []),
];

const tlsFields = (p) => [
  { key: `${p}.insecure_skip_verify`, label: "Zertifikat nicht prüfen", type: "bool", default: false },
  { key: `${p}.server_name`, label: "Server Name (SNI)", type: "text", placeholder: "aus Target" },
  { key: `${p}.min_version`, label: "Min. TLS-Version", type: "select", options: ["TLS10", "TLS11", "TLS12", "TLS13"] },
  { key: `${p}.ca_file`, label: "CA-Datei", type: "text", placeholder: "/etc/ssl/certs/ca.pem" },
  { key: `${p}.cert_file`, label: "Client-Zertifikat", type: "text", placeholder: "/certs/client.crt" },
  { key: `${p}.key_file`, label: "Client-Key", type: "text", placeholder: "/certs/client.key" },
];

const rrFields = (p, all) => [
  { key: `${p}.fail_if_matches_regexp`, label: "Fehler, wenn ein RR matcht", type: "list", wide: true },
  { key: `${p}.fail_if_not_matches_regexp`, label: "Fehler, wenn kein RR matcht", type: "list", wide: true },
  ...(all
    ? [
        { key: `${p}.fail_if_all_match_regexp`, label: "Fehler, wenn alle RRs matchen", type: "list", wide: true },
        { key: `${p}.fail_if_none_matches_regexp`, label: "Fehler, wenn keiner matcht", type: "list", wide: true },
      ]
    : []),
];

const QUERY_RESPONSE = {
  type: "objlist",
  wide: true,
  addLabel: "Schritt hinzufügen",
  help: "Dialog in Reihenfolge: auf Regex warten (expect), Text senden (send) oder TLS starten (starttls). \\r und \\n werden als Steuerzeichen geschrieben.",
  fields: [
    { key: "expect", label: "expect (Regex)", type: "text", escape: true },
    { key: "send", label: "send", type: "text", escape: true },
    { key: "starttls", label: "starttls", type: "bool", default: false },
  ],
};

const SCHEMA = {
  http: [
    {
      group: "Anfrage", open: true, fields: [
        { key: "http.method", label: "Methode", type: "select", options: ["GET", "HEAD", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"], default: "GET" },
        { key: "http.valid_status_codes", label: "Gültige Statuscodes", type: "list", int: true, help: "Einer pro Zeile, leer = alle 2xx" },
        { key: "http.valid_http_versions", label: "Gültige HTTP-Versionen", type: "list", help: "z. B. HTTP/1.1, HTTP/2.0" },
        { key: "http.follow_redirects", label: "Redirects folgen", type: "bool", default: true },
        { key: "http.compression", label: "Kompression erwarten", type: "select", options: ["gzip", "br", "deflate", "identity"] },
        { key: "http.body_size_limit", label: "Max. Body-Größe", type: "text", placeholder: "unbegrenzt, z. B. 1MB" },
        { key: "http.proxy_url", label: "Proxy-URL", type: "text", placeholder: "http://proxy:3128" },
        { key: "http.headers", label: "Header", type: "kv", wide: true, keyPlaceholder: "Header", valuePlaceholder: "Wert" },
        { key: "http.body", label: "Request-Body", type: "textarea", wide: true, placeholder: '{"ping": true}' },
      ],
    },
    {
      group: "Validierung", fields: [
        { key: "http.fail_if_ssl", label: "Fehler bei TLS", type: "bool", default: false },
        { key: "http.fail_if_not_ssl", label: "Fehler ohne TLS", type: "bool", default: false },
        { key: "http.fail_if_body_matches_regexp", label: "Fehler, wenn Body matcht", type: "list", wide: true, help: "Regex, eine pro Zeile" },
        { key: "http.fail_if_body_not_matches_regexp", label: "Fehler, wenn Body nicht matcht", type: "list", wide: true, help: "Regex, eine pro Zeile" },
        {
          key: "http.fail_if_header_matches", label: "Fehler, wenn Header matcht", type: "objlist", wide: true, addLabel: "Regel hinzufügen",
          fields: [
            { key: "header", label: "Header", type: "text" },
            { key: "regexp", label: "Regex", type: "text" },
            { key: "allow_missing", label: "darf fehlen", type: "bool", default: false },
          ],
        },
        {
          key: "http.fail_if_header_not_matches", label: "Fehler, wenn Header nicht matcht", type: "objlist", wide: true, addLabel: "Regel hinzufügen",
          fields: [
            { key: "header", label: "Header", type: "text" },
            { key: "regexp", label: "Regex", type: "text" },
            { key: "allow_missing", label: "darf fehlen", type: "bool", default: false },
          ],
        },
      ],
    },
    {
      group: "Authentifizierung", fields: [
        { key: "http.basic_auth.username", label: "Basic Auth Benutzer", type: "text" },
        { key: "http.basic_auth.password", label: "Basic Auth Passwort", type: "text", secret: true },
        { key: "http.bearer_token", label: "Bearer Token", type: "text", secret: true },
      ],
    },
    { group: "TLS", fields: tlsFields("http.tls_config") },
    { group: "Netzwerk", fields: ipFields("http") },
  ],
  tcp: [
    {
      group: "Verbindung", open: true, fields: [
        { key: "tcp.tls", label: "TLS direkt beim Verbinden", type: "bool", default: false },
        { key: "tcp.query_response", label: "Query / Response", ...QUERY_RESPONSE },
      ],
    },
    { group: "TLS", fields: tlsFields("tcp.tls_config") },
    { group: "Netzwerk", fields: ipFields("tcp", true) },
  ],
  icmp: [
    {
      group: "ICMP", open: true, fields: [
        { key: "icmp.payload_size", label: "Payload-Größe (Byte)", type: "number" },
        { key: "icmp.ttl", label: "TTL", type: "number" },
        { key: "icmp.dont_fragment", label: "Don't Fragment", type: "bool", default: false, help: "nur IPv4, Linux" },
      ],
    },
    { group: "Netzwerk", fields: ipFields("icmp", true) },
  ],
  dns: [
    {
      group: "Abfrage", open: true, fields: [
        { key: "dns.query_name", label: "Abgefragter Name", type: "text", placeholder: "example.com", required: true },
        { key: "dns.query_type", label: "Record-Typ", type: "select", options: ["A", "AAAA", "CNAME", "MX", "NS", "TXT", "SOA", "SRV", "PTR", "CAA", "ANY"], default: "ANY" },
        { key: "dns.query_class", label: "Klasse", type: "select", options: ["IN", "CH", "ANY"], default: "IN" },
        { key: "dns.transport_protocol", label: "Transport", type: "select", options: ["udp", "tcp"], default: "udp" },
        { key: "dns.recursion_desired", label: "Rekursion anfordern", type: "bool", default: true },
        { key: "dns.dns_over_tls", label: "DNS over TLS", type: "bool", default: false },
        { key: "dns.valid_rcodes", label: "Gültige Rcodes", type: "list", help: "Einer pro Zeile, leer = NOERROR" },
      ],
    },
    { group: "Answer prüfen", fields: rrFields("dns.validate_answer_rrs", true) },
    { group: "Authority prüfen", fields: rrFields("dns.validate_authority_rrs") },
    { group: "Additional prüfen", fields: rrFields("dns.validate_additional_rrs") },
    { group: "TLS (DNS over TLS)", fields: tlsFields("dns.tls_config") },
    { group: "Netzwerk", fields: ipFields("dns", true) },
  ],
  grpc: [
    {
      group: "gRPC Health Check", open: true, fields: [
        { key: "grpc.service", label: "Service", type: "text", placeholder: "leer = gesamter Server" },
        { key: "grpc.tls", label: "TLS", type: "bool", default: false },
      ],
    },
    { group: "TLS", fields: tlsFields("grpc.tls_config") },
    { group: "Netzwerk", fields: ipFields("grpc") },
  ],
};

const PROBERS = Object.keys(SCHEMA);

const TARGET_HINT = {
  http: "https://example.com/health",
  tcp: "host:port",
  icmp: "host oder IP",
  dns: "DNS-Server, z. B. 1.1.1.1:53",
  grpc: "host:port",
};

const PRESETS = [
  { name: "http_2xx", title: "HTTP 2xx", desc: "GET, erwartet Status 2xx", mod: { prober: "http", timeout: "5s", http: { preferred_ip_protocol: "ip4" } } },
  {
    name: "http_post_2xx", title: "HTTP POST JSON", desc: "POST mit JSON-Body und Content-Type",
    mod: { prober: "http", timeout: "5s", http: { method: "POST", headers: { "Content-Type": "application/json" }, body: "{}", preferred_ip_protocol: "ip4" } },
  },
  {
    name: "http_content", title: "HTTP Inhalt prüfen", desc: "Body muss eine Regex enthalten, z. B. Health-Status",
    mod: { prober: "http", timeout: "5s", http: { fail_if_body_not_matches_regexp: ['"status"\\s*:\\s*"UP"'], preferred_ip_protocol: "ip4" } },
  },
  {
    name: "https_strict", title: "HTTPS strikt", desc: "Nur TLS ≥ 1.2, Zertifikat muss gültig sein",
    mod: { prober: "http", timeout: "5s", http: { fail_if_not_ssl: true, tls_config: { min_version: "TLS12" }, preferred_ip_protocol: "ip4" } },
  },
  {
    name: "http_basic_auth", title: "HTTP mit Basic Auth", desc: "Geschützter Endpunkt",
    mod: { prober: "http", timeout: "5s", http: { basic_auth: { username: "user", password: "secret" }, preferred_ip_protocol: "ip4" } },
  },
  {
    name: "http_redirect", title: "HTTP Redirect", desc: "Folgt nicht, erwartet 301/302",
    mod: { prober: "http", timeout: "5s", http: { follow_redirects: false, valid_status_codes: [301, 302], preferred_ip_protocol: "ip4" } },
  },
  { name: "tcp_connect", title: "TCP Connect", desc: "Port ist erreichbar", mod: { prober: "tcp", timeout: "5s", tcp: { preferred_ip_protocol: "ip4" } } },
  { name: "tcp_tls", title: "TCP + TLS", desc: "TLS-Handshake, liefert Zertifikatsablauf", mod: { prober: "tcp", timeout: "5s", tcp: { tls: true, preferred_ip_protocol: "ip4" } } },
  {
    name: "ssh_banner", title: "SSH Banner", desc: "Erwartet SSH-2.0-Begrüßung",
    mod: { prober: "tcp", timeout: "5s", tcp: { query_response: [{ expect: "^SSH-2.0-" }, { send: "SSH-2.0-blackbox-ssh-check" }], preferred_ip_protocol: "ip4" } },
  },
  {
    name: "smtp_starttls", title: "SMTP STARTTLS", desc: "EHLO, STARTTLS, AUTH angeboten",
    mod: {
      prober: "tcp", timeout: "5s", tcp: {
        query_response: [
          { expect: "^220 ([^ ]+) ESMTP (.+)$" }, { send: "EHLO prober\r" }, { expect: "^250-STARTTLS" },
          { send: "STARTTLS\r" }, { expect: "^220" }, { starttls: true }, { send: "EHLO prober\r" },
          { expect: "^250-AUTH" }, { send: "QUIT\r" },
        ],
        preferred_ip_protocol: "ip4",
      },
    },
  },
  {
    name: "imap_starttls", title: "IMAP STARTTLS", desc: "STARTTLS und IMAP4rev1-Capability",
    mod: {
      prober: "tcp", timeout: "5s", tcp: {
        query_response: [
          { expect: "OK.*STARTTLS" }, { send: ". STARTTLS" }, { expect: "OK" }, { starttls: true },
          { send: ". capability" }, { expect: "CAPABILITY IMAP4rev1" },
        ],
        preferred_ip_protocol: "ip4",
      },
    },
  },
  { name: "icmp", title: "ICMP Ping", desc: "Host antwortet auf Echo Request", mod: { prober: "icmp", timeout: "5s", icmp: { preferred_ip_protocol: "ip4" } } },
  {
    name: "dns_a", title: "DNS A-Record", desc: "Resolver liefert A-Record (Target = DNS-Server)",
    mod: { prober: "dns", timeout: "5s", dns: { query_name: "example.com", query_type: "A", valid_rcodes: ["NOERROR"], preferred_ip_protocol: "ip4" } },
  },
  {
    name: "dns_mx", title: "DNS MX-Record", desc: "MX-Record vorhanden",
    mod: {
      prober: "dns", timeout: "5s",
      dns: { query_name: "example.com", query_type: "MX", valid_rcodes: ["NOERROR"], validate_answer_rrs: { fail_if_not_matches_regexp: [".*\\tIN\\tMX\\t.*"] }, preferred_ip_protocol: "ip4" },
    },
  },
  { name: "dns_tcp", title: "DNS über TCP", desc: "SOA-Abfrage per TCP", mod: { prober: "dns", timeout: "5s", dns: { query_name: "example.com", query_type: "SOA", transport_protocol: "tcp", preferred_ip_protocol: "ip4" } } },
  { name: "grpc_health", title: "gRPC Health", desc: "grpc.health.v1, Klartext", mod: { prober: "grpc", timeout: "5s", grpc: { tls: false, preferred_ip_protocol: "ip4" } } },
  { name: "grpc_tls", title: "gRPC mit TLS", desc: "grpc.health.v1 über TLS", mod: { prober: "grpc", timeout: "5s", grpc: { tls: true, preferred_ip_protocol: "ip4" } } },
  { name: "custom", title: "Leeres Modul", desc: "Ohne Vorgaben", mod: { prober: "http", timeout: "5s" } },
];

const VIEWS = {
  modules: { title: "Module", sub: "Prober-Konfiguration in blackbox.yml" },
  jobs: { title: "Jobs & Targets", sub: "Prometheus-Scrape-Jobs, die Targets mit einem Modul prüfen" },
  probe: { title: "Probe testen", sub: "Einmalige Probe gegen den laufenden Blackbox Exporter mit Debug-Ausgabe" },
  files: { title: "Dateien", sub: "Aktueller Inhalt auf der Festplatte" },
};

const NAME_RE = /^[A-Za-z0-9_-]+$/;

/* =====================================================================
 * State
 * ===================================================================== */

const state = {
  modules: {},
  jobs: [],
  settings: {},
  saved: "",
  status: null,
  view: "modules",
  selected: null,
  editorTab: "form",
  filter: "",
  collapsed: new WeakSet(),
  probe: { module: "", target: "", result: null, running: false },
};

const snapshot = () => JSON.stringify({ modules: state.modules, jobs: state.jobs, settings: state.settings });
const isDirty = () => snapshot() !== state.saved;

/* =====================================================================
 * Helpers
 * ===================================================================== */

function h(tag, props, ...children) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (v === null || v === undefined || v === false) continue;
    if (k === "class") el.className = v;
    else if (k === "text") el.textContent = v;
    else if (k === "html") el.innerHTML = v;
    else if (k.startsWith("on")) el.addEventListener(k.slice(2), v);
    else if (k === "value") el.value = v;
    else if (k === "checked") el.checked = v;
    else el.setAttribute(k, v === true ? "" : v);
  }
  for (const c of children.flat(Infinity)) {
    if (c === null || c === undefined || c === false) continue;
    el.append(c instanceof Node ? c : document.createTextNode(String(c)));
  }
  return el;
}

const $ = (sel) => document.querySelector(sel);
const clone = (o) => JSON.parse(JSON.stringify(o));
const isEmpty = (v) =>
  v === undefined || v === null || v === "" ||
  (Array.isArray(v) && v.length === 0) ||
  (typeof v === "object" && !Array.isArray(v) && Object.keys(v).length === 0);

function getPath(obj, path) {
  return path.split(".").reduce((o, k) => (o && typeof o === "object" ? o[k] : undefined), obj);
}

function setPath(obj, path, value) {
  const keys = path.split(".");
  const stack = [obj];
  let cur = obj;
  for (const k of keys.slice(0, -1)) {
    if (typeof cur[k] !== "object" || cur[k] === null || Array.isArray(cur[k])) cur[k] = {};
    cur = cur[k];
    stack.push(cur);
  }
  const last = keys[keys.length - 1];
  if (isEmpty(value)) delete cur[last];
  else cur[last] = value;
  for (let i = keys.length - 2; i >= 0; i--) {
    if (isEmpty(stack[i + 1])) delete stack[i][keys[i]];
  }
}

const escapeCtl = (s) => String(s ?? "").replace(/\\/g, "\\\\").replace(/\r/g, "\\r").replace(/\n/g, "\\n").replace(/\t/g, "\\t");
const unescapeCtl = (s) => s.replace(/\\(\\|r|n|t)/g, (_, c) => ({ "\\": "\\", r: "\r", n: "\n", t: "\t" })[c]);

function parseDuration(s) {
  if (!s) return null;
  const units = { ms: 0.001, s: 1, m: 60, h: 3600, d: 86400, w: 604800, y: 31536000 };
  let total = 0, matched = "";
  for (const m of String(s).matchAll(/(\d+)(ms|s|m|h|d|w|y)/g)) { total += Number(m[1]) * units[m[2]]; matched += m[0]; }
  return matched === String(s) ? total : null;
}

const validDuration = (s) => !s || parseDuration(s) !== null;

function escapeHtml(s) {
  return String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
}

function highlightYaml(text) {
  return text.split("\n").map((line) => {
    const e = escapeHtml(line);
    if (/^\s*#/.test(line)) return `<span class="c">${e}</span>`;
    const m = e.match(/^(\s*(?:- )?)([^:\s][^:]*?)(:)(\s.*)?$/);
    if (m && !/^\s*- ["']/.test(line)) {
      return `${m[1]}<span class="k">${m[2]}</span>${m[3]}${m[4] ? valueSpan(m[4]) : ""}`;
    }
    const li = e.match(/^(\s*- )(.*)$/);
    if (li) return li[1] + valueSpan(li[2]);
    return e;
  }).join("\n");
}

function valueSpan(v) {
  const t = v.trim();
  if (/^-?\d+(\.\d+)?$/.test(t) || /^(true|false|null)$/.test(t)) return v.replace(t, `<span class="n">${t}</span>`);
  if (t === "|" || t === "[]" || t === "{}") return v;
  return v.replace(t, `<span class="s">${t}</span>`);
}

function toast(message, kind = "ok", ms = 4500) {
  const el = h("div", { class: `toast ${kind}` }, h("span", { class: `dot ${kind === "ok" ? "ok" : kind === "err" ? "err" : "unknown"}` }), h("div", { text: message }));
  $("#toasts").append(el);
  setTimeout(() => el.remove(), kind === "err" ? ms * 2 : ms);
}

async function api(method, path, body) {
  const res = await fetch(location.origin + path, {
    method,
    headers: body !== undefined ? { "Content-Type": "application/json" } : {},
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(typeof data.detail === "string" ? data.detail : `HTTP ${res.status}`);
  return data;
}

function debounce(fn, ms) {
  let t;
  return (...args) => { clearTimeout(t); t = setTimeout(() => fn(...args), ms); };
}

function uniqueName(base, taken) {
  if (!taken.has(base)) return base;
  let i = 2;
  while (taken.has(`${base}_${i}`)) i++;
  return `${base}_${i}`;
}

function changed() {
  const dirty = isDirty();
  $("#btn-save").disabled = !dirty;
  $("#btn-discard").disabled = !dirty;
  $("#dirty-hint").hidden = !dirty;
}

/* =====================================================================
 * Feld-Widgets
 * ===================================================================== */

function fieldLabel(f) {
  return h("span", { class: "field-label" }, f.label, f.key && !f.key.includes(" ") ? h("code", { text: f.key.split(".").pop() }) : null);
}

function renderField(obj, f, onChange) {
  const value = getPath(obj, f.key);
  const set = (v) => { setPath(obj, f.key, v); onChange(); };
  const wrap = (control, extraClass = "") =>
    h("label", { class: `field ${f.wide ? "wide" : ""} ${extraClass}` }, fieldLabel(f), control, f.help ? h("span", { class: "field-help", text: f.help }) : null);

  switch (f.type) {
    case "text":
    case "number": {
      const input = h("input", {
        type: f.type === "number" ? "number" : f.secret ? "password" : "text",
        value: f.escape ? escapeCtl(value) : value ?? "",
        placeholder: f.placeholder || "",
        oninput: (e) => {
          const raw = e.target.value;
          if (f.type === "number") set(raw === "" ? undefined : Number(raw));
          else set(f.escape ? unescapeCtl(raw) : raw);
        },
      });
      if (f.secret) input.addEventListener("focus", () => (input.type = "text"));
      if (f.secret) input.addEventListener("blur", () => (input.type = "password"));
      if (f.required && !value) input.classList.add("invalid");
      if (f.required) input.addEventListener("input", () => input.classList.toggle("invalid", !input.value));
      return wrap(input);
    }
    case "select": {
      const opts = [h("option", { value: "", text: f.default ? `Standard (${f.default})` : "—" })];
      for (const o of f.options) opts.push(h("option", { value: o, text: o }));
      const sel = h("select", { onchange: (e) => set(e.target.value === "" ? undefined : e.target.value) }, opts);
      sel.value = value ?? "";
      return wrap(sel);
    }
    case "bool": {
      const current = value ?? f.default ?? false;
      const sw = h("label", { class: "switch" },
        h("input", { type: "checkbox", checked: current, onchange: (e) => set(e.target.checked === (f.default ?? false) ? undefined : e.target.checked) }),
        h("span", { class: "track" }),
        h("span", { class: "muted", text: f.label }),
      );
      return h("div", { class: `field ${f.wide ? "wide" : ""}`, style: "justify-content:flex-end" }, sw, f.help ? h("span", { class: "field-help", text: f.help }) : null);
    }
    case "list": {
      const ta = h("textarea", {
        rows: 3,
        placeholder: f.placeholder || "Ein Eintrag pro Zeile",
        value: (value || []).join("\n"),
        oninput: (e) => {
          const items = e.target.value.split("\n").map((s) => s.trim()).filter(Boolean);
          set(f.int ? items.map(Number).filter((n) => !Number.isNaN(n)) : items);
        },
      });
      return wrap(ta);
    }
    case "textarea":
      return wrap(h("textarea", { rows: 4, value: value ?? "", placeholder: f.placeholder || "", oninput: (e) => set(e.target.value) }));
    case "kv":
      return wrap(kvWidget(value || {}, (v) => set(v), f));
    case "objlist":
      return wrap(objListWidget(value || [], (v) => set(v), f));
    default:
      return null;
  }
}

/** Key/Value-Editor. Zeilen werden lokal gehalten, damit leere Zeilen beim Tippen nicht verschwinden. */
function kvWidget(initial, onSet, opts = {}) {
  const rows = Object.entries(initial).map(([k, v]) => ({ k, v: String(v) }));
  const box = h("div", { class: "kv" });
  const emit = () => {
    const out = {};
    for (const r of rows) if (r.k.trim()) out[r.k.trim()] = r.v;
    onSet(out);
  };
  const draw = () => {
    box.replaceChildren(
      ...rows.map((r, i) =>
        h("div", { class: "kv-row" },
          h("input", { value: r.k, placeholder: opts.keyPlaceholder || "Name", oninput: (e) => { r.k = e.target.value; emit(); } }),
          h("input", { value: r.v, placeholder: opts.valuePlaceholder || "Wert", oninput: (e) => { r.v = e.target.value; emit(); } }),
          h("button", { class: "btn icon ghost danger", type: "button", title: "Entfernen", onclick: (e) => { e.preventDefault(); rows.splice(i, 1); emit(); draw(); } }, "×"),
        ),
      ),
      h("div", {}, h("button", { class: "btn sm ghost", type: "button", onclick: (e) => { e.preventDefault(); rows.push({ k: "", v: "" }); draw(); box.querySelector(".kv-row:last-of-type input")?.focus(); } }, "+ ", opts.addLabel || "Eintrag")),
    );
  };
  draw();
  return box;
}

function objListWidget(initial, onSet, f) {
  const items = clone(initial);
  const box = h("div", { class: "objlist" });
  const cols = f.fields.map((sf) => (sf.type === "bool" ? "auto" : "minmax(0,1fr)")).join(" ");
  const emit = () => {
    const out = items.map((it) => {
      const o = {};
      for (const sf of f.fields) if (!isEmpty(it[sf.key]) && !(sf.type === "bool" && it[sf.key] === (sf.default ?? false))) o[sf.key] = it[sf.key];
      for (const k of Object.keys(it)) if (!(k in o) && !f.fields.some((sf) => sf.key === k) && !isEmpty(it[k])) o[k] = it[k];
      return o;
    });
    onSet(out.filter((o) => Object.keys(o).length));
  };
  const draw = () => {
    box.replaceChildren(
      ...items.map((it, i) =>
        h("div", { class: "obj-row", style: `grid-template-columns: 22px ${cols} 30px` },
          h("span", { class: "idx", text: `${i + 1}.` }),
          ...f.fields.map((sf) =>
            sf.type === "bool"
              ? h("label", { class: "switch" },
                  h("input", { type: "checkbox", checked: it[sf.key] ?? sf.default ?? false, onchange: (e) => { it[sf.key] = e.target.checked; emit(); } }),
                  h("span", { class: "track" }), h("span", { class: "muted", text: sf.label }))
              : h("input", {
                  value: sf.escape ? escapeCtl(it[sf.key] ?? "") : it[sf.key] ?? "",
                  placeholder: sf.label,
                  oninput: (e) => { it[sf.key] = sf.escape ? unescapeCtl(e.target.value) : e.target.value; emit(); },
                }),
          ),
          h("button", { class: "btn icon ghost danger", type: "button", title: "Entfernen", onclick: (e) => { e.preventDefault(); items.splice(i, 1); emit(); draw(); } }, "×"),
        ),
      ),
      h("div", {}, h("button", { class: "btn sm ghost", type: "button", onclick: (e) => { e.preventDefault(); items.push({}); draw(); } }, "+ ", f.addLabel || "Eintrag")),
    );
  };
  draw();
  return box;
}

/* =====================================================================
 * View: Module
 * ===================================================================== */

function usedBy(moduleName) {
  return state.jobs.filter((j) => j.module === moduleName).map((j) => j.name);
}

function renderModules() {
  const root = $("#view-modules");
  const names = Object.keys(state.modules);
  if (state.selected && !(state.selected in state.modules)) state.selected = null;
  if (!state.selected && names.length) state.selected = names[0];

  const filter = state.filter.toLowerCase();
  const list = h("div", { class: "list" },
    h("div", { class: "list-toolbar" },
      h("input", { placeholder: "Filtern …", value: state.filter, oninput: (e) => { state.filter = e.target.value; renderModuleList(); } }),
      h("button", { class: "btn primary", onclick: openPresetDialog, title: "Neues Modul" }, "+ Neu"),
    ),
    h("div", { id: "module-list", style: "display:flex;flex-direction:column;gap:6px" }),
  );

  const editor = h("div", { class: "editor", id: "module-editor" });
  root.replaceChildren(names.length ? h("div", { class: "split" }, list, editor) : h("div", { class: "empty" },
    h("p", { text: "Noch keine Module vorhanden." }),
    h("button", { class: "btn primary", onclick: openPresetDialog }, "Erstes Modul anlegen"),
  ));
  if (!names.length) return;
  renderModuleList();
  renderEditor();

  function renderModuleList() {
    const f = state.filter.toLowerCase() || filter;
    $("#module-list").replaceChildren(
      ...Object.entries(state.modules)
        .filter(([n, m]) => !f || n.toLowerCase().includes(f) || (m.prober || "").includes(f))
        .map(([n, m]) => {
          const users = usedBy(n).length;
          return h("div", { class: `list-item ${n === state.selected ? "active" : ""}`, onclick: () => { state.selected = n; renderModules(); } },
            h("div", { style: "min-width:0" },
              h("div", { class: "name", text: n }),
              h("div", { class: "meta", text: `${m.timeout || "Standard-Timeout"} · ${users ? `${users} Job${users > 1 ? "s" : ""}` : "unbenutzt"}` }),
            ),
            h("span", { class: `badge ${m.prober}`, text: m.prober || "?" }),
          );
        }),
    );
  }
}

const updatePreview = debounce(async (name, mod) => {
  const pre = $("#module-preview");
  if (!pre) return;
  try {
    const { yaml } = await api("POST", "/api/yaml/dump", { [name]: mod });
    pre.innerHTML = highlightYaml(yaml.trimEnd());
  } catch (e) {
    pre.textContent = e.message;
  }
}, 200);

function renderEditor() {
  const name = state.selected;
  const mod = state.modules[name];
  const box = $("#module-editor");
  const prober = mod.prober;

  const onChange = () => { changed(); updatePreview(name, mod); updateGroupCounts(); refreshModuleMeta(); };

  const nameInput = h("input", {
    value: name,
    class: "mono",
    onchange: (e) => renameModule(name, e.target.value.trim(), e.target),
  });

  const seg = h("div", { class: "segmented" },
    PROBERS.map((p) => h("button", {
      class: p === prober ? "active" : "", type: "button",
      onclick: () => {
        if (p === prober) return;
        delete mod[prober];
        mod.prober = p;
        changed();
        renderModules();
      },
    }, p)),
  );

  const timeoutInput = h("input", {
    value: mod.timeout || "", placeholder: "5s",
    oninput: (e) => {
      const v = e.target.value.trim();
      e.target.classList.toggle("invalid", !validDuration(v));
      setPath(mod, "timeout", v);
      onChange();
    },
  });

  const used = usedBy(name);
  const head = h("div", { class: "panel" },
    h("div", { class: "panel-body" },
      h("div", { class: "editor-head" },
        h("label", { class: "field" }, h("span", { class: "field-label", text: "Modulname" }), nameInput),
        h("div", { class: "field" }, h("span", { class: "field-label", text: "Prober" }), seg),
        h("label", { class: "field" }, h("span", { class: "field-label" }, "Timeout", h("code", { text: "timeout" })), timeoutInput),
        h("div", { style: "display:flex;gap:8px" },
          h("button", { class: "btn", title: "Probe testen", onclick: () => { state.probe.module = name; location.hash = "#probe"; } }, "Testen"),
          h("button", { class: "btn", title: "Duplizieren", onclick: () => duplicateModule(name) }, "Duplizieren"),
          h("button", { class: "btn danger", title: "Löschen", onclick: () => deleteModule(name) }, "Löschen"),
        ),
      ),
      used.length ? h("p", { class: "field-help", style: "margin:12px 0 0" }, "Verwendet von: ", used.map((j, i) => [i ? ", " : "", h("span", { class: "mono", text: j })])) : null,
    ),
  );

  const tabs = h("div", { class: "tabs" },
    h("button", { class: state.editorTab === "form" ? "active" : "", onclick: () => { state.editorTab = "form"; renderEditor(); } }, "Formular"),
    h("button", { class: state.editorTab === "yaml" ? "active" : "", onclick: () => { state.editorTab = "yaml"; renderEditor(); } }, "YAML"),
  );

  let body;
  if (state.editorTab === "form") {
    const groups = (SCHEMA[prober] || []).map((g) => {
      const details = h("details", { class: "group", open: g.open || countSet(mod, g) > 0 },
        h("summary", {}, g.group, h("span", { class: "count", "data-group": g.group })),
        h("div", { class: "group-body grid" }, g.fields.map((f) => renderField(mod, f, onChange))),
      );
      return details;
    });
    body = h("div", { class: "editor" }, groups);
  } else {
    const ta = h("textarea", { class: "code", spellcheck: "false" });
    api("POST", "/api/yaml/dump", mod).then(({ yaml }) => (ta.value = yaml));
    body = h("div", { class: "panel" },
      h("div", { class: "panel-body", style: "display:flex;flex-direction:column;gap:12px" },
        h("div", { class: "hint info" }, "Freie Bearbeitung des Moduls. Hier gehen auch Optionen, die das Formular nicht kennt; das Formular lässt sie unverändert."),
        ta,
        h("div", {}, h("button", {
          class: "btn primary",
          onclick: async () => {
            try {
              const { data } = await api("POST", "/api/yaml/parse", { yaml: ta.value });
              if (!data || typeof data !== "object" || Array.isArray(data)) throw new Error("Das Modul muss ein Mapping sein.");
              if (!PROBERS.includes(data.prober)) throw new Error(`prober muss einer von ${PROBERS.join(", ")} sein.`);
              state.modules[name] = data;
              changed();
              toast("YAML übernommen");
              renderModules();
            } catch (e) {
              toast(e.message, "err");
            }
          },
        }, "Übernehmen")),
      ),
    );
  }

  const preview = h("div", { class: "panel" },
    h("div", { class: "panel-head" }, h("h3", { text: "Vorschau" }), h("span", { class: "faint mono", text: "blackbox.yml › modules" })),
    h("div", { class: "panel-body" }, h("pre", { class: "code", id: "module-preview" })),
  );

  box.replaceChildren(head, tabs, body, preview);
  updatePreview(name, mod);
  updateGroupCounts();

  function updateGroupCounts() {
    for (const g of SCHEMA[prober] || []) {
      const el = box.querySelector(`[data-group="${CSS.escape(g.group)}"]`);
      if (el) { const n = countSet(mod, g); el.textContent = n ? `${n} gesetzt` : ""; }
    }
  }
  function refreshModuleMeta() {
    const active = $("#module-list .list-item.active .meta");
    if (active) active.textContent = `${mod.timeout || "Standard-Timeout"} · ${used.length ? `${used.length} Job${used.length > 1 ? "s" : ""}` : "unbenutzt"}`;
  }
}

function countSet(mod, group) {
  return group.fields.filter((f) => !isEmpty(getPath(mod, f.key))).length;
}

function renameModule(oldName, newName, input) {
  if (newName === oldName) return;
  if (!NAME_RE.test(newName)) { toast("Name darf nur A-Z, a-z, 0-9, _ und - enthalten.", "err"); input.value = oldName; return; }
  if (newName in state.modules) { toast(`Modul '${newName}' existiert bereits.`, "err"); input.value = oldName; return; }
  const entries = Object.entries(state.modules).map(([k, v]) => [k === oldName ? newName : k, v]);
  state.modules = Object.fromEntries(entries);
  for (const j of state.jobs) if (j.module === oldName) j.module = newName;
  state.selected = newName;
  changed();
  renderModules();
}

function duplicateModule(name) {
  const n = uniqueName(`${name}_copy`, new Set(Object.keys(state.modules)));
  state.modules[n] = clone(state.modules[name]);
  state.selected = n;
  changed();
  renderModules();
}

function deleteModule(name) {
  const used = usedBy(name);
  if (used.length) { toast(`'${name}' wird noch von ${used.join(", ")} verwendet.`, "err"); return; }
  if (!confirm(`Modul '${name}' löschen?`)) return;
  delete state.modules[name];
  state.selected = null;
  changed();
  renderModules();
}

function openPresetDialog() {
  const dlg = h("dialog", {},
    h("div", { class: "panel-head" }, h("h2", { text: "Neues Modul aus Vorlage" }), h("button", { class: "btn icon ghost", onclick: () => dlg.close() }, "×")),
    h("div", { class: "panel-body" },
      h("div", { class: "presets" },
        PRESETS.map((p) => h("button", {
          class: "preset",
          onclick: () => {
            const n = uniqueName(p.name, new Set(Object.keys(state.modules)));
            state.modules[n] = clone(p.mod);
            state.selected = n;
            state.editorTab = "form";
            dlg.close();
            changed();
            renderModules();
          },
        },
          h("span", { class: "t" }, p.title, h("span", { class: `badge ${p.mod.prober}`, text: p.mod.prober })),
          h("span", { class: "d", text: p.desc }),
        )),
      ),
    ),
  );
  dlg.addEventListener("close", () => dlg.remove());
  document.body.append(dlg);
  dlg.showModal();
}

/* =====================================================================
 * View: Jobs & Targets
 * ===================================================================== */

const parseLabels = (s) => Object.fromEntries(
  s.split(",").map((p) => p.trim()).filter((p) => p.includes("=")).map((p) => [p.slice(0, p.indexOf("=")).trim(), p.slice(p.indexOf("=") + 1).trim()]).filter(([k]) => k),
);
const formatLabels = (o) => Object.entries(o || {}).map(([k, v]) => `${k}=${v}`).join(", ");

function probeEntry(job, target) {
  return state.status?.probes?.find((p) => p.job === job && p.instance === target);
}

function renderJobs() {
  const root = $("#view-jobs");
  const s = state.settings;
  const moduleNames = Object.keys(state.modules);

  const settingsPanel = h("div", { class: "panel" },
    h("div", { class: "panel-head" }, h("h3", { text: "Verbindung Prometheus → Blackbox" }), h("span", { class: "faint", text: "gilt für alle Jobs" })),
    h("div", { class: "panel-body" },
      h("div", { class: "settings-bar" },
        h("label", { class: "field" }, h("span", { class: "field-label", text: "Blackbox-Adresse aus Sicht von Prometheus" }),
          h("input", { class: "mono", value: s.blackbox_address || "", placeholder: "localhost:9115", oninput: (e) => { s.blackbox_address = e.target.value.trim(); changed(); } }),
          h("span", { class: "field-help", text: "In Docker Compose: blackbox:9115" })),
        h("label", { class: "field" }, h("span", { class: "field-label", text: "Basic Auth Benutzer (web.yml)" }),
          h("input", { value: s.username || "", placeholder: "keine Auth", oninput: (e) => { setPath(s, "username", e.target.value); changed(); } })),
        h("label", { class: "field" }, h("span", { class: "field-label", text: "Basic Auth Passwort" }),
          h("input", { type: "password", value: s.password || "", oninput: (e) => { setPath(s, "password", e.target.value); changed(); } })),
      ),
    ),
  );

  const toolbar = h("div", { class: "section-title" },
    h("span", { text: `${state.jobs.length} Job${state.jobs.length === 1 ? "" : "s"}` }),
    h("button", { class: "btn primary sm", disabled: !moduleNames.length, onclick: addJob }, "+ Job hinzufügen"),
  );

  const jobs = h("div", { class: "jobs" },
    !moduleNames.length ? h("div", { class: "hint warn" }, "Zuerst ein Modul anlegen.") : null,
    state.jobs.length ? state.jobs.map((job, idx) => renderJob(job, idx)) : h("div", { class: "empty", text: "Noch keine Jobs. Ein Job prüft eine Liste von Targets mit einem Modul." }),
  );

  root.replaceChildren(settingsPanel, toolbar, jobs);
}

function renderJob(job, idx) {
  const mod = state.modules[job.module];
  const prober = mod?.prober;
  const collapsed = state.collapsed.has(job);
  const card = h("div", { class: `panel job ${collapsed ? "collapsed" : ""}` });

  const draw = () => {
    const rerender = () => { const n = renderJob(job, idx); card.replaceWith(n); };
    const results = job.targets.map((t) => probeEntry(job.name, t.target));
    const up = results.filter((r) => r?.probe_success === 1).length;
    const known = results.filter((r) => r && r.probe_success !== undefined).length;

    const head = h("div", { class: "panel-head", onclick: (e) => {
      if (e.target.closest("button")) return;
      if (state.collapsed.has(job)) state.collapsed.delete(job); else state.collapsed.add(job);
      card.classList.toggle("collapsed");
    } },
      h("div", { class: "job-title" },
        h("span", { class: `dot ${!known ? "unknown" : up === known ? "ok" : "err"}` }),
        h("span", { class: "name", text: job.name || "(ohne Namen)" }),
        prober ? h("span", { class: `badge ${prober}`, text: `${prober} · ${job.module}` }) : h("span", { class: "badge err", text: `Modul fehlt: ${job.module}` }),
      ),
      h("div", { class: "job-summary" },
        h("span", { class: "stat", text: `${job.targets.length} Target${job.targets.length === 1 ? "" : "s"}` }),
        known ? h("span", { class: "stat", text: `${up}/${known} up` }) : null,
        h("button", { class: "btn sm ghost danger", onclick: () => {
          if (!confirm(`Job '${job.name}' löschen?`)) return;
          state.jobs.splice(idx, 1); changed(); renderJobs();
        } }, "Löschen"),
      ),
    );

    const timeoutWarn = h("div");
    const checkTimeouts = () => {
      const mt = parseDuration(mod?.timeout);
      const interval = parseDuration(job.scrape_interval) ?? 15;
      const st = parseDuration(job.scrape_timeout) ?? Math.min(10, interval);
      const msgs = [];
      if (job.scrape_timeout && job.scrape_interval && st > interval) msgs.push("scrape_timeout ist größer als scrape_interval.");
      if (mt !== null && mt >= st) msgs.push(`Modul-Timeout (${mod.timeout}) sollte kleiner als der Scrape-Timeout (${st}s) sein, sonst bricht Prometheus die Probe vorher ab.`);
      timeoutWarn.replaceChildren(...msgs.map((m) => h("div", { class: "hint warn", style: "margin-top:12px", text: m })));
    };

    const durInput = (key, placeholder) => h("input", {
      value: job[key] || "", placeholder,
      oninput: (e) => {
        const v = e.target.value.trim();
        e.target.classList.toggle("invalid", !validDuration(v));
        job[key] = v; changed(); checkTimeouts();
      },
    });

    const fields = h("div", { class: "job-fields" },
      h("label", { class: "field" }, h("span", { class: "field-label" }, "Jobname", h("code", { text: "job_name" })),
        h("input", { class: "mono", value: job.name, oninput: (e) => {
          job.name = e.target.value.trim();
          e.target.classList.toggle("invalid", !NAME_RE.test(job.name) || state.jobs.filter((j) => j.name === job.name).length > 1);
          card.querySelector(".job-title .name").textContent = job.name || "(ohne Namen)";
          changed();
        } })),
      h("label", { class: "field" }, h("span", { class: "field-label" }, "Modul", h("code", { text: "params.module" })),
        (() => {
          const sel = h("select", { onchange: (e) => { job.module = e.target.value; changed(); rerender(); } },
            Object.entries(state.modules).map(([n, m]) => h("option", { value: n, text: `${n} (${m.prober})` })));
          sel.value = job.module;
          return sel;
        })()),
      h("label", { class: "field" }, h("span", { class: "field-label" }, "Intervall", h("code", { text: "scrape_interval" })), durInput("scrape_interval", "global")),
      h("label", { class: "field" }, h("span", { class: "field-label" }, "Timeout", h("code", { text: "scrape_timeout" })), durInput("scrape_timeout", "global")),
    );
    checkTimeouts();

    const labels = h("div", {},
      h("div", { class: "section-title" }, h("span", { text: "Labels für alle Targets" })),
      kvWidget(job.labels || {}, (v) => { job.labels = v; changed(); }, { keyPlaceholder: "Label", valuePlaceholder: "Wert", addLabel: "Label" }),
    );

    const targetRows = h("div", { class: "targets" });
    const drawTargets = () => {
      targetRows.replaceChildren(
        ...job.targets.map((t, i) => {
          const r = probeEntry(job.name, t.target);
          const dot = h("span", { class: `dot ${r?.probe_success === 1 ? "ok" : r?.probe_success === 0 ? "err" : "unknown"}`, title: r ? (r.probe_success === 1 ? "up" : "down") : "keine Daten" });
          const metric = h("span", { class: "metric", text: r?.probe_duration_seconds !== undefined ? `${(r.probe_duration_seconds * 1000).toFixed(0)} ms` : "" });
          if (r?.probe_ssl_earliest_cert_expiry) {
            const days = Math.floor((r.probe_ssl_earliest_cert_expiry * 1000 - Date.now()) / 86400000);
            metric.title = `Zertifikat läuft in ${days} Tagen ab`;
            metric.textContent += ` · ${days} d`;
            if (days < 14) metric.style.color = "var(--warn)";
          }
          return h("div", { class: "target-row" },
            dot,
            h("input", { class: "mono", value: t.target, placeholder: TARGET_HINT[prober] || "target", oninput: (e) => { t.target = e.target.value; changed(); } }),
            h("input", { value: formatLabels(t.labels), placeholder: "Labels: env=prod, team=ops", onchange: (e) => { t.labels = parseLabels(e.target.value); e.target.value = formatLabels(t.labels); changed(); } }),
            metric,
            h("button", { class: "btn sm", disabled: !t.target, onclick: () => { state.probe = { ...state.probe, module: job.module, target: t.target, autorun: true }; location.hash = "#probe"; } }, "Testen"),
            h("button", { class: "btn icon ghost danger", title: "Entfernen", onclick: () => { job.targets.splice(i, 1); changed(); drawTargets(); } }, "×"),
          );
        }),
      );
    };
    drawTargets();

    const bulk = h("textarea", { rows: 4, placeholder: "Mehrere Targets, eins pro Zeile", style: "display:none;margin-top:8px" });
    const targets = h("div", {},
      h("div", { class: "section-title" },
        h("span", { text: "Targets" }),
        h("span", { style: "display:flex;gap:8px" },
          h("button", { class: "btn sm ghost", onclick: () => {
            if (bulk.style.display === "none") { bulk.style.display = ""; bulk.focus(); return; }
            const lines = bulk.value.split("\n").map((s) => s.trim()).filter(Boolean);
            const existing = new Set(job.targets.map((t) => t.target));
            for (const l of lines) if (!existing.has(l)) job.targets.push({ target: l, labels: {} });
            bulk.value = ""; bulk.style.display = "none";
            if (lines.length) { changed(); drawTargets(); }
          } }, "Mehrere einfügen"),
          h("button", { class: "btn sm", onclick: () => { job.targets.push({ target: "", labels: {} }); changed(); drawTargets(); targetRows.querySelector(".target-row:last-child input")?.focus(); } }, "+ Target"),
        ),
      ),
      targetRows,
      bulk,
      prober ? h("p", { class: "field-help", style: "margin-top:8px", text: `Format für ${prober}: ${TARGET_HINT[prober]}` }) : null,
    );

    card.replaceChildren(head, h("div", { class: "panel-body" }, fields, timeoutWarn, labels, targets));
  };
  draw();
  return card;
}

function addJob() {
  const taken = new Set(state.jobs.map((j) => j.name));
  const module = Object.keys(state.modules)[0];
  state.jobs.push({ name: uniqueName(`blackbox_${module}`, taken), module, scrape_interval: "30s", scrape_timeout: "", labels: {}, targets: [{ target: "", labels: {} }] });
  changed();
  renderJobs();
  const cards = document.querySelectorAll("#view-jobs .job");
  cards[cards.length - 1]?.scrollIntoView({ behavior: "smooth", block: "center" });
}

/* =====================================================================
 * View: Probe
 * ===================================================================== */

function renderProbe() {
  const root = $("#view-probe");
  const p = state.probe;
  const names = Object.keys(state.modules);
  if (!p.module || !(p.module in state.modules)) p.module = names[0] || "";
  const prober = state.modules[p.module]?.prober;

  const sel = h("select", { onchange: (e) => { p.module = e.target.value; renderProbe(); } },
    names.map((n) => h("option", { value: n, text: `${n} (${state.modules[n].prober})` })));
  sel.value = p.module;

  const target = h("input", { class: "mono", value: p.target, placeholder: TARGET_HINT[prober] || "target", oninput: (e) => (p.target = e.target.value), onkeydown: (e) => e.key === "Enter" && run() });
  const btn = h("button", { class: "btn primary", onclick: run, disabled: p.running }, p.running ? h("span", { class: "spinner" }) : null, p.running ? "Läuft …" : "Probe ausführen");

  const modDirty = state.saved && JSON.stringify(JSON.parse(state.saved).modules[p.module]) !== JSON.stringify(state.modules[p.module]);

  // replaceChildren ist die DOM-Methode, nicht h(): null würde als Text "null" erscheinen.
  root.replaceChildren(...[
    h("div", { class: "panel" },
      h("div", { class: "panel-body" },
        h("div", { class: "probe-form" },
          h("label", { class: "field" }, h("span", { class: "field-label", text: "Modul" }), sel),
          h("label", { class: "field" }, h("span", { class: "field-label", text: "Target" }), target),
          btn,
        ),
        modDirty ? h("div", { class: "hint warn", style: "margin-top:14px", text: "Dieses Modul hat ungespeicherte Änderungen. Die Probe läuft mit der gespeicherten Version im Exporter." }) : null,
      ),
    ),
    p.result ? renderProbeResult(p.result) : null,
  ].filter(Boolean));

  async function run() {
    if (!p.target.trim() || p.running) return;
    p.running = true; p.result = null; renderProbe();
    try {
      p.result = await api("GET", `/api/probe?module=${encodeURIComponent(p.module)}&target=${encodeURIComponent(p.target.trim())}`);
    } catch (e) {
      p.result = { error: e.message };
    }
    p.running = false;
    renderProbe();
  }

  if (p.autorun) { p.autorun = false; run(); }
}

function renderProbeResult(r) {
  if (r.error) return h("div", { class: "probe-result" }, h("div", { class: "hint warn", text: r.error }));
  const out = escapeHtml(r.output).split("\n").map((l) => {
    if (/^(Logs for the probe|Metrics that would have been returned|Module configuration):/.test(l)) return `<span class="h">${l}</span>`;
    if (/^probe_success 1/.test(l)) return `<span class="ok">${l}</span>`;
    if (/^probe_success 0/.test(l) || /level=(ERROR|error)/.test(l)) return `<span class="err">${l}</span>`;
    if (/^#/.test(l)) return `<span class="c">${l}</span>`;
    return l;
  }).join("\n");
  return h("div", { class: "probe-result" },
    h("div", { class: "result-head" },
      h("span", { class: "big" }, h("span", { class: `dot ${r.success ? "ok" : "err"}` }), r.success ? "Erfolgreich" : "Fehlgeschlagen"),
      r.duration !== null ? h("span", { class: "badge", text: `${(r.duration * 1000).toFixed(1)} ms` }) : null,
    ),
    h("pre", { class: "code", html: out }),
  );
}

/* =====================================================================
 * View: Dateien
 * ===================================================================== */

async function renderFiles() {
  const root = $("#view-files");
  root.replaceChildren(h("p", { class: "muted", text: "Lade …" }));
  try {
    const f = await api("GET", "/api/files");
    const panel = (title, file) => h("div", { class: "panel" },
      h("div", { class: "panel-head" }, h("h3", { text: title }), h("span", { class: "faint mono", text: file.path })),
      h("div", { class: "panel-body" }, h("pre", { class: "code", html: highlightYaml(file.content || "# (leer)") })),
    );
    root.replaceChildren(h("div", { class: "preview-grid" }, panel("Blackbox Exporter", f.blackbox), panel("Prometheus Scrape-Config", f.scrape)));
  } catch (e) {
    root.replaceChildren(h("div", { class: "hint warn", text: e.message }));
  }
}

/* =====================================================================
 * Status, Laden, Speichern, Routing
 * ===================================================================== */

function renderStatus() {
  const s = state.status;
  const svc = (name, info) => h("div", { class: "svc" },
    h("span", { class: `dot ${!info ? "unknown" : info.up ? "ok" : "err"}` }),
    h("div", {}, h("b", { text: name }), h("small", { text: info?.url || "" })),
  );
  $("#service-status").replaceChildren(svc("Blackbox Exporter", s?.blackbox), svc("Prometheus", s?.prometheus));
}

async function refreshStatus() {
  try {
    state.status = await api("GET", "/api/status");
  } catch {
    state.status = null;
  }
  renderStatus();
  if (state.view === "jobs" && !document.activeElement?.closest("#view-jobs")) renderJobs();
}

async function load() {
  const data = await api("GET", "/api/config");
  state.modules = data.modules || {};
  state.jobs = (data.jobs || []).map((j) => ({ ...j, labels: j.labels || {}, targets: j.targets || [] }));
  state.settings = data.settings || {};
  state.saved = snapshot();
  if (state.jobs.length > 3) state.jobs.forEach((j) => state.collapsed.add(j));
  changed();
  render();
}

async function save() {
  const btn = $("#btn-save");
  btn.disabled = true;
  try {
    const res = await api("PUT", "/api/config", { modules: state.modules, jobs: state.jobs, settings: state.settings });
    state.saved = snapshot();
    const parts = [];
    for (const [name, r] of [["Blackbox", res.blackbox], ["Prometheus", res.prometheus]]) {
      if (!r) continue;
      parts.push(`${name}: ${r.ok ? "neu geladen" : r.message}`);
    }
    const warn = [res.blackbox, res.prometheus].some((r) => r && !r.ok);
    toast(parts.length ? `Gespeichert.\n${parts.join("\n")}` : "Keine Änderungen an den Dateien.", warn ? "warn" : "ok", warn ? 9000 : 4500);
    setTimeout(refreshStatus, 3000);
  } catch (e) {
    toast(e.message, "err");
  }
  changed();
  render();
}

function render() {
  const v = state.view;
  document.querySelectorAll(".view").forEach((el) => el.classList.toggle("active", el.id === `view-${v}`));
  document.querySelectorAll(".nav-link").forEach((el) => el.classList.toggle("active", el.dataset.view === v));
  $("#view-title").textContent = VIEWS[v].title;
  $("#view-sub").textContent = VIEWS[v].sub;
  ({ modules: renderModules, jobs: renderJobs, probe: renderProbe, files: renderFiles })[v]();
}

function route() {
  const v = location.hash.slice(1);
  state.view = v in VIEWS ? v : "modules";
  render();
}

$("#btn-save").addEventListener("click", save);
$("#btn-discard").addEventListener("click", () => { if (confirm("Alle ungespeicherten Änderungen verwerfen?")) load().catch((e) => toast(e.message, "err")); });
window.addEventListener("hashchange", route);
window.addEventListener("beforeunload", (e) => { if (isDirty()) e.preventDefault(); });
document.addEventListener("keydown", (e) => {
  if ((e.ctrlKey || e.metaKey) && e.key === "s") { e.preventDefault(); if (isDirty()) save(); }
});

state.view = location.hash.slice(1) in VIEWS ? location.hash.slice(1) : "modules";
load().then(refreshStatus).catch((e) => toast(`Laden fehlgeschlagen: ${e.message}`, "err"));
setInterval(refreshStatus, 15000);
