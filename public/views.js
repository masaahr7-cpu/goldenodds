// Pure safe-DOM UI renderers for all GOLDENODDS Web & PWA screens.
import { ADMIN_EMAILS, BOOKIES, eatTodayLabel, findBookie, MORE_AFRICA_LEAGUES } from "./config.js";
import { clear, copyText, el, fmtDate, fmtOdds, fmtTzs, openExternal, showToast } from "./dom.js";
import { groupMatchesByLeague } from "./live-feed.js";
import { CONVERT_TARGETS } from "./slip-service.js";
import {
  GOLDEN_AI_AVATAR,
  GOLDEN_AI_NAME,
  GOLDEN_AI_UID,
  computeAiProfileStats,
  computeDailySlipRecord,
  currentAiSlipDateKey,
  mergeAllTipsHistory,
  yesterdayAiSlipDateKey
} from "./golden-ai.js";
import {
  HOME_LEAGUE_OPTIONS,
  getMatchAiPrediction,
  normalizeLeagueLabel
} from "./services/liveScores.js";
import { icon, iconLabel } from "./icons.js";

function badgeClass(status) {
  const s = String(status || "").toUpperCase();
  if (s === "WON" || s === "ONLINE" || s === "SYNCED") return "badge badge-green";
  if (s === "LOST" || s === "LIVE" || s === "HT" || s === "OFFLINE") return "badge badge-red";
  if (s === "PENDING") return "badge badge-yellow";
  if (s === "VOID") return "badge badge-void";
  if (s === "FOUNDER" || s === "ADMIN" || s === "TODAY") return "badge badge-gold";
  return "badge badge-muted";
}

function renderSlipStatusBadge(status, extraStyle = null) {
  const s = String(status || "PENDING").toUpperCase();
  if (s === "WON") {
    return el("span", { class: "badge badge-green status-pill-won", style: extraStyle || {} }, [
      icon("checkCircle", 12, "#22C55E", "", 2),
      "WON"
    ]);
  }
  if (s === "LOST") {
    return el("span", { class: "badge badge-red status-pill-lost", style: extraStyle || {} }, [
      icon("xCircle", 12, "#EF4444", "", 2),
      "LOST"
    ]);
  }
  if (s === "VOID") {
    return el("span", { class: "badge badge-void status-pill-void", style: extraStyle || {} }, [
      icon("minusCircle", 12, "#9CA3AF", "", 2),
      "VOID"
    ]);
  }
  return el("span", { class: "badge badge-yellow status-pill-pending", style: extraStyle || {} }, [
    icon("clock", 12, "#F59E0B", "", 2),
    "PENDING"
  ]);
}

function renderAdminSettleButtons(slip, actions, compact = false) {
  const clsBase = compact ? "settle-btn settle-btn-sm" : "settle-btn";
  const slipKey = slip?.id || slip?._date || slip?.date || "";
  const callSettle = (res) => {
    if (actions?.settleSlip) actions.settleSlip(slipKey, res, slip);
    else if (actions?.setDailySlipStatus) actions.setDailySlipStatus(slip, res);
  };
  return el("div", { class: "settle-controls-row" }, [
    el("button", {
      type: "button",
      class: `${clsBase} settle-won`,
      onClick: () => callSettle("won")
    }, [icon("checkCircle", 13, "#22C55E", "", 2), "Mark WON"]),
    el("button", {
      type: "button",
      class: `${clsBase} settle-lost`,
      onClick: () => callSettle("lost")
    }, [icon("xCircle", 13, "#EF4444", "", 2), "Mark LOST"]),
    el("button", {
      type: "button",
      class: `${clsBase} settle-void`,
      onClick: () => callSettle("void")
    }, [icon("minusCircle", 13, "#9CA3AF", "", 2), "Mark VOID"])
  ]);
}

function renderLast5FormDots(last5) {
  const arr = Array.isArray(last5) ? last5 : [];
  if (arr.length === 0) {
    return el("span", { class: "sub", style: { fontSize: "10.5px", margin: 0 }, text: "No settled tips yet" });
  }
  return el(
    "div",
    { class: "form-dots-row", "aria-label": `Last ${arr.length} form: ${arr.join(" ")}` },
    arr.map((ch) => {
      const cls = ch === "W" ? "form-dot is-win" : ch === "L" ? "form-dot is-loss" : "form-dot is-void";
      return el("span", { class: cls, title: ch === "W" ? "WON" : ch === "L" ? "LOST" : "VOID", text: ch });
    })
  );
}

function getMergedTips(state) {
  return mergeAllTipsHistory({
    dailySlipsList: state?.dailySlipsList || [],
    aiHistorySlips: state?.aiHistorySlips || [],
    adminSlipsList: state?.adminSlipsList || [],
    publicSlips: state?.publicSlips || []
  });
}

function renderRecordsSummaryGrid(adminRec, aiRec, aiLbPts = 0) {
  const aiPts = Math.max(aiRec.points, Math.round(Number(aiLbPts) || 0));
  const buildCard = (title, isAi, rec, pts) =>
    el("div", { class: isAi ? "record-tile is-ai" : "record-tile is-admin" }, [
      el("div", { class: "row", style: { justifyContent: "space-between", alignItems: "center", gap: "6px" } }, [
        el("span", { class: isAi ? "badge-ai-blue" : "badge-admin-gold", style: { fontSize: "9.5px", padding: "3px 8px" } }, [
          icon(isAi ? "sparkles" : "shield", 11, isAi ? "#FFFFFF" : "#000000"),
          title
        ]),
        el("span", { class: "gold", style: { fontSize: "12px", fontWeight: "900" }, text: `${pts} pts` })
      ]),
      el("div", { class: "record-main-stat" }, [
        el("strong", { style: { fontSize: "16px", color: "#FFFFFF" }, text: `${rec.won}W - ${rec.lost}L - ${rec.pending}P` }),
        el("span", { class: rec.winRate >= 50 && rec.settled > 0 ? "green" : "gold", style: { fontSize: "13px", fontWeight: "800" }, text: `${rec.winRate}% Win Rate` })
      ]),
      el("div", { class: "row", style: { justifyContent: "space-between", alignItems: "center", gap: "6px", marginTop: "6px" } }, [
        el("span", { class: "sub", style: { fontSize: "10.5px", margin: 0 }, text: `${rec.total} total${rec.voidCount > 0 ? ` · ${rec.voidCount} void` : ""}` }),
        renderLast5FormDots(rec.last5)
      ])
    ]);

  return el("div", { class: "records-summary-grid" }, [
    buildCard("ADMIN RECORD", false, adminRec, adminRec.points),
    buildCard("GOLDEN AI RECORD", true, aiRec, aiPts)
  ]);
}

function formatHistoryDateHeading(dateKey) {
  const todayKey = currentAiSlipDateKey();
  const yestKey = yesterdayAiSlipDateKey();
  if (dateKey === todayKey) return `Today - ${dateKey}`;
  if (dateKey === yestKey) return `Yesterday - ${dateKey}`;
  return dateKey || "Earlier";
}

function oddsBtn(label, value, isSelected, onClick) {
  return el(
    "button",
    { class: "odds-btn" + (isSelected ? " selected" : ""), onClick },
    [el("span", { text: label }), el("span", { class: "o-val", text: fmtOdds(value) })]
  );
}

export function renderBookieGrid(activeName, onSelect) {
  return el(
    "div",
    { class: "bookie-grid" },
    BOOKIES.map((b) =>
      el(
        "button",
        {
          class: "bookie-card" + (String(activeName).toLowerCase() === b.name.toLowerCase() ? " selected" : ""),
          onClick: () => onSelect(b.name)
        },
        [
          el("div", { class: "bookie-init", text: b.initials }),
          el("div", {}, [
            el("div", { style: { fontSize: "12px", fontWeight: "800" }, text: b.name }),
            el("div", { class: "muted", style: { fontSize: "10px" }, text: b.badge })
          ])
        ]
      )
    )
  );
}

export function renderMyAccaContent(state, actions, compact = false) {
  const odds = state.legs.reduce((a, l) => a * (Number(l.odds) || 1), 1);
  const ret = Math.round((Number(state.stakeTzs) || 0) * odds);
  const activeBookie = findBookie(state.defaultBookie);

  const root = el("div", { class: "card card-gold" });
  root.appendChild(
    el("div", { class: "row" }, [
      el("h3", { class: "card-title gold", text: `My Acca (${state.legs.length})` }),
      state.legs.length > 0
        ? el("button", { class: "btn btn-outline btn-sm", text: "Clear", onClick: actions.clearAcca })
        : null
    ])
  );

  if (state.legs.length === 0) {
    root.appendChild(el("p", { class: "sub", text: "Tap odds on any match or slip to build your accumulator. Syncs live with Android." }));
    return root;
  }

  state.legs.forEach((leg) => {
    root.appendChild(
      el("div", { class: "sub-item row" }, [
        el("div", { style: { minWidth: 0, flex: 1 } }, [
          el("div", { style: { fontSize: "12px", fontWeight: "800" }, text: leg.matchLabel }),
          el("div", { class: "sub", text: `${leg.market} · ${leg.selection} @ ${fmtOdds(leg.odds)}` })
        ]),
        el("button", {
          class: "btn btn-outline btn-sm",
          text: "X",
          "aria-label": "Remove leg",
          onClick: () => actions.removeLeg(leg.id)
        })
      ])
    );
  });

  const retStrong = el("strong", { class: "green", text: fmtTzs(ret) });
  const stakeInput = el("input", {
    class: "input",
    id: compact ? "acca-stake-compact" : "acca-stake",
    type: "number",
    min: "0",
    step: "500",
    value: state.stakeTzs,
    style: { marginTop: "10px", marginBottom: "8px" },
    onInput: (e) => {
      const next = Math.max(0, Number(e.target.value) || 0);
      retStrong.textContent = fmtTzs(Math.round(next * odds));
      actions.setStake(next, false);
    },
    onChange: (e) => {
      actions.setStake(Math.max(0, Number(e.target.value) || 0), true);
    }
  });
  root.appendChild(el("label", { class: "sub", for: compact ? "acca-stake-compact" : "acca-stake", text: "Stake (TZS)" }));
  root.appendChild(stakeInput);

  root.appendChild(
    el("div", { class: "row", style: { marginBottom: "10px" } }, [
      el("span", { class: "sub" }, ["Total Odds: ", el("strong", { class: "gold", text: fmtOdds(odds) })]),
      el("span", { class: "sub" }, ["Est. Return: ", retStrong])
    ])
  );

  if (!compact) {
    root.appendChild(el("div", { class: "sub", style: { marginBottom: "4px" }, text: "Choose Bookie to Bet" }));
    root.appendChild(renderBookieGrid(state.defaultBookie, actions.setDefaultBookie));
  }

  root.appendChild(
    el("button", {
      class: "btn btn-gold",
      style: { marginTop: "10px" },
      text: `BET ON ${activeBookie.short.toUpperCase()}`,
      onClick: () => actions.betMyAcca(activeBookie)
    })
  );

  root.appendChild(
    el("div", { class: "row", style: { marginTop: "8px" } }, [
      el("button", { class: "btn btn-outline", text: "Save Acca", onClick: actions.saveAcca }),
      el("button", { class: "btn btn-outline", text: "WhatsApp", onClick: actions.shareAcca })
    ])
  );

  return root;
}

export function renderSlipCard(slip, state, actions, isFeatured = false) {
  const card = el("div", { class: isFeatured ? "card card-gold" : "card" });
  const isLiked = state.likedSlipIds?.has?.(slip.id);
  const isFav = state.favourites.some((f) => f.favId === `slip_${slip.id}`);
  const isFollowing = state.followedTipsters.some((f) => f.tipsterId === slip.tipsterId);

  card.appendChild(
    el("div", { class: "row" }, [
      el("div", { style: { minWidth: 0 } }, [
        el("div", { class: "row-wrap" }, [
          isFeatured ? el("span", { class: "badge badge-gold", text: `SLIP OF THE DAY · ${eatTodayLabel()}` }) : null,
          el("span", { class: badgeClass(slip.status), text: slip.status || "PENDING" })
        ]),
        el("h3", { class: "card-title", style: { marginTop: "6px" }, text: slip.title || "GOLDENODDS Slip" }),
        el("div", { class: "sub", text: `${slip.tipsterName || "Tipster"} · ${fmtOdds(slip.totalOdds)}x` })
      ]),
      el("div", { class: "gold", style: { fontSize: "20px", fontWeight: "900" }, text: `${fmtOdds(slip.totalOdds)}x` })
    ])
  );

  const legs = Array.isArray(slip.legs) ? slip.legs : [];
  if (legs.length > 0) {
    legs.slice(0, 4).forEach((l) => {
      card.appendChild(
        el("div", { class: "sub-item row" }, [
          el("div", {}, [
            el("div", { style: { fontSize: "12px", fontWeight: "800" }, text: `${l.home || ""} vs ${l.away || ""}`.trim() }),
            el("div", { class: "sub", text: `${l.league || "Football"} · ${l.market || "1X2"}: ${l.selection || ""}` })
          ]),
          el("strong", { class: "gold", text: fmtOdds(l.odds) })
        ])
      );
    });
  }

  const codes = slip.bookingCodes && typeof slip.bookingCodes === "object" ? Object.entries(slip.bookingCodes).filter(([, c]) => Boolean(c)) : [];
  if (codes.length > 0) {
    card.appendChild(
      el(
        "div",
        { class: "row-wrap", style: { marginTop: "10px" } },
        codes.slice(0, 3).map(([k, code]) => {
          const b = findBookie(k.replace("_code", ""));
          return el("button", {
            class: "btn btn-outline btn-sm",
            text: `${b.short}: ${code}`,
            onClick: () => {
              copyText(code, `Copied ${b.short} code ${code}`);
              openExternal(b.deepLink(code));
            }
          });
        })
      )
    );
  }

  card.appendChild(
    el("div", { class: "row-wrap", style: { marginTop: "10px" } }, [
      el("button", {
        class: "btn btn-outline btn-sm",
        text: isLiked ? "Liked" : "Like",
        onClick: () => actions.toggleLikeSlip(slip)
      }),
      el("button", {
        class: "btn btn-outline btn-sm",
        text: isFav ? "Favourited" : "Favourite",
        onClick: () => actions.toggleFav(`slip_${slip.id}`, "slip", slip.title || "Slip", `${fmtOdds(slip.totalOdds)}x`)
      }),
      slip.tipsterId
        ? el("button", {
            class: "btn btn-outline btn-sm",
            text: isFollowing ? "Following" : "Follow",
            onClick: () => actions.toggleFollowTipster(slip.tipsterId, slip.tipsterName)
          })
        : null,
      el("button", {
        class: "btn btn-outline btn-sm",
        text: "Share",
        onClick: () => {
          const text = `GOLDENODDS — ${slip.title}\nTotal Odds: ${fmtOdds(slip.totalOdds)}x\nhttps://goldenoddz.com/`;
          openExternal("https://wa.me/?text=" + encodeURIComponent(text));
        }
      })
    ])
  );

  return card;
}

function isAdminUser(state) {
  if (!state?.user || state.user.isLocal) return false;
  if (state?.profile?.isAdmin === true || String(state?.profile?.role || "").toLowerCase() === "admin") {
    return true;
  }
  return Boolean(
    state.user.emailVerified &&
    ADMIN_EMAILS.has(String(state.user.email || "").toLowerCase())
  );
}

const ONLINE_WINDOW_MS = 5 * 60 * 1000;

function parseTimeMs(val) {
  if (!val) return 0;
  if (typeof val === "number") return val;
  if (typeof val === "string") {
    const t = Date.parse(val);
    return Number.isFinite(t) ? t : 0;
  }
  if (typeof val === "object" && typeof val.toDate === "function") {
    try { return val.toDate().getTime(); } catch { return 0; }
  }
  if (typeof val === "object" && typeof val.seconds === "number") {
    return val.seconds * 1000;
  }
  return 0;
}

function isUserOnline(u) {
  if (!u || u.isOnline === false) return false;
  const ms = parseTimeMs(u.lastSeen) || parseTimeMs(u.lastActive) || parseTimeMs(u.updatedAt) || parseTimeMs(u.date);
  return ms > 0 && (Date.now() - ms) < ONLINE_WINDOW_MS;
}

