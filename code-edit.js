/* Every code view on a lesson page is an editor, like CoderPad.
   A code view shows the code with colors, half-width indents, hanging indents for long lines,
   and notes. A click or a tap anywhere in the view opens a text box at that spot. The text box
   holds the real code with 4-space indents, and the cursor lands on the character that was clicked.
   When the text box loses focus, the view is drawn again from what is in the text box.
   Two kinds of view use it:
     the code box with the Build it button (.code-text), whose step player is in code-steps.js;
     the fixed lines around the gaps in Fill the gaps (pre.snip inside .rc), wired in practice.js.
   The text box is the same kind of editor as Write it: a see-through textarea over a colored copy
   (codekeys.js draws the copy, and on phones codekeys.js opens its full-screen code keyboard).
   Keys: Tab and Shift+Tab indent or un-indent the selected lines by 4 spaces. Enter keeps the
   indent, and adds 4 more after a colon. Backspace inside the indent removes 4 spaces at once.
   Copy, paste, cut, select all and undo are the text box's own. */
(function () {
  var TOUCH = window.matchMedia && matchMedia("(pointer: coarse)").matches;

  function el(tag, cls) { var e = document.createElement(tag); if (cls) e.className = cls; return e; }
  function esc(s) { return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;"); }
  function spaces(n) { return new Array(Math.max(0, n) + 1).join(" "); }
  function indentOf(line) { return line.length - line.replace(/^ +/, "").length; }

  /* ---------- Colors for one line of Python, with the same classes as tools/mobile_panels/render_code.py ---------- */
  var KW = " and as assert async await break class continue def del elif else except finally for from global if import in is lambda nonlocal not or pass raise return try while with yield ";
  var CONST = " True False None ";
  var BI = " abs all any ascii bin bool breakpoint bytearray bytes callable chr classmethod compile complex delattr dict dir divmod enumerate eval exec filter float format frozenset getattr globals hasattr hash help hex id input int isinstance issubclass iter len list locals map max memoryview min next object oct open ord pow print property range repr reversed round set setattr slice sorted staticmethod str sum super tuple type vars zip Exception ValueError KeyError IndexError TypeError StopIteration RuntimeError ZeroDivisionError AttributeError NotImplemented ";
  // One token at a time: a comment, a string (with an optional f or r in front), a number, a name, spaces, or other symbols.
  var TOKEN = /(#.*$)|((?:[rRbBfFuU]{1,2}(?=["']))?(?:"(?:\\.|[^"\\])*"?|'(?:\\.|[^'\\])*'?))|(\d[\d_]*(?:\.\d+)?(?:[eE][+-]?\d+)?)|([A-Za-z_]\w*)|(\s+)|([^\sA-Za-z_\d#"']+)/g;
  function tokens(line) {
    var out = [], m, prev = "";
    TOKEN.lastIndex = 0;
    while ((m = TOKEN.exec(line)) && m[0]) {
      var t = m[0], c = null;
      if (m[1]) c = "k-com";
      else if (m[2]) c = "k-str";
      else if (m[3]) c = "k-num";
      else if (m[4]) {
        if (CONST.indexOf(" " + t + " ") >= 0) c = "k-const";
        else if (KW.indexOf(" " + t + " ") >= 0) c = "k-kw";
        else if (t === "self") c = "k-self";
        else if (prev === "def" || prev === "class") c = "k-def";
        else if (BI.indexOf(" " + t + " ") >= 0) c = "k-bi";
      }
      if (!m[5]) prev = t;
      out.push({ c: c, t: t });
    }
    return out;
  }
  // The colored HTML for the code after the indent. In a view, a long line may break right after "(".
  // The text box cannot break there, so its colored copy gets no break points (wrap = false).
  function lineHtml(text, wrap) {
    return tokens(text).map(function (k) {
      var e = esc(k.t);
      if (wrap !== false && k.c !== "k-com" && k.c !== "k-str") e = e.replace(/\(/g, "(<wbr>");
      return k.c ? '<span class="' + k.c + '">' + e + "</span>" : e;
    }).join("");
  }
  // How many brackets are still open after the line: ( [ { count up, ) ] } count down.
  // Brackets inside strings and comments do not count.
  function bracketChange(line) {
    var d = 0;
    tokens(line).forEach(function (k) {
      if (k.c === "k-com" || k.c === "k-str") return;
      for (var i = 0; i < k.t.length; i++) {
        var ch = k.t.charAt(i);
        if ("([{".indexOf(ch) >= 0) d++;
        else if (")]}".indexOf(ch) >= 0) d--;
      }
    });
    return d;
  }

  /* ---------- Drawing a view from real code ---------- */
  // The rows of a .code-text box: the same rules as render() in render_code.py.
  // Each indent shows at half width, and a wrapped line hangs 2 characters further in.
  // A line inside open brackets stays lined up with the line that opened them.
  // keep.hl maps a line's text to its colored band class, and keep.notes holds the notes
  // with the text of the line each note sits under, so both stay with their lines after an edit.
  function boxRows(lines, keep) {
    var html = "", depth = 0, base = [0, 0, false], used = {};
    lines.forEach(function (l, i) {
      var ind = indentOf(l), body = l.slice(ind), half;
      if (depth > 0 && body.trim()) {
        var off = ind - base[0];
        half = base[1] + (base[2] ? Math.floor(off / 2) : off);
      } else {
        half = Math.floor(ind / 2);
        if (body.trim()) base = [ind, half, /[(\[{]$/.test(l.replace(/\s+$/, ""))];
      }
      half = Math.max(0, half);
      depth += bracketChange(l);
      var hang = half + 2, key = l.trim();
      var hl = keep && keep.hl[key] ? " " + keep.hl[key] : "";
      var inner = body ? spaces(half) + lineHtml(body) : " ";
      html += '<div class="ln' + hl + '"' + (key ? ' data-l="' + (i + 1) + '"' : "") +
        ' style="padding-left:calc(10px + ' + hang + "ch);text-indent:-" + hang + 'ch">' + inner + "</div>";
      if (keep && key && depth <= 0) {
        keep.notes.forEach(function (n, j) {
          if (used[j] || n.key !== key) return;
          used[j] = 1;
          html += '<div class="note-row" data-l="' + (i + 1) + '" style="padding-left:' + base[1] + 'ch">' + n.html + "</div>";
        });
      }
    });
    return html;
  }
  // The rows of a pre.snip: the same rules as snips() in tools/mobile_panels/build_pages.py.
  function snipRows(lines) {
    var html = "", depth = 0, shift = 0;
    lines.forEach(function (l) {
      var ind = indentOf(l), cut = depth > 0 ? shift : ind - Math.floor(ind / 2);
      if (depth === 0) shift = cut;
      depth += bracketChange(l);
      var show = Math.max(0, ind - cut), hang = show + 2;
      html += '<span class="snl" style="padding-left:' + hang + "ch;text-indent:-" + hang + 'ch">' +
        spaces(show) + lineHtml(l.slice(ind)) + "</span>";
    });
    return html;
  }

  /* ---------- Editor keys, like CoderPad ---------- */
  // Changes go through insertText, so undo (Ctrl or Cmd + Z) still works after them.
  function insert(ta, text) {
    var ok = false;
    try { ok = document.execCommand("insertText", false, text); } catch (e) { ok = false; }
    if (!ok) { ta.setRangeText(text, ta.selectionStart, ta.selectionEnd, "end"); ta.dispatchEvent(new Event("input", { bubbles: true })); }
  }
  function keys(ta) {
    ta.addEventListener("keydown", function (e) {
      if (ta.readOnly) return;
      var v = ta.value, s = ta.selectionStart, en = ta.selectionEnd;
      if (e.key === "Escape") { ta.blur(); return; }
      if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
        // Ctrl+Enter runs the tests when the editor sits in a practice tab
        var lv = ta.closest(".lv"), run = lv && lv.querySelector(".run-btn");
        e.preventDefault();
        if (run) run.click();
        return;
      }
      if (e.key === "Tab") {
        e.preventDefault();
        var ls = v.lastIndexOf("\n", s - 1) + 1, le = v.indexOf("\n", Math.max(s, en - (en > s && v.charAt(en - 1) === "\n" ? 1 : 0)));
        if (le < 0) le = v.length;
        var multi = v.slice(s, en).indexOf("\n") >= 0;
        if (!e.shiftKey && !multi) { insert(ta, "    "); return; }
        var block = v.slice(ls, le);
        var out = block.split("\n").map(function (l) {
          if (!e.shiftKey) return l.trim() ? "    " + l : l;
          return l.replace(/^( {1,4}|\t)/, "");
        }).join("\n");
        if (out === block) return;
        ta.setSelectionRange(ls, le);
        insert(ta, out);
        ta.setSelectionRange(ls, ls + out.length);
      } else if (e.key === "Enter" && !e.shiftKey && !e.altKey) {
        var line = v.slice(v.lastIndexOf("\n", s - 1) + 1, s), ind = line.match(/^[ \t]*/)[0];
        if (/:\s*(#.*)?$/.test(line)) ind += "    ";
        e.preventDefault();
        insert(ta, "\n" + ind);
      } else if (e.key === "Backspace" && s === en && !e.ctrlKey && !e.metaKey && !e.altKey) {
        // the cursor sits inside the indent: remove back to the level before, so one press undoes one Tab
        var start = v.lastIndexOf("\n", s - 1) + 1, before = v.slice(start, s);
        if (!before.length || /[^ ]/.test(before)) return;
        var n = before.length % 4 || 4;
        e.preventDefault();
        ta.setSelectionRange(s - n, s);
        var ok = false;
        try { ok = document.execCommand("delete"); } catch (x) { ok = false; }
        if (!ok) { ta.setRangeText("", s - n, s, "end"); ta.dispatchEvent(new Event("input", { bubbles: true })); }
      }
    });
  }

  /* ---------- Where a click lands ---------- */
  function pointAt(x, y) {
    if (document.caretPositionFromPoint) {
      var p = document.caretPositionFromPoint(x, y);
      return p ? { node: p.offsetNode, off: p.offset } : null;
    }
    if (document.caretRangeFromPoint) {
      var r = document.caretRangeFromPoint(x, y);
      return r ? { node: r.startContainer, off: r.startOffset } : null;
    }
    return null;
  }
  // how many characters of the row come before the clicked spot
  function charsBefore(row, node, off) {
    if (!row.contains(node)) return null;
    var r = document.createRange();
    r.selectNodeContents(row);
    try { r.setEnd(node, off); } catch (e) { return null; }
    return r.toString().length;
  }

  /* ---------- One editable view ----------
     view   the element that shows the code (.code-inner, pre.snip or .trace-code)
     o.rowSel  the selector of one code line inside the view
     o.title   the editor's name, read out by screen readers and shown on the phone's full-screen editor
     A view drawn from a list of lines (the code box and Fill the gaps) gives:
       o.lines   the real code, one string per line, in the same order as the rows
       o.draw    makes the view's HTML from a list of lines
       o.onEdit  (optional) runs after the view is drawn again from an edit
     A view that a player on the page lights up line by line keeps its row elements, so the player
     keeps working after an edit. Each row then holds its real code in row._ceLine, and it gives:
       o.apply   puts the edited lines into the rows (changing, adding or removing rows)
       o.shown   (optional) the row's code as it shows on screen, without values the player added
       o.textEl  (optional) the part of the row that holds the code
       o.look    true: the text box copies the view's padding, background and height limit */
  function editable(view, o) {
    var rowSel = o.rowSel, byRow = !!o.apply;
    var ed = { lines: (o.lines || []).slice(), edited: false, open: false };
    var wrap = el("div", "ce-wrap"), ta = el("textarea", "syn ce-ta");
    ta.rows = 1;
    ta.setAttribute("spellcheck", "false"); ta.setAttribute("autocapitalize", "off");
    ta.setAttribute("autocomplete", "off"); ta.setAttribute("autocorrect", "off");
    ta.setAttribute("aria-label", o.title);
    ta.dataset.title = o.title;
    wrap.appendChild(ta);
    wrap.style.display = "none";
    view.parentNode.insertBefore(wrap, view);
    view.classList.add("ce-view");
    view.setAttribute("tabindex", "0");
    view.setAttribute("aria-label", o.title + ". Click to edit.");
    keys(ta);
    var shownRows = [], startText = "";

    // codekeys.js draws the colored copy behind the text box; then the copy gets the view's own colors,
    // so no word changes color when the editor opens. codekeys.js only draws it again when the code changes.
    function paint() {
      if (!window.CodeKeys || !window.CodeKeys.paint) return;
      window.CodeKeys.paint(ta);
      var back = ta._hl;
      if (!back || back._ce === ta.value) return;
      back._ce = ta.value;
      back.innerHTML = ta.value.split("\n").map(function (l) { return '<span class="hl-ln">' + (lineHtml(l, false) || "\u200b") + "</span>"; }).join("");
    }
    function fit() {
      paint();
      // on phones codekeys.js sizes the box itself (16px text drawn at 75%)
      if (ta.classList.contains("zf") || ta._fit) return;
      ta.style.height = "auto";
      ta.style.height = ta.scrollHeight + 2 + "px";
      paint();
    }
    ta.addEventListener("input", fit);

    function allRows() { return Array.prototype.slice.call(view.querySelectorAll(rowSel)); }
    function visibleRows() { return allRows().filter(function (r) { return r.getClientRects().length > 0; }); }
    function lineOf(row) { return byRow ? row._ceLine || "" : ed.lines[allRows().indexOf(row)] || ""; }
    function shownOf(row) { return o.shown ? o.shown(row) : row.textContent; }

    // the clicked row and column, as a position in the text box
    function caretFor(x, y) {
      var rows = shownRows, k = -1, off = null;
      if (!rows.length) return 0;
      var p = x == null ? null : pointAt(x, y);
      var node = p && p.node, host = node && (node.nodeType === 1 ? node : node.parentNode);
      var row = host && host.closest ? host.closest(rowSel) : null;
      if (row && rows.indexOf(row) >= 0) { k = rows.indexOf(row); off = charsBefore(o.textEl ? o.textEl(row) : row, p.node, p.off); }
      if (k < 0 && y != null) {
        // a click between rows or on a note: the end of the closest line above the click
        k = 0;
        rows.forEach(function (r, i) { if (r.getBoundingClientRect().top <= y) k = i; });
      }
      if (k < 0) k = rows.length - 1;
      var real = lineOf(rows[k]), dispInd = indentOf(shownOf(rows[k])), ind = indentOf(real), col;
      // the view shows each indent at half width, so a spot inside the indent maps to twice as far in
      if (off == null) col = real.length;
      else if (dispInd && off <= dispInd) col = Math.round(off * ind / dispInd);
      else col = off - dispInd + ind;
      col = Math.min(Math.max(col, 0), real.length);
      var pos = 0;
      for (var i = 0; i < k; i++) pos += lineOf(rows[i]).length + 1;
      return pos + col;
    }

    function openAt(x, y) {
      if (ed.open) return;
      shownRows = visibleRows();
      // while a player hides the lines that come later, the editor holds only the lines on screen
      ed.partial = shownRows.length < allRows().length;
      var text = shownRows.map(lineOf).join("\n");
      var cs = getComputedStyle(view), row = view.querySelector(rowSel);
      var rs = row ? getComputedStyle(row) : cs;
      // the editor uses the view's own text size, so the code does not jump when it opens.
      // On phones the CSS makes it 16px, so the phone never zooms in.
      ta.style.fontSize = rs.fontSize;
      ta.style.lineHeight = rs.lineHeight;
      if (o.look) {
        ["paddingTop", "paddingRight", "paddingBottom", "paddingLeft"].forEach(function (k) { ta.style[k] = cs[k]; });
        ["backgroundColor", "borderRadius", "marginTop", "marginBottom", "border"].forEach(function (k) { wrap.style[k] = cs[k]; });
        // a short code window (like a step card's) keeps its height, and the text box scrolls inside it
        if (cs.maxHeight !== "none") { ta.style.maxHeight = cs.maxHeight; ta.style.overflowY = "auto"; }
      }
      var at = caretFor(x, y);
      ta.value = text;
      startText = text;
      ed.open = true;
      wrap.style.display = "";
      view.style.display = "none";
      fit();
      ta.focus({ preventScroll: true });
      ta.setSelectionRange(at, at);
      // on a phone, codekeys.js keeps the box closed until it is tapped, then opens its full-screen keyboard
      if (ta.readOnly) ta.click();
      requestAnimationFrame(fit);
    }

    function close() {
      if (!ed.open) return;
      ed.open = false;
      var text = ta.value;
      wrap.style.display = "none";
      view.style.display = "";
      if (text === startText) return;
      var lines = text.replace(/\t/g, "    ").split("\n");
      ed.edited = true;
      if (byRow) o.apply(lines, shownRows);
      else { ed.lines = lines; view.innerHTML = o.draw(lines); }
      if (o.onEdit) o.onEdit(ed);
    }
    // leave the editor once focus has really gone, and not while the phone's full-screen editor holds it
    function maybeClose() {
      if (!ed.open || document.activeElement === ta) return;
      if (ta.closest(".code-full")) { setTimeout(maybeClose, 400); return; }
      close();
    }
    ta.addEventListener("blur", function () { setTimeout(maybeClose, 450); });

    function clicked(e) {
      if (e.target.closest("button, a, summary")) return;
      // a drag that selects code to copy it keeps the selection, so the editor does not open
      var sel = window.getSelection && window.getSelection();
      if (sel && !sel.isCollapsed && view.contains(sel.anchorNode)) return;
      openAt(e.clientX, e.clientY);
    }
    view.addEventListener("click", clicked);
    view.addEventListener("keydown", function (e) {
      if (e.key === "Enter" || e.key === "F2") { e.preventDefault(); openAt(null, null); }
    });

    ed.ta = ta; ed.wrap = wrap; ed.view = view; ed.close = close; ed.openAt = openAt; ed.clicked = clicked;
    ed.text = function () { return ed.open ? ta.value : byRow ? allRows().map(lineOf).join("\n") : ed.lines.join("\n"); };
    // put new code in the view without counting it as the learner's edit
    ed.set = function (newLines, html) {
      if (ed.open) { ed.open = false; wrap.style.display = "none"; view.style.display = ""; }
      ed.lines = newLines.slice();
      ed.edited = false;
      view.innerHTML = html != null ? html : o.draw(ed.lines);
    };
    return ed;
  }

  /* ---------- Code views that a player lights up line by line ----------
     These views are made by other scripts (step cards, walkthroughs, Trace my code), often after the
     page loads, so each one gets its editor on the first click or tap. An edit changes only what is on
     screen. It changes the text of the rows in place and adds or removes rows, so a player that keeps
     its list of rows still lights up the right ones. */
  // the row's code as it shows, without the values and notes a player adds to it
  function bareText(row) {
    var c = row.cloneNode(true);
    Array.prototype.forEach.call(c.querySelectorAll(".inl, .flow-note, .cp-btn, .tn"), function (x) { x.remove(); });
    return c.textContent;
  }
  // rows: the rows that were in the editor. New rows go after the last of them, and missing ones are removed.
  function placeRows(view, rows, lines, make) {
    var last = rows[rows.length - 1] || null;
    lines.forEach(function (l, i) {
      var r = rows[i];
      if (!r) {
        r = make();
        if (last) last.after(r); else view.appendChild(r);
        last = r;
      }
      if (r._ceLine !== l) { r._ceLine = l; r._ceDirty = true; }
    });
    for (var i = lines.length; i < rows.length; i++) rows[i].remove();
  }
  var PRESETS = {
    // pre.snip with one .snl per line: each indent shows at half width (snips() in build_pages.py)
    snl: {
      rowSel: ".snl",
      read: function (rows) {
        // the view halves each indent, and a line inside open brackets keeps the shift of its statement, so undo both
        var depth = 0, shift = 0;
        rows.forEach(function (r) {
          var t = bareText(r), show = indentOf(t), ind = depth > 0 ? show + shift : show * 2;
          if (depth === 0) shift = ind - Math.floor(ind / 2);
          r._ceLine = spaces(ind) + t.slice(show).replace(/\s+$/, "");
          depth = Math.max(0, depth + bracketChange(r._ceLine));
        });
      },
      make: function () { return el("span", "snl"); },
      paint: function (view, rows) {
        var tmp = el("div");
        tmp.innerHTML = snipRows(rows.map(function (r) { return r._ceLine; }));
        rows.forEach(function (r, i) {
          var n = tmp.children[i], st = n.getAttribute("style");
          if (r.getAttribute("style") !== st) r.setAttribute("style", st);
          if (r._ceDirty) { r.innerHTML = n.innerHTML; r._ceDirty = false; }
        });
        // the copy button copies what is on screen now
        view.dataset.src = rows.map(function (r) { return r._ceLine; }).join("\n");
      }
    },
    // the Tries line-by-line code: each row holds the code without its indent, and the indent is a padding
    l3: {
      rowSel: ".l3-ln",
      read: function (rows) {
        rows.forEach(function (r) {
          var em = parseFloat(r.style.paddingLeft) || 1.2, n = Math.max(0, Math.round((em - 1.2) / 1.2 * 4));
          r._ceLine = spaces(n) + r.textContent.trim();
        });
      },
      make: function () { return el("span", "l3-ln"); },
      paint: function (view, rows) {
        rows.forEach(function (r) {
          if (!r._ceDirty) return;
          var n = indentOf(r._ceLine);
          r.textContent = r._ceLine.trim();
          r.style.paddingLeft = (n / 4 * 1.2 + 1.2) + "em";
          r.style.textIndent = "-1.2em";
          r._ceDirty = false;
        });
      }
    },
    // Trace my code: a numbered row per line, with the code in .tc
    trace: {
      rowSel: ".tl",
      textEl: function (r) { return r.querySelector(".tc") || r; },
      shown: function (r) { var c = r.querySelector(".tc"); return c ? c.textContent : ""; },
      read: function (rows) {
        rows.forEach(function (r) { var c = r.querySelector(".tc"); r._ceLine = c && c.textContent.trim() ? c.textContent.replace(/\s+$/, "") : ""; });
      },
      make: function () { var r = el("span", "tl"); r.appendChild(el("span", "tn")); r.appendChild(el("span", "tc")); return r; },
      paint: function (view, rows) {
        rows.forEach(function (r, i) {
          r.querySelector(".tn").textContent = String(i + 1);
          if (r._ceDirty) { r.querySelector(".tc").textContent = r._ceLine || " "; r._ceDirty = false; }
        });
      }
    }
  };
  function presetFor(v) {
    if (v.classList.contains("trace-code")) return PRESETS.trace;
    if (v.querySelector(".l3-ln")) return PRESETS.l3;
    if (v.querySelector(".snl")) return PRESETS.snl;
    return null;
  }
  function setupView(v) {
    if (v._ce) return v._ce;
    var pr = presetFor(v);
    if (!pr) return null;
    pr.read(Array.prototype.slice.call(v.querySelectorAll(pr.rowSel)));
    var ed = editable(v, {
      rowSel: pr.rowSel, title: "Code", look: true, shown: pr.shown || bareText, textEl: pr.textEl,
      apply: function (lines, rows) {
        placeRows(v, rows, lines, pr.make);
        pr.paint(v, Array.prototype.slice.call(v.querySelectorAll(pr.rowSel)));
      }
    });
    v._ce = ed;
    return ed;
  }
  var VIEWS = "pre.snip, .trace-code";
  function viewAt(t) {
    var v = t && t.closest && t.closest(VIEWS);
    if (!v || v._ce || v.closest(".code-full, button")) return null;
    return v;
  }
  document.addEventListener("click", function (e) {
    var v = viewAt(e.target);
    if (!v) return;
    var ed = setupView(v);
    if (ed) ed.clicked(e);
  });
  document.addEventListener("keydown", function (e) {
    if (e.key !== "Enter" && e.key !== "F2") return;
    var v = e.target && e.target.matches && e.target.matches(VIEWS) ? viewAt(e.target) : null;
    var ed = v && setupView(v);
    if (ed) { e.preventDefault(); ed.openAt(null, null); }
  });

  /* ---------- The code box with the Build it button ---------- */
  function setupBox(box) {
    if (box._ce) return box._ce;
    var inner = box.querySelector(".code-inner");
    if (!inner || !box.dataset.src) return null;
    var orig = box.dataset.src.replace(/\n$/, "").split("\n");
    var origHtml = inner.innerHTML;
    // remember each colored band and each note by the text of its line, so they stay with that line after an edit
    var keep = { hl: {}, notes: [] }, last = "";
    Array.prototype.forEach.call(inner.children, function (r, i) {
      if (r.classList.contains("ln")) {
        var n = Array.prototype.filter.call(inner.children, function (x, j) { return j <= i && x.classList.contains("ln"); }).length - 1;
        last = (orig[n] || "").trim();
        var m = r.className.match(/\bhl-\w+/);
        if (m && last && !keep.hl[last]) keep.hl[last] = m[0];
      } else if (r.classList.contains("note-row")) {
        keep.notes.push({ key: last, html: r.innerHTML });
      }
    });
    var ed = editable(inner, {
      rowSel: ".ln", lines: orig, title: "Python code",
      draw: function (ls) { return boxRows(ls, keep); },
      onEdit: function () {
        box.dataset.src = ed.lines.join("\n") + "\n";
        // the old Build it dims every line that is not lit; the learner's own code shows in full color
        if (box.classList.contains("stepping")) box.classList.add("summary");
      }
    });
    ed.reset = function () {
      if (!ed.edited && !ed.open) return;
      ed.set(orig, origHtml);
      box.dataset.src = orig.join("\n") + "\n";
    };
    box._ce = ed;
    return ed;
  }

  /* ---------- The fixed lines in Fill the gaps ----------
     given is the real code from the lesson settings (with its blank lines). The editor holds it
     without the blank lines at its start and end, the same lines the view shows, and compose()
     puts those blank lines back, so unchanged code runs exactly as before. */
  function setupSnip(pre, given) {
    if (pre._ce) return pre._ce;
    var lead = given.match(/^\n*/)[0], trail = given.slice(lead.length).match(/\n*$/)[0];
    var body = given.slice(lead.length, given.length - trail.length);
    var ed = editable(pre, {
      rowSel: ".snl", lines: body.split("\n"), draw: snipRows, title: "The code around the gaps",
      onEdit: function () { pre.dataset.src = ed.lines.join("\n"); }
    });
    pre.dataset.src = body;
    ed.compose = function () {
      var out = lead + ed.text() + trail;
      // the next gap must start on a new line, even when the learner typed into an empty block
      return /\n$/.test(given) && !/\n$/.test(out) ? out + "\n" : out;
    };
    pre._ce = ed;
    return ed;
  }

  window.CodeEdit = {
    box: setupBox,
    snip: setupSnip,
    // Build it walks through the lesson's own code, so it puts that code back in the box
    reset: function (box) { var ed = box && (box._ce || setupBox(box)); if (ed) ed.reset(); },
    rows: boxRows,
    snipRows: snipRows,
    // On a laptop, codekeys.js puts its symbol key bar above the first text box in a practice tab. In Fill
    // the gaps that is now an editor for the fixed lines, which stays closed until clicked, so the bar
    // moves above the first gap, where it was before. Call this right after CodeKeys.attach.
    barToGap: function (lv) {
      var bar = lv.querySelector(".kbar"), gap = lv.querySelector(".blank textarea");
      if (bar && gap && bar.closest(".ce-wrap")) gap.parentNode.insertBefore(bar, gap);
    }
  };
  Array.prototype.forEach.call(document.querySelectorAll(".code-text"), setupBox);
  // A code box inside a practice tab gets the phone's full-screen code keyboard from practice.js.
  // A code box outside the tabs (like the Tries lessons) gets the same keyboard here, once every
  // script has run, and on a laptop the same symbol key bar while its editor is open.
  document.addEventListener("DOMContentLoaded", function () {
    if (!window.CodeKeys || !window.CodeKeys.attach) return;
    var words = [["self"], ["return", "return "], ["for", "for "], ["in", "in "], ["if", "if "], ["not", "not "]];
    Array.prototype.forEach.call(document.querySelectorAll(".code-text"), function (box) {
      if (box._ce && !box.closest(".lv")) window.CodeKeys.attach(box, words);
    });
  });
})();
