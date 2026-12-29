// Pure safe-DOM UI renderers for all GOLDENODDS Web & PWA screens.
import { ADMIN_EMAILS, BOOKIES, eatTodayLabel, findBookie, MORE_AFRICA_LEAGUES } from "./config.js";
import { clear, copyText, el, fmtDate, fmtOdds, fmtTzs, openExternal, showToast } from "./dom.js";
import { groupMatchesByLeague } from "./live-feed.js";
import { CONVERT_TARGETS } from "./slip-service.js";

function badgeClass(status) {
  const s = String(status || "").toUpperCase();
  if (s === "WON" || s === "ONLINE" || s === "SYNCED") return "badge badge-green";
  if (s === "LOST" || s === "LIVE" || s === "HT" || s === "OFFLINE") return "badge badge-red";
  if (s === "FOUNDER" || s === "ADMIN" || s === "TODAY") return "badge badge-gold";
  return "badge badge-muted";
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

export function renderHome(container, state, actions) {
  // Hero Paste Slip Banner
  container.appendChild(
    el("div", { class: "card card-gold" }, [
      el("div", { class: "row" }, [
        el("span", { class: "badge badge-gold", text: "GOLDENODDS WEB + PWA" }),
        el("span", { class: state.user ? "badge badge-green" : "badge badge-muted", text: state.user ? "SYNCED" : "GUEST" })
      ]),
      el("h2", { class: "section-title", style: { marginTop: "8px" }, text: "Read the Game. Beat the Odds." }),
      el("p", { class: "sub", text: "Same account, slips, live scores, and My Acca as the Android app. Paste a slip link or build an accumulator below." }),
      el("div", { class: "row", style: { marginTop: "10px" } }, [
        el("button", { class: "btn btn-gold", text: "PASTE SLIP / WEKA CODE", onClick: () => actions.go("/paste-slip") }),
        el("button", { class: "btn btn-outline", text: "CONVERT CODE", onClick: () => actions.go("/converter") })
      ])
    ])
  );

  // Live Strip
  const liveNow = [...state.liveMatches.filter((m) => m.status === "LIVE" || m.status === "HT"), ...state.liveMatches.filter((m) => m.status === "UPCOMING")].slice(0, 3);
  if (liveNow.length > 0) {
    const strip = el("div", { class: "card" }, [
      el("div", { class: "row" }, [
        el("h3", { class: "card-title", text: "Live & Upcoming" }),
        el("button", { class: "btn btn-outline btn-sm", text: "All Live", onClick: () => actions.go("/live") })
      ])
    ]);
    liveNow.forEach((m) => strip.appendChild(renderMatchRow(m, state, actions, true)));
    container.appendChild(strip);
  }

  // Slip of the Day
  const sotd = state.publicSlips.find((s) => s.isSlipOfDay) || state.publicSlips[0];
  if (sotd) container.appendChild(renderSlipCard(sotd, state, actions, true));

  // Search & Filter Pills
  container.appendChild(
    el("input", {
      class: "input",
      id: "home-search",
      type: "search",
      placeholder: "Search teams, tipsters, or slips...",
      value: state.homeSearch,
      onInput: (e) => actions.setHomeSearch(e.target.value)
    })
  );

  const q = state.homeSearch.trim().toLowerCase();
  const upcoming = state.publicSlips.filter((s) => {
    if (sotd && s.id === sotd.id) return false;
    if (s.approved === false) return false;
    if (!q) return true;
    return `${s.title} ${s.tipsterName}`.toLowerCase().includes(q);
  });

  if (upcoming.length === 0 && !sotd) {
    container.appendChild(
      el("div", { class: "card" }, [
        el("h3", { class: "card-title", text: "Upcoming Slips" }),
        el("p", { class: "sub", text: "New slips will appear here live as soon as tipsters publish." })
      ])
    );
  } else {
    upcoming.slice(0, 12).forEach((s) => container.appendChild(renderSlipCard(s, state, actions, false)));
  }
}

function renderMatchRow(m, state, actions, compact = false) {
  const box = el("div", { class: "sub-item" });
  const scoreTxt = m.homeScore !== null && m.awayScore !== null ? `${m.homeScore} - ${m.awayScore}` : m.kickoffEat;
  box.appendChild(
    el("div", { class: "row" }, [
      el("div", {}, [
        el("div", { style: { fontSize: "13px", fontWeight: "800" }, text: `${m.homeName} vs ${m.awayName}` }),
        el("div", { class: "sub", text: `${m.leagueName} · ${m.minute || m.kickoffEat}` })
      ]),
      el("div", { style: { textAlign: "right" } }, [
        el("span", { class: badgeClass(m.status), text: m.status === "LIVE" ? `LIVE ${m.minute}` : m.status }),
        el("div", { class: "gold", style: { fontWeight: "900", fontSize: "13px", marginTop: "3px" }, text: scoreTxt })
      ])
    ])
  );

  const toggle = (market, selection, odds) =>
    actions.toggleLeg({
      id: `${m.fixtureId}_${market}_${selection}`.replace(/\s+/g, "_"),
      fixtureId: m.fixtureId,
      matchLabel: `${m.homeName} vs ${m.awayName}`,
      league: m.leagueName,
      market,
      selection,
      odds,
      kickoff: m.kickoffEat
    });
  const isSel = (market, sel) => state.legs.some((l) => l.id === `${m.fixtureId}_${market}_${sel}`.replace(/\s+/g, "_"));

  box.appendChild(
    el("div", { class: "odds-grid" }, [
      oddsBtn("1", m.odds.o1, isSel("1X2", "1"), () => toggle("1X2", "1", m.odds.o1)),
      oddsBtn("X", m.odds.ox, isSel("1X2", "X"), () => toggle("1X2", "X", m.odds.ox)),
      oddsBtn("2", m.odds.o2, isSel("1X2", "2"), () => toggle("1X2", "2", m.odds.o2))
    ])
  );

  if (!compact) {
    box.appendChild(
      el("div", { class: "odds-grid-2" }, [
        oddsBtn("Over 2.5", m.odds.over25, isSel("O/U 2.5", "Over 2.5"), () => toggle("O/U 2.5", "Over 2.5", m.odds.over25)),
        oddsBtn("Under 2.5", m.odds.under25, isSel("O/U 2.5", "Under 2.5"), () => toggle("O/U 2.5", "Under 2.5", m.odds.under25)),
        oddsBtn("BTTS Yes", m.odds.bttsYes, isSel("BTTS", "Yes"), () => toggle("BTTS", "Yes", m.odds.bttsYes)),
        oddsBtn("BTTS No", m.odds.bttsNo, isSel("BTTS", "No"), () => toggle("BTTS", "No", m.odds.bttsNo))
      ])
    );
    box.appendChild(el("div", { class: "sub", style: { fontSize: "10px", marginTop: "4px" }, text: "Indicative odds for accumulator planning" }));
  }
  return box;
}

export function renderLive(container, state, actions) {
  container.appendChild(
    el("div", { class: "card card-gold" }, [
      el("div", { class: "row" }, [
        el("h2", { class: "section-title", text: "Live Stats" }),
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
        placeholder: "Search team or league...",
        value: state.liveSearch,
        style: { marginBottom: "6px" },
        onInput: (e) => actions.setLiveSearch(e.target.value)
      }),
      el("div", { class: "sub", text: state.liveUpdatedAt ? `Updated ${fmtDate(state.liveUpdatedAt)}${state.liveOffline ? " · Offline Cache" : " · Auto-refresh 30s"}` : "Loading live matches..." })
    ])
  );

  if (state.liveOffline) {
    container.appendChild(el("div", { class: "offline-banner", text: "Offline — showing cached live fixtures" }));
  }

  const allGroups = groupMatchesByLeague(state.liveMatches);
  const pillNames = ["All", ...allGroups.map((g) => g.league).filter((l) => !MORE_AFRICA_LEAGUES.includes(l))];
  if (allGroups.some((g) => MORE_AFRICA_LEAGUES.includes(g.league))) pillNames.push("More Africa");

  container.appendChild(
    el(
      "div",
      { class: "pill-scroll", style: { marginBottom: "8px" } },
      pillNames.map((name) =>
        el("button", {
          class: "pill" + (state.liveLeagueFilter === name ? " active" : ""),
          text: name === "Tanzania Premier League" ? "TZ Tanzania" : name,
          onClick: () => actions.setLiveLeague(name)
        })
      )
    )
  );

  const q = state.liveSearch.trim().toLowerCase();
  const filteredGroups = allGroups
    .filter((g) => {
      if (state.liveLeagueFilter === "All") return true;
      if (state.liveLeagueFilter === "More Africa") return MORE_AFRICA_LEAGUES.includes(g.league);
      return g.league === state.liveLeagueFilter;
    })
    .map((g) => ({
      ...g,
      matches: g.matches.filter((m) => !q || `${m.homeName} ${m.awayName} ${m.leagueName}`.toLowerCase().includes(q))
    }))
    .filter((g) => g.matches.length > 0);

  if (filteredGroups.length === 0) {
    container.appendChild(el("div", { class: "card" }, [el("p", { class: "sub", text: state.liveLoading ? "Fetching matches..." : "No matches found for this filter." })]));
    return;
  }

  filteredGroups.forEach((g) => {
    const card = el("div", { class: "card" }, [
      el("div", { class: "row" }, [
        el("h3", { class: "card-title gold", text: g.league === "Tanzania Premier League" ? "TZ Tanzania Premier League" : g.league }),
        el("span", { class: "badge badge-muted", text: `${g.matches.length}` })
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

export function renderTipsters(container, state, actions) {
  const lb = Array.isArray(state.leaderboard) ? state.leaderboard.slice(0, 10) : [];
  const isGlobal = state.leaderboardSource === "global";

  const lbCard = el("div", { class: "card card-gold" }, [
    el("div", { class: "row", style: { justifyContent: "space-between", alignItems: "center", gap: "8px", flexWrap: "wrap" } }, [
      el("div", {}, [
        el("div", { class: "row-wrap", style: { alignItems: "center", gap: "8px" } }, [
          el("h2", { class: "section-title", style: { margin: 0 }, text: "Global Leaderboard (Top 10)" }),
          el("span", {
            class: isGlobal ? "badge badge-won" : "badge badge-pending",
            text: isGlobal ? "GLOBAL" : "LOCAL CACHE"
          })
        ]),
        el("p", {
          class: "sub",
          style: { marginTop: "4px" },
          text: isGlobal
            ? "Shared Top 10 winners across all players, sorted by points."
            : "Showing saved local rankings while offline or syncing."
        })
      ]),
      el("button", {
        class: "btn btn-outline btn-sm",
        text: state.leaderboardLoading ? "Loading..." : "Refresh",
        disabled: Boolean(state.leaderboardLoading),
        onClick: () => actions.refreshLeaderboard && actions.refreshLeaderboard()
      })
    ])
  ]);

  if (lb.length === 0) {
    lbCard.appendChild(
      el("div", { class: "sub-item", style: { marginTop: "10px" } }, [
        el("p", {
          class: "sub",
          text: state.leaderboardLoading
            ? "Loading global rankings..."
            : "No winners ranked yet. Save a winning slip or mark a slip WON to claim #1!"
        })
      ])
    );
  } else {
    const headerRow = el(
      "div",
      {
        class: "sub-item",
        style: {
          display: "grid",
          gridTemplateColumns: "48px 1fr 78px 56px",
          gap: "8px",
          alignItems: "center",
          fontSize: "11px",
          textTransform: "uppercase",
          letterSpacing: "0.04em",
          opacity: "0.75",
          marginTop: "10px",
          paddingBottom: "6px"
        }
      },
      [
        el("span", { text: "Rank" }),
        el("span", { text: "Username" }),
        el("span", { style: { textAlign: "right" }, text: "Points" }),
        el("span", { style: { textAlign: "right" }, text: "Wins" })
      ]
    );
    lbCard.appendChild(headerRow);

    lb.forEach((entry, idx) => {
      const rankNum = idx + 1;
      const isMe =
        state.user &&
        String(entry.username || "").toLowerCase() ===
          String(state.profile?.name || state.user.displayName || state.user.username || "").toLowerCase();
      lbCard.appendChild(
        el(
          "div",
          {
            class: "sub-item",
            style: {
              display: "grid",
              gridTemplateColumns: "48px 1fr 78px 56px",
              gap: "8px",
              alignItems: "center",
              borderColor: isMe ? "rgba(245, 197, 24, 0.55)" : undefined
            }
          },
          [
            el("strong", { class: rankNum <= 3 ? "gold" : "", text: `#${rankNum}` }),
            el("strong", {
              style: { overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" },
              text: `${entry.username || "Player"}${isMe ? " (You)" : ""}`
            }),
            el("strong", {
              class: "gold",
              style: { textAlign: "right", fontVariantNumeric: "tabular-nums" },
              text: String(Math.max(0, Math.round(Number(entry.points) || 0)))
            }),
            el("span", {
              class: "sub",
              style: { textAlign: "right", fontVariantNumeric: "tabular-nums" },
              text: String(Math.max(0, Math.round(Number(entry.wins) || 0)))
            })
          ]
        )
      );
    });
  }
  container.appendChild(lbCard);

  container.appendChild(
    el("div", { class: "card" }, [
      el("h2", { class: "section-title", text: "Tipsters & Ranks" }),
      el("p", { class: "sub", text: "Founding tipsters, statistical model, and Human Challengers ranked by ROI. Follows sync live with Android." }),
      !state.user
        ? el("div", { class: "row", style: { marginTop: "8px", justifyContent: "space-between", alignItems: "center", gap: "8px" } }, [
            el("span", { class: "sub gold", text: "Login to save winning slips & climb the leaderboard" }),
            el("button", { class: "btn btn-gold btn-sm", text: "Login", onClick: () => actions.go("/account") })
          ])
        : null
    ])
  );
  const list = [...state.tipsters].sort((a, b) => Number(b.roi || 0) - Number(a.roi || 0));
  if (list.length === 0) {
    container.appendChild(el("div", { class: "card" }, [el("p", { class: "sub", text: "Tipster rankings will load here shortly." })]));
    return;
  }
  list.forEach((t, idx) => {
    const isFollowing = state.followedTipsters.some((f) => f.tipsterId === t.id);
    container.appendChild(
      el("div", { class: "card row" }, [
        el("div", {}, [
          el("div", { class: "row-wrap" }, [
            el("strong", { class: "gold", text: `#${idx + 1}` }),
            el("strong", { text: t.name || "Tipster" }),
            el("span", { class: badgeClass(t.isFounder ? "FOUNDER" : t.isAi ? "TODAY" : ""), text: t.badge || (t.isAi ? "AI" : "PRO") })
          ]),
          el("div", { class: "sub", text: `ROI ${Number(t.roi || 0).toFixed(1)}% · Hit ${t.hitRate || 0}% · ${t.won || 0}/${t.settled || 0} won · Streak ${t.streak || "-"}` })
        ]),
        el("button", {
          class: isFollowing ? "btn btn-outline btn-sm" : "btn btn-gold btn-sm",
          text: isFollowing ? "Following" : "Follow",
          onClick: () => actions.toggleFollowTipster(t.id, t.name)
        })
      ])
    );
  });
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
  state.savedAccas.forEach((a) =>
    accaCard.appendChild(
      el("div", { class: "sub-item row" }, [
        el("div", {}, [
          el("strong", { text: `${a.title} · ${fmtOdds(a.totalOdds)}x` }),
          el("div", { class: "sub", text: `${(a.legs || []).length} legs · ${fmtTzs(a.stakeTzs)} · ${a.bookmaker}` })
        ]),
        el("div", { class: "row" }, [
          el("button", { class: "btn btn-gold btn-sm", text: "Load", onClick: () => actions.loadSavedAcca(a) }),
          el("button", { class: "btn btn-outline btn-sm", text: "X", onClick: () => actions.deleteSavedAcca(a.id) })
        ])
      ])
    )
  );
  if (state.savedAccas.length === 0) accaCard.appendChild(el("p", { class: "sub", text: "No saved accas yet." }));
  container.appendChild(accaCard);

  // Published Slips
  const pubCard = el("div", { class: "card" }, [el("h3", { class: "card-title", text: `Published Slips (${state.mySlips.length})` })]);
  state.mySlips.forEach((s) => {
    const isPending = String(s.status || "PENDING").toUpperCase() === "PENDING";
    pubCard.appendChild(
      el("div", { class: "sub-item row", style: { gap: "8px", alignItems: "center" } }, [
        el("div", {}, [
          el("strong", { text: s.title }),
          el("div", { class: "sub", text: `${fmtOdds(s.totalOdds)}x` })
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
  if (state.mySlips.length === 0) pubCard.appendChild(el("p", { class: "sub", text: "No published slips yet." }));
  container.appendChild(pubCard);

  // Saved Pasted Slips
  const savedCard = el("div", { class: "card" }, [el("h3", { class: "card-title", text: `Saved Pasted Slips (${state.savedSlips.length})` })]);
  state.savedSlips.forEach((s) =>
    savedCard.appendChild(
      el("div", { class: "sub-item row" }, [
        el("div", {}, [el("strong", { text: `${s.bookmakerName} · ${s.code}` }), el("div", { class: "sub", text: `${(s.legs || []).length} legs · ${fmtOdds(s.totalOdds)}x` })]),
        el("button", { class: "btn btn-gold btn-sm", text: "View", onClick: () => actions.openSavedSlip(s.bookmakerName, s.code) })
      ])
    )
  );
  if (state.savedSlips.length === 0) savedCard.appendChild(el("p", { class: "sub", text: "No saved pasted slips yet." }));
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
        el("h2", { class: "section-title", text: "Compose Slip" }),
        el("p", { class: "sub", text: "Sign in to publish slips directly to both Web and Android feeds." }),
        el("button", { class: "btn btn-gold", style: { marginTop: "10px" }, text: "Sign In", onClick: () => actions.go("/account") })
      ])
    );
    return;
  }

  const isAdmin = ADMIN_EMAILS.has(String(state.user.email || "").toLowerCase()) && state.user.emailVerified;
  container.appendChild(
    el("div", { class: "card card-gold" }, [
      el("h2", { class: "section-title", text: "Compose & Publish Slip" }),
      el("input", { class: "input", placeholder: "Slip title e.g. Weekend Value 3-Fold", id: "comp-title" }),
      el("input", { class: "input", placeholder: "Home team", id: "comp-home" }),
      el("input", { class: "input", placeholder: "Away team", id: "comp-away" }),
      el("input", { class: "input", placeholder: "League e.g. Tanzania Premier League", id: "comp-league" }),
      el("div", { class: "row" }, [
        el("input", { class: "input", placeholder: "Market e.g. 1X2", value: "1X2", id: "comp-market" }),
        el("input", { class: "input", placeholder: "Pick e.g. 1", id: "comp-pick" }),
        el("input", { class: "input", type: "number", step: "0.01", placeholder: "Odds", value: "1.95", id: "comp-odds" })
      ]),
      el("input", { class: "input", placeholder: "SportyBet TZ booking code (optional)", id: "comp-code-sb" }),
      isAdmin
        ? el("label", { class: "row-wrap sub", style: { marginBottom: "10px" } }, [
            el("input", { type: "checkbox", id: "comp-sotd" }),
            "Mark as Slip of the Day"
          ])
        : null,
      el("button", {
        class: "btn btn-gold",
        text: "Publish Slip to Android & Web",
        onClick: () => {
          const title = document.getElementById("comp-title").value.trim() || "GOLDENODDS Slip";
          const home = document.getElementById("comp-home").value.trim();
          const away = document.getElementById("comp-away").value.trim();
          const league = document.getElementById("comp-league").value.trim() || "Football";
          const market = document.getElementById("comp-market").value.trim() || "1X2";
          const pick = document.getElementById("comp-pick").value.trim() || "1";
          const odds = Math.max(1.01, Number(document.getElementById("comp-odds").value) || 1.5);
          const codeSb = document.getElementById("comp-code-sb").value.trim().toUpperCase();
          const isSotd = Boolean(document.getElementById("comp-sotd")?.checked);
          if (!home || !away) return showToast("Enter both home and away teams.");
          actions.publishSlip({ title, home, away, league, market, pick, odds, codeSb, isSotd });
        }
      })
    ])
  );
}

export function renderAdminSystem(container, state, actions) {
  const isAdmin = state.user && state.user.emailVerified && ADMIN_EMAILS.has(String(state.user.email || "").toLowerCase());
  if (!isAdmin) {
    container.appendChild(el("div", { class: "card" }, [el("h2", { class: "card-title red", text: "Access Restricted" }), el("p", { class: "sub", text: "Founder account required." })]));
    return;
  }
  const m = state.systemMetrics || {};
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
}

export function renderAccount(container, state, actions) {
  if (!state.user) {
    if (state.useLocalAuth) {
      const authCard = el("div", { class: "card card-gold" });
      authCard.appendChild(el("h2", { class: "section-title", text: "GOLDENODDS Account" }));
      authCard.appendChild(el("p", { class: "sub", text: "Create a username and password to save your slips and track activity." }));
      if (state.authError) authCard.appendChild(el("p", { class: "red", style: { fontSize: "12px", fontWeight: "700", marginTop: "8px" }, text: state.authError }));
      if (state.authNotice) authCard.appendChild(el("p", { class: "green", style: { fontSize: "12px", fontWeight: "700", marginTop: "8px" }, text: state.authNotice }));

      authCard.appendChild(
        el("input", {
          class: "input",
          type: "text",
          id: "wa-username",
          placeholder: "Username",
          autocomplete: "username",
          autocapitalize: "none",
          autocorrect: "off",
          style: { marginTop: "12px" }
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
            class: "btn btn-gold",
            style: { flex: 1 },
            text: "Create Account",
            onClick: () =>
              actions.localCreateAccount(
                document.getElementById("wa-username")?.value || "",
                document.getElementById("wa-pass")?.value || ""
              )
          }),
          el("button", {
            class: "btn btn-outline",
            style: { flex: 1 },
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
          style: { fontSize: "11px", marginTop: "10px", textAlign: "center" },
          text: "Account is saved on this phone only. If you change phone, create again."
        })
      );
      container.appendChild(authCard);
      return;
    }

    const isSignup = state.authTab === "signup";
    const authCard = el("div", { class: "card card-gold" });
    authCard.appendChild(el("h2", { class: "section-title", text: "GOLDENODDS One Account" }));
    authCard.appendChild(el("p", { class: "sub", text: "Same account across Android, Web & iOS. Login with Email or Google — fast & easy." }));
    authCard.appendChild(
      el("div", { class: "tabs", style: { marginTop: "12px" } }, [
        ["login", "Sign In"],
        ["signup", "Create Account"]
      ].map(([k, lbl]) =>
        el("button", {
          class: "tab-btn" + ((isSignup ? "signup" : "login") === k ? " active" : ""),
          text: lbl,
          onClick: () => actions.setAuthTab(k)
        })
      ))
    );
    authCard.appendChild(
      el("label", { class: "row-wrap sub", style: { marginBottom: "6px", cursor: "pointer" } }, [
        el("input", { type: "checkbox", checked: state.ageOk, onChange: (e) => actions.setAgeOk(e.target.checked) }),
        "I confirm I am 18 years or older"
      ])
    );
    authCard.appendChild(
      el("label", { class: "row-wrap sub", style: { marginBottom: "10px", cursor: "pointer" } }, [
        el("input", { type: "checkbox", checked: state.stayLoggedIn !== false, onChange: (e) => actions.setStayLoggedIn(e.target.checked) }),
        "Stay Logged In"
      ])
    );
    if (state.authError) authCard.appendChild(el("p", { class: "red", style: { fontSize: "12px", fontWeight: "700" }, text: state.authError }));
    if (state.authNotice) authCard.appendChild(el("p", { class: "green", style: { fontSize: "12px", fontWeight: "700" }, text: state.authNotice }));

    if (isSignup) {
      authCard.appendChild(el("input", { class: "input", type: "text", id: "wa-name", placeholder: "Your Name", autocomplete: "name" }));
    }
    authCard.appendChild(el("input", { class: "input", type: "email", id: "wa-email", placeholder: "Email address", autocomplete: "email" }));
    authCard.appendChild(el("input", { class: "input", type: "password", id: "wa-pass", placeholder: "Password (6+ chars)", autocomplete: isSignup ? "new-password" : "current-password" }));

    if (isSignup) {
      authCard.appendChild(
        el("button", {
          class: "btn btn-gold",
          text: "Create Account & Sign In",
          onClick: () =>
            actions.emailRegister(
              document.getElementById("wa-email").value,
              document.getElementById("wa-pass").value,
              document.getElementById("wa-name")?.value || ""
            )
        })
      );
    } else {
      authCard.appendChild(
        el("button", {
          class: "btn btn-gold",
          text: "Sign In",
          onClick: () => actions.emailLogin(document.getElementById("wa-email").value, document.getElementById("wa-pass").value)
        })
      );
      authCard.appendChild(
        el("button", {
          class: "btn btn-outline btn-sm",
          style: { marginTop: "8px" },
          text: "Forgot?",
          onClick: () => actions.emailReset(document.getElementById("wa-email").value)
        })
      );
    }

    authCard.appendChild(el("div", { style: { borderTop: "1px solid #222", marginTop: "14px", paddingTop: "12px" } }, [
      el("button", {
        class: "btn btn-outline",
        disabled: Boolean(state.googleLoading),
        text: state.googleLoading ? "Redirecting to Google..." : "Continue with Google",
        onClick: actions.googleLogin
      })
    ]));
    container.appendChild(authCard);
    return;
  }

  const displayName = state.profile?.name || state.user.displayName || state.user.username || (state.user.email ? state.user.email.split("@")[0] : "Member");
  const isAdmin = !state.user.isLocal && state.user.emailVerified && ADMIN_EMAILS.has(String(state.user.email || "").toLowerCase());
  container.appendChild(
    el("div", { class: "card card-gold" }, [
      el("div", { class: "row" }, [
        el("div", {}, [
          el("h2", { class: "card-title", text: `Welcome, ${displayName}` }),
          el("div", { class: "sub", text: state.user.isLocal ? "Account saved on this phone" : (state.profile?.email || state.user.email || "") })
        ]),
        el("span", { class: badgeClass(state.user.isLocal ? "TODAY" : "SYNCED"), text: state.user.isLocal ? "LOCAL" : (state.profile?.role || "USER").toUpperCase() })
      ]),
      el("div", { class: "sub", style: { marginTop: "10px", marginBottom: "4px" }, text: "Default Bookmaker" }),
      renderBookieGrid(state.defaultBookie, actions.setDefaultBookie),
      el("div", { class: "row", style: { marginTop: "12px" } }, [
        el("button", { class: "btn btn-outline", text: "My Slips", onClick: () => actions.go("/my-slips") }),
        el("button", { class: "btn btn-gold", text: "Logout", onClick: actions.logout })
      ]),
      isAdmin ? el("button", { class: "btn btn-outline", style: { marginTop: "8px" }, text: "System Status (Admin)", onClick: () => actions.go("/admin/system") }) : null
    ])
  );

  if (state.user.isLocal) return;

  // Linked Devices (cloud accounts only)
  const devCard = el("div", { class: "card card-gold" }, [
    el("div", { class: "row" }, [
      el("h3", { class: "card-title gold", text: `Logged-In Devices (${state.devices.length})` }),
      el("span", { class: "badge badge-green", text: "SYNCED" })
    ])
  ]);
  state.devices.forEach((d) => {
    const isCur = d.deviceId === state.deviceId;
    devCard.appendChild(
      el("div", { class: "sub-item row" }, [
        el("div", {}, [
          el("strong", { text: `${d.deviceName}${isCur ? " (This device)" : ""}` }),
          el("div", { class: "sub", text: `${String(d.platform || "web").toUpperCase()} · ${fmtDate(d.lastActiveAt)}` })
        ]),
        !isCur ? el("button", { class: "btn btn-danger btn-sm", text: "Log out", onClick: () => actions.revokeDevice(d.deviceId) }) : null
      ])
    );
  });
  if (state.devices.filter((d) => d.deviceId !== state.deviceId).length > 0) {
    devCard.appendChild(el("button", { class: "btn btn-danger", style: { marginTop: "10px" }, text: "Log Out All Other Devices", onClick: actions.revokeOtherDevices }));
  }
  container.appendChild(devCard);
}