function formatRelativeSeen(ms) {
  if (!ms || ms <= 0) return "Joined";
  const diffSec = Math.max(0, Math.floor((Date.now() - ms) / 1000));
  if (diffSec < 300) return "Online now";
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h ago`;
  const days = Math.floor(diffSec / 86400);
  if (days === 1) return "Yesterday";
  if (days < 30) return `${days}d ago`;
  return new Date(ms).toLocaleDateString();
}

function deriveDisplayName(obj) {
  const raw = String(obj?.username || obj?.name || "").trim();
  if (raw.length >= 2) return raw;
  const email = String(obj?.email || "").trim();
  if (email.includes("@")) return email.split("@")[0].slice(0, 30) || "Member";
  return raw || "Member";
}

function getAllJoinedMembers(state) {
  const byId = new Map();
  const profiles = Array.isArray(state?.onlineProfiles) ? state.onlineProfiles : [];
  const lb = Array.isArray(state?.leaderboard) ? state.leaderboard : [];
  const adminUsers = Array.isArray(state?.adminUsersList) ? state.adminUsersList : [];

  for (const p of profiles) {
    const id = String(p?.uid || p?.id || "").trim();
    if (!id || id === GOLDEN_AI_UID) continue;
    const uname = deriveDisplayName(p);
    byId.set(id, {
      uid: id,
      username: uname,
      photoURL: p.photoBase64 || p.photoURL || "",
      points: Math.max(0, Math.round(Number(p.points) || 0)),
      wins: Math.max(0, Math.round(Number(p.wins) || 0)),
      slips: Math.max(0, Math.round(Number(p.slips) || 0)),
      isOnline: p.isOnline !== false,
      isAdmin: p.isAdmin === true || p.role === "admin",
      joinedMs: parseTimeMs(p.createdAt),
      lastSeenMs: parseTimeMs(p.lastSeen) || parseTimeMs(p.lastActive) || parseTimeMs(p.updatedAt) || parseTimeMs(p.createdAt)
    });
  }

  // Merge Android-registered users (visible to admins via /users listener)
  for (const u of adminUsers) {
    const id = String(u?.userId || u?.uid || u?.id || "").trim();
    if (!id || id === GOLDEN_AI_UID) continue;
    const uname = deriveDisplayName(u);
    const uJoined = parseTimeMs(u.createdAt);
    const uUpdated = parseTimeMs(u.updatedAt) || uJoined;
    const prev = byId.get(id);
    if (!prev) {
      byId.set(id, {
        uid: id,
        username: uname,
        photoURL: u.photoURL || "",
        points: 0,
        wins: 0,
        slips: 0,
        isOnline: false,
        isAdmin: u.role === "admin" || u.role === "founder",
        joinedMs: uJoined,
        lastSeenMs: uUpdated
      });
    } else {
      if (prev.username === "Member" && uname !== "Member") prev.username = uname;
      if (!prev.joinedMs && uJoined) prev.joinedMs = uJoined;
      prev.lastSeenMs = Math.max(prev.lastSeenMs || 0, uUpdated);
    }
  }

  for (const e of lb) {
    const id = String(e?.uid || e?.id || "").trim();
    if (!id || id === GOLDEN_AI_UID) continue;
    const prev = byId.get(id);
    const eMs = parseTimeMs(e.lastActive) || parseTimeMs(e.date);
    if (!prev) {
      byId.set(id, {
        uid: id,
        username: deriveDisplayName(e),
        photoURL: e.photoBase64 || e.photoURL || "",
        points: Math.max(0, Math.round(Number(e.points) || 0)),
        wins: Math.max(0, Math.round(Number(e.wins) || 0)),
        slips: Math.max(0, Math.round(Number(e.slips) || 0)),
        isOnline: e.isOnline === true,
        isAdmin: false,
        joinedMs: eMs,
        lastSeenMs: eMs
      });
    } else {
      prev.points = Math.max(prev.points, Math.round(Number(e.points) || 0));
      prev.wins = Math.max(prev.wins, Math.round(Number(e.wins) || 0));
      prev.lastSeenMs = Math.max(prev.lastSeenMs || 0, eMs);
      if (!prev.photoURL) prev.photoURL = e.photoBase64 || e.photoURL || "";
    }
  }

  return Array.from(byId.values()).sort((a, b) => {
    const aOn = a.isOnline && a.lastSeenMs > 0 && (Date.now() - a.lastSeenMs) < ONLINE_WINDOW_MS;
    const bOn = b.isOnline && b.lastSeenMs > 0 && (Date.now() - b.lastSeenMs) < ONLINE_WINDOW_MS;
    if (aOn !== bOn) return aOn ? -1 : 1;
    return (b.lastSeenMs || b.joinedMs || 0) - (a.lastSeenMs || a.joinedMs || 0);
  });
}

function getOnlineProfiles(state) {
  const members = getAllJoinedMembers(state);
  return members.filter((p) => p.isOnline && p.lastSeenMs > 0 && (Date.now() - p.lastSeenMs) < ONLINE_WINDOW_MS);
}

function renderAvatarWithPresence(username, photoSrc, sizePx = 36, online = false, extraClass = "") {
  const wrap = el("div", { class: "avatar-presence-wrap" }, [
    renderAvatarCircle(username, photoSrc, sizePx, extraClass),
    online ? el("span", { class: "online-dot", title: "Online now" }) : null
  ]);
  return wrap;
}

export function renderOnlineNowSection(state, actions) {
  const allMembers = getAllJoinedMembers(state);
  const onlineUsers = allMembers.filter((p) => p.isOnline && p.lastSeenMs > 0 && (Date.now() - p.lastSeenMs) < ONLINE_WINDOW_MS);
  const myUid = state?.user?.uid || "";
  const count = onlineUsers.length;
  const totalJoined = allMembers.length;
  const meIncluded = Boolean(myUid) && onlineUsers.some((p) => p.uid === myUid);
  const othersCount = Math.max(0, meIncluded ? count - 1 : count);
  const tooltip = `${count} online now · ${totalJoined} total joined`;
  const showAll = Boolean(state?.showAllMembers);
  const subExplain = state?.profilesError
    ? `Sync issue: ${state.profilesError}`
    : state?.user?.isLocal
      ? "Local username login cannot sync online presence — sign in with Google or Phone OTP."
      : count === 0
        ? (totalJoined > 0 ? `${totalJoined} member${totalJoined === 1 ? "" : "s"} joined · none active in last 5 min` : "Sign in with Google or Phone OTP so your friends see you online here.")
        : meIncluded
          ? `You + ${othersCount} other${othersCount === 1 ? "" : "s"} online · ${totalJoined} total joined`
          : `${count} online right now · ${totalJoined} total joined`;

  const card = el("div", { class: "card", id: "online-now-card", title: tooltip }, [
    el("div", { class: "row", style: { alignItems: "center", justifyContent: "space-between", marginBottom: "2px", gap: "8px", flexWrap: "wrap" } }, [
      el("div", { style: { display: "flex", alignItems: "center", gap: "6px", minWidth: 0 }, title: tooltip }, [
        el("span", { class: "online-dot-inline" }),
        el("h3", { class: "card-title", style: { margin: 0, fontSize: "14px" }, text: `Online (${count}) · Joined (${totalJoined})` })
      ]),
      el("div", { style: { display: "flex", alignItems: "center", gap: "6px" } }, [
        totalJoined > 0 && actions?.toggleAllMembers
          ? el("button", {
              type: "button",
              class: "btn btn-outline btn-sm",
              style: { fontSize: "11px", padding: "4px 8px" },
              text: showAll ? "Show Less" : `View All (${totalJoined})`,
              onClick: () => actions.toggleAllMembers()
            })
          : null,
        el("span", { class: count > 0 ? "badge badge-green" : "badge badge-muted", text: count > 0 ? "LIVE" : `${totalJoined} JOINED` })
      ])
    ]),
    el("div", { class: "sub", style: { fontSize: "11px", marginBottom: totalJoined > 0 ? "6px" : "0", color: state?.profilesError ? "var(--red)" : "" }, text: subExplain })
  ]);

  if (allMembers.length === 0) {
    return card;
  }

  // Always show online users PLUS recently joined members (never hide people who joined just because you are online!)
  const maxShown = showAll ? 100 : 12;
  const displayList = allMembers.slice(0, maxShown);
  const strip = el("div", { class: "online-now-strip" });
  displayList.forEach((p) => {
    const isMe = Boolean(myUid) && p.uid === myUid;
    const isOn = p.isOnline && p.lastSeenMs > 0 && (Date.now() - p.lastSeenMs) < ONLINE_WINDOW_MS;
    const label = `${p.username}${isMe ? " (You)" : ""}`;
    const rel = isOn ? "Online" : (p.lastSeenMs ? formatRelativeSeen(p.lastSeenMs) : (p.joinedMs ? `Joined ${formatRelativeSeen(p.joinedMs)}` : "Joined"));
    strip.appendChild(
      el("div", { class: "online-user-chip", title: `${label} — ${rel} · ${p.points} pts` }, [
        renderAvatarWithPresence(p.username, p.photoURL, 40, isOn),
        el("span", { class: "online-user-name", text: label }),
        el("span", { class: "sub", style: { fontSize: "9.5px", lineHeight: "1.1", color: isOn ? "var(--green)" : "" }, text: rel })
      ])
    );
  });
  card.appendChild(strip);

  if (totalJoined > maxShown && !showAll && actions?.toggleAllMembers) {
    card.appendChild(
      el("button", {
        type: "button",
        class: "btn btn-outline btn-sm",
        style: { width: "100%", marginTop: "8px", fontSize: "11.5px" },
        text: `Show all ${totalJoined} joined members`,
        onClick: () => actions.toggleAllMembers()
      })
    );
  }
  return card;
}

function renderSkeletonRows(count = 4) {
  const wrap = el("div", { style: { marginTop: "8px" } });
  for (let i = 0; i < count; i++) {
    wrap.appendChild(
      el("div", { class: "skeleton-row" }, [
        el("div", { class: "skeleton skeleton-circle" }),
        el("div", { style: { flex: 1 } }, [
          el("div", { class: "skeleton skeleton-line", style: { width: i % 2 === 0 ? "55%" : "42%" } }),
          el("div", { class: "skeleton skeleton-line", style: { width: "30%", marginBottom: "0" } })
        ]),
        el("div", { class: "skeleton skeleton-line", style: { width: "48px", marginBottom: "0" } })
      ])
    );
  }
  return wrap;
}

function suggestedStakeLabel(totalOdds) {
  const o = Number(totalOdds) || 2;
  if (o <= 2.2) return "TZS 10,000";
  if (o <= 4.0) return "TZS 5,000";
  if (o <= 8.0) return "TZS 2,500";
  return "TZS 1,000";
}

function formatShortTime(ts) {
  if (!ts) return "Today";
  const d = typeof ts.toDate === "function" ? ts.toDate() : new Date(ts);
  if (Number.isNaN(d.getTime())) return "Today";
  return d.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
}

function renderAdminTipTodayCard(adminToday, adminIsMissingToday, state, actions) {
  const isAdmin = isAdminUser(state);
  const todayKey = currentAiSlipDateKey();
  const card = el("div", { class: "card-tip-admin", id: "admin-slip-of-day-card" });

  if (adminIsMissingToday || !adminToday || !Array.isArray(adminToday.legs) || adminToday.legs.length === 0) {
    card.appendChild(
      el("div", { class: "row", style: { justifyContent: "space-between", alignItems: "center", gap: "8px", marginBottom: "10px" } }, [
        el("span", { class: "badge-admin-gold" }, [icon("shield", 13, "#000000"), "ADMIN PICK"]),
        el("span", { class: "badge badge-muted", text: todayKey })
      ])
    );
    card.appendChild(
      el("div", { class: "empty-state-box", style: { flex: "1", padding: "26px 14px" } }, [
        icon("clock", 30, "#FFC107"),
        el("strong", { style: { color: "#FFFFFF", fontSize: "14.5px" }, text: "Admin tip coming soon today" }),
        el("span", { class: "sub", style: { margin: 0, fontSize: "12.5px" }, text: "Check back shortly or tap below to get notified when posted." }),
        el("div", { class: "row-wrap", style: { justifyContent: "center", gap: "8px", marginTop: "8px" } }, [
          el("button", {
            type: "button",
            class: state.notifyAdminTipEnabled ? "btn btn-outline btn-sm" : "btn btn-gold btn-sm",
            onClick: () => actions.notifyAdminTip && actions.notifyAdminTip()
          }, [
            icon(state.notifyAdminTipEnabled ? "check" : "bell", 14, state.notifyAdminTipEnabled ? "#FFFFFF" : "#000000"),
            state.notifyAdminTipEnabled ? "Notifications On" : "Notify Me"
          ]),
          isAdmin
            ? el("button", {
                type: "button",
                class: "btn btn-gold btn-sm",
                onClick: () => actions.go("/compose")
              }, [icon("plus", 14, "#000000"), "Post Admin Tip"])
            : null
        ])
      ])
    );
    return card;
  }

  const legs = adminToday.legs;
  const st = String(adminToday.status || "pending").toUpperCase();
  const totalOdds = Number(adminToday.totalOdds) || legs.reduce((a, l) => a * (Number(l.odd || l.odds) || 1), 1);
  const confPct = Math.min(95, Math.max(55, Number(adminToday.confidence) || 78));
  const adminName = adminToday.tipsterName || "Admin Tipster";
  const adminPhoto = adminToday.photoURL || "";
  const shareText =
    `ADMIN TIP OF THE DAY (${adminToday.date || todayKey})\n` +
    legs.map((l, i) => `${i + 1}. ${l.match || `${l.home || ""} vs ${l.away || ""}`} — ${l.pick || l.selection || ""} @ ${fmtOdds(l.odd || l.odds)}`).join("\n") +
    `\nTotal Odds: ${fmtOdds(totalOdds)}x | Confidence: ${confPct}%` +
    (adminToday.bookingCode ? `\nBooking Code: ${adminToday.bookingCode}` : "");

  card.appendChild(
    el("div", { class: "row", style: { justifyContent: "space-between", alignItems: "center", gap: "8px" } }, [
      el("span", { class: "badge-admin-gold" }, [icon("shield", 13, "#000000"), "ADMIN PICK"]),
      renderSlipStatusBadge(st)
    ])
  );

  card.appendChild(
    el("div", { class: "row", style: { alignItems: "center", gap: "10px", marginTop: "12px" } }, [
      renderAvatarCircle(adminName, adminPhoto, 38),
      el("div", { style: { flex: 1, minWidth: 0 } }, [
        el("strong", { style: { display: "block", fontSize: "14px", color: "#FFFFFF" }, text: adminName }),
        el("div", { class: "sub", style: { fontSize: "11.5px", margin: 0, display: "inline-flex", alignItems: "center", gap: "4px" } }, [
          icon("clock", 12, "#9CA3AF"),
          `Posted ${formatShortTime(adminToday.createdAt || adminToday.updatedAt)}`
        ])
      ]),
      adminToday.bookingCode
        ? el("span", { class: "badge badge-green", text: adminToday.bookingCode })
        : null
    ])
  );

  card.appendChild(
    el("div", { class: "tip-metrics-strip", style: { gridTemplateColumns: "repeat(2, minmax(0, 1fr))" } }, [
      el("div", {}, [
        el("div", { class: "tip-metric-label", text: "Total Odds" }),
        el("div", { class: "tip-metric-val is-odds", text: `${fmtOdds(totalOdds)}x` })
      ]),
      el("div", { style: { textAlign: "right" } }, [
        el("div", { class: "tip-metric-label", text: "Confidence" }),
        el("div", { class: "tip-metric-val", text: `${confPct}%` })
      ])
    ])
  );

  const listWrap = el("div", { class: "tip-legs-list" });
  legs.forEach((l) => {
    const legRes = String(l.result || "pending").toUpperCase();
    listWrap.appendChild(
      el("div", { class: "tip-leg-item" }, [
        el("div", { class: "row", style: { justifyContent: "space-between", alignItems: "flex-start", gap: "8px" } }, [
          el("div", { style: { flex: 1, minWidth: 0 } }, [
            el("strong", { style: { fontSize: "13px", color: "#FFFFFF", display: "block" }, text: l.match || `${l.home || ""} vs ${l.away || ""}`.trim() }),
            el("div", { class: "sub", style: { fontSize: "11.5px", marginTop: "2px" }, text: `${l.league ? l.league + " · " : ""}${l.pick || l.selection || ""}` })
          ]),
          el("div", { style: { textAlign: "right", flexShrink: 0 } }, [
            el("span", { class: "gold", style: { fontSize: "14px", fontWeight: "900", display: "block" }, text: fmtOdds(l.odd || l.odds) }),
            legRes !== "PENDING"
              ? el("span", { class: badgeClass(legRes), style: { fontSize: "9.5px", padding: "2px 6px" }, text: legRes })
              : null
          ])
        ])
      ])
    );
  });
  card.appendChild(listWrap);

  const btnRow = el("div", { class: "tip-card-actions" }, [
    el("button", {
      type: "button",
      class: "btn btn-gold btn-sm",
      onClick: () => actions.saveDailyTipSlip && actions.saveDailyTipSlip(adminToday, "admin")
    }, [icon("bookmark", 15, "#000000"), "Save Slip"]),
    el("button", {
      type: "button",
      class: "btn btn-outline btn-sm",
      onClick: () => copyText(shareText, "Admin tip copied.")
    }, [icon("copy", 15, "#FFFFFF"), "Copy Slip"])
  ]);

  if (isAdmin) {
    btnRow.appendChild(
      el("button", {
        type: "button",
        class: "btn btn-outline btn-sm",
        onClick: () => actions.go("/compose")
      }, [icon("plus", 14, "#FFFFFF"), "Edit"])
    );
  }
  card.appendChild(btnRow);
  if (isAdmin && st === "PENDING") {
    card.appendChild(renderAdminSettleButtons({ ...adminToday, _kind: "admin", type: "admin" }, actions));
  }
  return card;
}

export function renderGoldenAiSlipCard(aiSlip, state, actions) {
  const card = el("div", { class: "card-tip-ai", id: "golden-ai-slip-card" });
  const admin = isAdminUser(state);
  const todayKey = currentAiSlipDateKey();
  const legItems = Array.isArray(aiSlip?.legs) && aiSlip.legs.length > 0
    ? aiSlip.legs
    : (Array.isArray(aiSlip?.matches) ? aiSlip.matches : []);

  if (!aiSlip || legItems.length === 0) {
    card.appendChild(
      el("div", { class: "row", style: { justifyContent: "space-between", alignItems: "center", gap: "8px", marginBottom: "10px" } }, [
        el("span", { class: "badge-ai-blue" }, [icon("sparkles", 13, "#FFFFFF"), "GOLDEN AI"]),
        el("span", { class: "badge badge-muted", text: state?.liveLoading ? "ANALYZING" : "SYNCING" })
      ])
    );
    card.appendChild(renderSkeletonRows(3));
    card.appendChild(
      el("div", { class: "tip-card-actions" }, [
        el("button", {
          type: "button",
          class: "btn btn-outline btn-sm",
          onClick: () => actions.refreshAiSlip && actions.refreshAiSlip()
        }, [icon("refresh", 14, "#FFFFFF"), "Generate Now"]),
        admin
          ? el("button", {
              type: "button",
              class: "btn btn-gold btn-sm",
              onClick: () => actions.regenerateAiSlip && actions.regenerateAiSlip()
            }, [icon("sparkles", 14, "#000000"), "Regenerate"])
          : null
      ])
    );
    return card;
  }

  const st = String(aiSlip.status || "pending").toUpperCase();
  const isYesterday = Boolean(aiSlip.isYesterday) || (aiSlip.date && aiSlip.date !== todayKey);
  const confPct = Math.min(96, Math.max(55, Number(aiSlip.confidence) || 76));
  const stakeHint = suggestedStakeLabel(aiSlip.totalOdds);

  card.appendChild(
    el("div", { class: "row", style: { justifyContent: "space-between", alignItems: "center", gap: "8px" } }, [
      el("span", { class: "badge-ai-blue" }, [icon("sparkles", 13, "#FFFFFF"), isYesterday ? "GOLDEN AI · PREV" : "GOLDEN AI"]),
      renderSlipStatusBadge(st)
    ])
  );

  card.appendChild(
    el("div", { class: "row", style: { alignItems: "center", gap: "10px", marginTop: "12px" } }, [
      renderAvatarCircle(GOLDEN_AI_NAME, GOLDEN_AI_AVATAR, 38),
      el("div", { style: { flex: 1, minWidth: 0 } }, [
        el("strong", { style: { display: "block", fontSize: "14px", color: "#FFFFFF" }, text: isYesterday ? "Golden AI (Latest Slip)" : "Golden AI Analysis" }),
        el("div", { class: "sub", style: { fontSize: "11.5px", margin: 0 }, text: `Data-backed picks · ${aiSlip.date || todayKey}` })
      ]),
      el("button", {
        type: "button",
        class: "btn btn-outline btn-sm",
        style: { padding: "0 10px", minHeight: "34px", fontSize: "11px" },
        text: "Stats",
        onClick: () => actions.openAiProfile && actions.openAiProfile()
      })
    ])
  );

  card.appendChild(
    el("div", { class: "tip-metrics-strip" }, [
      el("div", {}, [
        el("div", { class: "tip-metric-label", text: "Total Odds" }),
        el("div", { class: "tip-metric-val is-odds", text: `${fmtOdds(aiSlip.totalOdds)}x` })
      ]),
      el("div", { style: { textAlign: "center" } }, [
        el("div", { class: "tip-metric-label", text: "AI Confidence" }),
        el("div", { class: "tip-metric-val", style: { color: "#60A5FA" }, text: `${confPct}%` })
      ]),
      el("div", { style: { textAlign: "right" } }, [
        el("div", { class: "tip-metric-label", text: "Stake Idea" }),
        el("div", { class: "tip-metric-val", style: { fontSize: "13px", paddingTop: "5px" }, text: stakeHint })
      ])
    ])
  );

  const listWrap = el("div", { class: "tip-legs-list" });
  legItems.forEach((leg) => {
    const legOdds = Number(leg.odd || leg.odds) || 1.5;
    const legRes = String(leg.result || "pending").toUpperCase();
    const legName = leg.match || `${leg.home || ""} vs ${leg.away || ""}`.trim() || "Fixture";
    const whyText = leg.reason
      ? (String(leg.reason).toLowerCase().startsWith("why:") ? leg.reason : `Why: ${leg.reason}`)
      : "Why: Strong form and value odds rating.";

    listWrap.appendChild(
      el("div", { class: "tip-leg-item" }, [
        el("div", { class: "row", style: { justifyContent: "space-between", alignItems: "flex-start", gap: "8px" } }, [
          el("div", { style: { flex: 1, minWidth: 0 } }, [
            el("strong", { style: { fontSize: "13px", color: "#FFFFFF", display: "block" }, text: legName }),
            el("div", { class: "sub", style: { fontSize: "11.5px", marginTop: "2px" }, text: `${leg.league ? leg.league + " · " : ""}${leg.pick || ""}` })
          ]),
          el("div", { style: { textAlign: "right", flexShrink: 0 } }, [
            el("span", { class: "gold", style: { fontSize: "14px", fontWeight: "900", display: "block" }, text: fmtOdds(legOdds) }),
            legRes !== "PENDING"
              ? el("span", { class: badgeClass(legRes), style: { fontSize: "9.5px", padding: "2px 6px" }, text: legRes })
              : (leg.kickoffEat ? el("span", { class: "muted", style: { fontSize: "10px" }, text: leg.kickoffEat }) : null)
          ])
        ]),
        el("div", { class: "tip-leg-why" }, [
          icon("sparkles", 12, "#60A5FA"),
          el("span", { text: whyText })
        ])
      ])
    );
  });
  card.appendChild(listWrap);

  const shareText =
    `GOLDEN AI TIP OF THE DAY (${aiSlip.date || todayKey})\n` +
    legItems.map((l, i) => `${i + 1}. ${l.match} — ${l.pick} @ ${fmtOdds(l.odd || l.odds)}`).join("\n") +
    `\nTotal Odds: ${fmtOdds(aiSlip.totalOdds)}x | AI Confidence: ${confPct}%`;

  const btnRow = el("div", { class: "tip-card-actions" }, [
    el("button", {
      type: "button",
      class: "btn btn-gold btn-sm",
      onClick: () => actions.saveDailyTipSlip && actions.saveDailyTipSlip(aiSlip, "ai")
    }, [icon("bookmark", 15, "#000000"), "Save Slip"]),
    el("button", {
      type: "button",
      class: "btn btn-outline btn-sm",
      onClick: () => copyText(shareText, "Golden AI tip copied.")
    }, [icon("copy", 15, "#FFFFFF"), "Copy Slip"]),
    el("button", {
      type: "button",
      class: "btn btn-outline btn-sm",
      onClick: () => actions.refreshAiSlip && actions.refreshAiSlip()
    }, [icon("refresh", 14, "#FFFFFF"), "Refresh"])
  ]);
  if (admin) {
    btnRow.appendChild(
      el("button", {
        type: "button",
        class: "btn btn-outline btn-sm",
        text: "Regenerate",
        onClick: () => actions.regenerateAiSlip && actions.regenerateAiSlip()
      })
    );
  }
  card.appendChild(btnRow);
  if (admin && st === "PENDING") {
    card.appendChild(renderAdminSettleButtons({ ...aiSlip, _kind: "ai", type: "ai" }, actions));
  }
  return card;
}

function deriveHomeLiveFixtures(state, adminToday, aiSlip) {
  const real = Array.isArray(state.liveMatches) ? state.liveMatches : [];
  if (real.length > 0) {
    return [
      ...real.filter(isMatchInProgress),
      ...real.filter((m) => String(m.status || "").toUpperCase() === "UPCOMING"),
      ...real.filter((m) => {
        const s = String(m.status || "").toUpperCase();
        return s === "FT" || s === "FINISHED";
      })
    ].slice(0, 9);
  }
  // Fallback cleanly to today's Admin & Golden AI slip fixtures
  const seen = new Set();
  const derived = [];
  const pushFromSlip = (slip) => {
    const legs = Array.isArray(slip?.legs) ? slip.legs : (Array.isArray(slip?.matches) ? slip.matches : []);
    for (const l of legs) {
      const pair = String(l.match || `${l.home || ""} vs ${l.away || ""}`).split(/\s+vs\s+/i);
      const home = (pair[0] || l.home || "").trim();
      const away = (pair[1] || l.away || "").trim();
      if (!home || !away) continue;
      const key = `${home.toLowerCase()}__${away.toLowerCase()}`;
      if (seen.has(key)) continue;
      seen.add(key);
      derived.push({
        id: l.fixtureId || key,
        fixtureId: l.fixtureId || key,
        leagueName: l.league || "Today's Pick",
        homeName: home,
        awayName: away,
        homeScore: null,
        awayScore: null,
        status: "UPCOMING",
        kickoffEat: l.kickoffEat || "Today",
        minute: l.kickoffEat || "Today"
      });
    }
  };
  pushFromSlip(adminToday);
  pushFromSlip(aiSlip);
  return derived.slice(0, 9);
}

function renderHomeLiveScoresPreview(state, actions, adminToday, aiSlip) {
  const wrap = el("section", { id: "home-live-scores-section" });
  wrap.appendChild(
    el("div", { class: "home-section-head" }, [
      el("div", {}, [
        el("h2", { class: "home-section-title" }, [icon("activity", 19, "#FFC107"), "Live Scores"]),
        el("p", { class: "home-section-sub", text: "Real-time fixtures & scores updating automatically" })
      ]),
      el("button", {
        type: "button",
        class: "btn btn-outline btn-sm",
        onClick: () => actions.go("/live")
      }, ["View All", icon("chevronRight", 14, "#FFFFFF")])
    ])
  );

  const fixtures = deriveHomeLiveFixtures(state, adminToday, aiSlip);
  if (state.liveLoading && fixtures.length === 0) {
    wrap.appendChild(el("div", { class: "card" }, [renderSkeletonRows(3)]));
    return wrap;
  }

  if (fixtures.length === 0) {
    wrap.appendChild(
      el("div", { class: "empty-state-box" }, [
        icon("activity", 28, "#9CA3AF"),
        el("strong", { style: { color: "#FFFFFF" }, text: "No live fixtures available right now" }),
        el("button", {
          type: "button",
          class: "btn btn-outline btn-sm",
          onClick: () => actions.refreshLive && actions.refreshLive(true)
        }, [icon("refresh", 14, "#FFFFFF"), "Refresh Fixtures"])
      ])
    );
    return wrap;
  }

  const followed = new Set(Array.isArray(state.followedMatchIds) ? state.followedMatchIds : []);
  const scroller = el("div", { class: "live-scores-scroll" });
  fixtures.forEach((m) => {
    const mId = String(m.fixtureId || m.id || `${m.homeName}_${m.awayName}`);
    const isLive = isMatchInProgress(m);
    const stUpper = String(m.status || "").toUpperCase();
    const isFt = stUpper === "FT" || stUpper === "FINISHED";
    const isFollowed = followed.has(mId);
    const scoreTxt = m.homeScore !== null && m.homeScore !== undefined && m.awayScore !== null && m.awayScore !== undefined
      ? `${m.homeScore} - ${m.awayScore}`
      : "vs";

    const statusBadge = isLive
      ? el("span", { class: "badge badge-red" }, [el("span", { class: "live-pulse-red" }), `${m.minute || "LIVE"}`])
      : isFt
        ? el("span", { class: "badge badge-muted", text: "FT" })
        : el("span", { class: "badge badge-gold", text: String(m.kickoffEat || "UPCOMING").replace(" EAT", "") });

    scroller.appendChild(
      el("div", { class: "live-score-card" }, [
        el("div", { class: "row", style: { justifyContent: "space-between", alignItems: "center", gap: "6px" } }, [
          el("span", { class: "sub", style: { fontSize: "11px", margin: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }, text: normalizeLeagueLabel(m.leagueName || m.league || "Football") }),
          statusBadge
        ]),
        el("div", {
          class: "live-score-teams",
          style: { cursor: "pointer" },
          onClick: () => actions.openMatchStats && actions.openMatchStats(m)
        }, [
          el("div", { class: "live-team-name", text: m.homeName || m.homeTeam || "Home" }),
          el("div", { class: "live-score-box", text: scoreTxt }),
          el("div", { class: "live-team-name", text: m.awayName || m.awayTeam || "Away" })
        ]),
        el("div", { class: "row", style: { justifyContent: "space-between", alignItems: "center", gap: "8px", marginTop: "auto" } }, [
          el("button", {
            type: "button",
            class: isFollowed ? "btn btn-gold btn-sm" : "btn btn-outline btn-sm",
            style: { flex: "1", minHeight: "36px", fontSize: "11.5px" },
            onClick: () => actions.toggleFollowMatch && actions.toggleFollowMatch(m)
          }, [icon(isFollowed ? "check" : "bell", 13, isFollowed ? "#000000" : "#FFFFFF"), isFollowed ? "Following" : "Follow"]),
          el("button", {
            type: "button",
            class: "btn btn-outline btn-sm",
            style: { minHeight: "36px", fontSize: "11.5px" },
            text: "Details",
            onClick: () => actions.openMatchStats && actions.openMatchStats(m)
          })
        ])
      ])
    );
  });

  wrap.appendChild(scroller);
  return wrap;
}

function renderHomeWonSlipsPreview(state, actions) {
  const wrap = el("section", { id: "home-won-slips-preview" });
  wrap.appendChild(
    el("div", { class: "home-section-head" }, [
      el("div", {}, [
        el("h2", { class: "home-section-title" }, [icon("trophy", 19, "#FFC107"), "Latest Won Slips"]),
        el("p", { class: "home-section-sub", text: "Verified wins shared by the community" })
      ]),
      el("button", {
        type: "button",
        class: "btn btn-outline btn-sm",
        onClick: () => actions.go("/community")
      }, ["See All", icon("chevronRight", 14, "#FFFFFF")])
    ])
  );

  const list = (Array.isArray(state.wonSlips) ? state.wonSlips : []).slice(0, 3);
  if (state.wonSlipsLoading && list.length === 0) {
    wrap.appendChild(el("div", { class: "card" }, [renderSkeletonRows(3)]));
    return wrap;
  }

  if (list.length === 0) {
    wrap.appendChild(
      el("div", { class: "empty-state-box" }, [
        icon("trophy", 28, "#FFC107"),
        el("strong", { style: { color: "#FFFFFF" }, text: "No won slips shared yet" }),
        el("button", {
          type: "button",
          class: "btn btn-gold btn-sm",
          onClick: () => actions.go("/community")
        }, [icon("plus", 14, "#000000"), "Share Won Slip"])
      ])
    );
    return wrap;
  }

  const myUid = state.user?.uid || "";
  const grid = el("div", { class: "won-preview-grid" });
  list.forEach((slip) => {
    const likedBy = Array.isArray(slip.likedBy) ? slip.likedBy : [];
    const isLiked = Boolean(myUid && likedBy.includes(myUid));
    const likeCount = Number(slip.likes) || likedBy.length;
    grid.appendChild(
      el("div", { class: "won-preview-card" }, [
        el("div", { class: "row", style: { alignItems: "center", gap: "8px" } }, [
          renderAvatarCircle(slip.username || "Player", slip.photoURL || slip.photoBase64 || "", 32),
          el("div", { style: { flex: 1, minWidth: 0 } }, [
            el("strong", { style: { display: "block", fontSize: "13px", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }, text: slip.username || "Player" }),
            el("span", { class: "muted", style: { fontSize: "11px" }, text: slip.bookmaker || "Won Slip" })
          ])
        ]),
        isSafeAvatarSrc(slip.imageBase64)
          ? el("img", {
              src: slip.imageBase64,
              alt: `${slip.username || "Player"} won slip`,
              class: "won-preview-thumb",
              onClick: () => actions.openWonSlipZoom && actions.openWonSlipZoom(slip)
            })
          : null,
        el("div", { class: "won-amount-strip", style: { margin: "0" } }, [
          el("div", {}, [
            el("div", { class: "muted", style: { fontSize: "10px", textTransform: "uppercase" }, text: "Stake" }),
            el("strong", { style: { fontSize: "12.5px" }, text: fmtTzs(Number(slip.stake) || 0) })
          ]),
          el("span", { class: "gold", style: { fontWeight: "900" }, text: "→" }),
          el("div", { style: { textAlign: "right" } }, [
            el("div", { class: "muted", style: { fontSize: "10px", textTransform: "uppercase" }, text: "Won" }),
            el("strong", { class: "green", style: { fontSize: "13.5px" }, text: fmtTzs(Number(slip.wonAmount) || 0) })
          ])
        ]),
        el("div", { class: "row", style: { justifyContent: "space-between", alignItems: "center", marginTop: "auto" } }, [
          el("button", {
            type: "button",
            class: isLiked ? "btn btn-gold btn-sm" : "btn btn-outline btn-sm",
            style: { minHeight: "34px", padding: "0 12px" },
            onClick: () => actions.toggleLikeWonSlip && actions.toggleLikeWonSlip(slip)
          }, [icon("heart", 14, isLiked ? "#000000" : "#FFFFFF", "", 1.7, isLiked ? "#000000" : "none"), String(likeCount)]),
          el("button", {
            type: "button",
            class: "btn btn-outline btn-sm",
            style: { minHeight: "34px", fontSize: "11.5px" },
            text: "Open",
            onClick: () => actions.go("/community")
          })
        ])
      ])
    );
  });
  wrap.appendChild(grid);
  return wrap;
}

function renderHomeLeaderboardPreview(state, actions) {
  const wrap = el("section", { id: "home-leaderboard-preview" });
  wrap.appendChild(
    el("div", { class: "home-section-head" }, [
      el("div", {}, [
        el("h2", { class: "home-section-title" }, [icon("crown", 19, "#FFC107"), "Top Tipsters Today"]),
        el("p", { class: "home-section-sub", text: "Live rankings synced from Firestore" })
      ]),
      el("button", {
        type: "button",
        class: "btn btn-outline btn-sm",
        onClick: () => actions.go("/ranks")
      }, ["See All", icon("chevronRight", 14, "#FFFFFF")])
    ])
  );

  const card = el("div", { class: "card", style: { display: "flex", flexDirection: "column", gap: "8px" } });
  const rows = Array.isArray(state.leaderboard) ? state.leaderboard.slice(0, 5) : [];

  if (state.leaderboardLoading && rows.length === 0) {
    card.appendChild(renderSkeletonRows(5));
    wrap.appendChild(card);
    return wrap;
  }

  if (rows.length === 0) {
    card.appendChild(
      el("div", { class: "empty-state-box" }, [
        icon("trophy", 26, "#9CA3AF"),
        el("span", { class: "sub", text: "Leaderboard updates live as tipsters win slips." })
      ])
    );
    wrap.appendChild(card);
    return wrap;
  }

  const onlineList = getOnlineProfiles(state);
  const onlineIds = new Set(onlineList.map((p) => String(p.uid || p.id || "")));
  const onlineNames = new Set(onlineList.map((p) => String(p.username || "").toLowerCase()));

  rows.forEach((e, idx) => {
    const isAi = e.uid === GOLDEN_AI_UID || e.id === GOLDEN_AI_UID;
    const isOnline = isAi || onlineIds.has(String(e.uid || e.id || "")) || onlineNames.has(String(e.username || "").toLowerCase());
    const pts = Math.max(0, Math.round(Number(e.points) || 0));
    const displayName = String(e.username || "Player").replace(/[\u{1F300}-\u{1FAFF}]/gu, "").trim() || "Player";

    card.appendChild(
      el("div", { class: "lb-preview-row" + (idx === 0 ? " is-top" : "") }, [
        el("div", { style: { textAlign: "center", fontWeight: "900", color: idx === 0 ? "#FFC107" : "#9CA3AF", fontSize: "13px" } }, [
          idx === 0 ? icon("crown", 16, "#FFC107") : `#${idx + 1}`
        ]),
        renderAvatarWithPresence(displayName, e.photoBase64 || e.photoURL || "", 36, isOnline),
        el("div", { style: { minWidth: 0 } }, [
          el("strong", { style: { display: "block", fontSize: "13.5px", color: "#FFFFFF", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }, text: displayName }),
          el("span", { class: "sub", style: { fontSize: "11px" }, text: `${Number(e.wins) || 0} wins · ${isOnline ? "Online" : "Offline"}` })
        ]),
        el("strong", { class: "gold", style: { fontSize: "14px", whiteSpace: "nowrap" }, text: `${pts} pts` })
      ])
    );
  });

  wrap.appendChild(card);
  return wrap;
}

