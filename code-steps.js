// "Build it" mode for the colored code boxes.
// Each step lights up the lines I would write next in an interview, in the order I would build them.
// One panel at the bottom of the screen shows what I would say, with Back and Next under it.
(function () {
  var boxes = document.querySelectorAll(".code-text");
  if (!boxes.length) return;

  var sheet = document.createElement("div");
  sheet.className = "build-sheet";
  sheet.innerHTML =
    '<div class="bs-head"><span class="bs-step"></span>' +
    '<button type="button" class="bs-close" aria-label="Close">&#10005;</button></div>' +
    '<div class="bs-track"><i></i></div>' +
    '<div class="bs-text"></div>' +
    '<div class="bs-nav"><button type="button" class="bs-back">Back</button>' +
    '<button type="button" class="bs-next">Next</button></div>';
  document.body.appendChild(sheet);
  var stepLabel = sheet.querySelector(".bs-step"), fill = sheet.querySelector(".bs-track i"),
      text = sheet.querySelector(".bs-text"), back = sheet.querySelector(".bs-back"),
      next = sheet.querySelector(".bs-next"), close = sheet.querySelector(".bs-close");

  var active = null, steps = [], cur = 0, inView = false, timer = null;
  // on wide screens the panel sits beside the code instead of floating over it
  var wide = window.matchMedia("(min-width: 1000px)");
  function docked() { return sheet.classList.contains("docked"); }

  // plain lines become paragraphs, and lines starting with "* " become a bullet list.
  // `name` shows as code, and a bullet that starts with "name:" gets that name in bold.
  function format(t) {
    var esc = function (s) {
      s = s.replace(/&/g, "&amp;").replace(/</g, "&lt;");
      return s.replace(/`([^`]+)`/g, "<code>$1</code>");
    };
    var label = function (s) {
      var m = s.match(/^([\w.\[\]()'$` ]{1,24}):\s(.*)$/);
      return m ? "<b>" + esc(m[1]) + ":</b> " + esc(m[2]) : esc(s);
    };
    var out = "", list = false;
    t.split("\n").forEach(function (line) {
      if (line.indexOf("* ") === 0) {
        if (!list) { out += "<ul>"; list = true; }
        out += "<li>" + label(line.slice(2)) + "</li>";
      } else {
        if (list) { out += "</ul>"; list = false; }
        if (line.trim()) out += "<p>" + esc(line) + "</p>";
      }
    });
    return out + (list ? "</ul>" : "");
  }

  // "10-12,15" becomes [10, 11, 12, 15]
  function lines(spec) {
    var out = [];
    spec.split(",").forEach(function (part) {
      if (!part) return;
      var ab = part.split("-"), a = +ab[0], b = +(ab[1] || ab[0]);
      for (var i = a; i <= b; i++) out.push(i);
    });
    return out;
  }

  // Every code box is also an editor (code-edit.js), so the learner may type in it at any time.
  // Each step lights up lines of the lesson's own code, so when the learner has typed in the box,
  // the next step puts the lesson's code back before it lights anything up.
  function original(box) { if (window.CodeEdit) window.CodeEdit.reset(box); }

  function show(scroll) {
    original(active);
    var now = lines(steps[cur].lines), before = [];
    for (var k = 0; k < cur; k++) before = before.concat(lines(steps[k].lines));
    // only a last step without code is the summary that shows the whole solution
    var summary = now.length === 0 && cur === steps.length - 1;
    active.classList.toggle("summary", summary);
    active.querySelectorAll("[data-l]").forEach(function (el) {
      var l = +el.dataset.l;
      el.classList.toggle("on", now.indexOf(l) >= 0);
      el.classList.toggle("built", before.indexOf(l) >= 0);
    });
    stepLabel.textContent = summary ? "Wrap up" : "Step " + (cur + 1) + " of " + steps.length;
    fill.style.width = ((cur + 1) / steps.length * 100) + "%";
    back.disabled = cur === 0;
    next.textContent = cur === steps.length - 1 ? "Done" : "Next";

    // only the words fade, so the panel itself stays still
    text.classList.add("out");
    clearTimeout(timer);
    timer = setTimeout(function () {
      text.innerHTML = format(steps[cur].say);
      text.classList.remove("out");
      pad();
      dock();
      if (scroll) place();
    }, 140);
  }

  // leave enough room under the page so the last lines can scroll above the panel
  function pad() {
    var old = active && !active.classList.contains("v2");
    document.body.style.paddingBottom = old && inView && !docked() ? (sheet.offsetHeight + 40) + "px" : "";
  }

  // scroll so the lit lines sit between the top menu and the panel
  function place() {
    var lit = active.querySelectorAll(".ln.on, .note-row.on");
    if (!lit.length) return;
    var top = lit[0].getBoundingClientRect().top;
    var bottom = lit[lit.length - 1].getBoundingClientRect().bottom;
    var room = docked() ? window.innerHeight : sheet.getBoundingClientRect().top;
    if (top < 90 || bottom > room - 16) {
      window.scrollTo({ top: top + window.scrollY - 96, behavior: "smooth" });
    }
  }

  function update() {
    var on = !!active && inView && !active.classList.contains("v2");
    sheet.classList.toggle("shown", on);
    pad();
    dock();
  }

  // on wide screens, keep the panel to the right of the code box, below the top menu,
  // and never past the bottom of the code box
  function dock() {
    if (!active || !docked()) return;
    var r = active.getBoundingClientRect();
    var top = Math.min(Math.max(r.top, 90), r.bottom - sheet.offsetHeight);
    sheet.style.left = (r.right + 20) + "px";
    sheet.style.top = Math.max(top, r.top) + "px";
  }
  window.addEventListener("scroll", dock, { passive: true });
  window.addEventListener("resize", dock);

  function stop() {
    if (!active) return;
    var box = active;
    original(box);
    box.classList.remove("stepping", "summary", "bi-on");
    var card = box.nextElementSibling;
    if (card && card.classList.contains("bi-card")) card.hidden = true;
    box.querySelectorAll(".hid, .pop").forEach(function (el) { el.classList.remove("hid", "pop"); });
    var stack = box.closest(".panel-stack");
    if (stack) stack.classList.remove("building", "docked");
    sheet.classList.remove("docked");
    sheet.style.left = sheet.style.top = "";
    box.querySelectorAll(".on, .built").forEach(function (el) { el.classList.remove("on", "built"); });
    box.querySelector(".step-btn").innerHTML = "Build it &#9654;";
    active = null;
    update();
    box.scrollIntoView({ block: "start", behavior: "smooth" });
  }

  function start(box) {
    if (active) stop();
    original(box);
    if (box.classList.contains("v2")) { startNew(box); return; }
    active = box; cur = 0;
    steps = JSON.parse(box.querySelector("script.steps").textContent);
    box.classList.add("stepping");
    // hide the picture panels around the code while building, so only the code is on screen
    var stack = box.closest(".panel-stack");
    if (stack) stack.classList.add("building");
    if (stack && wide.matches) {
      stack.classList.add("docked");
      sheet.classList.add("docked");
    }
    box.querySelector(".step-btn").innerHTML = "Exit";
    inView = true;
    update();
    // bring the code box to the top of the screen so the code and the panel start together
    window.scrollTo({ top: box.getBoundingClientRect().top + window.scrollY - 80, behavior: "smooth" });
    show(false);
  }

  var watcher = new IntersectionObserver(function (entries) {
    entries.forEach(function (e) {
      if (e.target === active) { inView = e.isIntersecting; update(); }
    });
  });

  boxes.forEach(function (box) {
    var btn = box.querySelector(".step-btn");
    if (!btn || !box.querySelector("script.steps")) return;
    watcher.observe(box);
    btn.addEventListener("click", function (e) {
      e.stopPropagation();
      if (active === box) stop(); else start(box);
    });
  });

  // The new walkthrough. The code grows one piece at a time, the way I would write it.
  // Each step first asks the question I would ask myself, and the code stays hidden.
  // The first tap shows the new lines and what I would say about them.
  var phase = "ask", card = null;

  function startNew(box) {
    active = box; cur = 0; phase = "ask";
    steps = JSON.parse(box.querySelector("script.steps").textContent);
    card = box.nextElementSibling;
    if (!card || !card.classList.contains("bi-card")) {
      card = document.createElement("div");
      card.className = "bi-card";
      card.innerHTML =
        '<div class="bi-top"><span class="bi-step"></span><span class="bi-dots"></span></div>' +
        '<h4 class="bi-ask"></h4><p class="bi-think">Think of your answer first.</p>' +
        '<div class="bi-say"></div>' +
        '<div class="bi-nav"><button type="button" class="bi-back">Back</button>' +
        '<button type="button" class="bi-next"></button></div>';
      box.after(card);
      card.querySelector(".bi-back").addEventListener("click", goBack);
      card.querySelector(".bi-next").addEventListener("click", goNext);
    }
    card.hidden = false;
    box.classList.add("bi-on");
    var stack = box.closest(".panel-stack");
    if (stack) stack.classList.add("building");
    box.querySelector(".step-btn").innerHTML = "Exit";
    inView = true;
    update();
    window.scrollTo({ top: box.getBoundingClientRect().top + window.scrollY - 80, behavior: "smooth" });
    showNew();
  }

  function showNew() {
    original(active);
    var shown = phase === "show";
    var now = lines(steps[cur].lines), before = [];
    for (var k = 0; k < cur; k++) before = before.concat(lines(steps[k].lines));
    // an idea-only step in the middle of the walk shows the code built so far;
    // only a last step without code shows the whole solution
    var all = shown && now.length === 0 && cur === steps.length - 1;
    var rows = active.querySelectorAll(".code-inner > *");
    var seen = [];
    rows.forEach(function (el) {
      var l = el.dataset.l ? +el.dataset.l : 0;
      var isNew = shown && now.indexOf(l) >= 0;
      var vis = all || before.indexOf(l) >= 0 || isNew;
      if (el.classList.contains("note-row")) vis = all;
      else if (!l) vis = null;
      el.classList.toggle("on", isNew && !all);
      el.classList.toggle("built", !isNew && vis === true && !all);
      if (isNew && !el.classList.contains("pop")) el.classList.add("pop");
      if (!isNew) el.classList.remove("pop");
      seen.push(vis);
    });
    // a blank line shows only when code sits both above it and below it
    rows.forEach(function (el, i) {
      var vis = seen[i];
      if (vis === null) {
        var up = false, down = false;
        for (var a = i - 1; a >= 0; a--) if (seen[a] !== null && !rows[a].classList.contains("note-row")) { up = seen[a]; break; }
        for (var b = i + 1; b < rows.length; b++) if (seen[b] !== null && !rows[b].classList.contains("note-row")) { down = seen[b]; break; }
        vis = up && down;
      }
      el.classList.toggle("hid", !vis);
    });
    var last = cur === steps.length - 1;
    card.querySelector(".bi-step").textContent = !now.length && cur === steps.length - 1 ? "Wrap up" : "Step " + (cur + 1) + " of " + steps.length;
    var dots = "";
    for (var d = 0; d < steps.length; d++) dots += '<i class="' + (d < cur ? "done" : d === cur ? "cur" : "") + '"></i>';
    card.querySelector(".bi-dots").innerHTML = dots;
    card.querySelector(".bi-ask").innerHTML = format(steps[cur].ask).replace(/^<p>|<\/p>$/g, "");
    card.querySelector(".bi-think").hidden = shown;
    var say = card.querySelector(".bi-say");
    say.hidden = !shown;
    say.innerHTML = shown ? format(steps[cur].say) : "";
    card.querySelector(".bi-back").disabled = cur === 0 && !shown;
    card.querySelector(".bi-next").textContent = !shown ? (now.length ? "Show the code" : "Show the answer") : last ? "Done" : "Next";
    var r = card.getBoundingClientRect();
    if (r.bottom > window.innerHeight - 12 || r.top < 80) {
      window.scrollTo({ top: window.scrollY + r.bottom - window.innerHeight + 24, behavior: "smooth" });
    }
  }

  function goNext() {
    if (phase === "ask") phase = "show";
    else if (cur < steps.length - 1) { cur++; phase = "ask"; }
    else { stop(); return; }
    showNew();
  }
  function goBack() {
    if (phase === "show") phase = "ask";
    else if (cur > 0) { cur--; phase = "show"; }
    showNew();
  }

  back.addEventListener("click", function () { if (cur > 0) { cur--; show(true); } });
  next.addEventListener("click", function () {
    if (cur < steps.length - 1) { cur++; show(true); } else stop();
  });
  close.addEventListener("click", stop);
  document.addEventListener("keydown", function (e) {
    if (!active) return;
    // arrow keys and Escape belong to the text box while the learner types code
    if (e.target && e.target.closest && e.target.closest("textarea, input, [contenteditable]")) return;
    var v2 = active.classList.contains("v2");
    if (e.key === "ArrowRight") { if (v2) goNext(); else next.click(); }
    if (e.key === "ArrowLeft") { if (v2) goBack(); else back.click(); }
    if (e.key === "Escape") stop();
  });
})();

