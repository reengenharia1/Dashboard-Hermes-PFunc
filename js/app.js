"use strict";

const CSV_NAME = "Relatório de acomp. projetos funcionais 06.12.2026.csv";
const LS_CSV = "hermes-csv";
const LS_NAME = "hermes-csv-name";
const LS_THEME = "hermes-theme";
const SVG_NS = "http://www.w3.org/2000/svg";

const GRUPO_ORDER = ["Em andamento", "Aprovado", "Não recebido", "N/A"];
const GRUPO_COLOR = {
  "Em andamento": "#3b82f6",
  Aprovado: "#22c55e",
  "Não recebido": "#f59e0b",
  "N/A": "#ef4444"
};
const ANDAMENTO = new Set([
  "Em análise (GEENG)",
  "Aguardando esclarecimentos",
  "Em condições de aprovação"
]);
const STATUS_ORDER = [
  "Não recebido",
  "N/A",
  "Em análise (GEENG)",
  "Aguardando esclarecimentos",
  "Em condições de aprovação",
  "Aprovado com ressalvas"
];
const STATUS_COLOR = {
  "Não recebido": "#f59e0b",
  "N/A": "#ef4444",
  "Em análise (GEENG)": "#3b82f6",
  "Aguardando esclarecimentos": "#a855f7",
  "Em condições de aprovação": "#22d3ee",
  "Aprovado com ressalvas": "#22c55e"
};
const BAR_COLORS = ["#3b82f6", "#22d3ee", "#a855f7", "#22c55e", "#f59e0b", "#ef4444", "#ec4899", "#14b8a6", "#6366f1"];
const MODO_ORDER = ["Rodovia", "Trens/Metrô", "VLT", "Aeroporto"];
const PRI_BARS = [
  { key: "1", label: "P1" },
  { key: "2", label: "P2" },
  { key: "3", label: "P3" },
  { key: "4", label: "P4" },
  { key: "5", label: "P5" },
  { key: "6", label: "P6" },
  { key: "7+", label: "P7+" },
  { key: "none", label: "Sem prioridade" }
];
const FIELD_LABELS = {
  concessionaria: "Concessionária",
  sei: "SEI Regulatório",
  rodovia: "Rodovia",
  descricao: "Descrição",
  municipio: "Município",
  prioridade: "Prioridade",
  estudos: "Estudos iniciais",
  processo: "Processo do projeto funcional",
  status: "Status do projeto funcional",
  analise: "Análise SUPEP",
  dataEmail: "Data do e-mail",
  dataAtendimento: "Data de atendimento"
};
const REQUIRED = Object.keys(FIELD_LABELS);
const HEADER_SPECS = [
  { key: "concessionaria", test: (h) => h === "concessionaria" },
  { key: "sei", test: (h) => h === "sei regulatorio" || h.startsWith("sei regulatorio") },
  { key: "rodovia", test: (h) => h === "rodovia" },
  { key: "descricao", test: (h) => h === "descricao" },
  { key: "municipio", test: (h) => h === "municipio" },
  { key: "prioridade", test: (h) => h === "prioridade" },
  { key: "estudos", test: (h) => h.includes("estudos iniciais") },
  { key: "processo", test: (h) => h === "processo projeto funcional" },
  { key: "status", test: (h) => h.includes("status") && h.includes("projeto") },
  { key: "analise", test: (h) => h.includes("supep") || (h.includes("analise") && h.includes("carta")) },
  { key: "dataEmail", test: (h) => h.includes("data") && h.includes("mail") },
  { key: "dataAtendimento", test: (h) => h.includes("atendimento") }
];
const KPI_DEFS = [
  { id: "total", label: "Total de Processos", icon: "i-doc", accent: "#3b82f6", action: "clear-status", kind: "int" },
  { id: "andamento", label: "Em andamento", icon: "i-refresh", accent: "#38bdf8", action: "grupo:Em andamento", kind: "int" },
  { id: "aprovado", label: "Aprovado", icon: "i-check", accent: "#22c55e", action: "grupo:Aprovado", kind: "int" },
  { id: "nao", label: "Não recebido", icon: "i-clock", accent: "#f59e0b", action: "grupo:Não recebido", kind: "int" },
  { id: "na", label: "N/A", icon: "i-archive", accent: "#ef4444", action: "grupo:N/A", kind: "int" },
  { id: "conc", label: "Concessionárias", icon: "i-building", accent: "#a855f7", action: "", kind: "int" },
  { id: "pct", label: "% Aprovados", icon: "i-percent", accent: "#34d399", action: "grupo:Aprovado", kind: "pct" }
];
const ALL_LABEL = {
  "f-grupo": "Todos",
  "f-concessionaria": "Todas",
  "f-modo": "Todos",
  "f-rodovia": "Todas",
  "f-status": "Todos",
  "f-prioridade": "Todas"
};

const state = { rows: [], source: "", fileName: "" };
const filters = {
  grupo: "",
  concessionaria: "",
  modo: "",
  rodovia: "",
  status: "",
  prioridade: "",
  search: ""
};

let toastTimer = 0;
let lastFocus = null;
let kpisReady = false;

function reduceMotion() {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

function el(tag, cls, text) {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  if (text != null) node.textContent = text;
  return node;
}

function clean(value) {
  return String(value == null ? "" : value).replace(/\s+/g, " ").trim();
}

function formatInt(n) {
  return Math.round(n).toLocaleString("pt-BR");
}

function formatPct(n) {
  return n.toLocaleString("pt-BR", { minimumFractionDigits: 1, maximumFractionDigits: 1 }) + "%";
}

function formatDate(value) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  return match ? match[3] + "/" + match[2] + "/" + match[1] : value;
}

