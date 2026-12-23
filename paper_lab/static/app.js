"use strict";
const id = name => document.getElementById(name);
const all = selector => Array.from(document.querySelectorAll(selector));
const money = value => Number.isFinite(value) ? value.toLocaleString("en-US", {minimumFractionDigits: 2, maximumFractionDigits: 2}) : "—";
const pct = n => Number.isFinite(n) ? (100 * n).toFixed(1) + "%" : "—";
const count = n => Number.isFinite(n) ? n.toLocaleString("en-US") : "—";
const show = (key, value) => { id(key).textContent = value; };
const symbolButtons = all("[data-symbol]"), events = all("[data-kind]");
const ns = "http://www.w3.org/2000/svg";
let symbol = "NOVA.IN", current = null, busy = false, dirty = false, bars = 90;
let scenario = {equity: 100000, risk_pct: 0.5};
function create(tag, value, className) {
  const node = document.createElement(tag);
  if (value != null) node.textContent = value;
  if (className) node.className = className;
  return node;
}
function status(text = "", error = false) {
  id("message").classList.toggle("loss", error);
  show("message", text);
  id("message").hidden = !text;
}
function signed(key, value, format = money) {
  show(key, value == null ? "—" : (value > 0 ? "+" : "") + format(value));
  id(key).className = value < 0 ? "loss" : value > 0 ? "gain" : "";
}
function badge(key, text, tone) {
  show(key, text);
  id(key).className = "pill " + tone;
}
function controls() {
  const pos = current && current.position;
  const active = Boolean(pos && pos.status !== "CLOSED");
  id("submit-feed").disabled = busy || !active;
  id("desk").setAttribute("aria-busy", String(busy));
  symbolButtons.forEach(button => {
    button.setAttribute("aria-pressed", String(button.dataset.symbol === symbol));
    button.disabled = busy;
  });
  id("refresh").disabled = busy;
  id("equity").disabled = id("risk").disabled = busy || Boolean(pos);
  id("recalc").disabled = busy;
  id("recalc").hidden = !dirty || Boolean(pos);
  id("open").hidden = Boolean(pos);
  id("reset").hidden = !pos || active;
  id("close").hidden = !active;
  for (const button of events) {
    const kind = button.dataset.kind;
    let allowed = active;
    if (kind === "OPEN") allowed = !pos && current && current.plan.qty > 0;
    if (kind === "CLEAR") allowed = pos && pos.status === "PAUSED";
    if (kind === "RESET") allowed = pos && !active;
    button.disabled = busy || dirty || !allowed;
  }
}
function svg(tag, attrs, label) {
  const node = document.createElementNS(ns, tag);
  for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, String(value));
  if (label != null) node.textContent = label;
  return node;
}
function draw() {
  if (!current || id("desk").hidden) return;
  const {model, position} = current;
  const plan = position?.plan || current.plan;
  const chart = id("chart");
  const w = Math.max(chart.clientWidth, 215), h = Math.max(chart.clientHeight, 180);
  const prices = model.series.slice(-bars);
  const top = Math.max(...prices, plan.target), bottom = Math.min(...prices, plan.stop);
  const pad = (top - bottom) * 0.10 || 1, min = bottom - pad, max = top + pad;
  const right = w - 72;
  const X = i => 2 + (right - 2) * i / Math.max(1, prices.length - 1);
  const Y = value => 7 + (h - 15) * (max - value) / (max - min);
  const marker = svg("g", {visibility:"hidden"});
  const path = prices.map((p, i) => (i === 0 ? "M" : "L") + X(i).toFixed(2) + " " + Y(p).toFixed(2)).join(" ");
  const defs = svg("defs", {}), grad = svg("linearGradient", {id:"wash", x1:0, y1:0, x2:0, y2:1});
  grad.append(svg("stop", {offset:"0%", "stop-color":"#71baff","stop-opacity":0.31}),
              svg("stop", {offset:"100%", "stop-color":"#71baff","stop-opacity":0}));
  defs.append(grad);
  chart.replaceChildren(defs);
  chart.setAttribute("viewBox", [0,0,w,h].join(" "));
  chart.setAttribute("aria-label", model.symbol + " · " + prices.length + " synthetic closes. First " + money(prices[0]) + ", last " + money(prices.at(-1)) + ".");
  const label = (y, price, color) => svg("text", {x:w-1, y:y+4, "text-anchor":"end", "font-size":11, fill:color}, money(price));
  const line = (y, color, dash = "0") => svg("line", {x1:1, y1:y, x2:right, y2:y, stroke:color, "stroke-dasharray":dash});
  for (let i=0; i<6; i++) {
    const price = max - i*(max-min)/5;
    chart.append(line(Y(price), "#263547"));
    if ([plan.stop, plan.target].every(p => Math.abs(Y(p)-Y(price))>16)) chart.append(label(Y(price), price, "#91a5bb"));
  }
  chart.append(svg("path", {d:path+" L"+right+" "+h+" L2 "+h+" Z",fill:"url(#wash)"}));
  chart.append(svg("path", {d:path,stroke:"#9bcbff","stroke-width":2.2,fill:"none","stroke-linejoin":"round"}));
  const overlap = Math.abs(Y(plan.target) - Y(plan.stop)) < 15;
  for (const [price,color,offset] of [[plan.stop,"#ff928f",8],[plan.target,"#67e4c3",-8]]) {
    chart.append(line(Y(price),color,"6 5"),label(Y(price)+(overlap ? offset : 0),price,color));
  }
  chart.append(svg("circle",{cx:right,cy:Y(prices.at(-1)),r:4,fill:"#b7d9ff"}),marker);
  const reset = () => {
    marker.setAttribute("visibility", "hidden");
    show("readout", "ATR " + money(model.atr) + " · credits");
  };
  chart.onpointermove = event => {
    const x = event.clientX - chart.getBoundingClientRect().left;
    if (x > right+4) return reset();
    const i = Math.max(0, Math.min(prices.length-1, Math.round((x-2)*(prices.length-1)/(right-2))));
    marker.setAttribute("visibility","visible");
    marker.replaceChildren(svg("line",{x1:X(i),x2:X(i),y1:0,y2:h,stroke:"#90adcb","stroke-dasharray":"4 4"}),
                           svg("circle",{cx:X(i),cy:Y(prices[i]),r:4,fill:"#fff"}));
    show("readout","Bar " + (i+1) + " of " + prices.length + " · " + money(prices[i]));
  };
  chart.onpointerleave = reset;
  reset();
  signed("change",prices.at(-1)/prices[0]-1, n => pct(n) + " over " + prices.length + " bars");
}
function report(model) {
  const active = model.candidates.some(c => c.active);
  const pass = model.action === "BUY";
  badge("action", pass ? "Paper buy" : "Wait", pass ? "gain" : "wait");
  show("strategy",model.strategy);
  show("pick-label",pass?"Selected strategy":active?"Leading candidate":"Hypothetical candidate");
  show("confidence",pct(model.confidence));
  const list = id("candidates");
  list.replaceChildren();
  for (const item of model.candidates) {
    const row = create("div",null,"candidate" + (item.active ? " eligible" : ""));
    const name = create("div",item.name);
    name.append(create("small",(item.active ? "Active" : "Inactive") + " · " + item.horizon + " bars"));
    const track = create("div",null,"track"), bar = create("i");
    bar.style.width = pct(item.probability);
    track.append(bar);
    row.append(name,track,create("b",pct(item.probability)));
    list.append(row);
  }
  const condition = active ? "The highest active score needs " + pct(model.threshold) + " for a paper buy." : "No rules triggered. The leading score is hypothetical.";
  show("scope",condition+" Scores estimate the chance of a positive return from next open to each fixed exit after "+model.cost_bps+" bps of costs. Stops, targets and news exits are outside the forecast.");
  const ev = model.evaluation;
  show("samples",count(ev.samples));
  show("coverage",pct(ev.coverage));
  show("hit",pct(ev.hit_rate));
  show("brier",ev.brier?.toFixed(4) ?? "—");
  show("baseline",ev.baseline_brier?.toFixed(4) ?? "—");
  show("evaluation-note", model.model + ". All four fictional markets share this test. Coverage is the share of "+count(ev.decisions)+" decisions accepted. Hit rate uses the "+count(ev.accepted)+" accepted setups. Brier measures probability error on eligible bars against each rule’s training hit rate as a baseline. Lower is better. Overlapping outcomes limit independence.");
}
function log(position) {
  const entries = position?.events || [];
  const ol = id("events");
  ol.replaceChildren();
  id("empty-log").hidden = entries.length > 0;
  id("export-log").href = "./api/log.csv?symbol=" + encodeURIComponent(symbol);
  id("export-log").hidden = !entries.length;
  for (const item of [...entries].reverse()) {
    const row = create("li",null,"log");
    const desc = create("div");
    if (item.headline) desc.append(create("strong",(item.source?item.source+" · ":"")+item.headline));
    desc.append(create("p",item.reason),create("small",item.status+" · Mark "+ money(item.price)+" · P&L "+money(item.pnl)));
    row.append(create("small","T+" + (item.ts-entries[0].ts) + "s"),create("b",item.kind),desc);
    ol.append(row);
  }
}
function render() {
  const {model,position:pos} = current;
  const plan = pos?.plan || current.plan;
  id("desk").hidden = false;
  show("asset",model.symbol);
  show("quote",money(model.price));
  report(model);
  const state = pos?.status || "Preview";
  badge("state",state,state==="PAUSED" ? "wait" : state==="OPEN" ? "gain" : "");
  id("equity").value = plan.equity ?? scenario.equity;
  id("risk").value = plan.risk_pct ?? scenario.risk_pct;
  for (const k of ["entry","stop","target","notional"]) show(k,money(plan[k]));
  show("qty",count(plan.qty) + (plan.qty===1 ? " unit" : " units"));
  show("risk-amount",money(plan.risk_amount)+" / "+money(plan.risk_budget));
  const wait = model.action!=="BUY";
  show("open",wait ? "Override wait · Open paper position" : "Open paper position");
  show("plan-note",pos ? "Position terms are frozen at simulated entry." : !plan.qty ? "The current budget cannot cover one whole unit." : wait ? "The model is waiting. Override only to test the safeguards." : "Paper entry uses the last synthetic close. The model evaluates a separate fixed horizon.");
  show("guard-state", state);
  signed("pnl",pos?.pnl);
  show("mark",money(pos?.price));
  show("reason",pos?.reason || "Open a paper position to test the safeguards.");
  log(pos);
  draw();
}
async function request(kind = null) {
  if (busy) return;
  busy = true;
  controls();
  status(kind ? "Applying simulated event…" : "Loading the simulated market…");
  const payload = {symbol,...scenario};
  const abort = new AbortController();
  const timer = setTimeout(() => abort.abort(),60000);
  try {
    const options = {signal:abort.signal,cache:"no-store"};
    let url = "./api/snapshot?" + new URLSearchParams(payload);
    if (kind) {
      url = "./api/event";
      payload.kind = kind;
      if (window.crypto?.randomUUID) payload.request_id = window.crypto.randomUUID();
      Object.assign(options,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(payload)});
    }
    const response = await fetch(url,options);
    const data = await response.json();
    if (!response.ok) throw Error(typeof data.detail === "string" ? data.detail : "The simulator rejected the request. Check the inputs.");
    if (data.model?.symbol !== symbol || !data.plan) throw Error("Unexpected simulator response.");
    current = data;
    dirty = false;
    status();
    render();
    if (kind === "REPLAY") id("activity").scrollIntoView({block:"start"});
  } catch (error) {
    status((error.name==="AbortError" ? "The request timed out." : error.message)+" Refresh to load the current state.",true);
    current = null;
    dirty = false;
    id("desk").hidden = true;
    scenario = {equity:100000,risk_pct:0.5};
  } finally {
    clearTimeout(timer);
    busy = false;
    controls();
  }
}
for (const btn of symbolButtons) btn.onclick = () => {
  if (busy) return;
  symbol = btn.dataset.symbol;
  id("desk").hidden = true;
  request();
};
for (const btn of all("[data-bars]")) btn.onclick = () => {
  bars = Number(btn.dataset.bars);
  for (const b of all("[data-bars]")) b.setAttribute("aria-pressed", String(b===btn));
  draw();
};
for (const btn of events) btn.onclick = () => {
  if (btn.disabled || busy || !current || dirty) return;
  request(btn.dataset.kind);
};
id("refresh").onclick = () => request();
id("feed-form").onsubmit=async e=>{
  e.preventDefault();
  if(busy||!current?.position)return;
  busy=true; controls();
  const position=current.position;
  const item={symbol,position_id:position.events[0].id,observed_at:position.ts,
    bulletin_id:crypto.randomUUID(),source:id("feed-source").value,
    incident:id("incident").value,severity:id("severity").value,headline:id("headline").value.trim()};
  try{
    const response=await fetch("./api/bulletin",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(item)});
    const data=await response.json();
    if(!response.ok)throw Error(typeof data.detail==="string"?data.detail:"Check the incident ID and headline.");
    current=data;render();
    show("feed-note",item.source+" · "+data.position.reason);
  }catch(err){show("feed-note",err.message);}
  finally{busy=false;controls();}
};
id("inputs").oninput = () => {
  dirty = true;
  show("plan-note","Update the preview to apply your inputs. The displayed plan still uses the previous budget.");
  controls();
};
id("inputs").onsubmit = event => {
  event.preventDefault();
  if (busy || current?.position || !event.target.reportValidity()) return;
  scenario = {equity:id("equity").valueAsNumber,risk_pct:id("risk").valueAsNumber};
  request();
};
if ("ResizeObserver" in window) new ResizeObserver(draw).observe(id("chart"));
else window.addEventListener("resize",draw);
request();