// "Build it from scratch" sections: show one stage at a time with Back and Next.
// A stage with a question hides its next idea until the right answer is picked.
(function () {
  document.querySelectorAll(".stages").forEach(function (box) {
    var stages = box.querySelectorAll(".stage");
    if (!stages.length) return;
    box.classList.add("js");

    var title = document.createElement("span");
    title.className = "st-title";
    var name = document.createElement("h5");
    name.className = "st-name";
    var track = document.createElement("div");
    track.className = "st-track";
    track.innerHTML = "<i></i>";
    var nav = document.createElement("div");
    nav.className = "st-nav";
    nav.innerHTML = '<button type="button" class="st-back">Back</button>' +
      '<button type="button" class="st-next">Next</button>';
    var sub = box.querySelector(".idea-sub");
    sub.after(track, title, name);
    box.appendChild(nav);
    var back = nav.querySelector(".st-back"), next = nav.querySelector(".st-next");
    var cur = 0;

    function show(i, scroll) {
      cur = i;
      stages.forEach(function (s, k) { s.classList.toggle("on", k === i); });
      title.textContent = (box.getAttribute("data-label") || "Stage") + " " + (i + 1) + " of " + stages.length;
      name.textContent = stages[i].getAttribute("data-title");
      track.firstChild.style.width = ((i + 1) / stages.length * 100) + "%";
      back.disabled = i === 0;
      next.textContent = i === stages.length - 1 ? "Start over" : "Next";
      // keep the top of the section on screen when a stage changes height
      if (scroll && box.getBoundingClientRect().top < 0) box.scrollIntoView({ block: "start" });
    }
    back.addEventListener("click", function () { if (cur > 0) show(cur - 1, true); });
    next.addEventListener("click", function () { show(cur === stages.length - 1 ? 0 : cur + 1, true); });

    // questions that sit next to each other share one spot: one shows at a time, with its own Back and Next
    box.querySelectorAll(".mcq").forEach(function (q) {
      var prev = q.previousElementSibling;
      if (prev && prev.classList.contains("mcq")) return;
      var run = [q], n = q.nextElementSibling;
      while (n && n.classList.contains("mcq")) { run.push(n); n = n.nextElementSibling; }
      if (run.length < 2) return;
      var set = document.createElement("div");
      set.className = "mcq-set";
      q.parentNode.insertBefore(set, q);
      run.forEach(function (r) { set.appendChild(r); });
      var bar = document.createElement("div");
      bar.className = "mcq-nav";
      bar.innerHTML = '<span></span><button type="button">Back</button><button type="button">Next question</button>';
      set.appendChild(bar);
      var label = bar.querySelector("span"), qb = bar.querySelectorAll("button"), at = 0;
      function showQ(i) {
        at = i;
        run.forEach(function (r, k) { r.style.display = k === i ? "" : "none"; });
        label.textContent = "Question " + (i + 1) + " of " + run.length;
        qb[0].disabled = i === 0;
        qb[1].disabled = i === run.length - 1;
      }
      qb[0].addEventListener("click", function () { showQ(at - 1); });
      qb[1].addEventListener("click", function () { showQ(at + 1); });
      showQ(0);
    });

    box.querySelectorAll(".mcq").forEach(function (quiz) {
      var why = quiz.querySelector(".why");
      var host = quiz.closest(".mcq-set") || quiz;
      var after = host.parentNode.querySelector(":scope > .after");
      quiz.querySelectorAll(".choice").forEach(function (btn) {
        btn.addEventListener("click", function () {
          quiz.querySelectorAll(".choice").forEach(function (b) { b.classList.remove("picked"); });
          btn.classList.add("picked");
          why.textContent = btn.getAttribute("data-why");
          if (btn.classList.contains("right") && after) after.classList.add("on");
        });
      });
    });
    show(0, false);
  });
})();