function dash(value) {
  return value ? value : "—";
}

function tipText(label, value, total) {
  const pct = total ? (value / total) * 100 : 0;
  return label + ": " + value.toLocaleString("pt-BR") + " (" + formatPct(pct) + ")";
}

function niceMax(n) {
  if (n <= 0) return 1;
  const exp = Math.pow(10, Math.floor(Math.log10(n)));
  const fraction = n / exp;
  const steps = [1, 1.2, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10];
  const nice = steps.find((step) => step >= fraction) || 10;
  return nice * exp;
}

function axisTicks(max, count) {
  const ticks = [];
  for (let i = 0; i <= count; i += 1) ticks.push((max * i) / count);
  return ticks;
}

function normalizeHeader(value) {
  return clean(value)
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[—–−-]/g, " ")
    .replace(/[^a-z0-9/ ]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function detectDelimiter(text) {
  let semis = 0;
  let commas = 0;
  let quoted = false;
  for (let i = 0; i < text.length; i += 1) {
    const char = text[i];
    if (quoted) {
      if (char === '"') {
        if (text[i + 1] === '"') i += 1;
        else quoted = false;
      }
      continue;
    }
    if (char === '"') quoted = true;
    else if (char === "\n") break;
    else if (char === ";") semis += 1;
    else if (char === ",") commas += 1;
  }
  return commas > semis ? "," : ";";
}

function tokenize(text) {
  let source = String(text || "");
  if (source.charCodeAt(0) === 0xfeff) source = source.slice(1);
  const sep = detectDelimiter(source);
  const rows = [];
  let row = [];
  let field = "";
  let quoted = false;
  for (let i = 0; i < source.length; i += 1) {
    const char = source[i];
    if (quoted) {
      if (char === '"') {
        if (source[i + 1] === '"') {
          field += '"';
          i += 1;
        } else quoted = false;
      } else field += char;
    } else if (char === '"') quoted = true;
    else if (char === sep) {
      row.push(field);
      field = "";
    } else if (char === "\n") {
      row.push(field);
      rows.push(row);
      row = [];
      field = "";
    } else if (char !== "\r") field += char;
  }
  if (field.length || row.length) {
    row.push(field);
    rows.push(row);
  }
  while (rows.length && rows[rows.length - 1].every((cell) => cell === "")) rows.pop();
  return rows;
}

function mapHeaders(header) {
  const normalized = header.map(normalizeHeader);
  const index = {};
  HEADER_SPECS.forEach((spec) => {
    const found = normalized.findIndex(spec.test);
    if (found >= 0) index[spec.key] = found;
  });
  return index;
}

function grupoOf(status) {
  const value = clean(status);
  if (!value || /^n\/?a$/i.test(value)) return "N/A";
  if (value === "Aprovado com ressalvas") return "Aprovado";
  if (value === "Não recebido") return "Não recebido";
  if (ANDAMENTO.has(value)) return "Em andamento";
  return "Em andamento";
}

function modoOf(name) {
  const value = name.toLowerCase();
  if (value.includes("vlt")) return "VLT";
  if (value.includes("aeroporto") || value.includes("voa")) return "Aeroporto";
  if (
    value.includes("linha") ||
    value.includes("viamobilidade") ||
    value.includes("via quatro") ||
    value.includes("trivia") ||
    value.includes("trem")
  ) return "Trens/Metrô";
  return "Rodovia";
}

function normRodovia(value) {
  const text = clean(value);
  if (!text) return "";
  return text
    .replace(/\b(SP|SPA|SPI|SPD|BR)(?=\d)/gi, (prefix) => prefix.toUpperCase() + " ")
    .replace(/\s+/g, " ")
    .trim();
}

function priBucket(row) {
  if (row.prioridade == null) return "none";
  if (row.prioridade >= 7) return "7+";
  return String(row.prioridade);
}

function priClass(row) {
  if (row.prioridade == null) return "none";
  if (row.prioridade >= 7) return "p7";
  return "p" + row.prioridade;
}

function buildRow(cells, index, id) {
  const get = (key) => clean(cells[index[key]] || "");
  const status = get("status");
  const priority = get("prioridade").replace(/\s+/g, "");
  const rodovia = normRodovia(get("rodovia"));
  const concessionaria = get("concessionaria");
  return {
    id,
    concessionaria,
    concessionariaKey: concessionaria || "__blank__",
    sei: get("sei"),
    rodovia,
    rodoviaKey: rodovia || "__blank__",
    descricao: get("descricao"),
    municipio: get("municipio"),
    prioridade: /^\d+$/.test(priority) ? Number(priority) : null,
    estudos: get("estudos"),
    processo: get("processo"),
    status: status || "N/A",
    grupo: grupoOf(status),
    analise: get("analise"),
    dataEmail: get("dataEmail"),
    dataAtendimento: get("dataAtendimento"),
    modo: modoOf(concessionaria)
  };
}

function parseCsv(text) {
  if (typeof text !== "string" || !text.trim()) throw new Error("O arquivo CSV está vazio.");
  const table = tokenize(text);
  if (!table.length) throw new Error("O arquivo CSV está vazio.");
  const index = mapHeaders(table[0]);
  const missing = REQUIRED.filter((key) => index[key] == null);
  if (missing.length) {
    throw new Error("Colunas ausentes: " + missing.map((key) => FIELD_LABELS[key]).join(", ") + ".");
  }
  const rows = [];
  for (let i = 1; i < table.length; i += 1) {
    const cells = table[i];
    if (!cells.some((cell) => clean(cell))) continue;
    rows.push(buildRow(cells, index, rows.length));
  }
  return rows;
}

function decodeBuffer(buffer) {
  const bytes = new Uint8Array(buffer);
  let start = 0;
  if (bytes.length >= 3 && bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf) start = 3;
  const utf8 = new TextDecoder("utf-8").decode(bytes.subarray(start));
  const broken = (utf8.match(/\uFFFD/g) || []).length;
  if (broken > 0) {
    try {
      return new TextDecoder("windows-1252").decode(bytes.subarray(start));
    } catch (err) {
      return utf8;
    }
  }
  return utf8;
}

function pass(row, except) {
  if (except !== "grupo" && filters.grupo && row.grupo !== filters.grupo) return false;
  if (except !== "concessionaria" && filters.concessionaria && row.concessionariaKey !== filters.concessionaria) return false;
  if (except !== "modo" && filters.modo && row.modo !== filters.modo) return false;
  if (except !== "rodovia" && filters.rodovia && row.rodoviaKey !== filters.rodovia) return false;
  if (except !== "status" && filters.status && row.status !== filters.status) return false;
  if (except !== "prioridade" && filters.prioridade && priBucket(row) !== filters.prioridade) return false;
  return true;
}

function matchesSearch(row) {
  const query = filters.search.trim().toLowerCase();
  if (!query) return true;
  return [row.sei, row.descricao, row.concessionaria, row.municipio].join("\n").toLowerCase().includes(query);
}

function hasActiveFilters() {
  return Boolean(
    filters.grupo ||
    filters.concessionaria ||
    filters.modo ||
    filters.rodovia ||
    filters.status ||
    filters.prioridade ||
    filters.search.trim()
  );
}

function sortStatus(a, b) {
  const ia = STATUS_ORDER.indexOf(a);
  const ib = STATUS_ORDER.indexOf(b);
  if (ia === -1 && ib === -1) return a.localeCompare(b, "pt-BR");
  if (ia === -1) return 1;
  if (ib === -1) return -1;
  return ia - ib;
}

function statusColor(status, index) {
  return STATUS_COLOR[status] || BAR_COLORS[index % BAR_COLORS.length];
}

function rodLabel(key) {
  return key === "__blank__" ? "Não informada" : key;
}

function comparePt(a, b) {
  return String(a).localeCompare(String(b), "pt-BR", { numeric: true, sensitivity: "base" });
}

function toast(message, type) {
  const node = document.getElementById("toast");
  node.hidden = false;
  node.textContent = message;
  node.classList.toggle("error", type === "error");
  window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => {
    node.hidden = true;
  }, 4200);
}

