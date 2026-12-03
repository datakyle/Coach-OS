/* Sub Packages. Named five-man groups for game situations (under 2 minutes,
   free throws, rebounds, press break, a stop). Board is open to anyone on the
   device. Edit needs the Coach OS password (the same sign-in as the sidebar).
   Roster names and lineups live in this browser (key cc.subs.v1). Signed in,
   they also sync to the account as one record in the "subs" collection, the
   same way plays and practices do. They are never written to the repo, because
   the repo is public. The selected package stays per device (cc.subs.active.v1)
   so a tap on the Board never counts as an edit. */
window.Subs = (function () {
  "use strict";

  var KEY = "cc.subs.v1", ACT = "cc.subs.active.v1";
  var POS = ["PG", "SG", "SF", "PF", "C", "G", "F", "Flex"];
  var $ = function (id) { return document.getElementById(id); };

  function uid() { return Math.random().toString(36).slice(2, 9); }
  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }

  /* ---------- starting data ---------- */
  function defaults() {
    var roster = [], i;
    for (i = 1; i <= 8; i++) roster.push({ id: "p" + i, name: "Player " + i });
    function pk(name, when, definition, rows) {
      return {
        id: uid(), name: name, when: when, definition: definition,
        slots: rows.map(function (r, n) { return { pos: ["PG", "SG", "SF", "PF", "C"][n], pid: r[0], role: r[1] }; })
      };
    }
    return {
      roster: roster,
      packages: [
        pk("Under 2 Min", "Close game, last 2 minutes",
          "Best decision makers and free throw shooters. Protect the ball, use the clock, make them foul us, and convert at the line.",
          [["p1", "Ball handler, runs the clock"], ["p2", "Closer, attacks or shoots"], ["p3", "Inbounder, safe outlet"], ["p4", "Smart passer, screener"], ["p5", "Outlet, hits free throws"]]),
        pk("Free Throw", "Leading late, they are fouling",
          "Five best free throw shooters. Everyone can handle the ball and finish at the line.",
          [["p1", "Primary ball handler"], ["p2", "Spot up, ready to shoot"], ["p3", "Space the floor"], ["p6", "Get open vs. pressure"], ["p5", "Seal and receive"]]),
        pk("Rebound", "Opponent free throw or must-have board",
          "Biggest and strongest on the floor. Box out first, then go get the ball.",
          [["p6", "Long guard rebounder"], ["p7", "Crash from the wing"], ["p3", "Box out, then chase"], ["p4", "Strong side box out"], ["p5", "Anchor, secure it high"]]),
        pk("Press Break", "Facing a full court press",
          "Ball handlers and passers. Spread out, cut to the ball, never dribble into a trap.",
          [["p1", "Inbound, first outlet"], ["p2", "Middle, safety valve"], ["p8", "Sideline outlet"], ["p3", "Deep cut, long pass"], ["p5", "Flash to the middle"]]),
        pk("Lockdown D", "Need a stop",
          "Best defenders. Talk, stay in your stance, take away the easy basket.",
          [["p6", "Pick up full court"], ["p2", "Stay in front, no gaps"], ["p7", "Deny the wing"], ["p4", "Help and rotate"], ["p5", "Protect the rim"]])
      ]
    };
  }

  /* ---------- storage ---------- */
  function valid(o) {
    return !!o && Array.isArray(o.roster) && Array.isArray(o.packages) &&
      o.packages.every(function (p) { return p && Array.isArray(p.slots); });
  }
  function fix(o) { return o; }
  function ensureActive() {
    var ok = S.packages.some(function (p) { return p.id === active; });
    if (!ok) active = S.packages.length ? S.packages[0].id : null;
  }
  function load() {
    try {
      var raw = localStorage.getItem(KEY);
      if (raw) { var o = JSON.parse(raw); if (valid(o)) return fix(o); }
    } catch (e) {}
    return fix(defaults());
  }
  function save() { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) {} }
  /* An edit: stamp it so sync knows which device saved last, then sync. */
  function touch() {
    S.updated = Date.now();
    save();
    if (engine && !engine.writing && window.Sync) window.Sync.soon();
  }

  var S = null, active = null, engine = null, view = "board", openIds = {}, armed = null, armT = null, root = null;

  function unlocked() { return !!(window.Cloud && window.Cloud.isCoach()); }
  function player(pid) {
    for (var i = 0; i < S.roster.length; i++) if (S.roster[i].id === pid) return S.roster[i];
    return null;
  }
  function pkg(id) {
    for (var i = 0; i < S.packages.length; i++) if (S.packages[i].id === id) return S.packages[i];
    return null;
  }
  function dupIds(p) {
    var seen = {}, dups = {};
    p.slots.forEach(function (s) { if (s.pid) { if (seen[s.pid]) dups[s.pid] = true; seen[s.pid] = true; } });
    return dups;
  }

  /* ---------- board ---------- */
  function board() {
    var cur = pkg(active);
    var chips = S.packages.map(function (p) {
      return '<button class="sbchip' + (p.id === active ? " on" : "") + '" data-a="pick" data-id="' + p.id + '">' +
        "<b>" + esc(p.name) + "</b><span>" + esc(p.when) + "</span></button>";
    }).join("");
    var out = '<div class="sbchips">' + chips + "</div>";
    if (!cur) return out + '<div class="panel"><p class="note">No packages yet. Open Edit to add one.</p></div>';
    var dups = dupIds(cur), used = {};
    var slots = cur.slots.map(function (s) {
      var pl = player(s.pid);
      if (s.pid) used[s.pid] = true;
      return '<div class="sbslot' + (pl ? "" : " empty") + (pl && dups[s.pid] ? " dup" : "") + '">' +
        '<div class="sbpos">' + esc(s.pos) + "</div><div>" +
        '<div class="sbwho">' + (pl ? esc(pl.name) : "Empty") + "</div>" +
        (s.role ? '<div class="sbrole">' + esc(s.role) + "</div>" : "") + "</div></div>";
    }).join("");
    var bench = S.roster.filter(function (p) { return !used[p.id]; }).map(function (p) {
      return "<span>" + esc(p.name) + "</span>";
    }).join("");
    return out + '<div class="panel sbmain"><div class="sbtitle"><h2>' + esc(cur.name) + "</h2>" +
      '<div class="sbwhen">' + esc(cur.when) + "</div></div>" +
      (cur.definition ? '<p class="sbdef">' + esc(cur.definition) + "</p>" : "") +
      "<h3>On the floor</h3>" + slots +
      (Object.keys(dups).length ? '<p class="sbwarn">A player is listed twice here. Fix it in Edit.</p>' : "") +
      "<h3>Bench</h3>" + '<div class="sbbench">' + (bench || "<span>Nobody</span>") + "</div></div>";
  }

  /* ---------- edit ---------- */
  function playerOptions(sel) {
    return '<option value="">Empty</option>' + S.roster.map(function (p) {
      return '<option value="' + p.id + '"' + (p.id === sel ? " selected" : "") + ">" + esc(p.name) + "</option>";
    }).join("");
  }
  function posOptions(sel) {
    return POS.map(function (x) { return "<option" + (x === sel ? " selected" : "") + ">" + x + "</option>"; }).join("");
  }
  function lockCard() {
    var cloud = window.Cloud, can = cloud && cloud.ready();
    return '<div class="panel sblock"><h3>Edit is locked</h3>' +
      '<p class="note">Saving names and lineups needs the Coach OS password.' +
      (can ? "" : " Team sign-in is not set up yet. See SETUP.md.") + "</p>" +
      (can ? '<button class="btn primary" data-a="unlock">Enter password</button>' : "") + "</div>";
  }
  function edit() {
    if (!unlocked()) return lockCard();
    var out = '<div class="panel"><h3>Roster</h3>';
    S.roster.forEach(function (p, i) {
      out += '<div class="sbrrow"><span class="sbnum">' + (i + 1) + "</span>" +
        '<input type="text" class="sbin" data-f="rname" data-id="' + p.id + '" value="' + esc(p.name) + '" aria-label="Player ' + (i + 1) + ' name">' +
        '<button class="btn sm danger" data-a="delplayer" data-id="' + p.id + '" aria-label="Remove player">X</button></div>';
    });
    out += '<button class="btn sm" data-a="addplayer">Add player</button>' +
      '<p class="note">Removing a player clears them from any package they were in.</p></div>';

    out += '<div class="panel"><h3>Packages</h3>';
    S.packages.forEach(function (p, pi) {
      var dups = dupIds(p), delKey = "del" + p.id;
      out += '<details class="sbpkg" data-id="' + p.id + '"' + (openIds[p.id] ? " open" : "") + "><summary>" +
        esc(p.name) + ' <span class="sbwhen">' + esc(p.when) + "</span></summary>" +
        '<div class="field"><label>Package name</label><input type="text" data-f="pname" data-id="' + p.id + '" value="' + esc(p.name) + '"></div>' +
        '<div class="field"><label>When to use it</label><input type="text" data-f="pwhen" data-id="' + p.id + '" value="' + esc(p.when) + '"></div>' +
        '<div class="field"><label>Quick definition</label><textarea class="sbin" data-f="pdef" data-id="' + p.id + '">' + esc(p.definition) + "</textarea></div>" +
        '<h3 style="margin-top:12px">Five on the floor</h3>';
      p.slots.forEach(function (s, i) {
        out += '<div class="sbed">' +
          '<select class="sbin" data-f="spos" data-id="' + p.id + '" data-i="' + i + '" aria-label="Position">' + posOptions(s.pos) + "</select>" +
          '<select class="sbin" data-f="splayer" data-id="' + p.id + '" data-i="' + i + '" aria-label="Player">' + playerOptions(s.pid) + "</select>" +
          '<input type="text" class="sbin sbrolein" data-f="srole" data-id="' + p.id + '" data-i="' + i + '" placeholder="Role" value="' + esc(s.role) + '"></div>';
      });
      if (Object.keys(dups).length) out += '<p class="sbwarn">A player is listed twice in this package.</p>';
      out += '<div class="row" style="margin-top:12px">' +
        '<button class="btn sm" data-a="up" data-id="' + p.id + '"' + (pi === 0 ? " disabled" : "") + ">Move up</button>" +
        '<button class="btn sm" data-a="down" data-id="' + p.id + '"' + (pi === S.packages.length - 1 ? " disabled" : "") + ">Move down</button>" +
        '<button class="btn sm" data-a="dup" data-id="' + p.id + '">Duplicate</button>' +
        '<button class="btn sm danger' + (armed === delKey ? " on" : "") + '" data-a="delpkg" data-id="' + p.id + '">' +
        (armed === delKey ? "Tap again to delete" : "Delete") + "</button></div></details>";
    });
    out += '<button class="btn primary" data-a="addpkg" style="margin-top:6px">Add package</button></div>';

    out += '<details class="panel"><summary>Backup</summary>' +
      '<p class="note" style="margin-top:0">Names and lineups live in this browser. Copy them out now and then, or to move them to another device.</p>' +
      '<div class="row"><button class="btn sm" data-a="export">Copy all</button>' +
      '<button class="btn sm" data-a="import">Paste in</button>' +
      '<button class="btn sm danger' + (armed === "reset" ? " on" : "") + '" data-a="reset">' +
      (armed === "reset" ? "Tap again to reset" : "Reset to presets") + "</button></div>" +
      '<textarea id="sbio" class="sbin" spellcheck="false" placeholder="Copy all puts your data here. To restore it on another device, paste here and hit Paste in."></textarea></details>';
    return out;
  }

  /* ---------- render ---------- */
  function render() {
    var segs = document.querySelectorAll("#subsSeg button"), i;
    for (i = 0; i < segs.length; i++) segs[i].classList.toggle("on", segs[i].getAttribute("data-sv") === view);
    $("subsBody").innerHTML = view === "board" ? board() : edit();
  }
  function arm(key) {
    armed = key; clearTimeout(armT);
    armT = setTimeout(function () { armed = null; if (view === "edit") render(); }, 3000);
    render();
  }
  function disarm() { armed = null; clearTimeout(armT); }
  function toast(m) { if (window.CC) window.CC.toast(m); }
  function blankSlots() { return ["PG", "SG", "SF", "PF", "C"].map(function (x) { return { pos: x, pid: "", role: "" }; }); }
  function move(id, dir) {
    var i = S.packages.indexOf(pkg(id)), j = i + dir, t;
    if (i < 0 || j < 0 || j >= S.packages.length) return;
    t = S.packages[i]; S.packages[i] = S.packages[j]; S.packages[j] = t;
  }

  /* ---------- events ---------- */
  function onClick(e) {
    var b = e.target.closest ? e.target.closest("[data-a]") : null;
    if (!b || b.disabled) return;
    var a = b.getAttribute("data-a"), id = b.getAttribute("data-id");
    if (a === "pick") { active = id; try { localStorage.setItem(ACT, id); } catch (err) {} render(); return; }
    if (a === "unlock") { if (window.CC) window.CC.signIn(); return; }
    if (!unlocked()) { render(); return; }   /* every change below needs the password */

    if (a === "addplayer") { S.roster.push({ id: uid(), name: "Player " + (S.roster.length + 1) }); touch(); render(); return; }
    if (a === "delplayer") {
      if (S.roster.length <= 5) { toast("Keep at least 5 players."); return; }
      S.roster = S.roster.filter(function (p) { return p.id !== id; });
      S.packages.forEach(function (p) { p.slots.forEach(function (s) { if (s.pid === id) s.pid = ""; }); });
      touch(); render(); return;
    }
    if (a === "addpkg") {
      var n = { id: uid(), name: "New Package", when: "Situation", definition: "", slots: blankSlots() };
      S.packages.push(n); openIds[n.id] = true; ensureActive(); touch(); render(); return;
    }
    if (a === "dup") {
      var src = pkg(id), copy = JSON.parse(JSON.stringify(src));
      copy.id = uid(); copy.name = src.name + " copy";
      S.packages.splice(S.packages.indexOf(src) + 1, 0, copy); openIds[copy.id] = true; touch(); render(); return;
    }
    if (a === "delpkg") {
      if (armed !== "del" + id) { arm("del" + id); return; }
      disarm(); S.packages = S.packages.filter(function (p) { return p.id !== id; }); ensureActive(); touch(); render(); return;
    }
    if (a === "up") { move(id, -1); touch(); render(); return; }
    if (a === "down") { move(id, 1); touch(); render(); return; }
    if (a === "export") {
      var box = $("sbio"); box.value = JSON.stringify(S, null, 2); box.focus(); box.select();
      try { navigator.clipboard.writeText(box.value).then(function () { toast("Copied."); }, function () { toast("Select the text and copy it."); }); }
      catch (err) { toast("Select the text and copy it."); }
      return;
    }
    if (a === "import") {
      try {
        var o = JSON.parse($("sbio").value);
        if (!valid(o)) throw new Error("bad");
        S = fix(o); ensureActive(); touch(); render(); toast("Loaded.");
      } catch (err) { toast("That data did not load."); }
      return;
    }
    if (a === "reset") {
      if (armed !== "reset") { arm("reset"); return; }
      disarm(); S = fix(defaults()); openIds = {}; ensureActive(); touch(); render(); toast("Back to presets."); return;
    }
  }

  function onInput(e) {
    var t = e.target, f = t.getAttribute && t.getAttribute("data-f");
    if (!f || !unlocked()) return;
    var id = t.getAttribute("data-id");
    if (f === "rname") {
      var pl = player(id); if (!pl) return;
      pl.name = t.value;
      var opts = root.querySelectorAll('select[data-f="splayer"] option[value="' + id + '"]'), k;
      for (k = 0; k < opts.length; k++) opts[k].textContent = t.value;
    } else {
      var p = pkg(id); if (!p) return;
      if (f === "pname") p.name = t.value;
      else if (f === "pwhen") p.when = t.value;
      else if (f === "pdef") p.definition = t.value;
      else if (f === "srole") p.slots[+t.getAttribute("data-i")].role = t.value;
    }
    touch();
  }

  function onChange(e) {
    var t = e.target, f = t.getAttribute && t.getAttribute("data-f");
    if ((f !== "spos" && f !== "splayer") || !unlocked()) return;
    var p = pkg(t.getAttribute("data-id")); if (!p) return;
    var s = p.slots[+t.getAttribute("data-i")];
    if (f === "spos") s.pos = t.value; else s.pid = t.value;
    touch(); render();
  }

  function onToggle(e) {
    var d = e.target;
    if (d && d.classList && d.classList.contains("sbpkg")) {
      if (d.open) openIds[d.getAttribute("data-id")] = true; else delete openIds[d.getAttribute("data-id")];
    }
  }

  function syncLine() {
    var el = $("subsSync");
    if (el && engine) el.textContent = window.Sync.describe(engine);
  }

  function init() {
    S = load();
    try { active = localStorage.getItem(ACT); } catch (e) { active = null; }
    ensureActive();
    root = $("page-subs");
    /* One record holds the whole setup. A device that never edited has no
       `updated`, so the account's copy always wins over untouched presets. */
    engine = window.Sync.engine({
      coll: "subs",
      key: function () { return "lineups"; },
      name: function () { return "Sub packages"; },
      read: function () { return [S]; },
      write: function (arr) {
        if (!arr || !arr[0] || !valid(arr[0])) return;
        S = fix(arr[0]); save(); ensureActive();
        var f = document.activeElement;
        if (!(f && root.contains(f) && /^(INPUT|TEXTAREA|SELECT)$/.test(f.tagName))) render();
      }
    });
    window.Sync.onChange(syncLine);
    root.addEventListener("click", onClick);
    root.addEventListener("input", onInput);
    root.addEventListener("change", onChange);
    root.addEventListener("toggle", onToggle, true);
    var segs = document.querySelectorAll("#subsSeg button"), i;
    for (i = 0; i < segs.length; i++) {
      segs[i].onclick = function () { view = this.getAttribute("data-sv"); disarm(); render(); window.scrollTo(0, 0); };
    }
    render();
    syncLine();
  }

  /* Called when team sign-in changes, so Edit locks or unlocks right away. */
  function refresh() { if (root) { render(); syncLine(); } }

  return { init: init, refresh: refresh };
})();
