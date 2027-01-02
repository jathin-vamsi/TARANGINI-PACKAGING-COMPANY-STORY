(function () {
  "use strict";
  var app = document.getElementById("app");
  if (!app.querySelector("#summary")) return; // keep app.js error screens as they are

  // ---- sounds, generated in the browser so the page stays offline ----
  var ctx, muted = false, last = 0;
  function audio() {
    var A = window.AudioContext || window.webkitAudioContext;
    if (!ctx && A) ctx = new A();
    if (ctx && ctx.state === "suspended") ctx.resume();
    return muted ? null : ctx;
  }
  function tone(freq, length, type, volume) {
    var c = audio(); if (!c) return;
    var o = c.createOscillator(), g = c.createGain(), t = c.currentTime;
    o.type = type; o.frequency.value = freq;
    g.gain.setValueAtTime(volume, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + length);
    o.connect(g); g.connect(c.destination); o.start(t); o.stop(t + length);
  }
  function paper(length, from, to, volume) {
    var c = audio(); if (!c) return;
    var n = Math.floor(c.sampleRate * length), buffer = c.createBuffer(1, n, c.sampleRate), d = buffer.getChannelData(0);
    for (var i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(Math.sin(Math.PI * i / n), 2) * (0.6 + 0.4 * Math.random());
    var s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(), t = c.currentTime;
    s.buffer = buffer; f.type = "bandpass"; f.Q.value = 0.8;
    f.frequency.setValueAtTime(from, t); f.frequency.exponentialRampToValueAtTime(to, t + length);
    g.gain.value = volume; s.connect(f); f.connect(g); g.connect(c.destination); s.start();
  }
  function soundFor(el, index) {
    if (Date.now() - last < 90) return;
    last = Date.now();
    if (el.querySelector(".profit-negative")) tone(110, 0.5, "triangle", 0.25);           // loss: low note
    else if (el.matches(".chart-column,.profit-column")) tone(330 * Math.pow(1.122, index % 9), 0.35, "sine", 0.12); // rising chime
    else if (el.matches(".timeline-item")) { tone(90, 0.15, "sine", 0.3); paper(0.08, 1200, 500, 0.15); } // stamp
  }

  // ---- build the pages from what app.js rendered ----
  var sections = Array.prototype.slice.call(app.querySelectorAll("section"));
  var cover = document.createElement("div");
  var yearRange = document.body.getAttribute("data-year-range");
  cover.innerHTML = '<h2>' + document.querySelector("h1").innerHTML + '</h2>' +
    '<svg viewBox="0 0 200 60" aria-hidden="true"><path d="M5 30q24-28 48 0t48 0t48 0t46 0"/><path d="M5 45q24-28 48 0t48 0t48 0t46 0"/></svg>' +
    '<p>A story told through its filings' + (yearRange ? ", " + yearRange : "") + '</p><button type="button" class="open">Open the book</button>';
  var index = document.createElement("div");
  var pages = [cover, index].concat(sections);
  var end = document.createElement("div");
  end.innerHTML = '<h2>The end, so far</h2><p>Every figure in this story comes from a made-up filing record.</p><button type="button" class="open">Read again</button>';
  pages.push(end);
  app.innerHTML = "";
  app.removeAttribute("aria-live");
  pages.forEach(function (p, i) {
    var leaf = p;
    if (p.tagName === "SECTION") { leaf = document.createElement("div"); leaf.appendChild(p); pages[i] = leaf; }
    leaf.className = "leaf" + (i === 0 || i === pages.length - 1 ? " cover" : "");
    leaf.tabIndex = -1;
    app.appendChild(leaf);
  });
  document.body.classList.add("book");

  // index page and page numbers (the cover is not numbered)
  var names = ["Summary", "Revenue", "Profit and loss", "Year-by-year table", "Company timeline", "Data notes", "The end"];
  index.innerHTML = '<h2>Index</h2><ol class="toc">' + names.map(function (name, i) {
    return '<li><button type="button" data-page="' + (i + 2) + '"><span>' + name + '</span><i></i><b>' + (i + 2) + '</b></button></li>';
  }).join("") + '</ol>';
  index.onclick = function (e) {
    var entry = e.target.closest("[data-page]");
    if (entry) go(Number(entry.getAttribute("data-page")));
  };
  pages.forEach(function (leaf, i) {
    if (i) leaf.insertAdjacentHTML("beforeend", '<div class="folio">' + i + '</div>');
  });

  // profit figures sit just beyond the end of each bar instead of on top of it
  app.querySelectorAll(".profit-column").forEach(function (column) {
    var bar = column.firstElementChild, label = column.querySelector(".profit-label");
    var offset = "calc(50% + " + (bar.style.height || "0%") + " + 5px)";
    if (bar.className === "profit-negative") label.style.top = offset;
    else label.style.bottom = offset;
    if (bar.className === "profit-empty") label.textContent = "No accounts";
  });

  var decor = document.createElement("div");
  decor.className = "decor";
  decor.setAttribute("aria-hidden", "true");
  for (var d = 0; d < 14; d++) {
    decor.innerHTML += '<span style="left:' + ((d % 2 ? 88 : 1) + (d * 7) % 10) + '%;animation-delay:-' + d * 2.3 +
      's;animation-duration:' + (18 + d % 5 * 4) + 's">' + ["📦", "❦", "📜", "✦"][d % 4] + '</span>';
  }
  document.body.appendChild(decor);

  var nav = document.createElement("div");
  nav.className = "controls";
  nav.innerHTML = '<button type="button">Previous page</button><span aria-live="polite"></span><button type="button">Next page</button><button type="button" aria-pressed="true">Sound on</button>';
  document.body.appendChild(nav);
  var back = nav.children[0], count = nav.children[1], next = nav.children[2], mute = nav.children[3];
  var current = 0, busy = false, watcher;
  var still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  var heard = new Set(); // pages that have already played their sounds
  function reveal(leaf) {
    var first = !heard.has(leaf);
    heard.add(leaf);
    // one short writing sound each time a page opens
    if (first && pages.indexOf(leaf) > 0) [0, 110, 200, 330].forEach(function (wait) {
      setTimeout(function () { paper(0.09, 2500, 4200, 0.12); }, wait);
    });
    var items = leaf.querySelectorAll(".takeaways li,.kpi-card,.chart-column,.profit-column,tbody tr,.year-card,.timeline-item,.note-card");
    if (!("IntersectionObserver" in window)) return;
    if (watcher) watcher.disconnect();
    watcher = new IntersectionObserver(function (entries) {
      entries.filter(function (e) { return e.isIntersecting; }).forEach(function (e, k) {
        watcher.unobserve(e.target);
        setTimeout(function () {
          e.target.classList.add("shown");
          if (first) soundFor(e.target, Array.prototype.indexOf.call(e.target.parentNode.children, e.target));
        }, k * 140);
      });
    }, { root: leaf, threshold: 0.15 });
    Array.prototype.forEach.call(items, function (el) {
      el.classList.remove("shown"); el.classList.add("ink"); watcher.observe(el);
    });
  }

  function update() {
    back.disabled = current === 0;
    next.disabled = current === pages.length - 1;
    count.textContent = current ? "Page " + current + " of " + (pages.length - 1) : "Cover";
  }

  function go(to, done) {
    if (busy || to < 0 || to >= pages.length) return;
    if (to === current) { if (done) done(); return; }
    var from = pages[current], into = pages[to], forward = to > current;
    busy = true; current = to; into.scrollTop = 0; update();
    paper(0.65, forward ? 900 : 3200, forward ? 3800 : 800, 0.5);
    function finish() {
      from.className = from.className.replace(/ (current|turning|under)/g, "");
      into.className = into.className.replace(/ (current|turning|under)/g, "") + " current";
      busy = false; into.focus({ preventScroll: true }); reveal(into);
      if (done) done();
    }
    if (still || !from.animate) return finish();
    var moving = forward ? from : into, beneath = forward ? into : from;
    from.classList.remove("current");
    moving.classList.add("turning"); beneath.classList.add("under");
    var flat = { transform: "rotateY(0deg)", filter: "brightness(1)" };
    var lifted = { transform: "rotateY(-105deg)", filter: "brightness(.6)" };
    moving.animate(forward ? [flat, lifted] : [lifted, flat], { duration: 750, easing: "ease-in-out" }).onfinish = finish;
  }

  back.onclick = function () { go(current - 1); };
  next.onclick = function () { go(current + 1); };
  mute.onclick = function () {
    muted = !muted;
    mute.textContent = muted ? "Sound off" : "Sound on";
    mute.setAttribute("aria-pressed", String(!muted));
  };
  cover.querySelector("button").onclick = function () { tone(70, 0.4, "sine", 0.4); go(1); };
  end.querySelector("button").onclick = function () { go(0); };

  // links such as #revenue or a DQ warning turn to the right page, then scroll to the spot
  document.addEventListener("click", function (e) {
    var link = e.target.closest('a[href^="#"]');
    if (!link) return;
    var target = document.getElementById(link.getAttribute("href").slice(1));
    var index = pages.findIndex(function (p) { return target && p.contains(target); });
    if (index < 0) return;
    e.preventDefault();
    go(index, function () {
      if (target.hidden) document.querySelector('[data-filter="all"]').click();
      target.scrollIntoView({ block: "start", behavior: still ? "auto" : "smooth" });
    });
  });

  document.addEventListener("keydown", function (e) {
    if (e.key === "ArrowRight") go(current + 1);
    if (e.key === "ArrowLeft") go(current - 1);
  });

  // keep scrolling past the end (or top) of a page to turn it
  var pull = 0, timer, quietUntil = 0;
  app.addEventListener("wheel", function (e) {
    var p = pages[current];
    if (Math.abs(e.deltaX) > Math.abs(e.deltaY) || busy || Date.now() < quietUntil) return;
    var atEnd = e.deltaY > 0 && p.scrollTop + p.clientHeight >= p.scrollHeight - 4;
    var atTop = e.deltaY < 0 && p.scrollTop <= 0;
    pull = atEnd || atTop ? pull + e.deltaY : 0;
    clearTimeout(timer); timer = setTimeout(function () { pull = 0; }, 350);
    if (Math.abs(pull) > 280) { go(current + (pull > 0 ? 1 : -1)); pull = 0; quietUntil = Date.now() + 1300; }
  }, { passive: true });

  var x = null, y;
  app.addEventListener("touchstart", function (e) {
    x = e.target.closest(".chart-card,.table-wrap") ? null : e.touches[0].clientX;
    y = e.touches[0].clientY;
  }, { passive: true });
  app.addEventListener("touchend", function (e) {
    if (x === null) return;
    var dx = e.changedTouches[0].clientX - x, dy = e.changedTouches[0].clientY - y;
    if (Math.abs(dx) > 70 && Math.abs(dx) > 1.5 * Math.abs(dy)) go(current + (dx < 0 ? 1 : -1));
  }, { passive: true });

  pages[0].classList.add("current");
  update();
})();