function applyTheme(theme) {
  const next = theme === "light" ? "light" : "dark";
  document.documentElement.setAttribute("data-theme", next);
  try { localStorage.setItem(LS_THEME, next); } catch (err) { /* ignore quota */ }
  const button = document.getElementById("btn-theme");
  const light = next === "light";
  button.setAttribute("aria-pressed", light ? "true" : "false");
  button.setAttribute("aria-label", light ? "Ativar tema escuro" : "Ativar tema claro");
}

function updateChrome() {
  const source = document.getElementById("source-label");
  const restore = document.getElementById("btn-restore");
  if (state.source === "import") {
    source.textContent = "CSV importado · " + state.fileName;
    restore.hidden = false;
  } else if (state.fileName) {
    source.textContent = "CSV original · " + state.fileName;
    restore.hidden = true;
  } else {
    source.textContent = "Nenhum CSV carregado";
    restore.hidden = true;
  }
}

function showFatal(message) {
  const banner = document.getElementById("banner");
  banner.hidden = false;
  banner.textContent = message;
  state.rows = [];
  state.source = "";
  state.fileName = "";
  updateChrome();
  renderAll();
}

function setData(rows, source, fileName) {
  document.getElementById("banner").hidden = true;
  state.rows = rows;
  state.source = source;
  state.fileName = fileName;
  filters.grupo = "";
  filters.concessionaria = "";
  filters.modo = "";
  filters.rodovia = "";
  filters.status = "";
  filters.prioridade = "";
  filters.search = "";
  const search = document.getElementById("search");
  if (search) search.value = "";
  closeDetail(true);
  updateChrome();
  renderAll();
}

