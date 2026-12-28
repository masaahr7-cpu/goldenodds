// Safe DOM builders (never uses innerHTML with dynamic/untrusted content).

export function el(tag, attrs = {}, children = []) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v === null || v === undefined || v === false) continue;
    if (k === "class") node.className = v;
    else if (k === "text") node.textContent = String(v);
    else if (k === "style" && typeof v === "object") Object.assign(node.style, v);
    else if (k.startsWith("on") && typeof v === "function") node.addEventListener(k.slice(2).toLowerCase(), v);
    else if (v === true) node.setAttribute(k, "");
    else node.setAttribute(k, String(v));
  }
  const list = Array.isArray(children) ? children : [children];
  for (const c of list) {
    if (c === null || c === undefined || c === false) continue;
    node.appendChild(typeof c === "string" || typeof c === "number" ? document.createTextNode(String(c)) : c);
  }
  return node;
}

export function clear(node) {
  if (!node) return;
  while (node.firstChild) node.removeChild(node.firstChild);
}

export function fmtOdds(v) {
  const n = Number(v);
  return Number.isFinite(n) && n >= 1 ? n.toFixed(2) : "1.00";
}

export function fmtTzs(v) {
  const n = Math.round(Number(v) || 0);
  return "TZS " + n.toLocaleString("en-US");
}

export function fmtDate(ts) {
  if (!ts) return "Just now";
  const d = typeof ts.toDate === "function" ? ts.toDate() : new Date(ts);
  if (Number.isNaN(d.getTime())) return "Just now";
  return (
    d.toLocaleDateString("en-GB", { day: "2-digit", month: "short" }) +
    ", " +
    d.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" })
  );
}

export function showToast(msg, duration = 3000) {
  const node = document.getElementById("toast");
  if (!node) return;
  node.textContent = String(msg || "");
  node.classList.remove("hidden");
  clearTimeout(window.__goToastTimer);
  window.__goToastTimer = setTimeout(() => node.classList.add("hidden"), duration);
}

export async function copyText(text, okMsg = "Copied!") {
  try {
    await navigator.clipboard.writeText(String(text || ""));
    showToast(okMsg);
  } catch {
    const ta = document.createElement("textarea");
    ta.value = String(text || "");
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.select();
    try { document.execCommand("copy"); showToast(okMsg); } catch { showToast("Copy failed"); }
    ta.remove();
  }
}

export function openExternal(url) {
  if (!url) return;
  try {
    const u = new URL(url);
    if (u.protocol === "https:" || u.protocol === "http:") {
      window.open(u.toString(), "_blank", "noopener,noreferrer");
    }
  } catch {
    showToast("Invalid link");
  }
}