function renderAdminSettleBanner(pendingPast, actions) {
  if (!Array.isArray(pendingPast) || pendingPast.length === 0) return null;
  const yestKey = yesterdayAiSlipDateKey();
  const yestCount = pendingPast.filter((s) => s._date === yestKey).length;
  const focusDate = yestCount > 0 ? yestKey : pendingPast[0]._date;
  const shownCount = yestCount > 0 ? yestCount : pendingPast.length;

  const banner = el("div", { class: "settle-alert-banner", id: "admin-settle-banner" }, [
    el("div", { class: "row", style: { justifyContent: "space-between", alignItems: "center", gap: "10px", flexWrap: "wrap" } }, [
      el("div", { style: { display: "flex", alignItems: "center", gap: "10px", minWidth: 0, flex: "1" } }, [
        el("span", { class: "settle-alert-icon" }, [icon("alertTriangle", 18, "#000000", "", 2)]),
        el("div", { style: { minWidth: 0 } }, [
          el("strong", {
            style: { display: "block", fontSize: "13.5px", color: "#FFFFFF" },
            text: `${shownCount} slip${shownCount === 1 ? "" : "s"} from ${focusDate} still PENDING - Settle Now`
          }),
          el("span", {
            class: "sub",
            style: { fontSize: "11.5px", margin: 0 },
            text: "Confirm real results below to update Admin & Golden AI records live for all users."
          })
        ])
      ]),
      el("button", {
        type: "button",
        class: "btn btn-outline btn-sm",
        onClick: () => {
          actions.setHistoryStatusFilter && actions.setHistoryStatusFilter("pending");
          actions.go && actions.go("/history");
        }
      }, ["View All", icon("chevronRight", 14, "#FFFFFF")])
    ])
  ]);

  pendingPast.slice(0, 4).forEach((item) => {
    const legCount = Array.isArray(item.legs) ? item.legs.length : 0;
    const isAi = item._kind === "ai";
    banner.appendChild(
      el("div", { class: "settle-alert-item" }, [
        el("div", { class: "row", style: { justifyContent: "space-between", alignItems: "center", gap: "8px", flexWrap: "wrap" } }, [
          el("div", { style: { display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" } }, [
            el("span", { class: isAi ? "badge-ai-blue" : "badge-admin-gold", style: { fontSize: "9.5px", padding: "3px 8px" } }, [
              icon(isAi ? "sparkles" : "shield", 11, isAi ? "#FFFFFF" : "#000000"),
              isAi ? "GOLDEN AI" : "ADMIN"
            ]),
            el("strong", { style: { fontSize: "12.5px", color: "#FFFFFF" }, text: `${item._date} · ${legCount} leg${legCount === 1 ? "" : "s"}` })
          ]),
          el("strong", { class: "gold", style: { fontSize: "13.5px" }, text: `${fmtOdds(item.totalOdds)}x` })
        ]),
        renderAdminSettleButtons(item, actions, true)
      ])
    );
  });

  return banner;
}

function renderHistorySlipItem(item, state, actions, defaultCollapsed = true, animIndex = 0) {
  const expandKey = `${item._kind}_${item._date}_${item.id}`;
  const expandedSet = new Set(Array.isArray(state.expandedHistoryIds) ? state.expandedHistoryIds : []);
  const isExpanded = defaultCollapsed ? expandedSet.has(expandKey) : true;
  const isAi = item._kind === "ai";
  const isAdmin = isAdminUser(state);
  const legList = Array.isArray(item.legs) && item.legs.length > 0 ? item.legs : (Array.isArray(item.matches) ? item.matches : []);
  const stUpper = String(item.status || "pending").toUpperCase();
  const delayMs = Math.min(Math.max(0, Number(animIndex) || 0), 8) * 55;

  const card = el("div", {
    class: "history-slip-card" + (isAi ? " is-ai" : " is-admin"),
    style: { animationDelay: `${delayMs}ms` }
  });

  const headerBtn = el("button", {
    type: "button",
    class: "history-slip-toggle",
    "aria-expanded": isExpanded ? "true" : "false",
    onClick: () => actions.toggleHistoryExpand && actions.toggleHistoryExpand(expandKey)
  }, [
    el("div", { style: { display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap", minWidth: 0, flex: "1" } }, [
      el("span", { class: isAi ? "badge-ai-blue" : "badge-admin-gold", style: { fontSize: "9.5px", padding: "3px 8px" } }, [
        icon(isAi ? "sparkles" : "shield", 11, isAi ? "#FFFFFF" : "#000000"),
        isAi ? "GOLDEN AI" : "ADMIN"
      ]),
      el("span", { class: "sub", style: { fontSize: "11.5px", margin: 0, fontWeight: "700" }, text: item._date }),
      renderSlipStatusBadge(stUpper)
    ]),
    el("div", { style: { display: "inline-flex", alignItems: "center", gap: "8px", flexShrink: 0 } }, [
      el("span", { class: "sub", style: { fontSize: "11px", margin: 0 }, text: `${legList.length} pick${legList.length === 1 ? "" : "s"}` }),
      el("strong", { class: "gold", style: { fontSize: "14px" }, text: `${fmtOdds(item.totalOdds)}x` }),
      icon(isExpanded ? "chevronUp" : "chevronDown", 16, "#9CA3AF")
    ])
  ]);
  card.appendChild(headerBtn);

  if (isExpanded && legList.length > 0) {
    const body = el("div", { class: "history-legs-body" });
    legList.forEach((l) => {
      const lr = String(l.result || item.status || "pending").toUpperCase();
      const legIcon = lr === "WON"
        ? icon("checkCircle", 13, "#22C55E", "", 2)
        : lr === "LOST"
          ? icon("xCircle", 13, "#EF4444", "", 2)
          : lr === "VOID"
            ? icon("minusCircle", 13, "#9CA3AF", "", 2)
            : icon("clock", 13, "#F59E0B", "", 2);
      body.appendChild(
        el("div", { class: "history-leg-row" }, [
          el("div", { style: { display: "flex", alignItems: "flex-start", gap: "7px", flex: "1", minWidth: 0 } }, [
            el("span", { style: { marginTop: "2px", flexShrink: 0 } }, [legIcon]),
            el("div", { style: { minWidth: 0 } }, [
              el("strong", { style: { fontSize: "12.5px", color: "#FFFFFF", display: "block" }, text: l.match || `${l.home || ""} vs ${l.away || ""}`.trim() }),
              el("div", { class: "sub", style: { fontSize: "11px", margin: 0 }, text: `${l.league ? l.league + " · " : ""}${l.pick || l.selection || ""}${l.finalScore ? ` (${l.finalScore})` : ""}` })
            ])
          ]),
          el("strong", { class: "gold", style: { fontSize: "12.5px", flexShrink: 0 }, text: fmtOdds(l.odd || l.odds) })
        ])
      );
    });
    if (item.bookingCode) {
      body.appendChild(
        el("div", { class: "sub", style: { fontSize: "11px", marginTop: "6px" }, text: `Booking Code: ${item.bookingCode}` })
      );
    }
    card.appendChild(body);
  }

  if (isAdmin && stUpper === "PENDING") {
    card.appendChild(renderAdminSettleButtons(item, actions, true));
  }
  return card;
}

function renderRecentHistoryPreview(allHistory, adminHistory, aiHistory, state, actions) {
  const todayKey = currentAiSlipDateKey();
  const yestKey = yesterdayAiSlipDateKey();
  const twoDaysAgoKey = currentAiSlipDateKey(Date.now() - 2 * 86400000);
  const cutoffSet = new Set([todayKey, yestKey, twoDaysAgoKey]);

  const adminRec = computeDailySlipRecord(adminHistory);
  const aiRec = computeDailySlipRecord(aiHistory);
  const aiLb = (Array.isArray(state.leaderboard) ? state.leaderboard : []).find((e) => e.uid === GOLDEN_AI_UID || e.id === GOLDEN_AI_UID);

  const recent3 = allHistory.filter((s) => cutoffSet.has(s._date));
  const shown = recent3.length > 0 ? recent3 : allHistory.slice(0, 6);

  const section = el("section", { id: "home-recent-history" }, [
    el("div", { class: "home-section-head" }, [
      el("div", {}, [
        el("h2", { class: "home-section-title" }, [icon("history", 19, "#FFC107"), "Recent History - Last 3 Days"]),
        el("p", { class: "home-section-sub", text: "Live W-L-P track record calculated from Firestore slips" })
      ]),
      el("button", {
        type: "button",
        class: "btn btn-outline btn-sm",
        onClick: () => actions.go && actions.go("/history")
      }, ["Browse All History", icon("chevronRight", 14, "#FFFFFF")])
    ]),
    renderRecordsSummaryGrid(adminRec, aiRec, aiLb?.points || 0)
  ]);

  if (shown.length === 0) {
    section.appendChild(
      el("div", { class: "empty-state-box", style: { marginTop: "10px" } }, [
        icon("history", 26, "#9CA3AF"),
        el("strong", { style: { color: "#FFFFFF" }, text: "No tips archived yet" }),
        el("span", { class: "sub", style: { margin: 0 }, text: "Daily Admin and Golden AI tips appear here automatically." })
      ])
    );
    return section;
  }

  const listWrap = el("div", { style: { display: "flex", flexDirection: "column", gap: "8px", marginTop: "10px" } });
  shown.forEach((item, idx) => listWrap.appendChild(renderHistorySlipItem(item, state, actions, true, idx)));
  section.appendChild(listWrap);

  section.appendChild(
    el("button", {
      type: "button",
      class: "btn btn-outline",
      style: { width: "100%", marginTop: "10px", minHeight: "42px" },
      onClick: () => actions.go && actions.go("/history")
    }, [icon("history", 15, "#FFC107"), `Browse All History (${allHistory.length})`, icon("chevronRight", 15, "#FFFFFF")])
  );
  return section;
}

export function renderTipsHistory(container, state, actions) {
  const allHistory = getMergedTips(state);
  const adminHistory = allHistory.filter((s) => s._kind === "admin");
  const aiHistory = allHistory.filter((s) => s._kind === "ai");
  const adminRec = computeDailySlipRecord(adminHistory);
  const aiRec = computeDailySlipRecord(aiHistory);
  const aiLb = (Array.isArray(state.leaderboard) ? state.leaderboard : []).find((e) => e.uid === GOLDEN_AI_UID || e.id === GOLDEN_AI_UID);

  const tab = state.historyTab || "all";
  const statusFilter = state.historyStatusFilter || "all";
  const q = String(state.historySearch || "").trim().toLowerCase();

  // Header
  container.appendChild(
    el("div", { class: "card card-gold" }, [
      el("div", { class: "row", style: { justifyContent: "space-between", alignItems: "center", gap: "8px", flexWrap: "wrap" } }, [
        el("div", {}, [
          el("h1", { class: "home-section-title", style: { fontSize: "21px" } }, [
            icon("history", 20, "#FFC107"),
            "Tips History"
          ]),
          el("p", { class: "home-section-sub", text: "All Admin & Golden AI tips synced live from Firestore — tap any tip to expand picks." })
        ]),
        el("button", {
          type: "button",
          class: "btn btn-outline btn-sm",
          onClick: () => actions.go && actions.go("/")
        }, [icon("home", 14, "#FFFFFF"), "Home"])
      ]),
      el("div", { style: { marginTop: "12px" } }, [
        renderRecordsSummaryGrid(adminRec, aiRec, aiLb?.points || 0)
      ])
    ])
  );

  // Admin pending settle banner inside History too
  if (isAdminUser(state)) {
    const todayKey = currentAiSlipDateKey();
    const pendingPast = allHistory.filter((s) => s.status === "pending" && s._date < todayKey);
    const banner = renderAdminSettleBanner(pendingPast, actions);
    if (banner) container.appendChild(banner);
  }

  // Tabs + Filters + Search
  const filterCard = el("div", { class: "card" });
  filterCard.appendChild(
    el("div", { class: "history-tabs-row" }, [
      ["all", `All (${allHistory.length})`],
      ["admin", `Admin (${adminHistory.length})`],
      ["ai", `Golden AI (${aiHistory.length})`]
    ].map(([key, label]) =>
      el("button", {
        type: "button",
        class: "live-home-tab" + (tab === key ? " active" : ""),
        text: label,
        onClick: () => actions.setHistoryTab && actions.setHistoryTab(key)
      })
    ))
  );

  filterCard.appendChild(
    el("div", { class: "row-wrap", style: { gap: "6px", marginTop: "10px" } }, [
      ["all", "All"],
      ["won", "Won Only"],
      ["lost", "Lost Only"],
      ["pending", "Pending"],
      ["void", "Void"]
    ].map(([key, label]) =>
      el("button", {
        type: "button",
        class: statusFilter === key ? "btn btn-gold btn-sm" : "btn btn-outline btn-sm",
        style: { minHeight: "36px", fontSize: "11.5px", padding: "0 12px" },
        text: label,
        onClick: () => actions.setHistoryStatusFilter && actions.setHistoryStatusFilter(key)
      })
    ))
  );

  filterCard.appendChild(
    el("div", { class: "history-search-wrap" }, [
      icon("search", 16, "#9CA3AF"),
      el("input", {
        type: "search",
        id: "history-search-input",
        class: "history-search-input",
        placeholder: "Search by team name, league, or pick...",
        value: state.historySearch || "",
        onInput: (e) => actions.setHistorySearch && actions.setHistorySearch(e.target.value)
      })
    ])
  );
  container.appendChild(filterCard);

  // Filter logic
  const filtered = allHistory.filter((s) => {
    if (tab !== "all" && s._kind !== tab) return false;
    if (statusFilter !== "all" && s.status !== statusFilter) return false;
    if (q) {
      const hay = [
        s.title || "",
        s.tipsterName || "",
        s._date || "",
        s.bookingCode || "",
        ...(Array.isArray(s.legs) ? s.legs.map((l) => `${l.match || ""} ${l.home || ""} ${l.away || ""} ${l.pick || ""} ${l.league || ""}`) : [])
      ].join(" ").toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  if (filtered.length === 0) {
    container.appendChild(
      el("div", { class: "empty-state-box", style: { padding: "36px 18px" } }, [
        icon("history", 34, "#9CA3AF"),
        el("strong", { style: { color: "#FFFFFF", fontSize: "15px" }, text: "No tips yet for this filter" }),
        el("span", { class: "sub", style: { margin: 0 }, text: "Try clearing your search or switching tabs to view archived tips." }),
        el("button", {
          type: "button",
          class: "btn btn-outline btn-sm",
          style: { marginTop: "6px" },
          text: "Reset Filters",
          onClick: () => {
            actions.setHistoryTab && actions.setHistoryTab("all");
            actions.setHistoryStatusFilter && actions.setHistoryStatusFilter("all");
            actions.setHistorySearch && actions.setHistorySearch("");
          }
        })
      ])
    );
    return;
  }

  // Group by date DESC
  const grouped = new Map();
  for (const s of filtered) {
    const dk = s._date || "Earlier";
    if (!grouped.has(dk)) grouped.set(dk, []);
    grouped.get(dk).push(s);
  }
  const sortedDates = Array.from(grouped.keys()).sort((a, b) => String(b).localeCompare(String(a)));
  let animIdx = 0;
  sortedDates.forEach((dk) => {
    const items = grouped.get(dk) || [];
    const groupEl = el("section", { class: "history-date-group" }, [
      el("div", { class: "history-date-heading" }, [
        el("strong", { text: formatHistoryDateHeading(dk) }),
        el("span", { class: "badge badge-muted", text: `${items.length} tip${items.length === 1 ? "" : "s"}` })
      ])
    ]);
    items.forEach((item) => groupEl.appendChild(renderHistorySlipItem(item, state, actions, true, animIdx++)));
    container.appendChild(groupEl);
  });
}

export function renderHome(container, state, actions) {
  const todayKey = currentAiSlipDateKey();
  const allHistory = getMergedTips(state);
  const adminHistory = allHistory.filter((d) => d._kind === "admin");
  const aiHistorySorted = allHistory.filter((d) => d._kind === "ai");

  // Admin Settle Yesterday's Slips Banner (ONLY Admin sees this when past slips remain PENDING)
  if (isAdminUser(state)) {
    const pendingPast = allHistory.filter((s) => s.status === "pending" && s._date < todayKey);
    const settleBanner = renderAdminSettleBanner(pendingPast, actions);
    if (settleBanner) container.appendChild(settleBanner);
  }

  // Admin Tip strictly for TODAY (if missing, show coming soon + Notify Me card)
  const adminToday = (state.dailyAdminSlip && (!state.dailyAdminSlip.date || state.dailyAdminSlip.date === todayKey))
    ? state.dailyAdminSlip
    : adminHistory.find((d) => d._date === todayKey) || null;
  const adminMissingToday = !adminToday;

  // SECTION 1: BETTING TIPS TODAY (TOP, MOST IMPORTANT)
  container.appendChild(
    el("section", { id: "home-tips-today" }, [
      el("div", { class: "home-section-head", style: { flexWrap: "wrap" } }, [
        el("div", {}, [
          el("h1", { class: "home-section-title", style: { fontSize: "21px" } }, [
            icon("zap", 20, "#FFC107"),
            "Betting Tips Today"
          ]),
          el("p", { class: "home-section-sub", text: `Posted by Admin & Golden AI — For Today ${todayKey}` })
        ]),
        el("button", {
          type: "button",
          class: "btn btn-outline btn-sm",
          onClick: () => actions.go && actions.go("/history")
        }, [icon("history", 14, "#FFC107"), "View Full History"])
      ]),
      el("div", { class: "tips-today-grid" }, [
        renderAdminTipTodayCard(adminToday, adminMissingToday, state, actions),
        renderGoldenAiSlipCard(state.aiSlip, state, actions)
      ])
    ])
  );

  // RECENT HISTORY - LAST 3 DAYS + LIVE ADMIN / AI RECORDS
  container.appendChild(renderRecentHistoryPreview(allHistory, adminHistory, aiHistorySorted, state, actions));

  // SECTION 2: LIVE SCORES (Horizontal scroll mobile / 3-col grid desktop)
  container.appendChild(renderHomeLiveScoresPreview(state, actions, adminToday, state.aiSlip));

  // SECTION 3: COMMUNITY WON SLIPS (Top 3 preview)
  container.appendChild(renderHomeWonSlipsPreview(state, actions));

  // SECTION 4: LEADERBOARD PREVIEW (Top 5 Tipsters Today)
  container.appendChild(renderHomeLeaderboardPreview(state, actions));

  // SECTION 5: DAILY SLIP RECORD & HISTORY (BOTTOM, COLLAPSED BY DEFAULT)
  container.appendChild(renderDailySlipArchiveCard(adminHistory, aiHistorySorted, state, actions));
}

export function renderRightSlipOfDayCard(state, actions) {
  const todayKey = currentAiSlipDateKey();
  const adminDaily = state.dailyAdminSlip && state.dailyAdminSlip.date === todayKey
    ? state.dailyAdminSlip
    : (Array.isArray(state.dailySlipsList)
        ? state.dailySlipsList.find((d) => d && d.type === "admin" && d.date === todayKey)
        : null);
  const aiSlip = state.aiSlip || null;
  const card = el("div", { class: "card card-gold" }, [
    el("div", { class: "row", style: { alignItems: "center", justifyContent: "space-between", marginBottom: "6px" } }, [
      el("h3", { class: "card-title gold", style: { margin: 0, fontSize: "15px", display: "inline-flex", alignItems: "center", gap: "6px" } }, [
        icon("zap", 15, "#FFC107"),
        "Today's Tips"
      ]),
      el("button", { class: "btn btn-outline btn-sm", text: "View", onClick: () => actions.go("/") })
    ])
  ]);
  if (adminDaily) {
    card.appendChild(
      el("div", { class: "sub-item sidebar-tip-item", style: { marginTop: "6px" } }, [
        el("div", { class: "row", style: { justifyContent: "space-between" } }, [
          el("span", { class: "badge-admin-gold", text: "ADMIN PICK" }),
          el("strong", { class: "gold", text: `${fmtOdds(adminDaily.totalOdds)}x` })
        ]),
        el("div", { style: { fontSize: "12.5px", fontWeight: "700", marginTop: "6px" }, text: adminDaily.title || "Admin Tip" }),
        el("div", { class: "sub", style: { fontSize: "11px" }, text: `${(adminDaily.legs || []).length} leg(s) · ${String(adminDaily.status || "pending").toUpperCase()}` })
      ])
    );
  }
  if (aiSlip) {
    const aiLegs = Array.isArray(aiSlip.legs) && aiSlip.legs.length > 0 ? aiSlip.legs : (Array.isArray(aiSlip.matches) ? aiSlip.matches : []);
    card.appendChild(
      el("div", { class: "sub-item sidebar-tip-item", style: { marginTop: "6px" } }, [
        el("div", { class: "row", style: { justifyContent: "space-between" } }, [
          el("span", { class: "badge-ai-blue" }, [icon("sparkles", 11, "#FFFFFF"), "GOLDEN AI"]),
          el("strong", { class: "gold", text: `${fmtOdds(aiSlip.totalOdds)}x` })
        ]),
        el("div", { class: "sub", style: { fontSize: "11px", marginTop: "6px" }, text: `${aiLegs.length} safe picks · ${aiSlip.confidence || 75}% conf` })
      ])
    );
  }
  if (!adminDaily && !aiSlip) {
    card.appendChild(renderSkeletonRows(2));
  }
  return card;
}

export function renderRightLeaderboardCard(state, actions) {
  const rows = Array.isArray(state.leaderboard) ? state.leaderboard.slice(0, 5) : [];
  const card = el("div", { class: "card" }, [
    el("div", { class: "row", style: { alignItems: "center", justifyContent: "space-between", marginBottom: "6px" } }, [
      el("h3", { class: "card-title gold", style: { margin: 0, fontSize: "15px", display: "inline-flex", alignItems: "center", gap: "6px" } }, [
        icon("trophy", 15, "#FFC107"),
        "Top Tipsters"
      ]),
      el("button", { class: "btn btn-outline btn-sm", text: "All", onClick: () => actions.go("/ranks") })
    ])
  ]);
  if (state.leaderboardLoading && rows.length === 0) {
    card.appendChild(renderSkeletonRows(4));
    return card;
  }
  if (rows.length === 0) {
    card.appendChild(el("p", { class: "sub", text: "Leaderboard updates live as tipsters win slips." }));
    return card;
  }
  rows.forEach((e, idx) => {
    const pts = Math.max(0, Math.round(Number(e.points) || 0));
    const displayName = String(e.username || "Player").replace(/[\u{1F300}-\u{1FAFF}]/gu, "").trim() || "Player";
    card.appendChild(
      el("div", { class: "sidebar-lb-row" }, [
        el("span", { class: "sidebar-lb-rank", style: { display: "inline-flex", justifyContent: "center" } }, [
          idx === 0 ? icon("crown", 14, "#FFC107") : `#${idx + 1}`
        ]),
        renderAvatarCircle(displayName, e.photoBase64 || e.photoURL || "", 28),
        el("span", { class: "sidebar-lb-name", text: displayName }),
        el("strong", { class: "gold", style: { fontSize: "12.5px" }, text: `${pts} pts` })
      ])
    );
  });
  return card;
}

function renderMatchRow(m, state, actions, compact = false) {
  const box = el("div", { class: "sub-item" });
  const scoreTxt = m.homeScore !== null && m.awayScore !== null ? `${m.homeScore} - ${m.awayScore}` : m.kickoffEat;
  box.appendChild(
    el("div", { class: "row", style: { alignItems: "center", gap: "10px" } }, [
      el("div", { style: { flex: 1, minWidth: 0 } }, [
        el("div", { style: { fontSize: "13.5px", fontWeight: "800", color: "#FFFFFF" }, text: `${m.homeName} vs ${m.awayName}` }),
        el("div", { class: "sub", style: { marginTop: "2px" }, text: `${m.leagueName} · ${m.minute || m.kickoffEat}` })
      ]),
      el("div", { style: { textAlign: "right", flexShrink: 0 } }, [
        el("span", { class: badgeClass(m.status), text: m.status === "LIVE" ? `LIVE ${m.minute}` : m.status }),
        el("div", { class: "gold", style: { fontWeight: "900", fontSize: "14px", marginTop: "4px" }, text: scoreTxt })
      ])
    ])
  );

  if (!m.isManualTanzania) {
    box.appendChild(
      el("div", { class: "row", style: { marginTop: "8px", justifyContent: "flex-end", alignItems: "center" } }, [
        el("button", {
          type: "button",
          class: "btn btn-outline btn-sm",
          style: compact
            ? { width: "100%", minHeight: "36px", fontSize: "11px" }
            : { minHeight: "36px", padding: "0 12px", fontSize: "11.5px" },
          text: m.status === "UPCOMING" ? "Match Info" : "Match Stats",
          onClick: () => actions.openMatchStats(m)
        })
      ])
    );
  }
  return box;
}

function isMatchInProgress(m) {
  const s = String(m?.status || "").toUpperCase();
  return s === "LIVE" || s === "HT" || s === "IN_PROGRESS";
}

function renderTeamLogo(logoUrl, name) {
  const initials = String(name || "?")
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0].toUpperCase())
    .join("") || "FC";
  const wrap = el("span", { style: { display: "inline-flex", flexShrink: "0" } });
  const fallback = el("span", { class: "match-logo-fallback", text: initials });
  if (logoUrl && /^https?:\/\//i.test(String(logoUrl))) {
    const img = el("img", {
      class: "match-team-logo",
      src: logoUrl,
      alt: `${name || "Team"} logo`,
      loading: "lazy"
    });
    img.addEventListener("error", () => {
      if (img.parentNode) img.parentNode.replaceChild(fallback, img);
    });
    wrap.appendChild(img);
  } else {
    wrap.appendChild(fallback);
  }
  return wrap;
}

function renderMatchCard(m, actions) {
  const isLive = isMatchInProgress(m);
  const isFinished = m.status === "FT" || m.status === "FINISHED";
  const homeLabel = m.homeTeam || m.homeName || "Home";
  const awayLabel = m.awayTeam || m.awayName || "Away";
  const leagueLabel = normalizeLeagueLabel(m.league || m.leagueName || "Football");
  const scoreTxt =
    m.homeScore !== null && m.homeScore !== undefined && m.awayScore !== null && m.awayScore !== undefined
      ? `${m.homeScore} - ${m.awayScore}`
      : m.kickoffEat || "TBD";
  const timeLabel = isLive
    ? (m.minute || "LIVE")
    : isFinished
    ? "FT"
    : (m.kickoffEat || "Upcoming");

  const statusNode = isLive
    ? el("span", { class: "badge badge-red", style: { display: "inline-flex", alignItems: "center" } }, [
        el("span", { class: "live-dot-pulse" }),
        timeLabel
      ])
    : el("span", { class: isFinished ? "badge badge-muted" : "badge badge-gold", text: timeLabel });

  return el(
    "button",
    {
      type: "button",
      class: "match-card" + (isLive ? " is-live" : ""),
      onClick: () => actions.openMatchStats(m)
    },
    [
      el("div", { class: "match-card-top" }, [
        el("span", { class: "badge badge-muted", text: leagueLabel }),
        statusNode
      ]),
      el("div", { class: "match-card-teams" }, [
        el("div", { class: "match-team" }, [
          renderTeamLogo(m.homeLogo, homeLabel),
          el("span", { class: "match-team-name", text: homeLabel })
        ]),
        el("div", { class: "match-score-box" + (isLive ? " live" : ""), text: scoreTxt }),
        el("div", { class: "match-team away" }, [
          renderTeamLogo(m.awayLogo, awayLabel),
          el("span", { class: "match-team-name", text: awayLabel })
        ])
      ])
    ]
  );
}

function renderHomeLiveScoresSection(state, actions) {
  const activeTab = state.homeLiveTab || "live";
  const leagueFilter = state.homeLeagueFilter || "All";
  const card = el("div", { class: "card" });

  card.appendChild(
    el("div", { class: "row", style: { alignItems: "center", justifyContent: "space-between" } }, [
      el("h3", { class: "card-title", style: { margin: 0 }, text: "Live Scores & Fixtures" }),
      el("button", {
        class: "btn btn-outline btn-sm",
        text: state.liveLoading ? "Loading..." : "Refresh",
        onClick: () => actions.refreshLive(true)
      })
    ])
  );

  // Top Tabs: [LIVE] [Today] [Tomorrow] [All Leagues]
  const tabDefs = [
    ["live", "LIVE", true],
    ["today", "Today", false],
    ["tomorrow", "Tomorrow", false],
    ["all", "All Leagues", false]
  ];
  card.appendChild(
    el(
      "div",
      { class: "live-home-tabs" },
      tabDefs.map(([key, label, isLiveTab]) =>
        el("button", {
          type: "button",
          class:
            "live-home-tab" +
            (isLiveTab ? " live-tab" : "") +
            (activeTab === key ? " active" : ""),
          text: label,
          onClick: () => actions.setHomeLiveTab(key)
        })
      )
    )
  );

  // League Filter Dropdown
  const select = el("select", {
    class: "league-select",
    "aria-label": "Filter by league",
    onChange: (e) => actions.setHomeLeagueFilter(e.target.value)
  });
  HOME_LEAGUE_OPTIONS.forEach((opt) => {
    const o = el("option", { value: opt, text: opt === "All" ? "All Leagues" : opt });
    if (opt === leagueFilter) o.selected = true;
    select.appendChild(o);
  });
  card.appendChild(
    el("div", { class: "league-select-row" }, [
      select,
      el("span", {
        class: "sub",
        style: { fontSize: "10px", whiteSpace: "nowrap" },
        text: state.liveUpdatedAt ? "Auto 60s" : ""
      })
    ])
  );

  if (state.liveLoading && state.liveMatches.length === 0) {
    card.appendChild(renderSkeletonRows(4));
    return card;
  }

  const matchesByLeague = (list) =>
    leagueFilter === "All"
      ? list
      : list.filter((m) => normalizeLeagueLabel(m.league || m.leagueName) === leagueFilter);

  const filtered = matchesByLeague(state.liveMatches || []);
  const liveOnly = filtered.filter(isMatchInProgress);

  if (activeTab === "live") {
    if (liveOnly.length > 0) {
      liveOnly.slice(0, 10).forEach((m) => card.appendChild(renderMatchCard(m, actions)));
    } else {
      card.appendChild(
        el("div", { class: "sub-item", style: { textAlign: "center", padding: "12px", marginBottom: "8px" } }, [
          el("div", { style: { fontWeight: "800", fontSize: "13px" }, text: "No live matches now" }),
          el("div", { class: "sub", style: { marginTop: "4px" }, text: "Showing today's fixtures below" })
        ])
      );
      if (filtered.length > 0) {
        filtered.slice(0, 8).forEach((m) => card.appendChild(renderMatchCard(m, actions)));
      } else {
        card.appendChild(el("p", { class: "sub", style: { textAlign: "center" }, text: "No fixtures match this filter right now." }));
      }
    }
  } else {
    const ordered = [
      ...filtered.filter(isMatchInProgress),
      ...filtered.filter((m) => m.status === "UPCOMING"),
      ...filtered.filter((m) => m.status === "FT" || m.status === "FINISHED")
    ];
    const limitCount = activeTab === "all" ? 20 : 10;
    if (ordered.length > 0) {
      ordered.slice(0, limitCount).forEach((m) => card.appendChild(renderMatchCard(m, actions)));
    } else {
      card.appendChild(
        el("p", { class: "sub", style: { textAlign: "center", padding: "12px 0" }, text: "No fixtures found for this selection." })
      );
    }
  }

  if (state.liveSource) {
    card.appendChild(
      el("div", { class: "row", style: { marginTop: "4px", alignItems: "center", justifyContent: "space-between" } }, [
        el("span", {
          class: "sub",
          style: { fontSize: "10px" },
          text: state.liveOffline
            ? "Offline cache · Live scores unavailable"
            : `Source: ${state.liveSource === "api-football" ? "API-Football" : state.liveSource === "espn" ? "ESPN Live" : "Cache"} · Auto-refresh 60s`
        }),
        el("button", { class: "btn btn-outline btn-sm", style: { minHeight: "36px", fontSize: "11px" }, text: "See All", onClick: () => actions.go("/live") })
      ])
    );
  }
  return card;
}

export function renderMatchStatsModal(sheet, state, actions) {
  const m = state.activeStatsMatch;
  if (!m) return;
  const s = state.activeMatchStats || m.stats || {};
  const isLive = isMatchInProgress(m);
  const homeLabel = m.homeTeam || m.homeName || "Home";
  const awayLabel = m.awayTeam || m.awayName || "Away";
  const leagueLabel = normalizeLeagueLabel(m.league || m.leagueName || "Football");
  const scoreTxt = m.homeScore !== null && m.awayScore !== null ? `${m.homeScore} - ${m.awayScore}` : m.kickoffEat;

  sheet.appendChild(
    el("div", { class: "row", style: { marginBottom: "10px" } }, [
      el("h3", { class: "card-title gold", style: { margin: 0 }, text: "Match Detail" }),
      el("button", { class: "btn btn-outline btn-sm", text: "Close", onClick: actions.closeMatchStats })
    ])
  );

  sheet.appendChild(
    el("div", { class: "sub-item", style: { textAlign: "center", marginBottom: "10px" } }, [
      el("div", { class: "row", style: { justifyContent: "center", gap: "8px", marginBottom: "8px" } }, [
        el("span", { class: "badge badge-muted", text: leagueLabel }),
        isLive
          ? el("span", { class: "badge badge-red", style: { display: "inline-flex", alignItems: "center" } }, [
              el("span", { class: "live-dot-pulse" }),
              `LIVE ${m.minute || ""}`
            ])
          : el("span", { class: badgeClass(m.status), text: m.status === "FINISHED" ? "FT" : m.status })
      ]),
      el("div", { style: { display: "grid", gridTemplateColumns: "1fr auto 1fr", gap: "8px", alignItems: "center" } }, [
        el("div", { style: { display: "flex", flexDirection: "column", alignItems: "center", gap: "4px" } }, [
          renderTeamLogo(m.homeLogo, homeLabel),
          el("strong", { style: { fontSize: "13px" }, text: homeLabel })
        ]),
        el("span", { class: "gold", style: { fontSize: "20px", fontWeight: "900", padding: "0 6px" }, text: scoreTxt }),
        el("div", { style: { display: "flex", flexDirection: "column", alignItems: "center", gap: "4px" } }, [
          renderTeamLogo(m.awayLogo, awayLabel),
          el("strong", { style: { fontSize: "13px" }, text: awayLabel })
        ])
      ])
    ])
  );

  // AI Prediction + Add to Slip Panel
  const pred = getMatchAiPrediction(m);
  if (pred) {
    const legId = `${m.fixtureId || m.id}_${pred.market}_${pred.selection}`.replace(/\s+/g, "_");
    const isAdded = (state.legs || []).some((l) => l.id === legId);
    const addPick = (market, selection, odds) => {
      actions.toggleLeg({
        id: `${m.fixtureId || m.id}_${market}_${selection}`.replace(/\s+/g, "_"),
        fixtureId: m.fixtureId || m.id,
        matchLabel: `${homeLabel} vs ${awayLabel}`,
        league: leagueLabel,
        market,
        selection,
        odds,
        kickoff: m.kickoffEat || ""
      });
      showToast(`Added ${selection} (${fmtOdds(odds)}) to Slip`);
      actions.closeMatchStats();
    };

    const odds = m.odds || { o1: 2.1, ox: 3.3, o2: 3.4, over25: 1.88, under25: 1.93, bttsYes: 1.82, bttsNo: 1.96 };
    const updatedMinsAgo = odds.updatedAtMs ? Math.max(0, Math.round((Date.now() - Number(odds.updatedAtMs)) / 60000)) : null;
    const oddsBadgeText = odds.isRealOdds ? `LIVE ODDS - ${(odds.bookmaker || "Bet365").toUpperCase()}` : "ESTIMATED · FORM";
    const oddsSourceText = odds.isRealOdds
      ? `Odds by ${odds.bookmaker || "Bet365"} via API-Football${updatedMinsAgo !== null ? ` · Updated ${updatedMinsAgo === 0 ? "just now" : `${updatedMinsAgo} min${updatedMinsAgo === 1 ? "" : "s"} ago`}` : ""}`
      : "Estimated Odds - Based on Form";

    sheet.appendChild(
      el("div", { class: "match-ai-card" }, [
        el("div", { class: "row", style: { alignItems: "center", justifyContent: "space-between", gap: "6px" } }, [
          el("strong", { class: "gold", style: { fontSize: "13px", display: "inline-flex", alignItems: "center", gap: "5px" } }, [icon("sparkles", 14, "#60A5FA"), "AI Prediction"]),
          el("span", { class: odds.isRealOdds ? "badge badge-green" : "badge badge-gold", text: oddsBadgeText })
        ]),
        el("div", { class: "ai-prob-bar" }, [
          el("div", { class: "ai-prob-seg-home", style: { width: `${pred.homePct}%` } }),
          el("div", { class: "ai-prob-seg-draw", style: { width: `${pred.drawPct}%` } }),
          el("div", { class: "ai-prob-seg-away", style: { width: `${pred.awayPct}%` } })
        ]),
        el("div", { class: "ai-prob-labels" }, [
          el("span", { text: `1: ${pred.homePct}%` }),
          el("span", { text: `X: ${pred.drawPct}%` }),
          el("span", { text: `2: ${pred.awayPct}%` })
        ]),
        el("div", { style: { marginTop: "8px", fontSize: "12.5px", fontWeight: "800" }, text: `Suggested Pick: ${pred.pick} @ ${fmtOdds(pred.odds)} · ${pred.confidence}% Confidence` }),
        el("div", { class: "ai-leg-reason", text: pred.reason }),
        el("div", { class: "row", style: { gap: "6px", marginTop: "10px" } }, [
          el("button", {
            class: "btn btn-gold btn-sm",
            style: { flex: "1", minHeight: "44px" },
            text: isAdded ? "In My Slip" : `+ Add to Slip (${pred.selection})`,
            onClick: () => addPick(pred.market, pred.selection, pred.odds)
          })
        ]),
        el("div", { class: "odds-grid", style: { marginTop: "8px" } }, [
          oddsBtn("1", odds.o1, (state.legs || []).some((l) => l.id === `${m.fixtureId || m.id}_1X2_1`.replace(/\s+/g, "_")), () => addPick("1X2", "1", odds.o1)),
          oddsBtn("X", odds.ox, (state.legs || []).some((l) => l.id === `${m.fixtureId || m.id}_1X2_X`.replace(/\s+/g, "_")), () => addPick("1X2", "X", odds.ox)),
          oddsBtn("2", odds.o2, (state.legs || []).some((l) => l.id === `${m.fixtureId || m.id}_1X2_2`.replace(/\s+/g, "_")), () => addPick("1X2", "2", odds.o2))
        ]),
        el("div", { class: "odds-grid-2", style: { marginTop: "6px" } }, [
          oddsBtn("O2.5", odds.over25, (state.legs || []).some((l) => l.id === `${m.fixtureId || m.id}_O/U_2.5_Over_2.5`.replace(/\s+/g, "_")), () => addPick("O/U 2.5", "Over 2.5", odds.over25)),
          oddsBtn("U2.5", odds.under25, (state.legs || []).some((l) => l.id === `${m.fixtureId || m.id}_O/U_2.5_Under_2.5`.replace(/\s+/g, "_")), () => addPick("O/U 2.5", "Under 2.5", odds.under25)),
          oddsBtn("BTTS Y", odds.bttsYes, (state.legs || []).some((l) => l.id === `${m.fixtureId || m.id}_BTTS_Yes`.replace(/\s+/g, "_")), () => addPick("BTTS", "Yes", odds.bttsYes)),
          oddsBtn("BTTS N", odds.bttsNo, (state.legs || []).some((l) => l.id === `${m.fixtureId || m.id}_BTTS_No`.replace(/\s+/g, "_")), () => addPick("BTTS", "No", odds.bttsNo))
        ]),
        el("div", { class: "sub", style: { fontSize: "10px", marginTop: "8px", textAlign: "center" }, text: `${oddsSourceText} · Odds for analysis only, check bookmaker before betting` })
      ])
    );
  }

  // Tabs directly below odds: [Match Stats] [Chat]
  const activeDetailTab = state.matchDetailTab === "chat" ? "chat" : "stats";
  const matchChatCount = Array.isArray(state.matchChatMessages) ? state.matchChatMessages.length : 0;
  sheet.appendChild(
    el("div", { class: "detail-tabs" }, [
      el("button", {
        type: "button",
        class: "detail-tab-btn" + (activeDetailTab === "stats" ? " active" : ""),
        onClick: () => actions.setMatchDetailTab && actions.setMatchDetailTab("stats")
      }, [icon("barChart", 15, activeDetailTab === "stats" ? "#FFC107" : "#9CA3AF"), "Match Stats"]),
      el("button", {
        type: "button",
        class: "detail-tab-btn" + (activeDetailTab === "chat" ? " active" : ""),
        onClick: () => actions.setMatchDetailTab && actions.setMatchDetailTab("chat")
      }, [icon("messageCircle", 15, activeDetailTab === "chat" ? "#FFC107" : "#9CA3AF"), `Chat${matchChatCount > 0 ? ` (${matchChatCount})` : ""}`])
    ])
  );

  if (activeDetailTab === "chat") {
    const onlineCount = getOnlineProfiles(state).length;
    sheet.appendChild(
      renderChatPanel({
        scrollId: "match-chat-scroll",
        inputId: "match-chat-input",
        title: `${homeLabel} vs ${awayLabel} Chat`,
        messages: state.matchChatMessages || [],
        onlineCount,
        currentUid: state.user?.uid || "",
        isAdmin: isAdminUser(state),
        canPost: Boolean(state.user && !state.user.isLocal),
        onSend: (txt) => actions.sendMatchChatMessage && actions.sendMatchChatMessage(txt),
        onReaction: (emoji) => actions.sendMatchChatMessage && actions.sendMatchChatMessage(emoji),
        onDelete: (msgId) => actions.deleteMatchChatMessage && actions.deleteMatchChatMessage(msgId),
        onRequireLogin: () => {
          actions.closeMatchStats();
          actions.go("/account");
        }
      })
    );
    return;
  }

  const statRow = (label, pair, suffix = "") => {
    if (!Array.isArray(pair) || pair.length < 2) return null;
    const h = Math.max(0, Number(pair[0]) || 0);
    const a = Math.max(0, Number(pair[1]) || 0);
    const total = Math.max(1, h + a);
    const hPct = Math.min(95, Math.max(5, Math.round((h / total) * 100)));
    const aPct = 100 - hPct;
    return el("div", { class: "stat-row" }, [
      el("div", { class: "stat-row-top" }, [
        el("span", { class: "stat-val-home", text: `${h}${suffix}` }),
        el("span", { class: "stat-val-label", text: label }),
        el("span", { class: "stat-val-away", text: `${a}${suffix}` })
      ]),
      el("div", { class: "stat-bar-track" }, [
        el("div", { class: "stat-bar-home", style: { width: `${hPct}%` } }),
        el("div", { class: "stat-bar-away", style: { width: `${aPct}%` } })
      ])
    ]);
  };

  const accPair = (() => {
    if (!Array.isArray(s.totalShots) || !Array.isArray(s.shotsOnTarget)) return null;
    if (s.totalShots[0] <= 0 && s.totalShots[1] <= 0) return null;
    const ha = s.totalShots[0] > 0 ? Math.min(100, Math.round((s.shotsOnTarget[0] / s.totalShots[0]) * 100)) : 0;
    const aa = s.totalShots[1] > 0 ? Math.min(100, Math.round((s.shotsOnTarget[1] / s.totalShots[1]) * 100)) : 0;
    return [ha, aa];
  })();

  const attack = [
    statRow("Total Shots", s.totalShots),
    statRow("Shots on Target", s.shotsOnTarget),
    statRow("Shot Accuracy", accPair, "%"),
    statRow("Corners", s.corners),
    statRow("Offsides", s.offsides)
  ].filter(Boolean);

  const discipline = [
    statRow("Fouls Committed", s.fouls),
    statRow("Yellow Cards", s.yellowCards),
    statRow("Red Cards", s.redCards)
  ].filter(Boolean);

  const hasAny = Boolean(s.possession || attack.length || discipline.length || s.saves);
  const body = el("div", { class: "card", style: { margin: "10px 0 0", padding: "12px" } });
  body.appendChild(el("div", { class: "stat-group-label", style: { marginTop: 0 }, text: "Match Statistics" }));

  if (state.activeMatchStatsLoading && !hasAny) {
    body.appendChild(
      el("div", { class: "sub", style: { textAlign: "center", padding: "18px 8px" } }, [
        el("span", { class: "auth-spinner" }),
        "Loading possession, shots on target, fouls & match stats..."
      ])
    );
  } else if (!hasAny) {
    body.appendChild(
      el("p", {
        class: "sub",
        style: { textAlign: "center", padding: "12px 6px", margin: 0 },
        text: m.status === "UPCOMING"
          ? "Live match statistics (possession, shots on target, fouls, corners) appear once kickoff begins."
          : "Detailed provider stats are not available for this fixture yet."
      })
    );
  } else {
    if (state.activeMatchStatsLoading) {
      body.appendChild(el("div", { class: "sub", style: { fontSize: "10px", textAlign: "center", marginBottom: "4px" }, text: "Refreshing live breakdown..." }));
    }
    if (s.possession) {
      body.appendChild(statRow("Possession", s.possession, "%"));
    }
    if (attack.length) {
      body.appendChild(el("div", { class: "stat-group-label", text: "Attack" }));
      attack.forEach((r) => body.appendChild(r));
    }
    if (discipline.length) {
      body.appendChild(el("div", { class: "stat-group-label", text: "Discipline" }));
      discipline.forEach((r) => body.appendChild(r));
    }
    if (s.saves) {
      body.appendChild(el("div", { class: "stat-group-label", text: "Goalkeeping" }));
      body.appendChild(statRow("Saves", s.saves));
    }
  }
  sheet.appendChild(body);
}

export function renderLive(container, state, actions) {
  const allMatchesList = Array.isArray(state.liveMatches) ? state.liveMatches : [];
  const totalLiveNow = allMatchesList.filter((m) => isMatchInProgress(m)).length;

  container.appendChild(
    el("div", { class: "card card-gold" }, [
      el("div", { class: "row", style: { alignItems: "center", justifyContent: "space-between", gap: "8px", flexWrap: "wrap" } }, [
        el("div", { style: { display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" } }, [
          el("h2", { class: "section-title", style: { margin: 0 }, text: "Live Matches" }),
          el("span", {
            class: totalLiveNow > 0 ? "badge badge-red" : "badge badge-muted",
            text: totalLiveNow > 0 ? `${totalLiveNow} LIVE · ${allMatchesList.length} Total` : `${allMatchesList.length} Total`
          })
        ]),
        el("button", { class: "btn btn-outline btn-sm", text: state.liveLoading ? "Loading..." : "Refresh", onClick: () => actions.refreshLive(true) })
      ]),
      el("div", { class: "tabs", style: { marginTop: "8px", marginBottom: "8px" } }, [
        [-1, "Yesterday"],
        [0, "Today"],
        [1, "Tomorrow"]
      ].map(([off, label]) =>
        el("button", {
          class: "tab-btn" + (state.liveDayOffset === off ? " active" : ""),
          text: label,
          onClick: () => actions.setLiveDay(off)
        })
      )),
      el("input", {
        class: "input",
        id: "live-search",
        type: "search",
        placeholder: "Search any team, league, or country...",
        value: state.liveSearch,
        style: { marginBottom: "6px" },
        onInput: (e) => actions.setLiveSearch(e.target.value)
      }),
      el("div", { class: "sub", text: state.liveUpdatedAt ? `Updated ${fmtDate(state.liveUpdatedAt)}${state.liveOffline ? " · Offline Cache" : " · All ESPN Soccer · Auto-refresh 60s"}` : "Loading all live soccer matches..." })
    ])
  );

  if (state.liveOffline) {
    container.appendChild(el("div", { class: "offline-banner", text: "Offline — showing cached live fixtures" }));
  }

  // Sort leagues so leagues with active LIVE games always appear first at the top
  const rawGroups = groupMatchesByLeague(allMatchesList);
  const allGroups = [...rawGroups].sort((a, b) => {
    const aLive = a.matches.filter((m) => isMatchInProgress(m)).length;
    const bLive = b.matches.filter((m) => isMatchInProgress(m)).length;
    if (aLive !== bLive) return bLive - aLive;
    return 0;
  });

  const pillNames = ["All"];
  if (totalLiveNow > 0) pillNames.push("Live Only");
  allGroups.forEach((g) => {
    if (!MORE_AFRICA_LEAGUES.includes(g.league)) pillNames.push(g.league);
  });
  if (allGroups.some((g) => MORE_AFRICA_LEAGUES.includes(g.league))) pillNames.push("More Africa");

  container.appendChild(
    el(
      "div",
      { class: "pill-scroll", style: { marginBottom: "8px" } },
      pillNames.map((name) =>
        el("button", {
          class: "pill" + (state.liveLeagueFilter === name ? " active" : ""),
          text: name === "Live Only"
            ? `LIVE (${totalLiveNow})`
            : (name === "Tanzania Premier League" ? "TZ Tanzania" : name),
          onClick: () => actions.setLiveLeague(name)
        })
      )
    )
  );

  const q = state.liveSearch.trim().toLowerCase();
  const filteredGroups = allGroups
    .filter((g) => {
      if (state.liveLeagueFilter === "All" || state.liveLeagueFilter === "Live Only") return true;
      if (state.liveLeagueFilter === "More Africa") return MORE_AFRICA_LEAGUES.includes(g.league);
      return g.league === state.liveLeagueFilter;
    })
    .map((g) => ({
      ...g,
      matches: g.matches.filter((m) => {
        if (state.liveLeagueFilter === "Live Only" && !isMatchInProgress(m)) return false;
        return !q || `${m.homeName} ${m.awayName} ${m.leagueName}`.toLowerCase().includes(q);
      })
    }))
    .filter((g) => g.matches.length > 0);

  if (filteredGroups.length === 0) {
    container.appendChild(el("div", { class: "card" }, [el("p", { class: "sub", text: state.liveLoading ? "Fetching all ESPN matches..." : (state.liveLeagueFilter === "Live Only" ? "No matches are currently in play right now." : "No matches found for this filter.") })]));
    return;
  }

  filteredGroups.forEach((g) => {
    const gLive = g.matches.filter((m) => isMatchInProgress(m)).length;
    const card = el("div", { class: "card" }, [
      el("div", { class: "row", style: { alignItems: "center" } }, [
        el("h3", { class: "card-title gold", style: { margin: 0 }, text: g.league === "Tanzania Premier League" ? "TZ Tanzania Premier League" : g.league }),
        el("div", { style: { display: "flex", gap: "6px", alignItems: "center" } }, [
          gLive > 0 ? el("span", { class: "badge badge-red", text: `${gLive} LIVE` }) : null,
          el("span", { class: "badge badge-muted", text: `${g.matches.length}` })
        ])
      ])
    ]);
    g.matches.forEach((m) => card.appendChild(renderMatchRow(m, state, actions, false)));
    container.appendChild(card);
  });
}

export function renderPasteSlip(container, state, actions) {
  const activeBookie = findBookie(state.pasteBookie);
  container.appendChild(
    el("div", { class: "card card-gold" }, [
      el("div", { class: "row" }, [
        el("h2", { class: "section-title", text: "PASTE SLIP / WEKA CODE" }),
        el("span", {
          class: state.user ? "badge badge-green" : "badge badge-gold",
          text: state.user ? "UNLIMITED" : `${state.guestRemaining}/5 LEFT`
        })
      ]),
      el("p", { class: "sub", text: "Paste a full booking link, WhatsApp share text, or plain code. Auto-detects your bookie across all 6 supported platforms." }),
      el("label", { class: "sub", for: "paste-raw", style: { display: "block", fontWeight: "800", color: "#F5C542", marginTop: "8px" }, text: "Paste SportyBet Link Here" }),
      el("textarea", {
        class: "textarea",
        id: "paste-raw",
        style: { marginTop: "6px" },
        inputmode: "text",
        autocapitalize: "off",
        autocorrect: "off",
        spellcheck: "false",
        enterkeyhint: "done",
        placeholder: "https://www.sportybet.com/tz/?shareCode=5YDDMK or share link / code 5YDDMK",
        value: state.pasteRaw,
        onInput: (e) => actions.setPasteRaw(e.target.value)
      }),
      state.extractedSlipCode
        ? el("div", { class: "sub-item row", style: { marginBottom: "8px" } }, [
            el("div", {}, [
              el("div", { class: "sub", style: { margin: 0 }, text: `Detected ${state.extractedSlipBookie || activeBookie.short} Bet Code` }),
              el("strong", { class: "gold", style: { fontSize: "15px" }, text: state.extractedSlipCode })
            ]),
            el("button", { class: "btn btn-outline btn-sm", text: "Copy", onClick: () => copyText(state.extractedSlipCode, `Copied ${state.extractedSlipCode}`) })
          ])
        : null,
      el("div", { class: "row", style: { marginBottom: "10px" } }, [
        el("button", { class: "btn btn-outline btn-sm", text: "Paste", onClick: actions.pasteFromClipboard }),
        state.pasteRaw
          ? el("button", { class: "btn btn-outline btn-sm", text: "Clear", onClick: () => actions.setPasteRaw("") })
          : null
      ]),
      el(
        "div",
        { class: "pill-grid" },
        BOOKIES.map((b) =>
          el("button", {
            class: "pill" + (activeBookie.key === b.key ? " active" : ""),
            text: b.short,
            onClick: () => actions.setPasteBookie(b.name)
          })
        )
      ),
      el("button", {
        class: "btn btn-gold",
        disabled: state.pasteLoading,
        text: state.pasteLoading ? "Inasoma slip yako kutoka SportyBet... (3 sec)" : "VIEW SLIP",
        onClick: () => actions.viewPastedSlip(false)
      }),
      state.pasteLoading
        ? el("p", {
            class: "gold",
            style: { fontSize: "12px", fontWeight: "700", marginTop: "8px", textAlign: "center" },
            text: "Inasoma slip yako kutoka SportyBet... (3 sec)"
          })
        : null,
      state.pasteError ? el("p", { class: "red", style: { fontSize: "12px", fontWeight: "700", marginTop: "8px" }, text: state.pasteError }) : null,
      state.pasteAutoReadFailed && !state.showManualSlipFallback
        ? el("div", { class: "row", style: { marginTop: "10px", justifyContent: "space-between", flexWrap: "wrap", gap: "8px" } }, [
            el("button", {
              class: "btn btn-outline btn-sm",
              text: "Retry",
              onClick: () => actions.viewPastedSlip(true)
            }),
            state.extractedSlipCode
              ? el("button", {
                  class: "btn btn-gold btn-sm",
                  text: `Open ${activeBookie.short}`,
                  onClick: () => openExternal(activeBookie.deepLink(state.extractedSlipCode, "tz"))
                })
              : null
          ])
        : null,
      !state.showManualSlipFallback
        ? el("div", { style: { marginTop: "10px", textAlign: "center" } }, [
            el("button", {
              type: "button",
              style: {
                background: "none",
                border: "none",
                color: "#9CA3AF",
                fontSize: "11px",
                textDecoration: "underline",
                cursor: "pointer",
                padding: "4px 8px"
              },
              text: "SportyBet blocked? Add manually",
              onClick: () => actions.toggleManualSlipFallback(true)
            })
          ])
        : null
    ])
  );

  // Explicit visible loading card directly under paste box (never leave blank screen)
  if (state.pasteLoading) {
    container.appendChild(
      el("div", {
        id: "paste-loading-card",
        class: "card card-gold",
        style: { display: "block", textAlign: "center", padding: "18px 14px" }
      }, [
        el("div", {
          class: "gold",
          style: { fontSize: "14px", fontWeight: "800" },
          text: "Inasoma slip yako kutoka SportyBet... (3 sec)"
        }),
        el("p", {
          class: "sub",
          style: { marginTop: "6px", fontSize: "12px" },
          text: state.extractedSlipCode ? `Code: ${state.extractedSlipCode}` : "Please wait..."
        })
      ])
    );
  }

  // Manual entry form — ONLY shown when user explicitly clicks "SportyBet blocked? Add manually"
  if (state.showManualSlipFallback) {
    const codeShown = state.manualSlipCode || state.extractedSlipCode || "";
    const openUrl = codeShown
      ? activeBookie.deepLink(codeShown, "tz")
      : activeBookie.homeUrl;
    container.appendChild(
      el("div", { class: "card card-gold" }, [
        el("div", { class: "row" }, [
          el("h3", { class: "card-title gold", text: "Manual Slip Entry" }),
          el("button", { class: "btn btn-outline btn-sm", text: "Hide", onClick: () => actions.toggleManualSlipFallback(false) })
        ]),
        el("p", {
          class: "gold",
          style: { fontSize: "12px", fontWeight: "700", marginTop: "6px", marginBottom: "10px", lineHeight: "1.45" },
          text: codeShown
            ? `${activeBookie.short} blocked auto-read for code ${codeShown} (${activeBookie.short} doesn't allow other apps to read slips directly). Paste your legs manually - it takes 10 sec:`
            : `${activeBookie.short} blocked auto-read. Paste your legs manually - it takes 10 sec:`
        }),
        el("div", { class: "row", style: { marginBottom: "10px" } }, [
          codeShown
            ? el("button", {
                class: "btn btn-outline btn-sm",
                text: `Copy Code (${codeShown})`,
                onClick: () => copyText(codeShown, `Code copied: ${codeShown}`)
              })
            : null,
          el("button", {
            class: "btn btn-gold btn-sm",
            text: `Open ${activeBookie.short}`,
            onClick: () => openExternal(openUrl)
          })
        ]),
        el("label", { class: "sub", for: "manual-bet-code", text: "Bet Code" }),
        el("input", {
          class: "input",
          id: "manual-bet-code",
          type: "text",
          autocapitalize: "characters",
          autocorrect: "off",
          spellcheck: "false",
          placeholder: "e.g. 5AP5QE",
          value: codeShown,
          onInput: (e) => actions.setManualSlipField("manualSlipCode", e.target.value)
        }),
        el("label", { class: "sub", for: "manual-match", text: "Team 1 vs Team 2" }),
        el("input", {
          class: "input",
          id: "manual-match",
          type: "text",
          placeholder: "e.g. Simba vs Yanga",
          value: state.manualSlipMatch || "",
          onInput: (e) => actions.setManualSlipField("manualSlipMatch", e.target.value)
        }),
        el("div", { class: "row" }, [
          el("div", { style: { flex: 1.2 } }, [
            el("label", { class: "sub", for: "manual-market", text: "Market" }),
            el("input", {
              class: "input",
              id: "manual-market",
              type: "text",
              placeholder: "e.g. Over 2.5",
              value: state.manualSlipMarket || "",
              onInput: (e) => actions.setManualSlipField("manualSlipMarket", e.target.value)
            })
          ]),
          el("div", { style: { flex: 0.8 } }, [
            el("label", { class: "sub", for: "manual-leg-odds", text: "Odds per leg" }),
            el("input", {
              class: "input",
              id: "manual-leg-odds",
              type: "number",
              inputmode: "decimal",
              step: "0.01",
              min: "1.01",
              placeholder: "e.g. 1.85",
              value: state.manualSlipLegOdds || "",
              onInput: (e) => actions.setManualSlipField("manualSlipLegOdds", e.target.value)
            })
          ])
        ]),
        el("div", { class: "row" }, [
          el("div", { style: { flex: 1 } }, [
            el("label", { class: "sub", for: "manual-total-odds", text: "Total Odds" }),
            el("input", {
              class: "input",
              id: "manual-total-odds",
              type: "number",
              inputmode: "decimal",
              step: "0.01",
              min: "1.01",
              placeholder: "e.g. 12.50",
              value: state.manualSlipOdds || "",
              onInput: (e) => actions.setManualSlipField("manualSlipOdds", e.target.value)
            })
          ]),
          el("div", { style: { flex: 1 } }, [
            el("label", { class: "sub", for: "manual-stake", text: "Stake (TZS)" }),
            el("input", {
              class: "input",
              id: "manual-stake",
              type: "number",
              inputmode: "numeric",
              min: "0",
              placeholder: "e.g. 2000",
              value: state.manualSlipStake || state.stakeTzs || "2000",
              onInput: (e) => actions.setManualSlipField("manualSlipStake", e.target.value)
            })
          ])
        ]),
        el("button", {
          class: "btn btn-gold",
          text: "Save My Slip",
          onClick: () =>
            actions.saveManualSlip({
              code: document.getElementById("manual-bet-code")?.value || codeShown,
              matchTitle: document.getElementById("manual-match")?.value || state.manualSlipMatch || "",
              market: document.getElementById("manual-market")?.value || state.manualSlipMarket || "",
              legOdds: document.getElementById("manual-leg-odds")?.value || state.manualSlipLegOdds || "",
              totalOdds: document.getElementById("manual-total-odds")?.value || state.manualSlipOdds || "",
              stakeTzs: document.getElementById("manual-stake")?.value || state.manualSlipStake || state.stakeTzs || 2000
            })
        })
      ])
    );
  }

  if (state.activePastedSlip) {
    const slip = state.activePastedSlip;
    const totalOdds = Number(slip.totalOdds) > 1
      ? Number(slip.totalOdds)
      : (slip.legs || []).reduce((a, l) => a * (Number(l.odds) || 1), 1);
    const estReturn = Math.round((Number(state.stakeTzs) || 0) * totalOdds);
    const card = el("div", {
      id: "active-pasted-slip-card",
      class: "card card-gold",
      style: { display: "block" }
    });
    card.appendChild(
      el("div", { class: "row" }, [
        el("div", {}, [
          el("h3", { class: "card-title gold", text: `${slip.bookmakerName} · ${slip.code}` }),
          el("div", { class: "sub", text: `${(slip.legs || []).length} legs · Total Odds ${fmtOdds(totalOdds)}` })
        ]),
        el("button", { class: "btn btn-outline btn-sm", text: "Close", onClick: actions.clearActivePastedSlip })
      ])
    );

    (slip.legs || []).forEach((l, i) => {
      const isEditing = state.editingLegIdx === i;
      card.appendChild(
        el("div", { class: "sub-item" }, [
          el("div", { class: "row" }, [
            el("div", { style: { flex: 1 } }, [
              el("div", { style: { fontSize: "12px", fontWeight: "800" }, text: `${i + 1}. ${l.matchTitle}` }),
              el("div", { class: "sub", text: `${l.market} · ${l.pick}${l.liveScore ? ` · ${l.liveScore} ${l.liveMinute || ""}` : ""}` })
            ]),
            el("div", { class: "row", style: { gap: "6px" } }, [
              el("strong", { class: "gold", text: fmtOdds(l.odds) }),
              el("button", { class: "btn btn-outline btn-sm", text: isEditing ? "Done" : "Edit", onClick: () => actions.toggleEditPastedLeg(i) }),
              el("button", { class: "btn btn-outline btn-sm", text: "X", onClick: () => actions.removePastedLeg(i) })
            ])
          ]),
          isEditing
            ? el("div", { style: { marginTop: "8px", paddingTop: "8px", borderTop: "1px solid #2A2A2A" } }, [
                el("div", { class: "row", style: { gap: "6px", flexWrap: "wrap" } }, [
                  el("div", { style: { flex: 1.2, minWidth: "110px" } }, [
                    el("label", { class: "sub", text: "Market" }),
                    el("select", {
                      class: "input",
                      style: { marginTop: "2px", marginBottom: 0 },
                      value: l.market || "1X2",
                      onChange: (e) => actions.updatePastedLegField(i, "market", e.target.value)
                    }, [
                      el("option", { value: "1X2", text: "1X2" }),
                      el("option", { value: "Double Chance", text: "Double Chance" }),
                      el("option", { value: "Over/Under", text: "Over/Under" }),
                      el("option", { value: "Both Teams To Score", text: "BTTS (GG/NG)" })
                    ])
                  ]),
                  el("div", { style: { flex: 1, minWidth: "100px" } }, [
                    el("label", { class: "sub", text: "Pick" }),
                    el("input", {
                      class: "input",
                      style: { marginTop: "2px", marginBottom: 0 },
                      type: "text",
                      value: l.pick || "",
                      placeholder: "e.g. Home / X2 / Over 1.5",
                      onInput: (e) => actions.updatePastedLegField(i, "pick", e.target.value)
                    })
                  ]),
                  el("div", { style: { flex: 0.7, minWidth: "70px" } }, [
                    el("label", { class: "sub", text: "Odds" }),
                    el("input", {
                      class: "input",
                      style: { marginTop: "2px", marginBottom: 0 },
                      type: "number",
                      inputmode: "decimal",
                      step: "0.01",
                      min: "1.01",
                      value: Number(l.odds || 1).toFixed(2),
                      onInput: (e) => actions.updatePastedLegField(i, "odds", e.target.value)
                    })
                  ])
                ])
              ])
            : null
        ])
      );
    });

    card.appendChild(
      el("div", { class: "sub-item", style: { marginTop: "8px" } }, [
        el("div", { class: "row", style: { alignItems: "center", gap: "10px" } }, [
          el("div", { style: { flex: 1 } }, [
            el("label", { class: "sub", for: "auto-slip-stake", text: "Stake (TZS)" }),
            el("input", {
              class: "input",
              id: "auto-slip-stake",
              type: "number",
              inputmode: "numeric",
              min: "0",
              style: { marginTop: "4px", marginBottom: 0 },
              value: state.stakeTzs || 2000,
              onInput: (e) => {
                const v = Math.max(0, Math.round(Number(e.target.value) || 0));
                state.stakeTzs = v;
                const retEl = document.getElementById("auto-slip-return");
                if (retEl) retEl.textContent = `TZS ${Math.round(v * totalOdds).toLocaleString("en-US")}`;
              }
            })
          ]),
          el("div", { style: { textAlign: "right" } }, [
            el("div", { class: "sub", text: "Est. Return" }),
            el("strong", { id: "auto-slip-return", class: "green", text: `TZS ${estReturn.toLocaleString("en-US")}` })
          ])
        ]),
        el("button", {
          class: "btn btn-gold",
          style: { marginTop: "10px", width: "100%" },
          text: "Save Edited",
          onClick: () => actions.saveEditedSlip({ ...slip, totalOdds, stakeTzs: state.stakeTzs || 2000 })
        }),
        state.editedSlipSaved
          ? el("button", {
              class: "btn btn-gold",
              style: { marginTop: "8px", width: "100%" },
              disabled: state.creatingNewCode,
              text: state.creatingNewCode
                ? "Inatengeneza code mpya ya SportyBet..."
                : "Tengeneza Code Mpya ya SportyBet",
              onClick: () => actions.createNewCodeFromEditedSlip()
            })
          : null,
        el("button", {
          class: "btn btn-outline btn-sm",
          style: { marginTop: "8px", width: "100%" },
          text: "Save Slip to My Slips + Leaderboard",
          onClick: () => actions.savePastedSlip({ ...slip, totalOdds, stakeTzs: state.stakeTzs || 2000 })
        })
      ])
    );

    if (state.createdSlipResult?.success) {
      const r = state.createdSlipResult;
      const waText = `GOLDENODDS Slip Mpya!\nCode Mpya: ${r.newCode}\nTotal Odds: ${fmtOdds(r.totalOdds)}\nOpen: ${r.newLink}`;
      card.appendChild(
        el("div", {
          style: {
            marginTop: "10px",
            padding: "12px",
            borderRadius: "12px",
            background: "rgba(46, 204, 113, 0.12)",
            border: "1.5px solid #2ECC71"
          }
        }, [
          el("div", { class: "green", style: { fontWeight: "900", fontSize: "15px" }, text: `Code Mpya: ${r.newCode}` }),
          el("div", { style: { color: "#FFFFFF", fontSize: "12px", fontWeight: "700", marginTop: "2px" }, text: `Total Odds: ${fmtOdds(r.totalOdds)} (updated)` }),
          el("div", { class: "row-wrap", style: { marginTop: "10px", gap: "6px" } }, [
            el("button", { class: "btn btn-outline btn-sm", text: "Copy Code", onClick: () => copyText(r.newCode, `Copied ${r.newCode}`) }),
            el("button", { class: "btn btn-green btn-sm", text: "Open in SportyBet", onClick: () => openExternal(r.newLink) }),
            el("button", { class: "btn btn-gold btn-sm", text: "Share on WhatsApp", onClick: () => openExternal("https://wa.me/?text=" + encodeURIComponent(waText)) })
          ]),
          el("p", {
            class: "sub",
            style: { marginTop: "8px", fontSize: "11px" },
            text: `Hii ni code mpya, sio ${r.originalCode || slip.code} ya zamani. Tumia hii kuweka beti.`
          })
        ])
      );
    } else if (state.createdSlipError) {
      const err = state.createdSlipError;
      card.appendChild(
        el("div", {
          style: {
            marginTop: "10px",
            padding: "12px",
            borderRadius: "12px",
            background: "rgba(245, 197, 66, 0.08)",
            border: "1.5px solid #F5C542"
          }
        }, [
          el("div", { class: "gold", style: { fontWeight: "800", fontSize: "12px" }, text: err.reason || "Could not create new code" }),
          err.failedLeg
            ? el("div", { style: { color: "#FFFFFF", fontSize: "12px", marginTop: "4px" }, text: `Failed leg: ${err.failedLeg}` })
            : null,
          el("div", { class: "row-wrap", style: { marginTop: "8px", gap: "6px" } }, [
            el("button", { class: "btn btn-gold btn-sm", text: "Try Again", onClick: () => actions.createNewCodeFromEditedSlip() }),
            el("button", {
              class: "btn btn-outline btn-sm",
              text: "Open SportyBet to Rebuild Manually",
              onClick: () => openExternal(findBookie("SportyBet TZ").deepLink(slip.code, slip.country))
            })
          ])
        ])
      );
    }

    card.appendChild(
      el("div", { class: "row-wrap", style: { marginTop: "10px" } }, [
        el("button", { class: "btn btn-outline btn-sm", text: "Add Legs to My Acca", onClick: () => actions.addPastedLegsToAcca(slip) }),
        el("button", { class: "btn btn-outline btn-sm", text: "Download Image", onClick: () => actions.downloadPastedSlip(slip) }),
        el("button", { class: "btn btn-outline btn-sm", text: "Share WhatsApp", onClick: () => actions.sharePastedSlip(slip) }),
        el("button", {
          class: "btn btn-green btn-sm",
          text: `Open on ${findBookie(slip.bookmakerKey || slip.bookmakerName).short}`,
          onClick: () => openExternal(findBookie(slip.bookmakerKey || slip.bookmakerName).deepLink(slip.code, slip.country))
        })
      ])
    );

    const fromBookie = findBookie(slip.bookmakerKey || slip.bookmakerName);
    const availableTargets = CONVERT_TARGETS.filter((t) => t.key !== fromBookie.key);
    const quickTargets = availableTargets.filter((t) => ["1xbet", "melbet", "betway", "msport"].includes(t.key));
    const selectedTargetKey = state.convertTargetKey && availableTargets.some((t) => t.key === state.convertTargetKey)
      ? state.convertTargetKey
      : (availableTargets[0]?.key || "1xbet");

    card.appendChild(
      el("div", { class: "sub", style: { marginTop: "12px", marginBottom: "6px", fontWeight: "700", color: "#F5C542" }, text: "Convert to:" })
    );
    card.appendChild(
      el(
        "div",
        { class: "pill-grid" },
        quickTargets.map((t) =>
          el("button", {
            class: "pill",
            disabled: Boolean(state.convertingTo),
            text: state.convertingTo === t.name ? `Ina-convert kwenda ${t.short}...` : t.short,
            onClick: () => actions.convertActiveSlip(t)
          })
        )
      )
    );
    card.appendChild(
      el("div", { class: "row", style: { marginTop: "6px", gap: "6px", alignItems: "center" } }, [
        el(
          "select",
          {
            class: "input",
            style: { flex: 1, marginTop: 0, marginBottom: 0 },
            value: selectedTargetKey,
            onChange: (e) => { state.convertTargetKey = e.target.value; }
          },
          availableTargets.map((t) => el("option", { value: t.key, text: t.name }))
        ),
        el("button", {
          class: "btn btn-gold btn-sm",
          disabled: Boolean(state.convertingTo),
          text: state.convertingTo ? `Ina-convert...` : "Convert",
          onClick: () => {
            const pick = availableTargets.find((t) => t.key === (state.convertTargetKey || selectedTargetKey)) || availableTargets[0];
            if (pick) actions.convertActiveSlip(pick);
          }
        })
      ])
    );

    if (state.convertingTo) {
      const activeTarget = availableTargets.find((t) => t.name === state.convertingTo);
      card.appendChild(
        el("div", {
          class: "sub-item gold",
          style: { marginTop: "8px", fontSize: "12px", fontWeight: "700" },
          text: `Ina-convert kwenda ${activeTarget?.short || state.convertingTo}...`
        })
      );
    }

    Object.entries(state.activeConversions || {}).forEach(([bName, res]) => {
      const targetMeta = CONVERT_TARGETS.find((t) => t.name === bName || t.key === res.bookmaker) || findBookie(bName);
      const tShort = targetMeta?.short || bName;
      if (res.ok) {
        const newCode = res.newCode || res.code;
        card.appendChild(
          el("div", {
            style: {
              marginTop: "8px",
              padding: "10px",
              borderRadius: "10px",
              background: "rgba(46, 204, 113, 0.12)",
              border: "1.5px solid #2ECC71"
            }
          }, [
            el("div", {
              style: { color: "#FFFFFF", fontSize: "11px", fontWeight: "700" },
              text: `Original: ${fromBookie.short} ${slip.code} | Converted: ${tShort} ${newCode}`
            }),
            el("div", {
              class: "green",
              style: { fontSize: "14px", fontWeight: "900", marginTop: "3px" },
              text: `${tShort} Code: ${newCode} · Odds ${fmtOdds(res.totalOdds)}`
            }),
            el("div", { class: "row-wrap", style: { marginTop: "8px", gap: "6px" } }, [
              el("button", { class: "btn btn-outline btn-sm", text: "Copy", onClick: () => copyText(newCode, `Copied ${newCode}`) }),
              el("button", { class: "btn btn-gold btn-sm", text: `Open in ${tShort}`, onClick: () => openExternal(res.deepLink) })
            ])
          ])
        );
      } else {
        card.appendChild(
          el("div", {
            style: {
              marginTop: "8px",
              padding: "10px",
              borderRadius: "10px",
              background: "rgba(245, 197, 66, 0.08)",
              border: "1.5px solid #F5C542"
            }
          }, [
            el("strong", { class: "gold", style: { fontSize: "12px" }, text: `Convert to ${tShort} failed` }),
            el("div", {
              style: { color: "#FFFFFF", fontSize: "12px", marginTop: "3px" },
              text: res.failedLeg || res.error || `Market not available on ${tShort}`
            })
          ])
        );
      }
    });

    container.appendChild(card);
  }

  // Saved Slips synced from Android/Web + local manual slips
  const combinedSaved = [...(state.savedSlips || []), ...(state.localSavedSlips || []).filter((ls) => !(state.savedSlips || []).some((rs) => rs.code === ls.code))];
  const savedCard = el("div", { class: "card" }, [el("h3", { class: "card-title", text: `Saved Slips (${combinedSaved.length})` })]);
  if (combinedSaved.length === 0) {
    savedCard.appendChild(el("p", { class: "sub", text: state.user ? "No saved slips yet." : "Sign in to sync saved slips from Android, or save manually above." }));
  } else {
    combinedSaved.forEach((s) => {
      const legCount = Array.isArray(s.legs) ? s.legs.length : Number(s.legsCount || 0);
      savedCard.appendChild(
        el("div", { class: "sub-item row" }, [
          el("div", {}, [
            el("strong", { text: `${s.bookmakerName || "SportyBet TZ"} · ${s.code}` }),
            el("div", { class: "sub", text: `${legCount} legs · ${fmtOdds(s.totalOdds)}x${s.localOnly ? " · Saved on this device" : ""}` })
          ]),
          el("button", { class: "btn btn-gold btn-sm", text: "View", onClick: () => actions.openSavedSlip(s.bookmakerName || "SportyBet TZ", s.code) })
        ])
      );
    });
  }
  container.appendChild(savedCard);
}

export function renderConverter(container, state, actions) {
  const fromB = findBookie(state.convFromBookie);
  const toB = findBookie(state.convToBookie);

  container.appendChild(
    el("div", { class: "card card-gold" }, [
      el("h2", { class: "section-title", text: "Slip Code Converter" }),
      el("p", { class: "sub", text: "Convert any booking code between our 6 supported bookies. Conversions save to your One Account history." }),
      el("input", {
        class: "input",
        id: "conv-input",
        style: { marginTop: "10px" },
        placeholder: "Booking code or link e.g. 5YDDMK",
        value: state.convInput,
        onInput: (e) => actions.setConvInput(e.target.value)
      }),
      el("div", { class: "sub", style: { marginBottom: "4px" }, text: "From Bookie" }),
      el("div", { class: "pill-grid" }, BOOKIES.map((b) => el("button", { class: "pill" + (fromB.key === b.key ? " active" : ""), text: b.short, onClick: () => actions.setConvFrom(b.name) }))),
      el("div", { class: "sub", style: { marginBottom: "4px" }, text: "Convert To" }),
      el("div", { class: "pill-grid" }, BOOKIES.filter((b) => b.key !== fromB.key).map((b) => el("button", { class: "pill" + (toB.key === b.key ? " active" : ""), text: b.short, onClick: () => actions.setConvTo(b.name) }))),
      el("button", {
        class: "btn btn-gold",
        disabled: state.convLoading,
        text: state.convLoading ? "Converting..." : `CONVERT TO ${toB.short.toUpperCase()}`,
        onClick: actions.runStandaloneConvert
      }),
      state.convResult
        ? el("div", { class: "sub-item" }, [
            state.convResult.ok
              ? el("div", { class: "row" }, [
                  el("div", {}, [
                    el("div", { class: "green", style: { fontWeight: "900", fontSize: "16px" }, text: state.convResult.code }),
                    el("div", { class: "sub", text: `${toB.name} · Odds ${fmtOdds(state.convResult.totalOdds)}` })
                  ]),
                  el("div", { class: "row" }, [
                    el("button", { class: "btn btn-outline btn-sm", text: "Copy", onClick: () => copyText(state.convResult.code) }),
                    el("button", { class: "btn btn-gold btn-sm", text: "Open", onClick: () => openExternal(state.convResult.deepLink) })
                  ])
                ])
              : el("div", { class: "red", style: { fontWeight: "700", fontSize: "12px" }, text: state.convResult.error })
          ])
        : null
    ])
  );

  const hist = el("div", { class: "card" }, [el("h3", { class: "card-title", text: `Converted Codes (${state.convertedCodes.length})` })]);
  if (state.convertedCodes.length === 0) {
    hist.appendChild(el("p", { class: "sub", text: state.user ? "No converted codes yet." : "Sign in to sync your converted codes across Android & Web." }));
  } else {
    state.convertedCodes.forEach((c) =>
      hist.appendChild(
        el("div", { class: "sub-item row" }, [
          el("div", { class: "sub", text: `${c.fromBookie} → ${c.toBookie}` }),
          el("strong", { class: "gold", text: `${c.sourceCode} → ${c.convertedCode}` })
        ])
      )
    );
  }
  container.appendChild(hist);
}

function isSafeAvatarSrc(raw) {
  const s = String(raw || "").trim();
  return s === GOLDEN_AI_AVATAR || s.startsWith("data:image/") || s.startsWith("https://");
}

function renderAvatarCircle(username, photoSrc, sizePx = 36, extraClass = "") {
  const initial = String(username || "G").trim().charAt(0).toUpperCase() || "G";
  const wrap = el("div", {
    class: `user-avatar-circle ${extraClass}`.trim(),
    style: {
      width: `${sizePx}px`,
      height: `${sizePx}px`,
      fontSize: `${Math.round(sizePx * 0.42)}px`
    }
  });
  if (isSafeAvatarSrc(photoSrc)) {
    wrap.appendChild(
      el("img", {
        src: String(photoSrc).trim(),
        alt: String(username || "Player"),
        class: "avatar-img",
        referrerpolicy: "no-referrer"
      })
    );
  } else {
    wrap.textContent = initial;
  }
  return wrap;
}

function formatMemberSinceDate(ms) {
  const d = new Date(Number(ms) > 0 ? Number(ms) : Date.now());
  const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const day = String(d.getDate()).padStart(2, "0");
  return `${day} ${months[d.getMonth()]} ${d.getFullYear()}`;
}

const DEMO_LEADERBOARD_USERS = [
  { id: "demo_goldenking", username: "GoldenKing", name: "GoldenKing", points: 2480, weeklyPoints: 620, monthlyPoints: 1840, wins: 19, totalWins: 19, losses: 3, slips: 22, totalSlips: 22, winRate: 86.4, totalProfit: 485000, isDemo: true },
  { id: "demo_mbeyaboy", username: "MbeyaBoy", name: "MbeyaBoy", points: 2140, weeklyPoints: 540, monthlyPoints: 1620, wins: 16, totalWins: 16, losses: 4, slips: 20, totalSlips: 20, winRate: 80.0, totalProfit: 372000, isDemo: true },
  { id: "demo_surebettor", username: "SureBettor", name: "SureBettor", points: 1890, weeklyPoints: 490, monthlyPoints: 1410, wins: 14, totalWins: 14, losses: 4, slips: 18, totalSlips: 18, winRate: 77.8, totalProfit: 298000, isDemo: true },
  { id: "demo_simbatipster", username: "SimbaTipster", name: "SimbaTipster", points: 1610, weeklyPoints: 410, monthlyPoints: 1200, wins: 12, totalWins: 12, losses: 4, slips: 16, totalSlips: 16, winRate: 75.0, totalProfit: 245000, isDemo: true },
  { id: "demo_tzoddsmaster", username: "TzOddsMaster", name: "TzOddsMaster", points: 1420, weeklyPoints: 360, monthlyPoints: 1090, wins: 11, totalWins: 11, losses: 5, slips: 16, totalSlips: 16, winRate: 68.8, totalProfit: 188000, isDemo: true },
  { id: "demo_darpredictor", username: "DarPredictor", name: "DarPredictor", points: 1250, weeklyPoints: 310, monthlyPoints: 940, wins: 9, totalWins: 9, losses: 4, slips: 13, totalSlips: 13, winRate: 69.2, totalProfit: 156000, isDemo: true },
  { id: "demo_kilimanjarobet", username: "KilimanjaroBet", name: "KilimanjaroBet", points: 1080, weeklyPoints: 260, monthlyPoints: 820, wins: 8, totalWins: 8, losses: 4, slips: 12, totalSlips: 12, winRate: 66.7, totalProfit: 124000, isDemo: true },
  { id: "demo_zanzibarsharp", username: "ZanzibarSharp", name: "ZanzibarSharp", points: 920, weeklyPoints: 220, monthlyPoints: 690, wins: 7, totalWins: 7, losses: 4, slips: 11, totalSlips: 11, winRate: 63.6, totalProfit: 96000, isDemo: true },
  { id: "demo_arushapicks", username: "ArushaPicks", name: "ArushaPicks", points: 790, weeklyPoints: 180, monthlyPoints: 580, wins: 6, totalWins: 6, losses: 4, slips: 10, totalSlips: 10, winRate: 60.0, totalProfit: 74000, isDemo: true },
  { id: "demo_mwanzalegend", username: "MwanzaLegend", name: "MwanzaLegend", points: 640, weeklyPoints: 140, monthlyPoints: 470, wins: 5, totalWins: 5, losses: 4, slips: 9, totalSlips: 9, winRate: 55.6, totalProfit: 52000, isDemo: true }
];

function getPeriodPoints(entry, period) {
  if (period === "week") return Math.max(0, Math.round(Number(entry?.weeklyPoints ?? entry?.points) || 0));
  if (period === "month") return Math.max(0, Math.round(Number(entry?.monthlyPoints ?? entry?.points) || 0));
  return Math.max(0, Math.round(Number(entry?.points) || 0));
}

function getEntryWinRate(entry) {
  const wr = Number(entry?.winRate);
  if (Number.isFinite(wr) && wr > 0) return Math.min(100, Math.round(wr * 10) / 10);
  const wins = Math.max(0, Number(entry?.totalWins ?? entry?.wins) || 0);
  const losses = Math.max(0, Number(entry?.losses) || 0);
  const settled = wins + losses;
  if (settled > 0) return Math.min(100, Math.round((wins / settled) * 1000) / 10);
  const slips = Math.max(0, Number(entry?.totalSlips ?? entry?.slips) || 0);
  if (slips > 0) return Math.min(100, Math.round((wins / slips) * 1000) / 10);
  return 0;
}

function formatProfitShort(tzs) {
  const n = Math.round(Number(tzs) || 0);
  if (n === 0) return "0 TZS";
  const sign = n > 0 ? "+" : "-";
  return `${sign}${Math.abs(n).toLocaleString()} TZS`;
}

function renderPodiumSlot(entry, rankNum, period, isOnlineNow, actions, isAi) {
  const tierClass = rankNum === 1 ? "is-first" : rankNum === 2 ? "is-second" : "is-third";
  const medalLabel = rankNum === 1 ? "GOLD" : rankNum === 2 ? "SILVER" : "BRONZE";
  const medalColor = rankNum === 1 ? "#FFC107" : rankNum === 2 ? "#D1D5DB" : "#D97706";
  const avatarSize = rankNum === 1 ? 62 : 48;
  const pts = getPeriodPoints(entry, period);
  const wr = getEntryWinRate(entry);
  const displayName = String(entry.name || entry.username || "Tipster").slice(0, 18);

  const slot = el("div", {
    class: `podium-slot ${tierClass}${isAi ? " lb-row-clickable" : ""}`,
    style: { animationDelay: `${rankNum === 1 ? 40 : rankNum === 2 ? 120 : 180}ms` },
    onClick: isAi && actions.openAiProfile ? () => actions.openAiProfile() : undefined
  }, [
    rankNum === 1
      ? el("div", { class: "podium-crown" }, [icon("crown", 22, "#FFC107", "", 2)])
      : el("div", { class: "podium-rank-num", style: { color: medalColor }, text: `#${rankNum}` }),
    el("div", { class: "podium-avatar-wrap" }, [
      renderAvatarWithPresence(
        displayName,
        entry.photoBase64 || entry.avatar || entry.photoURL || (isAi ? GOLDEN_AI_AVATAR : ""),
        avatarSize,
        isOnlineNow
      )
    ]),
    el("span", {
      class: `podium-medal-badge medal-${medalLabel.toLowerCase()}`,
      text: `${rankNum === 1 ? "1ST · " : rankNum === 2 ? "2ND · " : "3RD · "}${medalLabel}`
    }),
    el("strong", {
      class: "podium-name" + (isAi ? " gold" : ""),
      text: displayName
    }),
    el("div", { class: "podium-pts gold", text: `${pts.toLocaleString()} pts` }),
    el("div", { class: "podium-meta sub", text: `${wr}% WR · ${entry.totalWins ?? entry.wins ?? 0}W` })
  ]);
  return slot;
}

export function renderTipsters(container, state, actions) {
  const realLb = Array.isArray(state.leaderboard) ? state.leaderboard : [];
  const isGlobal = state.leaderboardSource === "global";
  const period = state.leaderboardPeriod || "all";
  const filter = state.leaderboardFilter || "all";
  const isOffline = (typeof navigator !== "undefined" && !navigator.onLine) || state.leaderboardSource === "offline";
  const showDemo = !state.leaderboardLoading && realLb.length === 0;
  const sourceRows = showDemo ? DEMO_LEADERBOARD_USERS : realLb;

  const sortedByPeriod = [...sourceRows].sort((a, b) => {
    const dp = getPeriodPoints(b, period) - getPeriodPoints(a, period);
    if (dp !== 0) return dp;
    const dw = (Number(b.totalWins ?? b.wins) || 0) - (Number(a.totalWins ?? a.wins) || 0);
    if (dw !== 0) return dw;
    return getEntryWinRate(b) - getEntryWinRate(a);
  });

  const isAiEntry = (e) => e && (e.id === GOLDEN_AI_UID || e.uid === GOLDEN_AI_UID || String(e.username || "").toLowerCase().includes("golden ai"));
  const myUid = state.user?.uid ? String(state.user.uid) : "";
  const myNameLower = state.user
    ? String(state.profile?.name || state.user.displayName || state.user.username || "").toLowerCase()
    : "";
  const isMeEntry = (e) => Boolean(
    e && !e.isDemo && (
      (myUid && (e.uid === myUid || e.id === myUid)) ||
      (myNameLower && String(e.username || "").toLowerCase() === myNameLower)
    )
  );

  // Offline / Error Banner (never crash or go blank)
  if (isOffline || state.leaderboardError) {
    container.appendChild(
      el("div", { class: "card offline-retry-card" }, [
        el("div", { class: "row", style: { alignItems: "center", justifyContent: "space-between", gap: "10px", flexWrap: "wrap" } }, [
          el("div", { class: "row", style: { alignItems: "center", gap: "10px", flex: 1, minWidth: "200px" } }, [
            icon("alertTriangle", 20, "#FFC107"),
            el("div", {}, [
              el("strong", { style: { color: "#FFFFFF", fontSize: "13.5px", display: "block" }, text: "No Internet - Check Connection - Tap to Retry" }),
              el("span", { class: "sub", style: { margin: 0, fontSize: "11.5px" }, text: showDemo ? "Showing preview rankings until you reconnect." : "Showing last synced rankings." })
            ])
          ]),
          el("button", {
            type: "button",
            class: "btn btn-gold btn-sm",
            onClick: () => (actions.retryConnection ? actions.retryConnection() : actions.refreshLeaderboard && actions.refreshLeaderboard())
          }, [icon("refresh", 14, "#0D0D0D", "", 2), "Retry"])
        ])
      ])
    );
  }

  // My Rank Card on top
  const myRealIdx = realLb.findIndex(isMeEntry);
  const myEntry = myRealIdx >= 0 ? realLb[myRealIdx] : null;
  const myPts = myEntry ? getPeriodPoints(myEntry, period) : Math.max(0, Math.round(Number(state.profile?.points) || 0));
  const myRankNum = myRealIdx >= 0 ? myRealIdx + 1 : 0;
  const totalReal = Math.max(1, realLb.length);
  const myTopPct = myRankNum > 0 ? Math.max(1, Math.min(100, Math.round((myRankNum / totalReal) * 100))) : 0;
  const myRankSummary = !state.user
    ? "Sign in to claim your global rank and climb the podium!"
    : myRankNum > 0
      ? `Your Rank: #${myRankNum} · ${myPts.toLocaleString()} points · Top ${myTopPct}%`
      : `Unranked · ${myPts.toLocaleString()} points · Post a slip to enter Top 50`;

  container.appendChild(
    el("div", { class: "my-rank-card go-card-enter" }, [
      el("div", { class: "row", style: { alignItems: "center", gap: "12px", flexWrap: "wrap" } }, [
        renderAvatarCircle(
          state.user ? (state.profile?.name || state.user.displayName || "You") : "Y",
          state.profilePhoto || state.profile?.photoURL || state.user?.photoURL || "",
          48,
          "my-rank-avatar"
        ),
        el("div", { style: { flex: 1, minWidth: "180px" } }, [
          el("div", { class: "row-wrap", style: { alignItems: "center", gap: "6px" } }, [
            el("span", { class: "badge badge-gold", text: myRankNum > 0 ? `RANK #${myRankNum}` : "MY RANK" }),
            el("span", { class: isGlobal && !showDemo ? "badge badge-green" : "badge badge-yellow", text: isGlobal && !showDemo ? "LIVE SYNC" : showDemo ? "DEMO PREVIEW" : "SYNCING" })
          ]),
          el("div", { class: "my-rank-headline", text: myRankSummary }),
          el("div", { class: "sub", style: { margin: "2px 0 0", fontSize: "11.5px" }, text: "Win = +100 pts + profit · Sure Bet = +150 pts · Lose = +10 pts" })
        ]),
        el("button", {
          type: "button",
          class: "btn btn-gold btn-sm",
          text: state.user ? "Post Winning Slip" : "Sign In",
          onClick: () => actions.go(state.user ? "/compose" : "/account")
        })
      ])
    ])
  );

  // Real-time Online Now & Joined Members strip
  container.appendChild(renderOnlineNowSection(state, actions));

  // Build online lookup map by uid & lowercase username
  const onlineById = new Map();
  const onlineByName = new Map();
  (Array.isArray(state.onlineProfiles) ? state.onlineProfiles : []).forEach((p) => {
    if (!p) return;
    if (isUserOnline(p)) {
      if (p.uid) onlineById.set(String(p.uid), true);
      if (p.id) onlineById.set(String(p.id), true);
      if (p.username) onlineByName.set(String(p.username).toLowerCase(), true);
    }
  });
  const checkOnline = (entry) => {
    if (!entry || entry.isDemo) return false;
    if (isAiEntry(entry)) return true;
    return Boolean(
      isUserOnline(entry) ||
      onlineById.get(String(entry.uid || "")) ||
      onlineById.get(String(entry.id || "")) ||
      onlineByName.get(String(entry.username || "").toLowerCase())
    );
  };

  // Timeframe Tabs: This Week / This Month / All Time
  container.appendChild(
    el("div", { class: "rank-period-tabs", role: "tablist", "aria-label": "Leaderboard timeframe" }, [
      ["week", "This Week"],
      ["month", "This Month"],
      ["all", "All Time"]
    ].map(([val, label]) =>
      el("button", {
        type: "button",
        role: "tab",
        class: "rank-period-tab" + (period === val ? " active" : ""),
        text: label,
        onClick: () => actions.setLeaderboardPeriod && actions.setLeaderboardPeriod(val)
      })
    ))
  );

  // Loading state with >3s "Loading GoldenOdds..." message
  if (state.leaderboardLoading && realLb.length === 0) {
    container.appendChild(
      el("div", { class: "card card-gold" }, [
        el("div", { class: "row", style: { alignItems: "center", gap: "8px", marginBottom: "12px" } }, [
          el("span", { class: "auth-spinner" }),
          el("strong", {
            class: "gold",
            text: state.leaderboardSlowLoading ? "Loading GoldenOdds..." : "Loading live rankings..."
          })
        ]),
        el("div", { class: "podium-skeleton-row" }, [
          el("div", { class: "skeleton podium-skel-sm" }),
          el("div", { class: "skeleton podium-skel-lg" }),
          el("div", { class: "skeleton podium-skel-sm" })
        ]),
        renderSkeletonRows(5)
      ])
    );
    return;
  }

  // Demo Preview Callout when Firestore has no users yet
  if (showDemo) {
    container.appendChild(
      el("div", { class: "card card-tip-admin go-card-enter", style: { textAlign: "center", padding: "16px" } }, [
        el("div", { class: "row", style: { justifyContent: "center", alignItems: "center", gap: "6px", marginBottom: "6px" } }, [
          icon("trophy", 18, "#FFC107"),
          el("span", { class: "badge badge-gold", text: "DEMO PREVIEW" })
        ]),
        el("strong", { style: { display: "block", fontSize: "15px", color: "#FFFFFF" }, text: "You can be #1 - Post your first winning slip" }),
        el("p", { class: "sub", style: { margin: "4px auto 12px", maxWidth: "400px" }, text: "No ranked players have posted yet. Preview rankings are shown below until real slips are verified." }),
        el("button", {
          type: "button",
          class: "btn btn-gold",
          text: "You can be #1 - Post your first winning slip",
          onClick: () => actions.go(state.user ? "/compose" : "/account")
        })
      ])
    );
  }

  // Filter Pills: [All] [Users Only] [AI vs Users]
  const visibleRows = sortedByPeriod
    .filter((e) => {
      if (filter === "users") return !isAiEntry(e);
      if (filter === "ai-vs-users") return isAiEntry(e) || isMeEntry(e);
      return true;
    })
    .slice(0, 50);

  // Top 3 Podium (2nd left, 1st center higher with crown, 3rd right)
  const podiumSource = visibleRows.slice(0, 3);
  if (podiumSource.length > 0) {
    const podiumWrap = el("div", { class: "podium-grid" });
    const first = podiumSource[0];
    const second = podiumSource[1];
    const third = podiumSource[2];
    if (second) podiumWrap.appendChild(renderPodiumSlot(second, 2, period, checkOnline(second), actions, isAiEntry(second)));
    if (first) podiumWrap.appendChild(renderPodiumSlot(first, 1, period, checkOnline(first), actions, isAiEntry(first)));
    if (third) podiumWrap.appendChild(renderPodiumSlot(third, 3, period, checkOnline(third), actions, isAiEntry(third)));
    container.appendChild(podiumWrap);
  }

  // "Can you beat Golden AI?" Challenge Card
  const aiIdx = sortedByPeriod.findIndex(isAiEntry);
  const aiEntry = aiIdx >= 0 ? sortedByPeriod[aiIdx] : { id: GOLDEN_AI_UID, username: GOLDEN_AI_NAME, photoURL: GOLDEN_AI_AVATAR, points: 0, wins: 0, slips: 0 };
  const aiPts = getPeriodPoints(aiEntry, period);
  const aiRankLabel = aiIdx >= 0 ? `#${aiIdx + 1}` : "—";
  const gap = aiPts - myPts;
  const gapLabel = !state.user
    ? "Sign in to race Golden AI!"
    : gap > 0
      ? `You trail Golden AI by ${gap.toLocaleString()} pts`
      : gap < 0
        ? `You beat Golden AI by ${Math.abs(gap).toLocaleString()} pts!`
        : "You are tied with Golden AI!";

  container.appendChild(
    el("div", { class: "ai-challenge-card" }, [
      el("div", { class: "row", style: { alignItems: "center", justifyContent: "space-between", gap: "8px" } }, [
        el("div", {}, [
          el("span", { class: "badge badge-gold", text: "AI vs USERS" }),
          el("h3", { class: "card-title gold", style: { margin: "5px 0 0" }, text: "Can you beat Golden AI?" })
        ]),
        el("button", {
          type: "button",
          class: "btn btn-outline btn-sm",
          text: "AI Stats",
          onClick: () => actions.openAiProfile && actions.openAiProfile()
        })
      ]),
      el("div", { class: "ai-challenge-grid" }, [
        el("div", { class: "ai-stat-tile" }, [
          el("div", { style: { display: "flex", justifyContent: "center", marginBottom: "4px" } }, [
            renderAvatarCircle(GOLDEN_AI_NAME, GOLDEN_AI_AVATAR, 36)
          ]),
          el("div", { style: { fontSize: "12px", fontWeight: "800" }, text: aiIdx === 0 ? "Golden AI (#1)" : "Golden AI" }),
          el("div", { class: "gold", style: { fontSize: "18px", fontWeight: "900" }, text: `${aiPts.toLocaleString()} pts` }),
          el("div", { class: "sub", style: { fontSize: "11px" }, text: `Rank ${aiRankLabel}` })
        ]),
        el("div", { class: "ai-vs-pill", text: "VS" }),
        el("div", { class: "ai-stat-tile" }, [
          el("div", { style: { display: "flex", justifyContent: "center", marginBottom: "4px" } }, [
            renderAvatarCircle(state.user ? (state.profile?.name || state.user.displayName || "You") : "Y", state.profilePhoto || state.user?.photoURL || "", 36)
          ]),
          el("div", { style: { fontSize: "12px", fontWeight: "800" }, text: state.user ? "You" : "Guest" }),
          el("div", { class: gap <= 0 && state.user ? "green" : "gold", style: { fontSize: "18px", fontWeight: "900" }, text: `${myPts.toLocaleString()} pts` }),
          el("div", { class: "sub", style: { fontSize: "11px" }, text: myRankNum > 0 ? `Rank #${myRankNum}` : state.user ? "Unranked" : "Guest" })
        ])
      ]),
      el("div", { class: "sub", style: { textAlign: "center", marginTop: "8px", fontWeight: "700" }, text: gapLabel })
    ])
  );

  // Full Leaderboard List (#4 to #50, or all rows when filtered)
  const filterBar = el("div", { class: "row-wrap", style: { gap: "6px", marginBottom: "10px" } }, [
    ["all", "All"],
    ["users", "Users Only"],
    ["ai-vs-users", "AI vs Users"]
  ].map(([val, label]) =>
    el("button", {
      type: "button",
      class: filter === val ? "btn btn-gold btn-sm" : "btn btn-outline btn-sm",
      text: label,
      onClick: () => actions.setLeaderboardFilter && actions.setLeaderboardFilter(val)
    })
  ));

  const listRows = visibleRows.slice(3);
  const lbCard = el("div", { class: "card card-gold" }, [
    el("div", { class: "row", style: { justifyContent: "space-between", alignItems: "center", gap: "8px", flexWrap: "wrap", marginBottom: "8px" } }, [
      el("div", {}, [
        el("div", { class: "row-wrap", style: { alignItems: "center", gap: "8px" } }, [
          el("h2", { class: "section-title", style: { margin: 0 }, text: "Rankings (#4–#50)" }),
          el("span", {
            class: showDemo ? "badge badge-yellow" : isGlobal ? "badge badge-green" : "badge badge-muted",
            text: showDemo ? "DEMO" : isGlobal ? "GLOBAL" : "SYNCING"
          })
        ]),
        el("p", {
          class: "sub",
          style: { marginTop: "4px" },
          text: showDemo
            ? "Preview data shown — live Firestore sync replaces this automatically once players win."
            : "Synced live from Firestore across all phones & laptops."
        })
      ]),
      el("button", {
        type: "button",
        class: "btn btn-outline btn-sm",
        text: state.leaderboardLoading ? "Loading..." : "Refresh",
        disabled: Boolean(state.leaderboardLoading),
        onClick: () => actions.refreshLeaderboard && actions.refreshLeaderboard()
      })
    ]),
    filterBar
  ]);

  if (listRows.length === 0) {
    lbCard.appendChild(
      el("div", { class: "empty-state-box", style: { marginTop: "8px", padding: "24px 12px" } }, [
        icon("users", 28, "#9CA3AF"),
        el("strong", { style: { color: "#FFFFFF" }, text: visibleRows.length > 0 ? "All active players are on the Podium above!" : "No players match this filter yet" }),
        el("span", { class: "sub", style: { margin: 0 }, text: "Post a winning slip to claim your spot in the Top 50." }),
        el("button", {
          type: "button",
          class: "btn btn-gold btn-sm",
          text: "Post Winning Slip",
          onClick: () => actions.go(state.user ? "/compose" : "/account")
        })
      ])
    );
  } else {
    const headerRow = el(
      "div",
      { class: "lb-rank-row lb-rank-head" },
      [
        el("span", { text: "Rank" }),
        el("span", { text: "Player" }),
        el("span", { style: { textAlign: "right" }, text: "WR" }),
        el("span", { style: { textAlign: "right" }, text: "Points" })
      ]
    );
    lbCard.appendChild(headerRow);

    listRows.forEach((entry, i) => {
      const rankNum = i + 4;
      const isAi = isAiEntry(entry);
      const isMe = isMeEntry(entry);
      const isOnlineNow = checkOnline(entry);
      const pts = getPeriodPoints(entry, period);
      const wr = getEntryWinRate(entry);
      const profitStr = formatProfitShort(entry.totalProfit);
      const displayName = String(entry.name || entry.username || "Player");

      const rowProps = {
        class: "lb-rank-row" + (isAi ? " lb-row-clickable" : "") + (isMe ? " is-me" : ""),
        style: { animationDelay: `${Math.min(i, 12) * 35}ms` }
      };
      if (isAi) {
        rowProps.onClick = () => actions.openAiProfile && actions.openAiProfile();
        rowProps.title = "View Golden AI profile & stats";
      }

      lbCard.appendChild(
        el("div", rowProps, [
          el("strong", { class: "lb-rank-num", text: `#${rankNum}` }),
          el("div", { class: "row", style: { alignItems: "center", gap: "8px", minWidth: 0 } }, [
            renderAvatarWithPresence(displayName, entry.photoBase64 || entry.avatar || entry.photoURL || (isAi ? GOLDEN_AI_AVATAR : ""), 34, isOnlineNow),
            el("div", { style: { minWidth: 0, overflow: "hidden" } }, [
              el("strong", {
                class: isAi ? "gold" : "",
                style: { display: "block", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", fontSize: "13.5px" },
                text: `${displayName}${isMe ? " (You)" : ""}`
              }),
              el("span", {
                class: "sub",
                style: { fontSize: "11px", margin: 0, display: "block", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" },
                text: `${entry.totalWins ?? entry.wins ?? 0}W · ${profitStr}${entry.isDemo ? " · Preview" : ""}`
              })
            ])
          ]),
          el("span", {
            class: wr >= 65 ? "green" : "sub",
            style: { textAlign: "right", fontSize: "12.5px", fontWeight: "700", fontVariantNumeric: "tabular-nums" },
            text: `${wr}%`
          }),
          el("strong", {
            class: "gold",
            style: { textAlign: "right", fontSize: "13.5px", fontVariantNumeric: "tabular-nums" },
            text: pts.toLocaleString()
          })
        ])
      );
    });
  }
  container.appendChild(lbCard);
}

const WON_SLIP_BOOKIES = ["SportyBet", "BetPawa", "1xBet", "Melbet", "Betway", "MSport", "BetWinner"];

export function renderCommunity(container, state, actions) {
  const admin = isAdminUser(state);
  const myUid = state.user?.uid || state.user?.username || "";
  const draft = state.wonSlipDraft || {};

  // Header + Share CTA
  container.appendChild(
    el("div", { class: "card card-gold" }, [
      el("div", { class: "row", style: { alignItems: "center", justifyContent: "space-between", gap: "10px", flexWrap: "wrap" } }, [
        el("div", { style: { flex: 1, minWidth: "180px" } }, [
          el("span", { class: "badge badge-gold", text: "COMMUNITY FEED" }),
          el("h2", { class: "section-title", style: { marginTop: "6px", marginBottom: "2px" }, text: "User Won Slips" }),
          el("p", { class: "sub", text: "Share real winning tickets from SportyBet, BetPawa, 1xBet & more." })
        ]),
        el("button", {
          type: "button",
          class: state.showShareWonForm ? "btn btn-outline" : "btn btn-gold",
          text: state.showShareWonForm ? "Close Form" : "+ Share My Won Slip",
          onClick: () => actions.toggleShareWonForm && actions.toggleShareWonForm()
        })
      ])
    ])
  );

  // Share Won Slip Composer
  if (state.showShareWonForm) {
    const fileInput = el("input", {
      type: "file",
      accept: "image/*",
      id: "won-slip-file-input",
      class: "input"
    });
    fileInput.addEventListener("change", () => {
      const f = fileInput.files && fileInput.files[0];
      if (f && actions.pickWonSlipImage) actions.pickWonSlipImage(f);
    });

    const bookieSel = el(
      "select",
      {
        class: "input",
        id: "won-slip-bookie",
        onChange: (e) => actions.setWonSlipDraftField && actions.setWonSlipDraftField("bookmaker", e.target.value)
      },
      WON_SLIP_BOOKIES.map((b) =>
        el("option", { value: b, text: b, selected: (draft.bookmaker || "SportyBet") === b })
      )
    );

    const formCard = el("div", { class: "card" }, [
      el("h3", { class: "card-title gold", text: "Share Your Winning Slip" }),
      el("div", { class: "won-slip-warn" }, [
        el("strong", { style: { display: "block", marginBottom: "2px" }, text: "Privacy & Anti-Fake Rules" }),
        el("span", { text: "Please blur or crop any phone numbers, account IDs, or personal details before uploading. Fake or edited screenshots will be removed by Admin." })
      ]),
      el("label", { class: "sub", for: "won-slip-file-input", text: "Slip Screenshot (auto-compressed <500KB)" }),
      fileInput,
      draft.imageBase64
        ? el("img", {
            src: draft.imageBase64,
            alt: "Won slip preview",
            class: "won-slip-image",
            onClick: () => actions.openWonSlipZoom && actions.openWonSlipZoom({ imageBase64: draft.imageBase64, bookmaker: draft.bookmaker || "SportyBet", username: state.profile?.name || state.user?.displayName || "Preview" })
          })
        : null,
      el("div", { style: { marginTop: "8px" } }, [
        el("label", { class: "sub", for: "won-slip-bookie", text: "Bookmaker" }),
        bookieSel
      ]),
      el("div", { class: "row", style: { gap: "8px", marginTop: "8px" } }, [
        el("div", { style: { flex: 1 } }, [
          el("label", { class: "sub", for: "won-slip-stake", text: "Stake (TZS)" }),
          el("input", {
            class: "input",
            id: "won-slip-stake",
            type: "number",
            min: "0",
            placeholder: "e.g. 5000",
            value: draft.stake || "",
            onInput: (e) => actions.setWonSlipDraftField && actions.setWonSlipDraftField("stake", e.target.value)
          })
        ]),
        el("div", { style: { flex: 1 } }, [
          el("label", { class: "sub", for: "won-slip-won", text: "Won Amount (TZS)" }),
          el("input", {
            class: "input",
            id: "won-slip-won",
            type: "number",
            min: "0",
            placeholder: "e.g. 42000",
            value: draft.wonAmount || "",
            onInput: (e) => actions.setWonSlipDraftField && actions.setWonSlipDraftField("wonAmount", e.target.value)
          })
        ])
      ]),
      el("div", { style: { marginTop: "8px" } }, [
        el("label", { class: "sub", for: "won-slip-matches", text: "Matches (optional)" }),
        el("textarea", {
          class: "input",
          id: "won-slip-matches",
          rows: "2",
          placeholder: "e.g. Simba Win, Arsenal Over 1.5...",
          value: draft.matches || "",
          onInput: (e) => actions.setWonSlipDraftField && actions.setWonSlipDraftField("matches", e.target.value)
        })
      ]),
      el("div", { style: { marginTop: "8px" } }, [
        el("label", { class: "sub", for: "won-slip-caption", text: "Caption" }),
        el("input", {
          class: "input",
          id: "won-slip-caption",
          type: "text",
          maxlength: "240",
          placeholder: "Tell the community how it hit!",
          value: draft.caption || "",
          onInput: (e) => actions.setWonSlipDraftField && actions.setWonSlipDraftField("caption", e.target.value)
        })
      ]),
      el("div", { class: "row", style: { marginTop: "12px", gap: "8px" } }, [
        el("button", {
          type: "button",
          class: "btn btn-gold",
          style: { flex: 1 },
          disabled: Boolean(state.wonSlipUploading),
          text: state.wonSlipUploading ? "Posting..." : "Post Won Slip",
          onClick: () => actions.submitWonSlip && actions.submitWonSlip()
        }),
        el("button", {
          type: "button",
          class: "btn btn-outline",
          text: "Cancel",
          onClick: () => actions.toggleShareWonForm && actions.toggleShareWonForm()
        })
      ])
    ]);
    container.appendChild(formCard);
  }

  // Live Community Feed (communityPosts: published accas & won slips)
  const posts = Array.isArray(state.communityPosts) ? state.communityPosts : [];
  if (posts.length > 0) {
    container.appendChild(
      el("div", { class: "card", id: "community-posts-header", style: { paddingBottom: "10px" } }, [
        el("div", { class: "row", style: { alignItems: "center", justifyContent: "space-between", gap: "8px" } }, [
          el("h3", { class: "card-title gold", style: { margin: 0 }, text: `Community Feed (${posts.length})` }),
          el("span", { class: "badge badge-green", text: "LIVE" })
        ]),
        el("p", { class: "sub", style: { margin: "4px 0 0", fontSize: "12px" }, text: "Published Accas & Won Slips synced in real time." })
      ])
    );
    posts.forEach((post) => {
      const likesArr = Array.isArray(post.likes) ? post.likes : [];
      const isLiked = Boolean(myUid) && likesArr.includes(myUid);
      const isWon = post.type === "wonSlip";
      const matchList = Array.isArray(post.matches) ? post.matches : [];
      const stakeNum = Number(post.stake) || 0;
      const wonNum = Number(post.wonAmount) || 0;

      const postCard = el("div", { class: "card" }, [
        el("div", { class: "row", style: { alignItems: "center", gap: "10px" } }, [
          renderAvatarCircle(post.username || "Player", post.photoURL || "", 36),
          el("div", { style: { flex: 1, minWidth: 0 } }, [
            el("strong", { style: { fontSize: "14px", display: "block" }, text: post.username || "Player" }),
            el("div", { class: "sub", style: { fontSize: "11px" }, text: fmtDate(post.createdAt) })
          ]),
          el("span", { class: isWon ? "badge badge-green" : "badge badge-gold", text: isWon ? "WON SLIP" : "ACCA" })
        ]),
        post.caption ? el("p", { style: { fontSize: "13px", margin: "8px 0 4px", lineHeight: "1.45" }, text: post.caption }) : null,
        isWon && (stakeNum > 0 || wonNum > 0)
          ? el("div", { class: "won-amount-strip" }, [
              el("div", {}, [
                el("div", { class: "muted", style: { fontSize: "10px", textTransform: "uppercase" }, text: "Stake" }),
                el("strong", { style: { fontSize: "14px" }, text: fmtTzs(stakeNum) })
              ]),
              el("span", { class: "gold", style: { fontWeight: "900", fontSize: "16px" }, text: "→" }),
              el("div", { style: { textAlign: "right" } }, [
                el("div", { class: "muted", style: { fontSize: "10px", textTransform: "uppercase" }, text: "Won" }),
                el("strong", { class: "green", style: { fontSize: "15px" }, text: fmtTzs(wonNum) })
              ])
            ])
          : null,
        Number(post.totalOdds) > 0
          ? el("div", { class: "sub", style: { fontSize: "12px", marginTop: "6px" }, text: `Total Odds: ${fmtOdds(post.totalOdds)}x${!isWon && stakeNum > 0 ? ` · Stake ${fmtTzs(stakeNum)}` : ""}` })
          : null,
        matchList.length > 0
          ? el(
              "div",
              { style: { marginTop: "6px", display: "flex", flexDirection: "column", gap: "4px" } },
              matchList.slice(0, 6).map((m) => {
                if (typeof m === "string") {
                  return el("div", { class: "sub", style: { fontSize: "11px" }, text: m });
                }
                const teams = [m.home, m.away].filter(Boolean).join(" vs ") || m.match || "Match";
                const pick = [m.market, m.selection || m.pick].filter(Boolean).join(": ");
                return el("div", { class: "sub-item row", style: { padding: "6px 8px", alignItems: "center", justifyContent: "space-between", gap: "6px" } }, [
                  el("div", { style: { minWidth: 0, flex: 1 } }, [
                    el("div", { style: { fontSize: "12px", fontWeight: "600", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }, text: teams }),
                    pick ? el("div", { class: "sub", style: { fontSize: "11px" }, text: pick }) : null
                  ]),
                  Number(m.odds) > 0 ? el("strong", { class: "gold", style: { fontSize: "12px" }, text: `${fmtOdds(m.odds)}` }) : null
                ]);
              })
            )
          : null,
        isSafeAvatarSrc(post.imageUrl)
          ? el("img", {
              src: post.imageUrl,
              alt: `${post.username || "Player"} community slip`,
              class: "won-slip-image",
              onClick: () =>
                actions.openWonSlipZoom &&
                actions.openWonSlipZoom({
                  imageBase64: post.imageUrl,
                  username: post.username || "Player",
                  bookmaker: isWon ? "Won Slip" : "Acca",
                  stake: stakeNum,
                  wonAmount: wonNum
                })
            })
          : null,
        el("div", { class: "row-wrap", style: { gap: "6px", marginTop: "8px" } }, [
          el("button", {
            type: "button",
            class: isLiked ? "btn btn-gold btn-sm" : "btn btn-outline btn-sm",
            onClick: () => actions.toggleLikeCommunityPost && actions.toggleLikeCommunityPost(post)
          }, [icon("heart", 14, isLiked ? "#000000" : "#FFFFFF", "", 1.7, isLiked ? "#000000" : "none"), String(likesArr.length)])
        ])
      ]);
      container.appendChild(postCard);
    });
  }

  // Won Slips Feed (newest first)
  const list = Array.isArray(state.wonSlips) ? state.wonSlips : [];
  if (state.wonSlipsLoading && list.length === 0) {
    container.appendChild(
      el("div", { class: "card" }, [
        el("div", { class: "skeleton skeleton-title" }),
        el("div", { class: "skeleton skeleton-img" }),
        el("div", { class: "skeleton skeleton-line", style: { width: "70%" } })
      ])
    );
    return;
  }
  if (list.length === 0) {
    if (posts.length === 0) {
      container.appendChild(
        el("div", { class: "card", style: { textAlign: "center", padding: "26px 16px" } }, [
          el("h3", { class: "card-title gold", text: "Be first to share your won slip!" }),
          el("p", { class: "sub", style: { marginBottom: "12px" }, text: "Post a real winning ticket from SportyBet, BetPawa, 1xBet & more so the community sees it live." }),
          el("button", {
            type: "button",
            class: "btn btn-gold",
            text: "+ Share My Won Slip",
            onClick: () => {
              if (!state.showShareWonForm && actions.toggleShareWonForm) actions.toggleShareWonForm();
            }
          })
        ])
      );
    }
    return;
  }

  list.forEach((slip) => {
    const likedBy = Array.isArray(slip.likedBy) ? slip.likedBy : [];
    const isLiked = myUid && likedBy.includes(myUid);
    const comments = Array.isArray(slip.comments) ? slip.comments : [];
    const commentsOpen = Boolean(state.openCommentsMap?.[slip.id]);
    const stakeNum = Number(slip.stake) || 0;
    const wonNum = Number(slip.wonAmount) || 0;

    const card = el("div", { class: "card" }, [
      // Author header
      el("div", { class: "row", style: { alignItems: "center", gap: "10px" } }, [
        renderAvatarCircle(slip.username || "Player", slip.photoURL || slip.photoBase64 || "", 38),
        el("div", { style: { flex: 1, minWidth: 0 } }, [
          el("div", { class: "row-wrap", style: { alignItems: "center", gap: "6px" } }, [
            el("strong", { style: { fontSize: "14px" }, text: slip.username || "Player" }),
            slip.verified ? el("span", { class: "badge badge-green" }, [icon("checkCircle", 12, "#22C55E"), "VERIFIED"]) : null
          ]),
          el("div", { class: "sub", style: { fontSize: "11px" }, text: `${slip.bookmaker || "Bookmaker"} · ${fmtDate(slip.createdAt)}` })
        ]),
        el("span", { class: "badge badge-gold", text: slip.bookmaker || "WON" })
      ]),

      // Zoomable screenshot
      isSafeAvatarSrc(slip.imageBase64)
        ? el("img", {
            src: slip.imageBase64,
            alt: `${slip.username || "Player"} won slip`,
            class: "won-slip-image",
            onClick: () => actions.openWonSlipZoom && actions.openWonSlipZoom(slip)
          })
        : null,

      // Stake -> Won strip
      el("div", { class: "won-amount-strip" }, [
        el("div", {}, [
          el("div", { class: "muted", style: { fontSize: "10px", textTransform: "uppercase" }, text: "Stake" }),
          el("strong", { style: { fontSize: "14px" }, text: fmtTzs(stakeNum) })
        ]),
        el("span", { class: "gold", style: { fontWeight: "900", fontSize: "16px" }, text: "→" }),
        el("div", { style: { textAlign: "right" } }, [
          el("div", { class: "muted", style: { fontSize: "10px", textTransform: "uppercase" }, text: "Won" }),
          el("strong", { class: "green", style: { fontSize: "15px" }, text: fmtTzs(wonNum) })
        ])
      ]),

      slip.caption ? el("p", { style: { fontSize: "13px", margin: "6px 0 4px", lineHeight: "1.45" }, text: slip.caption }) : null,
      slip.matches ? el("div", { class: "sub", style: { fontSize: "11px", marginBottom: "6px" }, text: `Matches: ${slip.matches}` }) : null,

      // Actions: Like, Comment, Share, Admin controls
      el("div", { class: "row-wrap", style: { gap: "6px", marginTop: "8px" } }, [
        el("button", {
          type: "button",
          class: isLiked ? "btn btn-gold btn-sm" : "btn btn-outline btn-sm",
          onClick: () => actions.toggleLikeWonSlip && actions.toggleLikeWonSlip(slip)
        }, [icon("heart", 14, isLiked ? "#000000" : "#FFFFFF", "", 1.7, isLiked ? "#000000" : "none"), String(Number(slip.likes) || likedBy.length)]),
        el("button", {
          type: "button",
          class: "btn btn-outline btn-sm",
          onClick: () => actions.toggleWonComments && actions.toggleWonComments(slip.id)
        }, [icon("messageCircle", 14, "#FFFFFF"), String(comments.length)]),
        el("button", {
          type: "button",
          class: "btn btn-outline btn-sm",
          onClick: () => {
            const msg = `${slip.username || "A player"} just won ${fmtTzs(wonNum)} from ${fmtTzs(stakeNum)} on ${slip.bookmaker || "SportyBet"}! ${slip.caption || ""} — via goldenodds.co.tz`;
            openExternal("https://wa.me/?text=" + encodeURIComponent(msg));
          }
        }, [icon("share", 14, "#FFFFFF"), "Share"]),
        admin
          ? el("button", {
              type: "button",
              class: slip.verified ? "btn btn-outline btn-sm" : "btn btn-gold btn-sm",
              text: slip.verified ? "Unverify" : "Verify",
              onClick: () => actions.adminVerifyWonSlip && actions.adminVerifyWonSlip(slip)
            })
          : null,
        admin || (myUid && slip.uid === myUid)
          ? el("button", {
              type: "button",
              class: "btn btn-outline btn-sm",
              text: "Delete",
              onClick: () => actions.adminDeleteWonSlip && actions.adminDeleteWonSlip(slip)
            })
          : null
      ])
    ]);

    // Comments panel
    if (commentsOpen) {
      const commentInput = el("input", {
        type: "text",
        class: "input",
        maxlength: "240",
        placeholder: "Write a comment...",
        style: { flex: 1 }
      });
      const sendComment = () => {
        const txt = String(commentInput.value || "").trim();
        if (!txt) return;
        if (actions.addWonSlipComment) actions.addWonSlipComment(slip.id, txt);
        commentInput.value = "";
      };
      commentInput.addEventListener("keydown", (e) => {
        if (e.key === "Enter") sendComment();
      });

      const commentsWrap = el("div", { style: { marginTop: "8px", borderTop: "1px solid var(--border)", paddingTop: "8px" } });
      if (comments.length === 0) {
        commentsWrap.appendChild(el("div", { class: "sub", style: { fontSize: "11px" }, text: "No comments yet. Congratulate the winner!" }));
      } else {
        comments.forEach((c) => {
          commentsWrap.appendChild(
            el("div", { class: "won-comment-item" }, [
              el("strong", { class: "gold", style: { marginRight: "6px" }, text: c.username || "Player" }),
              el("span", { text: c.text || "" })
            ])
          );
        });
      }
      commentsWrap.appendChild(
        el("div", { class: "row", style: { gap: "6px", marginTop: "8px" } }, [
          commentInput,
          el("button", { type: "button", class: "btn btn-gold btn-sm", text: "Send", onClick: sendComment })
        ])
      );
      card.appendChild(commentsWrap);
    }

    container.appendChild(card);
  });
}

export function renderWonSlipZoomModal(sheet, state, actions) {
  const slip = state.zoomWonSlip || {};
  sheet.appendChild(
    el("div", { class: "row", style: { marginBottom: "10px", alignItems: "center", justifyContent: "space-between" } }, [
      el("div", {}, [
        el("h3", { class: "card-title gold", style: { margin: 0 }, text: `${slip.username || "Won Slip"} · ${slip.bookmaker || ""}` }),
        slip.wonAmount ? el("div", { class: "sub", text: `${fmtTzs(slip.stake || 0)} → ${fmtTzs(slip.wonAmount)}` }) : null
      ]),
      el("button", { type: "button", class: "btn btn-outline btn-sm", text: "Close", onClick: actions.closeModal })
    ])
  );
  if (isSafeAvatarSrc(slip.imageBase64)) {
    sheet.appendChild(el("img", { src: slip.imageBase64, alt: "Zoomed won slip", class: "zoom-image-full" }));
  }
}

export function renderAiProfileModal(sheet, state, actions) {
  const lb = Array.isArray(state.leaderboard) ? state.leaderboard : [];
  const aiIdx = lb.findIndex((e) => e && (e.id === GOLDEN_AI_UID || String(e.username || "").toLowerCase().includes("golden ai")));
  const aiEntry = aiIdx >= 0 ? lb[aiIdx] : { id: GOLDEN_AI_UID, username: GOLDEN_AI_NAME, photoURL: GOLDEN_AI_AVATAR, points: 0, wins: 0, slips: 0 };
  const stats = computeAiProfileStats(state.aiHistorySlips || (state.aiSlip ? [state.aiSlip] : []), aiEntry);

  sheet.appendChild(
    el("div", { class: "row", style: { marginBottom: "10px", alignItems: "center", justifyContent: "space-between" } }, [
      el("div", { class: "row", style: { alignItems: "center", gap: "10px" } }, [
        renderAvatarCircle(GOLDEN_AI_NAME, GOLDEN_AI_AVATAR, 48),
        el("div", {}, [
          el("h3", { class: "card-title gold", style: { margin: 0 }, text: aiIdx === 0 ? "Golden AI (#1)" : GOLDEN_AI_NAME }),
          el("div", { class: "sub", text: `Rank ${aiIdx >= 0 ? `#${aiIdx + 1}` : "—"} · ${stats.points} pts` })
        ])
      ]),
      el("button", { type: "button", class: "btn btn-outline btn-sm", text: "Close", onClick: actions.closeModal })
    ])
  );

  sheet.appendChild(
    el("div", { class: "ai-stat-grid" }, [
      el("div", { class: "ai-stat-tile" }, [
        el("div", { class: "muted", style: { fontSize: "11px" }, text: "Total Slips" }),
        el("strong", { style: { fontSize: "20px" }, text: String(stats.totalSlips) })
      ]),
      el("div", { class: "ai-stat-tile" }, [
        el("div", { class: "muted", style: { fontSize: "11px" }, text: "Win Rate" }),
        el("strong", { class: "gold", style: { fontSize: "20px" }, text: `${stats.winRate}%` })
      ]),
      el("div", { class: "ai-stat-tile" }, [
        el("div", { class: "muted", style: { fontSize: "11px" }, text: "Best Slip Odds" }),
        el("strong", { class: "green", style: { fontSize: "20px" }, text: stats.bestSlipOdds > 0 ? `${fmtOdds(stats.bestSlipOdds)}x` : "—" })
      ]),
      el("div", { class: "ai-stat-tile" }, [
        el("div", { class: "muted", style: { fontSize: "11px" }, text: "Current Streak" }),
        el("strong", { style: { fontSize: "20px" }, text: stats.currentStreak })
      ])
    ])
  );

  sheet.appendChild(
    el("div", { class: "sub-item", style: { marginTop: "10px" } }, [
      el("div", { class: "muted", style: { fontSize: "11px", marginBottom: "6px" }, text: "Last 5 Settled Results" }),
      stats.last5.length > 0
        ? el("div", { class: "row-wrap", style: { gap: "6px" } }, stats.last5.map((r) =>
            el("span", { class: `wl-chip ${r === "W" ? "win" : "loss"}`, text: r })
          ))
        : el("span", { class: "sub", text: "No settled AI slips yet — today's slip is tracked live from ESPN." })
    ])
  );

  sheet.appendChild(
    el("p", {
      class: "sub",
      style: { marginTop: "10px", fontSize: "11px", lineHeight: "1.45" },
      text: "Scoring: Same system as users — Win = +10 + odds bonus, Loss = -2. Golden AI saves 3–4 safe picks (1.30–1.80) every day at 00:00 EAT and archives every day permanently."
    })
  );
}

function renderDailySlipArchiveCard(adminHistory, aiHistory, state, actions) {
  const adminRec = computeDailySlipRecord(adminHistory);
  const aiRec = computeDailySlipRecord(aiHistory);
  const filter = state.archiveFilter || "all";
  const isAdmin = isAdminUser(state);
  const isExpanded = Boolean(state.archiveExpanded);
  const todayKey = currentAiSlipDateKey();
  const yestKey = yesterdayAiSlipDateKey();

  const merged = [
    ...adminHistory.map((d) => ({ ...d, _kind: "admin", _date: d.date || String(d.id || "").replace(/_admin$/, "") })),
    ...aiHistory.map((d) => ({ ...d, _kind: "ai", _date: d.date || d.id }))
  ]
    .filter((d) => filter === "all" || d._kind === filter)
    .sort((a, b) => String(b._date || "").localeCompare(String(a._date || "")) || (a._kind === "admin" ? -1 : 1));

  const card = el("div", { class: "card", id: "slip-record-archive-card", style: { marginTop: "18px" } }, [
    el("button", {
      type: "button",
      class: "archive-toggle-btn",
      "aria-expanded": isExpanded ? "true" : "false",
      onClick: () => actions.toggleArchiveExpanded && actions.toggleArchiveExpanded()
    }, [
      el("div", {}, [
        el("h3", { class: "card-title gold", style: { margin: 0, display: "inline-flex", alignItems: "center", gap: "7px" } }, [
          icon("history", 17, "#FFC107"),
          "Daily Slip Record & History"
        ]),
        el("div", { class: "sub", style: { fontSize: "11.5px", marginTop: "3px" }, text: `Admin ${adminRec.won}W-${adminRec.lost}L-${adminRec.pending}P (${adminRec.winRate}%) · AI ${aiRec.won}W-${aiRec.lost}L-${aiRec.pending}P (${aiRec.winRate}%)` })
      ]),
      el("div", { style: { display: "inline-flex", alignItems: "center", gap: "8px", flexShrink: 0 } }, [
        el("span", { class: "badge badge-muted", text: `${adminRec.total + aiRec.total} Saved` }),
        icon(isExpanded ? "chevronUp" : "chevronDown", 18, "#9CA3AF")
      ])
    ])
  ]);

  if (!isExpanded) return card;

  card.appendChild(
    el("div", { class: "ai-stat-grid", style: { gridTemplateColumns: "1fr 1fr", marginTop: "12px" } }, [
      el("div", { class: "ai-stat-tile" }, [
        el("div", { class: "muted", style: { fontSize: "10.5px" }, text: "Admin Slip Record" }),
        el("strong", { class: "gold", style: { fontSize: "15px" }, text: `${adminRec.won}W · ${adminRec.lost}L · ${adminRec.pending}P` }),
        el("div", { class: "sub", style: { fontSize: "10.5px" }, text: `${adminRec.winRate}% win rate` })
      ]),
      el("div", { class: "ai-stat-tile" }, [
        el("div", { class: "muted", style: { fontSize: "10.5px" }, text: "Golden AI Record" }),
        el("strong", { class: "gold", style: { fontSize: "15px" }, text: `${aiRec.won}W · ${aiRec.lost}L · ${aiRec.pending}P` }),
        el("div", { class: "sub", style: { fontSize: "10.5px" }, text: `${aiRec.winRate}% win rate` })
      ])
    ])
  );

  card.appendChild(
    el("div", { class: "row-wrap", style: { gap: "6px", marginTop: "10px" } }, [
      ["all", "All History"],
      ["admin", `Admin (${adminRec.total})`],
      ["ai", `Golden AI (${aiRec.total})`]
    ].map(([key, label]) =>
      el("button", {
        type: "button",
        class: filter === key ? "btn btn-gold btn-sm" : "btn btn-outline btn-sm",
        text: label,
        onClick: () => actions.setArchiveFilter && actions.setArchiveFilter(key)
      })
    ))
  );

  if (merged.length === 0) {
    card.appendChild(
      el("p", {
        class: "sub",
        style: { marginTop: "10px" },
        text: "No saved history records yet. Every daily Admin & Golden AI slip stays archived here automatically."
      })
    );
    return card;
  }

  merged.slice(0, 20).forEach((item) => {
    const st = String(item.status || "pending").toUpperCase();
    const legList = Array.isArray(item.legs) && item.legs.length > 0 ? item.legs : (Array.isArray(item.matches) ? item.matches : []);
    const dayTag = item._date === todayKey ? "Today" : item._date === yestKey ? "Yesterday" : item._date;

    const row = el("div", { class: "sub-item", style: { marginTop: "8px", padding: "10px" } }, [
      el("div", { class: "row", style: { justifyContent: "space-between", alignItems: "center", gap: "8px" } }, [
        el("div", { class: "row-wrap", style: { gap: "6px", alignItems: "center" } }, [
          item._kind === "admin"
            ? el("span", { class: "badge-admin-gold", style: { fontSize: "9.5px", padding: "2px 8px" }, text: "ADMIN" })
            : el("span", { class: "badge-ai-blue", style: { fontSize: "9.5px", padding: "2px 8px" }, text: "AI" }),
          el("strong", { style: { fontSize: "12.5px" }, text: `${dayTag}${item._date !== dayTag ? ` (${item._date})` : ""}` }),
          el("span", { class: badgeClass(st), text: st })
        ]),
        el("strong", { class: "gold", style: { fontSize: "13px" }, text: `${fmtOdds(item.totalOdds)}x` })
      ])
    ]);

    if (legList.length > 0) {
      const summary = el("div", { style: { marginTop: "6px", display: "flex", flexDirection: "column", gap: "3px" } });
      legList.slice(0, 5).forEach((l) => {
        const res = String(l.result || "").toUpperCase();
        const resIcon = res === "WON" ? icon("checkCircle", 12, "#22C55E") : res === "LOST" ? icon("xCircle", 12, "#EF4444") : icon("clock", 12, "#9CA3AF");
        summary.appendChild(
          el("div", {
            class: "sub",
            style: { fontSize: "11px", display: "flex", alignItems: "center", gap: "5px" }
          }, [
            resIcon,
            el("span", { text: `${l.match || `${l.home || ""} vs ${l.away || ""}`.trim()} — ${l.pick || l.selection || ""} @ ${fmtOdds(l.odd || l.odds)}${l.finalScore ? ` (${l.finalScore})` : ""}` })
          ])
        );
      });
      row.appendChild(summary);
    }

    if (item.settleNote) {
      row.appendChild(el("div", { class: "muted", style: { fontSize: "10px", marginTop: "4px" }, text: item.settleNote }));
    }

    if (isAdmin) {
      row.appendChild(renderAdminSettleButtons({ ...item, type: item._kind, date: item._date }, actions, true));
    }
    card.appendChild(row);
  });

  return card;
}

export function renderMySlips(container, state, actions) {
  if (!state.user) {
    container.appendChild(
      el("div", { class: "card card-gold" }, [
        el("h2", { class: "section-title", text: "My Slips" }),
        el("p", { class: "sub", text: "Login to see your published slips, saved accas, saved slips, favourites, followed tipsters, and history synced with Android." }),
        el("button", { class: "btn btn-gold", style: { marginTop: "10px" }, text: "Login to see", onClick: () => actions.go("/account") })
      ])
    );
    return;
  }

  container.appendChild(
    el("div", { class: "card card-gold row" }, [
      el("div", {}, [
        el("h2", { class: "section-title", text: "My Slips & Sync" }),
        el("div", { class: "sub", text: `${state.mySlips.length} published · ${state.savedAccas.length} accas · ${state.savedSlips.length} saved slips` })
      ]),
      el("button", { class: "btn btn-gold btn-sm", text: "+ Compose", onClick: () => actions.go("/compose") })
    ])
  );

  // Saved Accas
  const accaCard = el("div", { class: "card" }, [el("h3", { class: "card-title gold", text: `Saved My Accas (${state.savedAccas.length})` })]);
  state.savedAccas.forEach((a) => {
    const legCount = (a.matches || a.legs || []).length;
    const statusLabel = String(a.status || "pending").toUpperCase();
    accaCard.appendChild(
      el("div", { class: "sub-item row", style: { gap: "8px", alignItems: "center" } }, [
        el("div", { style: { flex: 1, minWidth: 0 } }, [
          el("strong", { text: `${a.title || "Saved Acca"} · ${fmtOdds(a.totalOdds)}x` }),
          el("div", { class: "sub", text: `${legCount} legs · ${fmtTzs(a.stakeTzs || 0)} · ${a.bookmaker || "SportyBet"}` })
        ]),
        el("div", { class: "row", style: { gap: "6px", alignItems: "center" } }, [
          el("span", { class: badgeClass(statusLabel), text: statusLabel }),
          el("button", { class: "btn btn-gold btn-sm", text: "Load", onClick: () => actions.loadSavedAcca(a) }),
          el("button", { class: "btn btn-outline btn-sm", text: "Delete", onClick: () => actions.deleteSavedAcca(a.id) })
        ])
      ])
    );
  });
  if (state.savedAccas.length === 0) {
    accaCard.appendChild(
      el("div", { class: "empty-state-box" }, [
        icon("ticket", 24, "#9CA3AF"),
        el("span", { class: "sub", style: { margin: 0 }, text: "No saved accas yet." }),
        el("button", { type: "button", class: "btn btn-outline btn-sm", text: "Browse Live Games", onClick: () => actions.go("/live") })
      ])
    );
  }
  container.appendChild(accaCard);

  // Published Slips
  const activeUsername = state.profile?.name || state.user?.displayName || state.user?.username || "Member";
  const pubCard = el("div", { class: "card" }, [el("h3", { class: "card-title", text: `Published Slips (${state.mySlips.length})` })]);
  state.mySlips.forEach((s) => {
    const isPending = String(s.status || "PENDING").toUpperCase() === "PENDING";
    pubCard.appendChild(
      el("div", { class: "sub-item row", style: { gap: "8px", alignItems: "center" } }, [
        el("div", {}, [
          el("strong", { text: s.title }),
          el("div", { class: "sub", text: `by ${s.tipsterName || activeUsername} · ${fmtOdds(s.totalOdds)}x` })
        ]),
        el("div", { class: "row", style: { gap: "6px", alignItems: "center" } }, [
          isPending && actions.markSlipWon
            ? el("button", {
                class: "btn btn-gold btn-sm",
                text: "Won? +Rank",
                onClick: () => actions.markSlipWon(s)
              })
            : null,
          el("span", { class: badgeClass(s.status), text: s.status || "PENDING" })
        ])
      ])
    );
  });
  if (state.mySlips.length === 0) {
    pubCard.appendChild(
      el("div", { class: "empty-state-box" }, [
        icon("trophy", 24, "#9CA3AF"),
        el("span", { class: "sub", style: { margin: 0 }, text: "No published slips yet. Post a code to climb Ranks!" }),
        el("button", { type: "button", class: "btn btn-gold btn-sm", text: "+ Post Slip", onClick: () => actions.go("/compose") })
      ])
    );
  }
  container.appendChild(pubCard);

  // Saved Pasted Slips
  const savedCard = el("div", { class: "card" }, [el("h3", { class: "card-title", text: `Saved Pasted Slips (${state.savedSlips.length})` })]);
  state.savedSlips.forEach((s) =>
    savedCard.appendChild(
      el("div", { class: "sub-item row" }, [
        el("div", {}, [
          el("strong", { text: `${s.bookmakerName} · ${s.code}` }),
          el("div", { class: "sub", text: `by ${s.authorUsername || activeUsername} · ${(s.legs || []).length} legs · ${fmtOdds(s.totalOdds)}x` })
        ]),
        el("button", { class: "btn btn-gold btn-sm", text: "View", onClick: () => actions.openSavedSlip(s.bookmakerName, s.code) })
      ])
    )
  );
  if (state.savedSlips.length === 0) {
    savedCard.appendChild(
      el("div", { class: "empty-state-box" }, [
        icon("ticket", 24, "#9CA3AF"),
        el("span", { class: "sub", style: { margin: 0 }, text: "No saved pasted slips yet." }),
        el("button", { type: "button", class: "btn btn-outline btn-sm", text: "Open Bet Checker", onClick: () => actions.go("/paste-slip") })
      ])
    );
  }
  container.appendChild(savedCard);

  // Favourites
  const favCard = el("div", { class: "card" }, [el("h3", { class: "card-title", text: `Favourites (${state.favourites.length})` })]);
  state.favourites.forEach((f) =>
    favCard.appendChild(
      el("div", { class: "sub-item row" }, [
        el("div", {}, [el("strong", { text: f.label || f.favId }), el("div", { class: "sub", text: `${f.type || "item"}${f.meta ? ` · ${f.meta}` : ""}` })]),
        el("button", { class: "btn btn-outline btn-sm", text: "Remove", onClick: () => actions.toggleFav(f.favId, f.type || "slip", f.label || "", f.meta || "") })
      ])
    )
  );
  if (state.favourites.length === 0) favCard.appendChild(el("p", { class: "sub", text: "No favourites yet." }));
  container.appendChild(favCard);

  // Followed Tipsters
  const folCard = el("div", { class: "card" }, [el("h3", { class: "card-title", text: `Followed Tipsters (${state.followedTipsters.length})` })]);
  state.followedTipsters.forEach((f) =>
    folCard.appendChild(
      el("div", { class: "sub-item row" }, [
        el("strong", { text: f.tipsterName || f.tipsterId }),
        el("button", { class: "btn btn-outline btn-sm", text: "Unfollow", onClick: () => actions.toggleFollowTipster(f.tipsterId, f.tipsterName) })
      ])
    )
  );
  if (state.followedTipsters.length === 0) folCard.appendChild(el("p", { class: "sub", text: "No followed tipsters yet." }));
  container.appendChild(folCard);

  // History
  const histCard = el("div", { class: "card" }, [el("h3", { class: "card-title", text: `Recent History (${state.history.length})` })]);
  state.history.slice(0, 15).forEach((h) => histCard.appendChild(el("div", { class: "sub-item row" }, [el("span", { style: { fontSize: "12px" }, text: h.title }), el("span", { class: "sub", text: fmtDate(h.createdAt) })])));
  if (state.history.length === 0) histCard.appendChild(el("p", { class: "sub", text: "No history recorded yet." }));
  container.appendChild(histCard);
}

export function renderCompose(container, state, actions) {
  if (!state.user) {
    container.appendChild(
      el("div", { class: "card card-gold" }, [
        el("h2", { class: "section-title", text: "Publish Slip" }),
        el("p", { class: "sub", text: "Sign in to paste a SportyBet or bookie booking code and publish directly to Web and Android." }),
        el("button", { class: "btn btn-gold", style: { marginTop: "10px" }, text: "Sign In", onClick: () => actions.go("/account") })
      ])
    );
    return;
  }

  const isAdmin = isAdminUser(state);
  const selectedBookie = state.composePasteBookie || "SportyBet TZ";
  const loadedSlip = state.composeLoadedSlip || null;
  const loadedLegs = Array.isArray(loadedSlip?.legs) ? loadedSlip.legs : [];
  const extractedCode = String(state.composeExtractedCode || state.composeCodeSb || loadedSlip?.sourceCode || "").trim().toUpperCase();
  const extractedBookieShort = state.composeExtractedBookie || loadedSlip?.sourceBookie || selectedBookie;
  const totalOdds = Number(loadedSlip?.totalOdds) ||
    (loadedLegs.length > 0 ? loadedLegs.reduce((acc, l) => acc * Math.max(1.01, Number(l.odds || l.odd) || 1), 1) : 0);

  const bookiePills = el("div", { class: "pill-row", style: { marginBottom: "10px" } });
  BOOKIES.forEach((b) => {
    const active = selectedBookie === b.name || selectedBookie === b.short;
    bookiePills.appendChild(
      el("button", {
        type: "button",
        class: `pill ${active ? "active" : ""}`,
        text: b.short,
        onClick: () => actions.setComposePasteBookie && actions.setComposePasteBookie(b.name)
      })
    );
  });

  const codePreview = extractedCode
    ? el("div", { class: "row", style: { justifyContent: "space-between", alignItems: "center", padding: "10px 12px", borderRadius: "10px", border: "1px solid rgba(34,197,94,0.45)", background: "rgba(34,197,94,0.08)", marginBottom: "10px", gap: "8px" } }, [
        el("div", { style: { minWidth: 0 } }, [
          el("div", { class: "sub", style: { fontSize: "11px", color: "#86EFAC", fontWeight: "700" }, text: `Booking Code Ready · ${extractedBookieShort}` }),
          el("strong", { style: { fontSize: "16px", color: "#FFFFFF", letterSpacing: "0.06em" }, text: extractedCode })
        ]),
        el("button", {
          type: "button",
          class: "btn btn-outline btn-sm",
          style: { minHeight: "34px", padding: "0 10px", fontSize: "11px" },
          text: "Clear",
          onClick: () => actions.clearComposeSlip && actions.clearComposeSlip()
        })
      ])
    : null;

  const loadedPreview = loadedLegs.length > 0
    ? el("div", { class: "sub-item", style: { padding: "12px", marginBottom: "12px", borderColor: "rgba(255,193,7,0.35)" } }, [
        el("div", { class: "row", style: { justifyContent: "space-between", alignItems: "center", marginBottom: "8px" } }, [
          el("span", { style: { fontWeight: "800", fontSize: "13px", color: "#FFFFFF" }, text: `${loadedLegs.length} Match${loadedLegs.length === 1 ? "" : "es"} Loaded` }),
          el("span", { class: "gold", style: { fontWeight: "900", fontSize: "15px" }, text: `${fmtOdds(totalOdds)}x` })
        ]),
        el("div", { style: { display: "flex", flexDirection: "column", gap: "6px" } },
          loadedLegs.map((l) => {
            const matchName = l.match || l.matchLabel || `${l.home || ""} vs ${l.away || ""}`.trim() || "Fixture";
            return el("div", { class: "row", style: { justifyContent: "space-between", alignItems: "flex-start", gap: "8px", paddingTop: "6px", borderTop: "1px solid rgba(255,255,255,0.06)" } }, [
              el("div", { style: { flex: 1, minWidth: 0 } }, [
                el("div", { style: { fontSize: "12.5px", fontWeight: "700", color: "#FFFFFF" }, text: matchName }),
                el("div", { class: "sub", style: { fontSize: "11px", marginTop: "2px" }, text: `${l.market || "1X2"} · ${l.pick || l.selection || ""}` })
              ]),
              el("span", { class: "gold", style: { fontWeight: "800", fontSize: "12.5px", flexShrink: 0 }, text: fmtOdds(l.odds || l.odd) })
            ]);
          })
        )
      ])
    : null;

  container.appendChild(
    el("div", { class: "card card-gold" }, [
      el("div", { class: "row", style: { justifyContent: "space-between", alignItems: "center", gap: "8px", marginBottom: "6px" } }, [
        el("h2", { class: "section-title", style: { margin: 0 }, text: isAdmin ? "Publish Slip" : "Share Tipster Slip" }),
        el("span", { class: "badge badge-gold", text: "Code Only" })
      ]),
      el("p", { class: "sub", style: { marginBottom: "12px" }, text: "Paste a SportyBet or supported bookie booking code, share link, or ticket message. Manual match entry is disabled so every published slip is backed by a real booking code." }),
      bookiePills,
      el("textarea", {
        class: "textarea",
        id: "comp-paste-raw",
        rows: 3,
        placeholder: "Paste SportyBet code or link here (e.g. B7K92X or sportybet.com/tz/...)",
        value: state.composePasteRaw || "",
        onInput: (e) => actions.setComposePasteRaw && actions.setComposePasteRaw(e.target.value)
      }),
      el("div", { class: "row", style: { gap: "8px", marginTop: "8px", marginBottom: "12px" } }, [
        el("button", {
          type: "button",
          class: "btn btn-outline btn-sm",
          style: { flex: 1 },
          text: "Paste Clipboard",
          onClick: () => actions.pasteComposeFromClipboard && actions.pasteComposeFromClipboard()
        }),
        el("button", {
          type: "button",
          class: "btn btn-gold btn-sm",
          style: { flex: 1 },
          disabled: Boolean(state.composeLoading),
          text: state.composeLoading ? "Loading..." : "Load Slip",
          onClick: () => actions.loadComposeSlip && actions.loadComposeSlip(false)
        })
      ]),
      state.composeError
        ? el("div", { class: "sub-item", style: { borderColor: "rgba(255,193,7,0.4)", background: "rgba(255,193,7,0.08)", padding: "10px 12px", marginBottom: "10px" } }, [
            el("div", { style: { fontSize: "12px", color: "#FDE68A", fontWeight: "600" }, text: state.composeError })
          ])
        : null,
      codePreview,
      loadedPreview,
      el("input", {
        class: "input",
        placeholder: "Slip title (optional, e.g. Evening Safe 3-Fold)",
        id: "comp-title",
        value: state.composeTitle || "",
        onInput: (e) => actions.setComposeField && actions.setComposeField("composeTitle", e.target.value)
      }),
      isAdmin
        ? el("label", { class: "row-wrap sub", style: { marginBottom: "12px", padding: "10px 12px", border: "1px solid var(--gold)", borderRadius: "10px", color: "var(--gold)", fontWeight: "700", cursor: "pointer" } }, [
            el("input", {
              type: "checkbox",
              id: "comp-sotd",
              checked: Boolean(state.composeIsSotd),
              onChange: (e) => actions.setComposeField && actions.setComposeField("composeIsSotd", e.target.checked)
            }),
            "Publish as Admin Slip of Day (uncheck to post as normal tipster)"
          ])
        : null,
      el("button", {
        type: "button",
        class: "btn btn-gold",
        style: { width: "100%" },
        disabled: Boolean(state.composeLoading),
        text: isAdmin && state.composeIsSotd ? "Publish Admin Slip of Day" : "Publish Slip",
        onClick: () => {
          const title = (document.getElementById("comp-title")?.value || state.composeTitle || "").trim();
          const isSotd = isAdmin && Boolean(document.getElementById("comp-sotd")?.checked ?? state.composeIsSotd);
          actions.publishSlip({
            title,
            codeSb: extractedCode,
            bookieKey: loadedSlip?.sourceBookieKey || "",
            bookieShort: extractedBookieShort,
            legs: loadedLegs,
            totalOdds,
            isSotd
          });
        }
      })
    ])
  );
}

export function renderAdminSystem(container, state, actions) {
  const isAdmin = isAdminUser(state);
  if (!isAdmin) {
    container.appendChild(
      el("div", { class: "card card-gold", style: { textAlign: "center", padding: "24px 16px" } }, [
        el("h2", { class: "card-title red", text: "You are not admin." }),
        el("p", { class: "sub", style: { marginBottom: "14px" }, text: "You are not admin. Contact @goldenodds" }),
        state.user?.email ? el("div", { class: "sub", style: { fontSize: "12px", marginBottom: "12px" }, text: `Signed in as: ${state.user.email}` }) : null,
        el("button", {
          type: "button",
          class: "btn btn-gold",
          style: { minHeight: "46px" },
          text: state.adminRequestSent ? "Request Sent" : "Request Admin",
          disabled: Boolean(state.adminRequestSent),
          onClick: () => actions.requestAdminAccess && actions.requestAdminAccess()
        })
      ])
    );
    return;
  }

  const m = state.systemMetrics || {};
  const myEmail = state.user?.email || state.profile?.email || "No email on file";

  // Admin Identity & Quick Controls
  container.appendChild(
    el("div", { class: "card card-gold" }, [
      el("div", { class: "row", style: { justifyContent: "space-between", alignItems: "center", gap: "8px", flexWrap: "wrap" } }, [
        el("div", {}, [
          el("span", { class: "badge badge-green" }, [icon("shield", 12, "#22C55E"), "ADMIN ACCESS"]),
          el("h2", { class: "section-title", style: { margin: "6px 0 2px" }, text: "Admin Panel" }),
          el("div", { class: "sub", style: { fontSize: "12px" }, text: `Logged in: ${myEmail}` })
        ]),
        el("div", { class: "row-wrap", style: { gap: "6px" } }, [
          el("button", { type: "button", class: "btn btn-gold btn-sm", text: "Regenerate AI Slip", onClick: () => actions.regenerateAiSlip && actions.regenerateAiSlip() }),
          el("button", { type: "button", class: "btn btn-outline btn-sm", text: "+ Admin Slip", onClick: () => actions.go("/compose") }),
          el("button", { type: "button", class: "btn btn-outline btn-sm", onClick: () => actions.go("/history") }, [icon("history", 14, "#FFC107"), "Tips History"])
        ])
      ])
    ])
  );

  // Pending Slips Settlement Queue inside Admin Panel
  const allMergedAdmin = getMergedTips(state);
  const pendingAdminSlips = allMergedAdmin.filter((s) => s.status === "pending");
  if (pendingAdminSlips.length > 0) {
    const qCard = el("div", { class: "card", style: { marginTop: "12px", borderColor: "rgba(245, 158, 11, 0.55)" } }, [
      el("h3", { class: "card-title gold", style: { margin: "0 0 6px", display: "inline-flex", alignItems: "center", gap: "7px" } }, [
        icon("clock", 16, "#F59E0B"),
        `Pending Slips to Settle (${pendingAdminSlips.length})`
      ]),
      el("p", { class: "sub", style: { fontSize: "12px", margin: "0 0 10px" }, text: "Mark each slip WON (+10 pts), LOST (-2 pts), or VOID (0 pts). Records and badges update live." })
    ]);
    pendingAdminSlips.slice(0, 12).forEach((item) => {
      qCard.appendChild(renderHistorySlipItem(item, state, actions, true));
    });
    container.appendChild(qCard);
  }

  // Add Another Admin by Email
  const emailInput = el("input", {
    type: "email",
    class: "input",
    id: "admin-add-email-input",
    placeholder: "friend@gmail.com"
  });
  const addAdminCard = el("div", { class: "card", style: { marginTop: "12px" } }, [
    el("h3", { class: "card-title gold", style: { margin: "0 0 6px" }, text: "Add Admin by Email" }),
    el("p", { class: "sub", style: { fontSize: "12px", margin: "0 0 8px" }, text: "Search profiles by email and grant Admin Panel & Admin Slip permissions (isAdmin = true)." }),
    el("div", { class: "row", style: { gap: "6px" } }, [
      emailInput,
      el("button", {
        type: "button",
        class: "btn btn-gold btn-sm",
        style: { minHeight: "44px", flexShrink: 0 },
        text: "Make Admin",
        onClick: () => {
          const val = document.getElementById("admin-add-email-input")?.value || "";
          actions.addAdminByEmail && actions.addAdminByEmail(val);
        }
      })
    ])
  ]);
  const reqs = Array.isArray(state.adminRequests) ? state.adminRequests : [];
  if (reqs.length > 0) {
    addAdminCard.appendChild(el("div", { class: "sub", style: { fontWeight: "800", marginTop: "12px", fontSize: "12px" }, text: `Pending Admin Requests (${reqs.length})` }));
    reqs.forEach((r) => {
      addAdminCard.appendChild(
        el("div", { class: "sub-item row", style: { marginTop: "6px", justifyContent: "space-between", alignItems: "center", gap: "8px" } }, [
          el("div", { style: { minWidth: 0, flex: 1 } }, [
            el("strong", { style: { fontSize: "13px", display: "block" }, text: r.username || "User" }),
            el("div", { class: "sub", style: { fontSize: "11px" }, text: r.email || r.uid })
          ]),
          el("button", {
            type: "button",
            class: "btn btn-gold btn-sm",
            text: "Approve",
            onClick: () => actions.approveAdminRequest && actions.approveAdminRequest(r)
          })
        ])
      );
    });
  }
  container.appendChild(addAdminCard);
  container.appendChild(
    el("div", { class: "card card-gold" }, [
      el("div", { class: "row" }, [
        el("h2", { class: "section-title", text: "System Status" }),
        el("button", { class: "btn btn-outline btn-sm", text: "Refresh", onClick: actions.refreshSystemMetrics })
      ]),
      el("div", { class: "metric-grid", style: { marginTop: "10px" } }, [
        el("div", { class: "metric-box" }, [
          el("div", { class: m.online ? "metric-val green" : "metric-val red", text: m.online ? "Online" : "Offline" }),
          el("div", { class: "metric-lbl", text: "Slip Service Status" })
        ]),
        el("div", { class: "metric-box" }, [
          el("div", { class: "metric-val", text: m.creditsRemaining ?? "--" }),
          el("div", { class: "metric-lbl", text: "Credits Remaining" })
        ]),
        el("div", { class: "metric-box" }, [
          el("div", { class: "metric-val", text: String(m.viewsToday ?? 0) }),
          el("div", { class: "metric-lbl", text: "Views Today" })
        ]),
        el("div", { class: "metric-box" }, [
          el("div", { class: "metric-val", text: String(m.conversionsToday ?? 0) }),
          el("div", { class: "metric-lbl", text: "Conversions Today" })
        ])
      ])
    ])
  );

  // Admin Poll Creator & Settler
  const pollInput = el("input", {
    type: "text",
    class: "input",
    id: "admin-poll-question",
    maxlength: "200",
    placeholder: "e.g. Will Arsenal beat Fulham today?",
    value: state.adminPollDraft || "",
    onInput: (e) => actions.setAdminPollDraft && actions.setAdminPollDraft(e.target.value)
  });

  const pollMgr = el("div", { class: "card", style: { marginTop: "12px" } }, [
    el("h3", { class: "card-title gold", text: "Manage Polls (+20 pts)" }),
    el("p", { class: "sub", style: { fontSize: "12px", marginBottom: "8px" }, text: "Create a YES/NO poll shown on Home. After the match ends, settle the winning side to reward correct voters +20 points." }),
    el("div", { class: "row", style: { gap: "6px" } }, [
      pollInput,
      el("button", {
        type: "button",
        class: "btn btn-gold btn-sm",
        style: { minHeight: "44px", flexShrink: 0 },
        text: "Create Poll",
        onClick: () => {
          const val = document.getElementById("admin-poll-question")?.value || state.adminPollDraft || "";
          actions.adminCreatePoll && actions.adminCreatePoll(val);
        }
      })
    ])
  ]);

  const polls = Array.isArray(state.polls) ? state.polls : [];
  if (polls.length === 0) {
    pollMgr.appendChild(el("p", { class: "sub", style: { marginTop: "10px" }, text: "No polls yet. Create one above!" }));
  } else {
    polls.forEach((p) => {
      const yesArr = Array.isArray(p.yes) ? p.yes : [];
      const noArr = Array.isArray(p.no) ? p.no : [];
      const isSettled = p.status === "settled";
      pollMgr.appendChild(
        el("div", { class: "sub-item", style: { marginTop: "8px", padding: "10px" } }, [
          el("div", { class: "row", style: { justifyContent: "space-between", alignItems: "center", gap: "6px" } }, [
            el("strong", { style: { fontSize: "13px" }, text: p.question }),
            el("span", { class: isSettled ? "badge badge-green" : "badge badge-gold", text: isSettled ? `SETTLED: ${(p.winner || "").toUpperCase()}` : "OPEN" })
          ]),
          el("div", { class: "sub", style: { fontSize: "11px", marginTop: "4px" }, text: `YES: ${yesArr.length} votes · NO: ${noArr.length} votes` }),
          el("div", { class: "row-wrap", style: { gap: "6px", marginTop: "8px" } }, [
            !isSettled
              ? el("button", {
                  type: "button",
                  class: "btn btn-gold btn-sm",
                  text: "YES Won (+20)",
                  onClick: () => actions.adminSettlePoll && actions.adminSettlePoll(p, "yes")
                })
              : null,
            !isSettled
              ? el("button", {
                  type: "button",
                  class: "btn btn-outline btn-sm",
                  text: "NO Won (+20)",
                  onClick: () => actions.adminSettlePoll && actions.adminSettlePoll(p, "no")
                })
              : null,
            el("button", {
              type: "button",
              class: "btn btn-outline btn-sm",
              text: "Delete",
              onClick: () => actions.adminDeletePoll && actions.adminDeletePoll(p.id)
            })
          ])
        ])
      );
    });
  }
  container.appendChild(pollMgr);
}

export function renderAccount(container, state, actions) {
  if (!state.user) {
    const authCard = el("div", { class: "card card-gold" });

    // Top: Logo + Welcome title
    authCard.appendChild(
      el("div", { class: "auth-brand-top" }, [
        el("img", { src: "/icons/icon-192.png", alt: "GOLDENODDS", class: "auth-logo-img" }),
        el("h2", { class: "section-title", style: { margin: 0 }, text: "Welcome to GoldenOdds" }),
        el("p", { class: "sub", style: { margin: 0, fontSize: "12px" }, text: "Sign in to sync your profile, slips & global rank" })
      ])
    );

    if (state.authError) {
      authCard.appendChild(
        el("p", {
          class: "red",
          style: { fontSize: "12px", fontWeight: "700", marginBottom: "10px", textAlign: "center" },
          text: state.authError
        })
      );
    }
    if (state.authNotice) {
      authCard.appendChild(
        el("p", {
          class: "green",
          style: { fontSize: "12px", fontWeight: "700", marginBottom: "10px", textAlign: "center" },
          text: state.authNotice
        })
      );
    }

    // A) Big White Google Sign-In button
    const googleBtn = el(
      "button",
      {
        type: "button",
        class: "btn-google-white",
        disabled: Boolean(state.authLoading),
        onClick: () => actions.signInWithGoogle()
      },
      [
        state.authLoading && state.authMethodActive === "google"
          ? el("span", { class: "auth-spinner" })
          : el("span", { class: "google-g-badge", text: "G" }),
        el("span", {
          text: state.authLoading && state.authMethodActive === "google"
            ? "Connecting to Google..."
            : "Continue with Google"
        })
      ]
    );
    authCard.appendChild(googleBtn);

    authCard.appendChild(el("div", { class: "auth-divider", text: "OR" }));

    // B) Phone +255 + Invisible reCAPTCHA + 6-box OTP
    if (!state.otpSent) {
      const phoneInput = el("input", {
        class: "input",
        type: "tel",
        id: "phone-tz-input",
        inputmode: "tel",
        placeholder: "7XX XXX XXX",
        value: state.phoneInput || "",
        autocomplete: "tel-national",
        onInput: (e) => actions.setPhoneInput(e.target.value)
      });
      authCard.appendChild(
        el("div", { class: "phone-input-group" }, [
          el("span", { class: "phone-prefix", text: "+255" }),
          phoneInput
        ])
      );
      authCard.appendChild(
        el(
          "button",
          {
            type: "button",
            class: "btn btn-gold",
            style: { width: "100%", marginTop: "8px", minHeight: "48px" },
            disabled: Boolean(state.authLoading),
            onClick: () => actions.sendPhoneOtp(phoneInput.value)
          },
          [
            state.authLoading && state.authMethodActive === "phone"
              ? el("span", { class: "auth-spinner" })
              : null,
            state.authLoading && state.authMethodActive === "phone" ? "Sending OTP..." : "Send OTP"
          ]
        )
      );
    } else {
      authCard.appendChild(
        el("div", {
          class: "sub",
          style: { fontSize: "12px", textAlign: "center", marginBottom: "4px" },
          text: `Enter the 6-digit SMS code sent to ${state.otpPhoneE164 || "+255..."}`
        })
      );

      const otpInputs = [];
      const row = el("div", { class: "otp-box-row" });
      for (let i = 0; i < 6; i++) {
        const box = el("input", {
          class: "otp-box",
          type: "text",
          inputmode: "numeric",
          maxlength: "1",
          id: `otp-digit-${i}`,
          "aria-label": `OTP digit ${i + 1}`,
          value: (state.otpDigits && state.otpDigits[i]) || ""
        });
        box.addEventListener("input", (e) => {
          const digits = String(e.target.value || "").replace(/\D/g, "");
          if (digits.length > 1) {
            for (let k = 0; k < 6; k++) {
              const d = digits[k] || "";
              actions.setOtpDigit(k, d);
              if (otpInputs[k]) otpInputs[k].value = d;
            }
            otpInputs[Math.min(5, digits.length - 1)]?.focus();
            return;
          }
          box.value = digits;
          actions.setOtpDigit(i, digits);
          if (digits && i < 5) otpInputs[i + 1]?.focus();
        });
        box.addEventListener("keydown", (e) => {
          if (e.key === "Backspace" && !box.value && i > 0) {
            otpInputs[i - 1]?.focus();
          }
        });
        box.addEventListener("paste", (e) => {
          const pasted = (e.clipboardData?.getData("text") || "").replace(/\D/g, "").slice(0, 6);
          if (pasted.length > 0) {
            e.preventDefault();
            for (let k = 0; k < 6; k++) {
              const d = pasted[k] || "";
              actions.setOtpDigit(k, d);
              if (otpInputs[k]) otpInputs[k].value = d;
            }
            otpInputs[Math.min(5, pasted.length - 1)]?.focus();
          }
        });
        otpInputs.push(box);
        row.appendChild(box);
      }
      authCard.appendChild(row);

      authCard.appendChild(
        el(
          "button",
          {
            type: "button",
            class: "btn btn-gold",
            style: { width: "100%", minHeight: "48px" },
            disabled: Boolean(state.authLoading),
            onClick: () => actions.verifyPhoneOtp()
          },
          [
            state.authLoading && state.authMethodActive === "otp"
              ? el("span", { class: "auth-spinner" })
              : null,
            state.authLoading && state.authMethodActive === "otp" ? "Verifying..." : "Verify OTP"
          ]
        )
      );

      const cooldown = Number(state.otpResendSeconds || 0);
      authCard.appendChild(
        el("div", { class: "row", style: { justifyContent: "space-between", marginTop: "8px", gap: "8px" } }, [
          el("button", {
            type: "button",
            class: "btn btn-outline btn-sm",
            text: "Change Number",
            onClick: () => actions.resetPhoneOtp()
          }),
          el("button", {
            type: "button",
            class: "btn btn-outline btn-sm",
            disabled: cooldown > 0 || Boolean(state.authLoading),
            text: cooldown > 0 ? `Resend OTP in ${cooldown}s` : "Resend OTP",
            onClick: () => actions.resendPhoneOtp()
          })
        ])
      );
    }

    // Invisible reCAPTCHA mount node
    authCard.appendChild(el("div", { id: "recaptcha-container" }));

    authCard.appendChild(el("div", { class: "auth-divider", text: "OR" }));

    // C) Old Username + Password fallback (DO NOT REMOVE)
    authCard.appendChild(
      el("button", {
        type: "button",
        class: "auth-fallback-link",
        text: state.showUsernameLogin ? "Hide Username + Password Login" : "Login with Username + Password",
        onClick: () => actions.toggleUsernameLogin()
      })
    );

    if (state.showUsernameLogin) {
      authCard.appendChild(
        el("input", {
          class: "input",
          type: "text",
          id: "wa-username",
          placeholder: "Username e.g. testuser1",
          autocomplete: "username",
          autocapitalize: "none",
          autocorrect: "off",
          style: { marginTop: "8px" }
        })
      );
      authCard.appendChild(
        el("input", {
          class: "input",
          type: "password",
          id: "wa-pass",
          placeholder: "Password",
          autocomplete: "current-password"
        })
      );
      authCard.appendChild(
        el("div", { class: "row", style: { gap: "8px", marginTop: "8px" } }, [
          el("button", {
            type: "button",
            class: "btn btn-gold",
            style: { flex: 1, minHeight: "48px" },
            text: "Create Account",
            onClick: () =>
              actions.localCreateAccount(
                document.getElementById("wa-username")?.value || "",
                document.getElementById("wa-pass")?.value || ""
              )
          }),
          el("button", {
            type: "button",
            class: "btn btn-gold",
            style: { flex: 1, minHeight: "48px" },
            text: "Login",
            onClick: () =>
              actions.localLogin(
                document.getElementById("wa-username")?.value || "",
                document.getElementById("wa-pass")?.value || ""
              )
          })
        ])
      );
      authCard.appendChild(
        el("p", {
          class: "sub",
          style: { fontSize: "11px", marginTop: "8px", textAlign: "center" },
          text: "Fallback username account is saved on this phone."
        })
      );
    }

    container.appendChild(authCard);
    return;
  }

  const displayName = state.profile?.username || state.profile?.name || state.user.displayName || state.user.username || "Member";
  const myUid = state.user.uid;
  const myRankIdx = (state.leaderboard || []).findIndex(
    (e) =>
      (myUid && e.id === myUid) ||
      String(e.username || "").toLowerCase() === String(displayName).toLowerCase()
  );
  const myEntry = myRankIdx >= 0 ? state.leaderboard[myRankIdx] : null;
  const slipsCount = Math.max((state.savedSlips || []).length + (state.mySlips || []).length, myEntry?.slips || 0, state.profile?.slips || 0);
  const winsCount = Math.max(myEntry?.wins || 0, state.profile?.wins || 0, (state.mySlips || []).filter((s) => String(s.status || "").toUpperCase() === "WON").length);
  const pointsCount = Math.max(myEntry?.points || 0, state.profile?.points || 0);
  const rankLabel = myRankIdx >= 0 ? `#${myRankIdx + 1}` : "New";
  const authMethod = String(state.user.authMethod || state.profile?.authMethod || (state.user.isLocal ? "username" : "google")).toUpperCase();
  const activeAvatar = state.profilePhoto || state.profile?.photoBase64 || state.profile?.photoURL || state.user.photoURL || "";

  const fileInput = el("input", {
    type: "file",
    accept: "image/*",
    id: "profile-photo-input",
    style: { display: "none" }
  });
  fileInput.addEventListener("change", () => {
    const file = fileInput.files && fileInput.files[0];
    if (file && actions.uploadProfilePhoto) actions.uploadProfilePhoto(file);
    fileInput.value = "";
  });

  const avatarCircle = renderAvatarCircle(displayName, activeAvatar, 84, "profile-pic-circle");
  avatarCircle.addEventListener("click", () => fileInput.click());

  const statsBox = el(
    "div",
    {
      class: "sub-item",
      style: {
        display: "grid",
        gridTemplateColumns: "repeat(4, 1fr)",
        gap: "6px",
        textAlign: "center",
        marginTop: "12px",
        padding: "10px 6px"
      }
    },
    [
      el("div", {}, [el("strong", { style: { display: "block", fontSize: "17px" }, text: String(slipsCount) }), el("span", { class: "sub", style: { fontSize: "11px" }, text: "Slips" })]),
      el("div", {}, [el("strong", { style: { display: "block", fontSize: "17px" }, text: String(winsCount) }), el("span", { class: "sub", style: { fontSize: "11px" }, text: "Wins" })]),
      el("div", {}, [el("strong", { class: "gold", style: { display: "block", fontSize: "17px" }, text: String(pointsCount) }), el("span", { class: "sub", style: { fontSize: "11px" }, text: "Points" })]),
      el("div", {}, [el("strong", { class: myRankIdx >= 0 && myRankIdx < 3 ? "gold" : "", style: { display: "block", fontSize: "17px" }, text: rankLabel }), el("span", { class: "sub", style: { fontSize: "11px" }, text: "Rank" })])
    ]
  );

  container.appendChild(
    el("div", { class: "card card-gold" }, [
      el("div", { style: { display: "flex", flexDirection: "column", alignItems: "center", textAlign: "center" } }, [
        fileInput,
        avatarCircle,
        el("button", {
          type: "button",
          class: "btn-link gold",
          style: { background: "none", border: "none", color: "var(--gold)", fontSize: "12px", fontWeight: "700", marginTop: "6px", cursor: "pointer" },
          text: "Tap to Change",
          onClick: () => fileInput.click()
        }),
        el("h2", { style: { fontSize: "24px", fontWeight: "900", margin: "6px 0 2px" }, text: displayName }),
        el("div", { class: "row-wrap", style: { justifyContent: "center", gap: "6px", marginBottom: "4px" } }, [
          el("span", { class: authMethod === "GOOGLE" ? "badge badge-green" : authMethod === "PHONE" ? "badge badge-gold" : "badge badge-muted", text: authMethod }),
          state.user.phoneNumber || state.profile?.phone
            ? el("span", { class: "sub", style: { fontSize: "11px" }, text: state.user.phoneNumber || state.profile?.phone })
            : null,
          state.user.email || state.profile?.email
            ? el("span", { class: "sub", style: { fontSize: "11px" }, text: state.user.email || state.profile?.email })
            : null
        ]),
        el("div", { class: "sub", style: { fontSize: "12px" }, text: `Member since: ${formatMemberSinceDate(state.profile?.createdAt)}` })
      ]),
      statsBox,
      el("div", { class: "sub", style: { marginTop: "12px", marginBottom: "4px" }, text: "Default Bookmaker" }),
      renderBookieGrid(state.defaultBookie, actions.setDefaultBookie),
      el("div", { class: "row", style: { marginTop: "12px", gap: "8px" } }, [
        el("button", { class: "btn btn-outline", style: { flex: 1 }, text: "My Slips", onClick: () => actions.go("/my-slips") }),
        el("button", { class: "btn btn-gold", style: { flex: 1 }, text: "Logout", onClick: actions.logout })
      ]),
      isAdminUser(state)
        ? el("button", {
            type: "button",
            class: "btn btn-gold",
            id: "account-admin-panel-btn",
            style: { width: "100%", marginTop: "10px", minHeight: "46px", fontWeight: "900" },
            text: "Admin Panel",
            onClick: () => actions.go("/admin")
          })
        : null,
      el("div", { style: { marginTop: "12px", paddingTop: "12px", borderTop: "1px solid var(--border)" } }, [
        el("div", { class: "row", style: { alignItems: "center", justifyContent: "space-between", gap: "8px" } }, [
          el("span", { class: "sub", style: { fontSize: "12px" }, text: "Cloud Sync Diagnostics" }),
          el("button", {
            type: "button",
            class: "btn btn-outline btn-sm",
            id: "debug-sync-btn",
            text: "Debug Sync",
            onClick: () => actions.runDebugSync && actions.runDebugSync()
          })
        ]),
        state.debugSyncResult
          ? el("div", {
              class: "sub-item",
              style: {
                marginTop: "8px",
                padding: "8px 10px",
                fontSize: "12px",
                borderColor: state.debugSyncResult.ok ? "var(--green, #22c55e)" : "var(--red, #ef4444)"
              }
            }, [
              el("div", {}, [el("strong", { text: "My UID: " }), el("span", { text: state.debugSyncResult.uid })]),
              el("div", {}, [el("strong", { text: "Is Logged In? " }), el("span", { text: state.debugSyncResult.loggedIn })]),
              el("div", {
                style: {
                  marginTop: "4px",
                  fontWeight: "700",
                  color: state.debugSyncResult.ok ? "var(--green, #22c55e)" : "var(--red, #ef4444)"
                },
                text: state.debugSyncResult.message
              }),
              el("div", { class: "sub", style: { fontSize: "10px", marginTop: "2px" }, text: `Checked at ${state.debugSyncResult.at}` })
            ])
          : null
      ])
    ])
  );
}

const CHAT_REACTIONS = ["Goal!", "GG", "Solid", "Bold", "Lock"];

export function renderChatPanel({
  scrollId,
  inputId,
  title,
  messages = [],
  onlineCount = 0,
  currentUid = "",
  isAdmin = false,
  canPost = false,
  onSend,
  onReaction,
  onDelete,
  onRequireLogin
}) {
  const panel = el("div", { class: "chat-panel" });

  // Header bar with online count
  panel.appendChild(
    el("div", { class: "chat-header-bar" }, [
      el("strong", { class: "gold", style: { fontSize: "13px", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }, text: title || "Live Chat" }),
      el("span", { class: "badge badge-green", style: { flexShrink: 0 } }, [el("span", { class: "online-dot-inline" }), `${onlineCount} online`])
    ])
  );

  // Scrollable message list
  const scroll = el("div", { class: "chat-scroll", id: scrollId });
  if (!messages.length) {
    scroll.appendChild(
      el("p", {
        class: "sub",
        style: { textAlign: "center", margin: "24px 8px", fontSize: "12px" },
        text: "No messages yet. Start the chat or tap a quick call below."
      })
    );
  } else {
    messages.forEach((msg) => {
      const isMine = Boolean(currentUid) && msg.uid === currentUid;
      const canDel = isMine || isAdmin;
      const trimmed = String(msg.text || "").trim();
      const isReactionOnly = CHAT_REACTIONS.includes(trimmed);
      scroll.appendChild(
        el("div", { class: "chat-msg" + (isMine ? " is-mine" : "") }, [
          renderAvatarCircle(msg.username || "Player", msg.photoURL || "", 30),
          el("div", { class: "chat-msg-body" }, [
            el("div", { class: "chat-msg-meta" }, [
              el("strong", { class: isMine ? "gold" : "", style: { fontSize: "11.5px" }, text: `${msg.username || "Player"}${isMine ? " (You)" : ""}` }),
              el("div", { style: { display: "flex", alignItems: "center", gap: "4px" } }, [
                el("span", { class: "muted", style: { fontSize: "10px" }, text: fmtDate(msg.createdAt || msg.createdAtMs) }),
                canDel
                  ? el("button", {
                      type: "button",
                      class: "chat-del-btn",
                      title: "Delete message",
                      text: "×",
                      onClick: () => onDelete && onDelete(msg.id)
                    })
                  : null
              ])
            ]),
            el("div", { class: "chat-msg-text" + (isReactionOnly ? " is-reaction" : ""), text: trimmed })
          ])
        ])
      );
    });
  }
  panel.appendChild(scroll);

  // Quick reactions row
  panel.appendChild(
    el(
      "div",
      { class: "chat-reactions-row" },
      CHAT_REACTIONS.map((emoji) =>
        el("button", {
          type: "button",
          class: "chat-react-btn",
          title: `React ${emoji}`,
          text: emoji,
          onClick: () => {
            if (!canPost) return onRequireLogin && onRequireLogin();
            onReaction && onReaction(emoji);
          }
        })
      )
    )
  );

  // Input + Send (200 char max, no empty messages)
  if (!canPost) {
    panel.appendChild(
      el("button", {
        type: "button",
        class: "btn btn-gold btn-sm",
        style: { width: "100%", minHeight: "44px" },
        text: "Sign in with Google or Phone OTP to Chat",
        onClick: () => onRequireLogin && onRequireLogin()
      })
    );
  } else {
    const input = el("input", {
      type: "text",
      id: inputId,
      class: "input",
      maxlength: "200",
      placeholder: "Say something..."
    });
    const submit = () => {
      const val = String(input.value || "").trim();
      if (!val) {
        showToast("Type a message first.");
        return;
      }
      input.value = "";
      onSend && onSend(val.slice(0, 200));
    };
    input.addEventListener("keydown", (e) => {
      if (e.key === "Enter") {
        e.preventDefault();
        submit();
      }
    });
    panel.appendChild(
      el("div", { class: "chat-input-row" }, [
        input,
        el("button", {
          type: "button",
          class: "btn btn-gold btn-sm",
          style: { minHeight: "44px", padding: "0 16px", flexShrink: 0 },
          text: "Send",
          onClick: submit
        })
      ])
    );
  }

  return panel;
}

export function renderPollsSection(state, actions) {
  const wrap = el("div", { id: "home-polls-section" });
  const polls = Array.isArray(state.polls) ? state.polls : [];
  const myUid = state.user?.uid || "";

  if (polls.length === 0) {
    wrap.appendChild(
      el("div", { class: "poll-card" }, [
        el("div", { class: "row", style: { alignItems: "center", justifyContent: "space-between", gap: "8px" } }, [
          el("span", { class: "badge badge-gold", text: "LIVE POLL · +20 PTS" }),
          el("span", { class: "badge badge-muted", text: "SOON" })
        ]),
        el("div", { style: { fontSize: "14px", fontWeight: "800", marginTop: "8px" }, text: "Daily match polls coming up!" }),
        el("p", { class: "sub", style: { fontSize: "12px", margin: "4px 0 0" }, text: "Vote YES or NO on big matches — correct voters earn +20 leaderboard points when the match ends." })
      ])
    );
    return wrap;
  }

  polls.slice(0, 3).forEach((poll) => {
    const yesArr = Array.isArray(poll.yes) ? poll.yes : [];
    const noArr = Array.isArray(poll.no) ? poll.no : [];
    const total = yesArr.length + noArr.length;
    const yesPct = total > 0 ? Math.round((yesArr.length / total) * 100) : 50;
    const noPct = total > 0 ? 100 - yesPct : 50;
    const votedYes = Boolean(myUid) && yesArr.includes(myUid);
    const votedNo = Boolean(myUid) && noArr.includes(myUid);
    const hasVoted = votedYes || votedNo;
    const isSettled = poll.status === "settled";

    const card = el("div", { class: "poll-card" }, [
      el("div", { class: "row", style: { alignItems: "center", justifyContent: "space-between", gap: "6px" } }, [
        el("span", { class: isSettled ? "badge badge-green" : "badge badge-gold", text: isSettled ? `SETTLED: ${(poll.winner || "").toUpperCase()} WON` : "LIVE POLL · +20 PTS" }),
        el("span", { class: "sub", style: { fontSize: "11px" }, text: `${total} vote${total === 1 ? "" : "s"}` })
      ]),
      el("div", { style: { fontSize: "15px", fontWeight: "900", marginTop: "8px", lineHeight: "1.35" }, text: poll.question }),
      el("div", { class: "poll-btn-row" }, [
        el("button", {
          type: "button",
          class: "poll-vote-btn yes" + (votedYes ? " picked" : ""),
          disabled: isSettled || hasVoted,
          text: `YES${votedYes ? "" : ""}${hasVoted || isSettled ? ` · ${yesPct}%` : ""}`,
          onClick: () => actions.votePoll && actions.votePoll(poll, "yes")
        }),
        el("button", {
          type: "button",
          class: "poll-vote-btn no" + (votedNo ? " picked" : ""),
          disabled: isSettled || hasVoted,
          text: `NO${votedNo ? "" : ""}${hasVoted || isSettled ? ` · ${noPct}%` : ""}`,
          onClick: () => actions.votePoll && actions.votePoll(poll, "no")
        })
      ]),
      el("div", { class: "poll-bar-track" }, [
        el("div", { class: "poll-bar-yes", style: { width: `${yesPct}%` } }),
        el("div", { class: "poll-bar-no", style: { width: `${noPct}%` } })
      ]),
      el("div", { class: "poll-stats-row" }, [
        el("span", { class: "green", text: `YES ${yesPct}% (${yesArr.length})` }),
        el("span", { class: "muted", style: { fontSize: "10.5px" }, text: isSettled ? "Winners got +20 pts" : hasVoted ? "Vote locked" : "Vote once" }),
        el("span", { class: "red", text: `NO ${noPct}% (${noArr.length})` })
      ])
    ]);
    wrap.appendChild(card);
  });
  return wrap;
}

export function renderBattles(container, state, actions) {
  const battles = Array.isArray(state.battles) ? state.battles : [];
  const activeId = state.activeBattleId || "";
  const activeBattle = activeId ? battles.find((b) => b.id === activeId) : null;
  const myUid = state.user?.uid || "";
  const admin = isAdminUser(state);

  // Detail view for a specific battle
  if (activeBattle) {
    const members = Array.isArray(activeBattle.members) ? activeBattle.members : [];
    const memberMeta = activeBattle.memberMeta || {};
    const isMember = Boolean(myUid) && members.includes(myUid);
    const isCreator = Boolean(myUid) && activeBattle.creatorUid === myUid;
    const slips = Array.isArray(state.activeBattleSlips) ? state.activeBattleSlips : [];
    const mySlipCount = slips.filter((s) => s.uid === myUid).length;
    const maxSlips = Number(activeBattle.entrySlips) || 5;
    const inviteUrl = `${location.origin}/battles/${encodeURIComponent(activeBattle.id)}`;
    const tab = state.battleTab === "chat" ? "chat" : state.battleTab === "slips" ? "slips" : "ranking";
    const battleEnded = activeBattle.status === "ended";

    container.appendChild(
      el("div", { class: "battle-hero-card" }, [
        el("div", { class: "row", style: { alignItems: "center", justifyContent: "space-between", gap: "8px" } }, [
          el("button", { type: "button", class: "btn btn-outline btn-sm", text: "← All Battles", onClick: () => actions.go("/battles") }),
          el("span", { class: battleEnded ? "badge badge-muted" : "badge badge-green", text: battleEnded ? "ENDED" : "ACTIVE" })
        ]),
        el("h2", { class: "section-title gold", style: { marginTop: "10px", marginBottom: "2px", display: "inline-flex", alignItems: "center", gap: "8px" } }, [
          icon("swords", 19, "#FFC107"),
          activeBattle.name
        ]),
        el("div", { class: "battle-meta-grid" }, [
          el("div", { class: "battle-meta-pill" }, [
            el("div", { class: "gold", style: { fontWeight: "900", fontSize: "15px" }, text: String(members.length) }),
            el("div", { class: "muted", style: { fontSize: "10px" }, text: "Members" })
          ]),
          el("div", { class: "battle-meta-pill" }, [
            el("div", { style: { fontWeight: "900", fontSize: "15px" }, text: `${maxSlips} slips` }),
            el("div", { class: "muted", style: { fontSize: "10px" }, text: "Entry Cap" })
          ]),
          el("div", { class: "battle-meta-pill" }, [
            el("div", { style: { fontWeight: "900", fontSize: "12px" }, text: activeBattle.endsAt ? String(activeBattle.endsAt).slice(0, 10) : "Open" }),
            el("div", { class: "muted", style: { fontSize: "10px" }, text: "Ends" })
          ])
        ]),
        el("div", { class: "battle-invite-box" }, [
          el("span", { class: "sub", style: { flex: 1, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", fontSize: "11px" }, text: inviteUrl }),
          el("button", {
            type: "button",
            class: "btn btn-gold btn-sm",
            text: "Copy Invite",
            onClick: () => actions.copyBattleInvite && actions.copyBattleInvite(activeBattle.id)
          })
        ]),
        !isMember && !battleEnded
          ? el("button", {
              type: "button",
              class: "btn btn-gold",
              style: { width: "100%", marginTop: "10px", minHeight: "46px" },
              onClick: () => actions.joinBattle && actions.joinBattle(activeBattle.id)
            }, [icon("swords", 16, "#000000"), "Join This Battle"])
          : null,
        (isCreator || admin) && !battleEnded
          ? el("button", {
              type: "button",
              class: "btn btn-outline btn-sm",
              style: { width: "100%", marginTop: "8px" },
              text: "End Battle & Lock Ranking",
              onClick: () => actions.endBattle && actions.endBattle(activeBattle.id)
            })
          : null
      ])
    );

    // Tabs: Ranking | Slips | Chat
    container.appendChild(
      el("div", { style: { display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: "6px", marginBottom: "10px" } }, [
        el("button", { type: "button", class: "detail-tab-btn" + (tab === "ranking" ? " active" : ""), onClick: () => actions.setBattleTab && actions.setBattleTab("ranking") }, [icon("trophy", 14, tab === "ranking" ? "#FFC107" : "#9CA3AF"), "Ranking"]),
        el("button", { type: "button", class: "detail-tab-btn" + (tab === "slips" ? " active" : ""), onClick: () => actions.setBattleTab && actions.setBattleTab("slips") }, [icon("ticket", 14, tab === "slips" ? "#FFC107" : "#9CA3AF"), `Slips (${slips.length})`]),
        el("button", { type: "button", class: "detail-tab-btn" + (tab === "chat" ? " active" : ""), onClick: () => actions.setBattleTab && actions.setBattleTab("chat") }, [icon("messageCircle", 14, tab === "chat" ? "#FFC107" : "#9CA3AF"), `Chat (${(state.battleChatMessages || []).length})`])
      ])
    );

    if (tab === "ranking") {
      // Auto-calculate ranking from won slips
      const boardMap = new Map();
      members.forEach((uid) => {
        const meta = memberMeta[uid] || {};
        boardMap.set(uid, { uid, username: meta.username || "Tipster", photoURL: meta.photoURL || "", points: 0, wins: 0, slips: 0 });
      });
      slips.forEach((s) => {
        const entry = boardMap.get(s.uid) || { uid: s.uid, username: s.username || "Tipster", photoURL: s.photoURL || "", points: 0, wins: 0, slips: 0 };
        entry.slips += 1;
        if (s.username && entry.username === "Tipster") entry.username = s.username;
        if (s.photoURL && !entry.photoURL) entry.photoURL = s.photoURL;
        if (String(s.status || "").toLowerCase() === "won") {
          entry.wins += 1;
          entry.points += Math.max(10, Math.round((Number(s.totalOdds) || 1) * 10));
        }
        boardMap.set(s.uid, entry);
      });
      const ranking = Array.from(boardMap.values()).sort((a, b) => b.points - a.points || b.wins - a.wins);

      const rankCard = el("div", { class: "card" }, [
        el("h3", { class: "card-title gold", style: { margin: "0 0 6px" }, text: "Battle Ranking" }),
        el("p", { class: "sub", style: { fontSize: "11.5px", margin: "0 0 6px" }, text: "Points are auto-calculated from won battle slips (odds × 10, min 10 pts)." })
      ]);
      if (ranking.length === 0) {
        rankCard.appendChild(el("p", { class: "sub", text: "No members yet — copy the invite link to challenge friends!" }));
      } else {
        ranking.forEach((r, idx) => {
          rankCard.appendChild(
            el("div", { class: "battle-rank-row" + (idx === 0 ? " is-top" : "") }, [
              el("strong", { class: idx < 3 ? "gold" : "", text: `#${idx + 1}` }),
              renderAvatarCircle(r.username, r.photoURL, 32),
              el("div", { style: { minWidth: 0 } }, [
                el("strong", { style: { display: "block", fontSize: "13px", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }, text: `${r.username}${r.uid === myUid ? " (You)" : ""}` }),
                el("span", { class: "sub", style: { fontSize: "11px" }, text: `${r.wins} wins · ${r.slips}/${maxSlips} slips` })
              ]),
              el("strong", { class: "gold", text: `${r.points}` }),
              el("span", { class: "muted", style: { fontSize: "10px" }, text: "pts" })
            ])
          );
        });
      }
      container.appendChild(rankCard);
    } else if (tab === "slips") {
      // Post Battle Slip form
      if (isMember && !battleEnded) {
        const draft = state.battleSlipDraft || {};
        const canAddMore = mySlipCount < maxSlips;
        container.appendChild(
          el("div", { class: "card" }, [
            el("div", { class: "row", style: { justifyContent: "space-between", alignItems: "center", marginBottom: "6px" } }, [
              el("h3", { class: "card-title gold", style: { margin: 0 }, text: "Post Battle Slip" }),
              el("span", { class: "badge badge-gold", text: `${mySlipCount}/${maxSlips} used` })
            ]),
            canAddMore
              ? el("div", { style: { display: "flex", flexDirection: "column", gap: "8px" } }, [
                  el("input", {
                    type: "text",
                    class: "input",
                    id: "battle-slip-title",
                    maxlength: "120",
                    placeholder: "e.g. Arsenal Win + Over 1.5 Goals",
                    value: draft.title || "",
                    onInput: (e) => actions.setBattleSlipDraftField && actions.setBattleSlipDraftField("title", e.target.value)
                  }),
                  el("input", {
                    type: "number",
                    step: "0.01",
                    min: "1.01",
                    class: "input",
                    id: "battle-slip-odds",
                    placeholder: "Total odds (e.g. 2.45)",
                    value: draft.totalOdds || "",
                    onInput: (e) => actions.setBattleSlipDraftField && actions.setBattleSlipDraftField("totalOdds", e.target.value)
                  }),
                  el("button", {
                    type: "button",
                    class: "btn btn-gold",
                    style: { minHeight: "44px" },
                    text: "Submit Slip to Battle",
                    onClick: () => actions.postBattleSlip && actions.postBattleSlip(activeBattle.id)
                  })
                ])
              : el("p", { class: "sub", style: { margin: 0 }, text: `You have posted all ${maxSlips} allowed slips in this battle.` })
          ])
        );
      }

      const slipsCard = el("div", { class: "card" }, [
        el("h3", { class: "card-title", style: { margin: "0 0 8px" }, text: `Battle Slips (${slips.length})` })
      ]);
      if (slips.length === 0) {
        slipsCard.appendChild(el("p", { class: "sub", text: "No slips posted in this battle yet." }));
      } else {
        slips.forEach((s) => {
          const st = String(s.status || "pending").toLowerCase();
          const canSettle = (s.uid === myUid || admin) && st === "pending";
          slipsCard.appendChild(
            el("div", { class: "sub-item", style: { marginBottom: "8px", padding: "10px" } }, [
              el("div", { class: "row", style: { justifyContent: "space-between", alignItems: "center", gap: "6px" } }, [
                el("strong", { style: { fontSize: "13px" }, text: `${s.username || "Tipster"} · ${fmtOdds(s.totalOdds)}x` }),
                el("span", { class: badgeClass(st.toUpperCase()), text: st.toUpperCase() })
              ]),
              el("div", { class: "sub", style: { fontSize: "12px", marginTop: "4px" }, text: s.title }),
              canSettle
                ? el("div", { class: "row", style: { gap: "6px", marginTop: "8px" } }, [
                    el("button", { type: "button", class: "btn btn-gold btn-sm", text: "Mark WON", onClick: () => actions.updateBattleSlipStatus && actions.updateBattleSlipStatus(activeBattle.id, s, "won") }),
                    el("button", { type: "button", class: "btn btn-outline btn-sm", text: "Mark LOST", onClick: () => actions.updateBattleSlipStatus && actions.updateBattleSlipStatus(activeBattle.id, s, "lost") })
                  ])
                : null
            ])
          );
        });
      }
      container.appendChild(slipsCard);
    } else {
      container.appendChild(
        renderChatPanel({
          scrollId: "battle-chat-scroll",
          inputId: "battle-chat-input",
          title: `${activeBattle.name} Chat`,
          messages: state.battleChatMessages || [],
          onlineCount: getOnlineProfiles(state).length,
          currentUid: myUid,
          isAdmin: admin,
          canPost: Boolean(state.user && !state.user.isLocal),
          onSend: (txt) => actions.sendBattleChatMessage && actions.sendBattleChatMessage(txt),
          onReaction: (emoji) => actions.sendBattleChatMessage && actions.sendBattleChatMessage(emoji),
          onDelete: (msgId) => actions.deleteBattleChatMessage && actions.deleteBattleChatMessage(msgId),
          onRequireLogin: () => actions.go("/account")
        })
      );
    }
    return;
  }

  // Lobby view: list all battles + Create Battle form
  const draft = state.battleDraft || {};
  container.appendChild(
    el("div", { class: "battle-hero-card" }, [
      el("div", { class: "row", style: { alignItems: "center", justifyContent: "space-between", gap: "8px", flexWrap: "wrap" } }, [
        el("div", { style: { flex: 1, minWidth: "180px" } }, [
          el("span", { class: "badge badge-gold", text: "HEAD-TO-HEAD" }),
          el("h2", { class: "section-title", style: { marginTop: "6px", marginBottom: "2px", display: "inline-flex", alignItems: "center", gap: "8px" } }, [icon("swords", 19, "#FFC107"), "Tipster Battles"]),
          el("p", { class: "sub", style: { margin: 0 }, text: "Challenge friends with 5 slips, auto-scored leaderboard, invite link & live battle chat." })
        ]),
        el("button", {
          type: "button",
          class: state.showCreateBattleForm ? "btn btn-outline" : "btn btn-gold",
          style: { minHeight: "44px" },
          text: state.showCreateBattleForm ? "Close" : "Create Battle",
          onClick: () => actions.toggleCreateBattleForm && actions.toggleCreateBattleForm()
        })
      ])
    ])
  );

  if (state.showCreateBattleForm) {
    container.appendChild(
      el("div", { class: "card" }, [
        el("h3", { class: "card-title gold", style: { margin: "0 0 8px" }, text: "Create New Battle" }),
        el("label", { class: "sub", for: "battle-name-input", text: "Battle Name" }),
        el("input", {
          type: "text",
          class: "input",
          id: "battle-name-input",
          maxlength: "80",
          placeholder: "e.g. Weekend EPL Showdown",
          value: draft.name || "",
          onInput: (e) => actions.setBattleDraftField && actions.setBattleDraftField("name", e.target.value)
        }),
        el("label", { class: "sub", for: "battle-end-input", style: { display: "block", marginTop: "8px" }, text: "End Date" }),
        el("input", {
          type: "date",
          class: "input",
          id: "battle-end-input",
          value: draft.endsAt || "",
          onInput: (e) => actions.setBattleDraftField && actions.setBattleDraftField("endsAt", e.target.value)
        }),
        el("div", { class: "sub-item", style: { marginTop: "8px", fontSize: "12px" }, text: "Entry Rule: 5 slips per member · Points auto-calculated from winning slips · Shareable invite link generated immediately." }),
        el("button", {
          type: "button",
          class: "btn btn-gold",
          style: { width: "100%", marginTop: "10px", minHeight: "46px" },
          onClick: () => actions.createBattle && actions.createBattle()
        }, [icon("swords", 16, "#000000"), "Launch Battle"])
      ])
    );
  }

  if (battles.length === 0) {
    container.appendChild(
      el("div", { class: "card", style: { textAlign: "center", padding: "24px 16px" } }, [
        el("h3", { class: "card-title gold", text: "No Tipster Battles yet" }),
        el("p", { class: "sub", text: "Tap Create Battle to start a 5-slip showdown and share the invite link with friends." })
      ])
    );
    return;
  }

  battles.forEach((b) => {
    const members = Array.isArray(b.members) ? b.members : [];
    const isMember = Boolean(myUid) && members.includes(myUid);
    const isEnded = b.status === "ended";
    container.appendChild(
      el("div", { class: "card" }, [
        el("div", { class: "row", style: { alignItems: "center", justifyContent: "space-between", gap: "8px" } }, [
          el("div", { style: { flex: 1, minWidth: 0 } }, [
            el("strong", { style: { fontSize: "15px", display: "inline-flex", alignItems: "center", gap: "6px" } }, [icon("swords", 15, "#FFC107"), b.name]),
            el("div", { class: "sub", style: { fontSize: "11.5px", marginTop: "2px" }, text: `${members.length} members · Entry: ${b.entrySlips || 5} slips · Ends ${b.endsAt ? String(b.endsAt).slice(0, 10) : "Open"}` })
          ]),
          el("span", { class: isEnded ? "badge badge-muted" : "badge badge-green", text: isEnded ? "ENDED" : "ACTIVE" })
        ]),
        el("div", { class: "row", style: { gap: "6px", marginTop: "10px" } }, [
          el("button", {
            type: "button",
            class: "btn btn-gold btn-sm",
            style: { flex: 1, minHeight: "42px" },
            text: isMember ? "Open Battle" : "View / Join",
            onClick: () => actions.openBattle && actions.openBattle(b.id)
          }),
          el("button", {
            type: "button",
            class: "btn btn-outline btn-sm",
            style: { minHeight: "42px" },
            text: "Copy Link",
            onClick: () => actions.copyBattleInvite && actions.copyBattleInvite(b.id)
          })
        ])
      ])
    );
  });
}