function tween(node, to, format) {
  const from = Number(node.dataset.n || 0);
  node.dataset.n = String(to);
  node._token = (node._token || 0) + 1;
  const token = node._token;
  if (reduceMotion() || from === to) {
    node.textContent = format(to);
    return;
  }
  const start = performance.now();
  function frame(now) {
    if (node._token !== token) return;
    const progress = Math.min(1, (now - start) / 650);
    const eased = 1 - Math.pow(1 - progress, 3);
    const value = progress === 1 ? to : from + (to - from) * eased;
    node.textContent = format(value);
    if (progress < 1) requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}

function paintIcon(svg, id) {
  const symbol = document.getElementById(id);
  if (!symbol) return;
  symbol.querySelectorAll("path, circle").forEach((node) => {
    const copy = node.cloneNode(true);
    copy.setAttribute("fill", "none");
    copy.setAttribute("stroke", "currentColor");
    copy.setAttribute("stroke-width", "1.8");
    copy.setAttribute("stroke-linecap", "round");
    copy.setAttribute("stroke-linejoin", "round");
    svg.appendChild(copy);
  });
}

function icon(id) {
  const svg = document.createElementNS(SVG_NS, "svg");
  svg.setAttribute("class", "icon");
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("aria-hidden", "true");
  paintIcon(svg, id);
  return svg;
}

function hydrateIcons() {
  document.querySelectorAll("svg.icon use").forEach((use) => {
    const id = (use.getAttribute("href") || use.getAttribute("xlink:href") || "").replace("#", "");
    const svg = use.ownerSVGElement;
    if (!svg || !id) return;
    if (!svg.getAttribute("viewBox")) svg.setAttribute("viewBox", "0 0 24 24");
    use.remove();
    paintIcon(svg, id);
  });
}

function buildKpis() {
  const host = document.getElementById("kpis");
  host.replaceChildren();
  KPI_DEFS.forEach((def) => {
    const card = el(def.action ? "button" : "div", "kpi");
    if (def.action) card.type = "button";
    card.style.setProperty("--accent", def.accent);
    card.dataset.kpi = def.action;
    const mark = el("span", "kpi-ico");
    mark.appendChild(icon(def.icon));
    const label = el("span", "kpi-label", def.label);
    const value = el("span", "kpi-value", def.kind === "pct" ? "0,0%" : "0");
    value.dataset.kpiValue = def.id;
    card.append(mark, label, value);
    host.appendChild(card);
  });
  kpisReady = true;
}

function renderKpis(rows) {
  if (!kpisReady) buildKpis();
  const counts = { "Em andamento": 0, Aprovado: 0, "Não recebido": 0, "N/A": 0 };
  const names = new Set();
  rows.forEach((row) => {
    counts[row.grupo] = (counts[row.grupo] || 0) + 1;
    if (row.concessionaria) names.add(row.concessionaria);
  });
  const total = rows.length;
  const values = {
    total,
    andamento: counts["Em andamento"],
    aprovado: counts.Aprovado,
    nao: counts["Não recebido"],
    na: counts["N/A"],
    conc: names.size,
    pct: total ? (counts.Aprovado / total) * 100 : 0
  };
  document.querySelectorAll(".kpi").forEach((card) => {
    const action = card.dataset.kpi || "";
    card.classList.toggle("is-active", action.startsWith("grupo:") && action.slice(6) === filters.grupo && filters.grupo !== "");
  });
  KPI_DEFS.forEach((def) => {
    const node = document.querySelector('[data-kpi-value="' + def.id + '"]');
    if (node) tween(node, values[def.id], def.kind === "pct" ? formatPct : formatInt);
  });
}

function grow(container, selector, prop) {
  const nodes = container.querySelectorAll(selector);
  if (reduceMotion()) {
    nodes.forEach((node) => { node.style[prop] = node.dataset.target + "%"; });
    return;
  }
  requestAnimationFrame(() => {
    requestAnimationFrame(() => {
      nodes.forEach((node) => { node.style[prop] = node.dataset.target + "%"; });
    });
  });
}

function renderDonut(rows) {
  const host = document.getElementById("chart-donut");
  host.replaceChildren();
  const counts = {};
  GRUPO_ORDER.forEach((grupo) => { counts[grupo] = 0; });
  rows.forEach((row) => { counts[row.grupo] = (counts[row.grupo] || 0) + 1; });
  const total = rows.length;
  const wrap = el("div", "donut-wrap");
  const svg = document.createElementNS(SVG_NS, "svg");
  svg.setAttribute("viewBox", "0 0 120 120");
  svg.setAttribute("class", "donut");
  svg.setAttribute("role", "img");
  svg.setAttribute("aria-label", "Gráfico de status dos processos");
  const radius = 42;
  const circ = 2 * Math.PI * radius;
  const bg = document.createElementNS(SVG_NS, "circle");
  bg.setAttribute("cx", "60");
  bg.setAttribute("cy", "60");
  bg.setAttribute("r", String(radius));
  bg.setAttribute("class", "donut-bg");
  svg.appendChild(bg);
  const group = document.createElementNS(SVG_NS, "g");
  group.setAttribute("transform", "rotate(-90 60 60)");
  if (total > 0) {
    const visible = GRUPO_ORDER.filter((grupo) => counts[grupo] > 0);
    const gap = visible.length > 1 ? 1.8 : 0;
    let offset = 0;
    GRUPO_ORDER.forEach((grupo) => {
      const count = counts[grupo];
      if (!count) return;
      const raw = (count / total) * circ;
      const sliceGap = raw > 8 ? gap : 0;
      const len = Math.max(0.8, raw - sliceGap);
      const seg = document.createElementNS(SVG_NS, "circle");
      seg.setAttribute("cx", "60");
      seg.setAttribute("cy", "60");
      seg.setAttribute("r", String(radius));
      seg.setAttribute("class", "donut-seg" + (filters.grupo && filters.grupo !== grupo ? " is-dim" : "") + (filters.grupo === grupo ? " is-active" : ""));
      seg.setAttribute("stroke", GRUPO_COLOR[grupo] || "#64748b");
      seg.dataset.key = grupo;
      seg.dataset.tip = tipText(grupo, count, total);
      seg.style.strokeDasharray = reduceMotion() ? len + " " + (circ - len) : "0 " + circ;
      seg.style.strokeDashoffset = String(-offset);
      seg.dataset.len = String(len);
      seg.dataset.circ = String(circ);
      group.appendChild(seg);
      offset += len + sliceGap;
    });
  }
  svg.appendChild(group);
  wrap.appendChild(svg);
  const legend = el("div", "legend");
  GRUPO_ORDER.forEach((grupo) => {
    const button = el("button");
    button.type = "button";
    button.dataset.key = grupo;
    button.dataset.tip = tipText(grupo, counts[grupo], total);
    button.setAttribute("aria-pressed", filters.grupo === grupo ? "true" : "false");
    if (filters.grupo && filters.grupo !== grupo) button.classList.add("is-dim");
    if (filters.grupo === grupo) button.classList.add("is-active");
    const dot = document.createElement("i");
    dot.style.background = GRUPO_COLOR[grupo];
    button.append(dot, document.createTextNode(grupo));
    legend.appendChild(button);
  });
  wrap.appendChild(legend);
  host.appendChild(wrap);
  if (!reduceMotion()) {
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        host.querySelectorAll(".donut-seg").forEach((seg) => {
          const len = Number(seg.dataset.len);
          const circValue = Number(seg.dataset.circ);
          seg.style.strokeDasharray = len + " " + (circValue - len);
        });
      });
    });
  }
}

function renderHorizontal(host, items, tone) {
  host.replaceChildren();
  if (!items.length) {
    host.appendChild(el("p", "empty", "Sem dados neste recorte"));
    return;
  }
  const max = niceMax(Math.max(...items.map((item) => item.value), 0));
  const list = el("div", "hbars");
  items.forEach((item) => {
    const button = el("button", "hbar" + (item.active ? " is-active" : "") + (item.dimmed ? " is-dim" : ""));
    button.type = "button";
    button.dataset.key = item.key;
    button.dataset.tip = item.tip;
    button.setAttribute("aria-pressed", item.active ? "true" : "false");
    button.setAttribute("aria-label", item.tip);
    const label = el("span", "hbar-label", item.label);
    const track = el("span", "hbar-track");
    const fill = el("span", "hbar-fill tone-" + tone);
    const pct = max ? (item.value / max) * 100 : 0;
    fill.dataset.target = String(pct);
    fill.style.width = "0%";
    track.appendChild(fill);
    button.append(label, track, el("span", "hbar-value", formatInt(item.value)));
    list.appendChild(button);
  });
  host.appendChild(list);
  const axis = el("div", "haxis");
  axis.appendChild(el("span"));
  const scale = el("span", "haxis-scale");
  axisTicks(max, 4).forEach((tick) => scale.appendChild(el("span", "", formatInt(tick))));
  axis.append(scale, el("span"));
  host.appendChild(axis);
  grow(host, ".hbar-fill", "width");
}

function renderVertical(host, items) {
  host.replaceChildren();
  if (!items.length) {
    host.appendChild(el("p", "empty", "Sem dados neste recorte"));
    return;
  }
  const max = niceMax(Math.max(...items.map((item) => item.value), 0));
  const chart = el("div", "vchart");
  const plot = el("div", "vplot");
  const ticks = el("div", "vticks");
  axisTicks(max, 4).forEach((tick) => ticks.appendChild(el("span", "", formatInt(tick))));
  const bars = el("div", "vbars");
  items.forEach((item, index) => {
    const button = el("button", "vbar" + (item.active ? " is-active" : "") + (item.dimmed ? " is-dim" : ""));
    button.type = "button";
    button.dataset.key = item.key;
    button.dataset.tip = item.tip;
    button.setAttribute("aria-pressed", item.active ? "true" : "false");
    button.setAttribute("aria-label", item.tip);
    const track = el("span", "vbar-track");
    const fill = el("span", "vbar-fill");
    fill.style.background = BAR_COLORS[index % BAR_COLORS.length];
    fill.dataset.target = String(max ? (item.value / max) * 100 : 0);
    fill.style.height = "0%";
    track.appendChild(fill);
    button.append(el("span", "vbar-val", formatInt(item.value)), track);
    bars.appendChild(button);
  });
  plot.append(ticks, bars);
  const labels = el("div", "vlabels");
  labels.appendChild(el("span"));
  const row = el("div", "vlabels-row");
  items.forEach((item) => row.appendChild(el("span", "", item.label)));
  labels.appendChild(row);
  chart.append(plot, labels);
  host.appendChild(chart);
  grow(host, ".vbar-fill", "height");
}

function renderPercent(host, items, total) {
  host.replaceChildren();
  if (!items.length) {
    host.appendChild(el("p", "empty", "Sem dados neste recorte"));
    return;
  }
  const list = el("div", "pbars");
  items.forEach((item, index) => {
    const button = el("button", "pbar" + (item.active ? " is-active" : "") + (item.dimmed ? " is-dim" : ""));
    button.type = "button";
    button.dataset.key = item.key;
    button.dataset.tip = item.tip;
    button.setAttribute("aria-pressed", item.active ? "true" : "false");
    button.setAttribute("aria-label", item.tip);
    const track = el("span", "pbar-track");
    const fill = el("span", "pbar-fill");
    const pct = total ? (item.value / total) * 100 : 0;
    fill.style.background = item.color || statusColor(item.key, index);
    fill.dataset.target = String(pct);
    fill.style.width = "0%";
    track.appendChild(fill);
    button.append(el("span", "pbar-label", item.label), track, el("span", "pbar-pct", formatPct(pct)));
    list.appendChild(button);
  });
  host.appendChild(list);
  grow(host, ".pbar-fill", "width");
}

function ranked(map, limit, selected) {
  const sorted = [...map.entries()].sort((a, b) => b[1] - a[1] || comparePt(a[0], b[0]));
  const top = sorted.slice(0, limit);
  if (selected && !top.some(([key]) => key === selected)) {
    const found = sorted.find(([key]) => key === selected);
    top.push(found || [selected, 0]);
  }
  return top;
}

function concLabel(key) {
  return key === "__blank__" ? "Não informada" : key;
}

function renderConc(rows) {
  const map = new Map();
  rows.forEach((row) => {
    map.set(row.concessionariaKey, (map.get(row.concessionariaKey) || 0) + 1);
  });
  const items = ranked(map, 8, filters.concessionaria).map(([key, value]) => ({
    key,
    label: concLabel(key),
    value,
    active: filters.concessionaria === key,
    dimmed: Boolean(filters.concessionaria) && filters.concessionaria !== key,
    tip: tipText(concLabel(key), value, rows.length)
  }));
  renderHorizontal(document.getElementById("chart-conc"), items, "conc");
}

function renderPriority(rows) {
  const counts = {};
  PRI_BARS.forEach((bar) => { counts[bar.key] = 0; });
  rows.forEach((row) => { counts[priBucket(row)] += 1; });
  const items = PRI_BARS.filter((bar) => counts[bar.key] > 0 || filters.prioridade === bar.key).map((bar) => ({
    key: bar.key,
    label: bar.label,
    value: counts[bar.key],
    active: filters.prioridade === bar.key,
    dimmed: Boolean(filters.prioridade) && filters.prioridade !== bar.key,
    tip: tipText(bar.label, counts[bar.key], rows.length)
  }));
  renderHorizontal(document.getElementById("chart-pri"), items, "priority");
}

function renderRodovias(rows) {
  const map = new Map();
  rows.forEach((row) => {
    if (row.rodoviaKey === "__blank__") return;
    map.set(row.rodovia, (map.get(row.rodovia) || 0) + 1);
  });
  const selected = filters.rodovia && filters.rodovia !== "__blank__" ? filters.rodovia : "";
  const items = ranked(map, 8, selected).map(([key, value], index) => ({
    key,
    label: key,
    value,
    active: filters.rodovia === key,
    dimmed: Boolean(filters.rodovia && filters.rodovia !== "__blank__") && filters.rodovia !== key,
    tip: tipText(key, value, rows.length),
    color: BAR_COLORS[index % BAR_COLORS.length]
  }));
  renderVertical(document.getElementById("chart-rod"), items);
}

function renderStatus(rows) {
  const map = new Map();
  rows.forEach((row) => map.set(row.status, (map.get(row.status) || 0) + 1));
  const keys = [...map.keys()].sort(sortStatus);
  if (filters.status && !keys.includes(filters.status)) keys.push(filters.status);
  const items = keys.map((key, index) => ({
    key,
    label: key,
    value: map.get(key) || 0,
    color: statusColor(key, index),
    active: filters.status === key,
    dimmed: Boolean(filters.status) && filters.status !== key,
    tip: tipText(key, map.get(key) || 0, rows.length)
  }));
  renderPercent(document.getElementById("chart-status"), items, rows.length);
}

function fillSelect(id, options, current) {
  const select = document.getElementById(id);
  select.replaceChildren();
  const all = document.createElement("option");
  all.value = "";
  all.textContent = ALL_LABEL[id] || "Todos";
  select.appendChild(all);
  options.forEach((option) => {
    const node = document.createElement("option");
    node.value = option.value;
    node.textContent = option.label;
    select.appendChild(node);
  });
  const known = options.some((option) => option.value === current);
  select.value = known ? current : "";
  select.classList.toggle("is-set", select.value !== "");
}

function renderSlicers() {
  fillSelect("f-grupo", GRUPO_ORDER.map((grupo) => ({ value: grupo, label: grupo })), filters.grupo);

  const concessionKeys = [...new Set(state.rows.filter((row) => pass(row, "concessionaria")).map((row) => row.concessionariaKey))];
  if (filters.concessionaria && !concessionKeys.includes(filters.concessionaria)) concessionKeys.push(filters.concessionaria);
  const concOptions = concessionKeys
    .sort((a, b) => comparePt(concLabel(a), concLabel(b)))
    .map((key) => ({ value: key, label: concLabel(key) }));
  fillSelect("f-concessionaria", concOptions, filters.concessionaria);

  const modos = new Set(state.rows.filter((row) => pass(row, "modo")).map((row) => row.modo));
  if (filters.modo) modos.add(filters.modo);
  fillSelect("f-modo", MODO_ORDER.filter((modo) => modos.has(modo)).map((modo) => ({ value: modo, label: modo })), filters.modo);

  const roads = new Set(state.rows.filter((row) => pass(row, "rodovia")).map((row) => row.rodoviaKey));
  if (filters.rodovia) roads.add(filters.rodovia);
  const roadOptions = [...roads]
    .sort((a, b) => comparePt(rodLabel(a), rodLabel(b)))
    .map((key) => ({ value: key, label: rodLabel(key) }));
  fillSelect("f-rodovia", roadOptions, filters.rodovia);

  const statuses = new Set(state.rows.filter((row) => pass(row, "status")).map((row) => row.status));
  if (filters.status) statuses.add(filters.status);
  fillSelect("f-status", [...statuses].sort(sortStatus).map((status) => ({ value: status, label: status })), filters.status);

  const priorities = new Set(state.rows.filter((row) => pass(row, "prioridade")).map(priBucket));
  if (filters.prioridade) priorities.add(filters.prioridade);
  fillSelect("f-prioridade", PRI_BARS.filter((bar) => priorities.has(bar.key)).map((bar) => ({ value: bar.key, label: bar.label })), filters.prioridade);
}

function renderProc(row) {
  const button = el("button", "proc");
  button.type = "button";
  button.dataset.id = String(row.id);
  const mark = el("span", "proc-ico");
  mark.appendChild(icon("i-doc"));
  const main = el("span", "proc-main");
  main.append(el("span", "proc-sei", row.sei || "Sem SEI"), el("span", "proc-desc", row.descricao || "Sem descrição"));
  const pill = el("span", "pill " + priClass(row), row.prioridade == null ? "S/P" : "P" + row.prioridade);
  pill.title = row.prioridade == null ? "Sem prioridade" : "Prioridade " + row.prioridade;
  button.append(mark, main, pill);
  return button;
}

function renderList(animate) {
  const rows = state.rows.filter((row) => pass(row, null) && matchesSearch(row));
  const list = document.getElementById("list");
  list.replaceChildren();
  if (!rows.length) {
    list.appendChild(el("p", "empty", state.rows.length ? "Nenhum processo encontrado." : "Nenhum processo carregado."));
  } else {
    const frag = document.createDocumentFragment();
    rows.forEach((row) => frag.appendChild(renderProc(row)));
    list.appendChild(frag);
  }
  if (animate && !reduceMotion()) {
    list.classList.remove("refresh");
    void list.offsetWidth;
    list.classList.add("refresh");
  }
  return rows.length;
}

function renderFooter(shown) {
  const total = state.rows.length;
  const filtering = hasActiveFilters();
  const shownLabel = shown.toLocaleString("pt-BR");
  const totalLabel = total.toLocaleString("pt-BR");
  document.getElementById("loaded").textContent = filtering
    ? shownLabel + " de " + totalLabel + (total === 1 ? " processo" : " processos")
    : totalLabel + (total === 1 ? " processo carregado" : " processos carregados");
  document.getElementById("list-count").textContent = shown.toLocaleString("pt-BR") + (shown === 1 ? " processo" : " processos");
  document.getElementById("btn-clear").classList.toggle("is-armed", filtering);
}

function renderAll() {
  renderKpis(state.rows.filter((row) => pass(row, null)));
  renderDonut(state.rows.filter((row) => pass(row, "grupo")));
  renderConc(state.rows.filter((row) => pass(row, "concessionaria")));
  renderPriority(state.rows.filter((row) => pass(row, "prioridade")));
  renderRodovias(state.rows.filter((row) => pass(row, "rodovia")));
  renderStatus(state.rows.filter((row) => pass(row, "status")));
  renderSlicers();
  renderFooter(renderList(true));
}

function toggleFilter(dim, value) {
  filters[dim] = filters[dim] === value ? "" : value;
  renderAll();
}

function detailFields(row) {
  const priority = row.prioridade == null ? "" : "P" + row.prioridade;
  return [
    ["Concessionária", row.concessionaria],
    ["Modo de transporte", row.modo],
    ["SEI Regulatório", row.sei],
    ["Rodovia", row.rodovia],
    ["Descrição", row.descricao],
    ["Município", row.municipio],
    ["Prioridade", priority],
    ["Estudos iniciais", row.estudos],
    ["Processo do projeto funcional", row.processo],
    ["Status do projeto funcional", row.status],
    ["Análise SUPEP", row.analise],
    ["Data do e-mail", formatDate(row.dataEmail)],
    ["Data de atendimento", formatDate(row.dataAtendimento)]
  ];
}

function openDetail(row) {
  lastFocus = document.activeElement;
  document.getElementById("detail-kicker").textContent = row.concessionaria || "Concessionária não informada";
  document.getElementById("detail-title").textContent = row.sei || "Sem SEI";
  const body = document.getElementById("detail-body");
  body.replaceChildren();
  detailFields(row).forEach(([label, value]) => {
    const field = el("div", "detail-field");
    field.append(el("dt", "", label), el("dd", "", dash(value)));
    body.appendChild(field);
  });
  const root = document.getElementById("detail-root");
  root.hidden = false;
  document.body.classList.add("drawer-open");
  requestAnimationFrame(() => root.classList.add("is-open"));
  document.getElementById("detail-close").focus();
}

function closeDetail(immediate) {
  const root = document.getElementById("detail-root");
  if (!root || root.hidden) return;
  root.classList.remove("is-open");
  document.body.classList.remove("drawer-open");
  const finish = () => {
    root.hidden = true;
    if (!immediate && lastFocus && typeof lastFocus.focus === "function") lastFocus.focus();
  };
  if (immediate || reduceMotion()) finish();
  else window.setTimeout(finish, 280);
}

function showTip(event, text) {
  const tip = document.getElementById("tooltip");
  tip.textContent = text;
  tip.hidden = false;
  const width = tip.offsetWidth;
  const height = tip.offsetHeight;
  let x = event.clientX + 14;
  let y = event.clientY + 16;
  if (x + width > window.innerWidth - 8) x = event.clientX - width - 12;
  if (y + height > window.innerHeight - 8) y = event.clientY - height - 12;
  tip.style.left = Math.max(8, x) + "px";
  tip.style.top = Math.max(8, y) + "px";
}

function hideTip() {
  document.getElementById("tooltip").hidden = true;
}

function bindChart(id, dim) {
  const host = document.getElementById(id);
  host.addEventListener("click", (event) => {
    const target = event.target.closest("[data-key]");
    if (!target || !host.contains(target)) return;
    toggleFilter(dim, target.dataset.key);
  });
  host.addEventListener("pointermove", (event) => {
    const target = event.target.closest("[data-tip]");
    if (!target || !host.contains(target)) return;
    showTip(event, target.dataset.tip);
  });
  host.addEventListener("pointerleave", hideTip);
}

function clearFilters() {
  filters.grupo = "";
  filters.concessionaria = "";
  filters.modo = "";
  filters.rodovia = "";
  filters.status = "";
  filters.prioridade = "";
  filters.search = "";
  document.getElementById("search").value = "";
  closeDetail(true);
  renderAll();
}

async function loadOriginal() {
  try {
    const response = await fetch(encodeURI(CSV_NAME), { cache: "no-store" });
    if (!response.ok) throw new Error("HTTP");
    const text = await response.text();
    try {
      setData(parseCsv(text), "file", CSV_NAME);
    } catch (parseErr) {
      showFatal(parseErr.message || "O CSV de referência é inválido.");
    }
  } catch (netErr) {
    if (netErr && netErr.message && netErr.message !== "HTTP" && !(netErr instanceof TypeError)) {
      showFatal(netErr.message);
      return;
    }
    if (typeof window.DEFAULT_CSV === "string" && window.DEFAULT_CSV) {
      try {
        setData(parseCsv(window.DEFAULT_CSV), "embedded", CSV_NAME);
        return;
      } catch (parseErr) {
        showFatal(parseErr.message || "Não foi possível ler o CSV embutido.");
        return;
      }
    }
    showFatal("Não foi possível carregar o CSV. Use Importar CSV.");
  }
}

function bind() {
  document.getElementById("btn-theme").addEventListener("click", () => {
    const current = document.documentElement.getAttribute("data-theme") === "light" ? "light" : "dark";
    applyTheme(current === "light" ? "dark" : "light");
  });
  document.getElementById("btn-clear").addEventListener("click", clearFilters);
  document.getElementById("btn-import").addEventListener("click", () => document.getElementById("file-csv").click());
  document.getElementById("btn-restore").addEventListener("click", async () => {
    try {
      localStorage.removeItem(LS_CSV);
      localStorage.removeItem(LS_NAME);
    } catch (err) { /* ignore */ }
    await loadOriginal();
    if (state.rows.length) toast("CSV original restaurado.");
  });
  document.getElementById("file-csv").addEventListener("change", () => {
    const input = document.getElementById("file-csv");
    const file = input.files && input.files[0];
    input.value = "";
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const text = decodeBuffer(reader.result);
        const rows = parseCsv(text);
        let persisted = true;
        try {
          localStorage.setItem(LS_CSV, text);
          localStorage.setItem(LS_NAME, file.name);
        } catch (err) {
          persisted = false;
        }
        setData(rows, "import", file.name);
        const countLabel = rows.length.toLocaleString("pt-BR");
        const importedLabel = rows.length === 1 ? "processo importado" : "processos importados";
        toast(
          persisted
            ? countLabel + " " + importedLabel + " de " + file.name + "."
            : "CSV carregado, mas o navegador não guardou a cópia para a próxima visita.",
          persisted ? "" : "error"
        );
      } catch (err) {
        toast(err.message || "Não foi possível ler o CSV.", "error");
      }
    };
    reader.onerror = () => toast("Não foi possível ler o arquivo.", "error");
    reader.readAsArrayBuffer(file);
  });
  ["grupo", "concessionaria", "modo", "rodovia", "status", "prioridade"].forEach((dim) => {
    document.getElementById("f-" + dim).addEventListener("change", (event) => {
      filters[dim] = event.target.value;
      renderAll();
    });
  });
  document.getElementById("search").addEventListener("input", (event) => {
    filters.search = event.target.value;
    renderFooter(renderList(false));
  });
  document.getElementById("kpis").addEventListener("click", (event) => {
    const card = event.target.closest("[data-kpi]");
    if (!card) return;
    const action = card.dataset.kpi || "";
    if (action === "clear-status") {
      if (!filters.grupo && !filters.status) return;
      filters.grupo = "";
      filters.status = "";
      renderAll();
      return;
    }
    if (action.startsWith("grupo:")) toggleFilter("grupo", action.slice(6));
  });
  document.getElementById("list").addEventListener("click", (event) => {
    const item = event.target.closest("[data-id]");
    if (!item) return;
    const row = state.rows.find((entry) => String(entry.id) === item.dataset.id);
    if (row) openDetail(row);
  });
  bindChart("chart-donut", "grupo");
  bindChart("chart-conc", "concessionaria");
  bindChart("chart-pri", "prioridade");
  bindChart("chart-rod", "rodovia");
  bindChart("chart-status", "status");
  document.getElementById("detail-close").addEventListener("click", () => closeDetail(false));
  document.getElementById("detail-root").addEventListener("click", (event) => {
    if (event.target.dataset.close === "true") closeDetail(false);
  });
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape") closeDetail(false);
  });
  document.addEventListener("scroll", hideTip, true);
}

async function boot() {
  hydrateIcons();
  bind();
  applyTheme(document.documentElement.getAttribute("data-theme") || "dark");
  let saved = "";
  try { saved = localStorage.getItem(LS_CSV) || ""; } catch (err) { saved = ""; }
  if (saved) {
    try {
      setData(parseCsv(saved), "import", localStorage.getItem(LS_NAME) || "importado.csv");
      return;
    } catch (err) {
      try {
        localStorage.removeItem(LS_CSV);
        localStorage.removeItem(LS_NAME);
      } catch (ignore) { /* ignore */ }
      toast("O CSV salvo estava inválido e foi descartado.", "error");
    }
  }
  await loadOriginal();
}

document.addEventListener("DOMContentLoaded", boot);
