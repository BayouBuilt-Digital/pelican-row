/* Pelican Row Estate & Market — small bits of page behavior.
   No frameworks, no build step. */

(function () {
  "use strict";

  /* ── Footer year ─────────────────────────────────────── */
  var year = document.getElementById("year");
  if (year) year.textContent = new Date().getFullYear();

  /* ── Mobile menu ─────────────────────────────────────── */
  var toggle = document.getElementById("navToggle");
  var nav = document.getElementById("siteNav");

  if (toggle && nav) {
    var navOpen = function () { return nav.classList.contains("is-open"); };

    var setNav = function (open) {
      nav.classList.toggle("is-open", open);
      toggle.setAttribute("aria-expanded", String(open));
    };

    toggle.addEventListener("click", function () { setNav(!navOpen()); });

    // Tapping a link should close the menu behind you.
    nav.addEventListener("click", function (e) {
      if (e.target.closest("a")) setNav(false);
    });

    /* Anywhere else on the page closes it too. Without this the only way
       out is the button you came from, which on a phone means reaching
       back to the top of the screen to dismiss something covering what
       you were trying to read.

       The toggle is excluded or its own click would arrive here straight
       after opening the menu and shut it again. The nav itself is excluded
       so that a stray tap on the panel's padding does not count as "outside";
       links are handled above. */
    document.addEventListener("click", function (e) {
      if (!navOpen()) return;
      if (toggle.contains(e.target) || nav.contains(e.target)) return;
      setNav(false);
    });

    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape" && navOpen()) {
        setNav(false);
        toggle.focus();
      }
    });
  }

  /* ── Repeatable field rows ───────────────────────────────
     Any [data-repeat] container with a [data-repeat-add] button beside
     it can grow copies of its first row. Used by the socials field on
     Become a Vendor, and written generically so another form can reuse
     it by adding the attributes and nothing else:

       data-repeat            the container holding .repeat-row elements
       data-repeat-max        how many rows are allowed (default 5)
       data-repeat-examples   pipe-separated placeholders, cycled per row
       data-repeat-add        the button, a sibling of the container

     Clones drop the id, because ids have to stay unique and the visible
     <label for> belongs to the first row only. They keep data-label,
     which is what the mailto block reads to caption each line in the
     email, and they gain an aria-label so the field still announces
     itself to a screen reader. */

  var repeats = document.querySelectorAll("[data-repeat]");

  Array.prototype.forEach.call(repeats, function (wrap) {
    var addBtn = wrap.parentNode.querySelector("[data-repeat-add]");
    var first = wrap.querySelector(".repeat-row");
    if (!addBtn || !first) return;

    var max = parseInt(wrap.getAttribute("data-repeat-max"), 10) || 5;
    var examples = (wrap.getAttribute("data-repeat-examples") || "")
      .split("|").filter(function (s) { return s; });
    var template = first.cloneNode(true);

    var rows = function () { return wrap.querySelectorAll(".repeat-row"); };

    var sync = function () {
      var list = rows();
      // One row has nothing to remove back to, so hide its button.
      Array.prototype.forEach.call(list, function (row) {
        var btn = row.querySelector(".row-remove");
        if (btn) btn.hidden = list.length < 2;
      });
      addBtn.hidden = list.length >= max;
    };

    addBtn.addEventListener("click", function () {
      var list = rows();
      if (list.length >= max) return;

      var row = template.cloneNode(true);
      var input = row.querySelector("input");

      if (input) {
        input.value = "";
        input.removeAttribute("id");
        input.removeAttribute("aria-invalid");
        /* Extra rows are never required, even when the first one is. A
           required first row means "at least one"; carrying that onto the
           clones would mean a visitor who clicks Add another cannot submit
           until they fill a row they only opened out of curiosity. */
        input.removeAttribute("required");
        var label = input.getAttribute("data-label") || input.name || "Entry";
        input.setAttribute("aria-label", label + " " + (list.length + 1));
        if (examples.length) {
          input.placeholder = examples[list.length % examples.length];
        }
      }

      wrap.appendChild(row);
      sync();
      if (input) input.focus();
    });

    // Delegated, so rows added later need no rebinding.
    wrap.addEventListener("click", function (e) {
      var btn = e.target.closest && e.target.closest(".row-remove");
      if (!btn || btn.hidden || rows().length < 2) return;

      var row = btn.closest(".repeat-row");
      if (!row) return;

      // Keep the keyboard somewhere sensible after the row disappears.
      var neighbour = row.previousElementSibling || row.nextElementSibling;
      row.parentNode.removeChild(row);
      sync();

      var focusTarget = neighbour && neighbour.querySelector("input");
      if (focusTarget) focusTarget.focus();
      else if (!addBtn.hidden) addBtn.focus();
    });

    sync();
  });

  /* ── Facebook feed ───────────────────────────────────────
     Facebook draws the feed at the width in its URL and never
     reflows it, and it refuses to go above 500px (asking for 900
     returns 498). So to fill a panel wider than 500 the iframe is
     rendered narrow and scaled up with a CSS transform.

     Three numbers have to agree, which is why they are worked out
     here rather than written down in two places:
       w = panel width / scale, capped at Facebook's 500
       h = visible height / scale, plus the header crop on top and the
           corner crop underneath
       the wrapper is shifted up by crop * scale to hide that header
     Set --feed-scale to 1 in styles.css to turn magnification off.

     The header crop depends on the width. Facebook's header is the cover,
     the page name, the description, the category line and a Follow button;
     the panel already has its own name and Follow above it, so all of that
     is hidden and the panel opens on the first post. It is 336px tall at
     500px wide, but under about 420px the page name wraps to a second line
     and it grows to 343px. One number cannot cover both: 344 hides the
     divider at both widths but leaves the first avatar 4px from the top on
     a desktop, and 337 is right on a desktop but leaves Facebook's divider
     line showing on a phone. So it is two numbers and a width to switch
     at, all in styles.css. */
  var feed = document.getElementById("fbFeed");
  var feedBody = feed && feed.querySelector(".feed-body");
  var feedWrap = feed && feed.querySelector(".feed-scale");
  var feedFrame = feed && feed.querySelector("iframe");

  if (feedFrame && feedWrap && feedFrame.getAttribute("src")) {
    var feedUrl = new URL(feedFrame.src);
    var feedWidth = 0;

    var cssNum = function (el, name, fallback) {
      var v = parseFloat(getComputedStyle(el).getPropertyValue(name));
      return isNaN(v) ? fallback : v;
    };

    var fitFeed = function (minChange) {
      var scale = cssNum(feedBody, "--feed-scale", 1) || 1;
      var visibleH = cssNum(feedBody, "--feed-height", 620);
      var crop = cssNum(feedBody, "--feed-crop", 0);
      var cropBottom = cssNum(feedBody, "--feed-crop-bottom", 0);

      var w = Math.round(Math.max(180, Math.min(500, feed.clientWidth / scale)));
      if (w < cssNum(feedBody, "--feed-crop-narrow-below", 0)) {
        crop = cssNum(feedBody, "--feed-crop-narrow", crop);
      }
      var h = Math.round(visibleH / scale + crop + cropBottom);

      // Setting src always reloads the feed, even to the same URL,
      // so leave it alone unless the width is really off.
      if (Math.abs(w - feedWidth) > minChange) {
        feedWidth = w;
        feedUrl.searchParams.set("width", w);
        feedUrl.searchParams.set("height", h);
        feedFrame.src = feedUrl.toString();
      }

      feedFrame.style.width = w + "px";
      feedFrame.style.height = h + "px";
      feedWrap.style.transform = scale === 1 ? "none" : "scale(" + scale + ")";
      feedWrap.style.top = -(crop * scale) + "px";
    };

    fitFeed(1);

    var feedResize;
    window.addEventListener("resize", function () {
      if (feed.classList.contains("is-blocked")) return;
      clearTimeout(feedResize);
      feedResize = setTimeout(function () { fitFeed(40); }, 250);
    });

    // Browsers and extensions that block trackers (Edge, Firefox and Brave
    // settings, uBlock Origin, Privacy Badger) leave a blocked iframe in
    // place but empty. It's invisible yet still sits over the fallback and
    // catches its clicks. The page can't look inside the iframe, so ask the
    // network directly: if a request to the same Facebook path is refused,
    // the feed is blocked here. no-cors only fails on a blocked or broken
    // request, never because of what Facebook sends back.
    if (window.fetch) {
      fetch("https://www.facebook.com/plugins/page.php", { mode: "no-cors", credentials: "omit" })
        .catch(function () {
          feed.classList.add("is-blocked");
          var msg = feed.querySelector(".feed-fallback p");
          if (msg) msg.textContent = "Our Facebook posts can’t load in this browser.";
        });
    }
  }

  /* ── Carousels ───────────────────────────────────────────
     One slide on screen at a time. Where the track is a real scroller —
     the reviews always, the flyers on touch devices — swipe and snap come
     from the browser for free. This adds the arrows and the dots, and
     keeps all three in step with wherever the track has actually been
     scrolled to, however it got there.

     That "however it got there" is why everything here reads scrollLeft
     rather than tracking an index of its own: a finger can move the track
     without this code hearing about it until the scroll event lands.

     Written as a function because there is now more than one: the Google
     reviews on the home page, and any events listing carrying more than
     one flyer. The second kind is built further down, after the lightbox
     has wrapped each flyer in its zoom button, so the slides are those
     buttons and clicking one still opens it full size. */

  function initCarousel(track, nav) {
    var prevBtn = nav.querySelector("[data-carousel-prev]");
    var nextBtn = nav.querySelector("[data-carousel-next]");
    var dots = nav.querySelectorAll("[data-carousel-dots] button");
    var slides = track.children;
    var reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)");

    function slideWidth() {
      return slides.length ? slides[0].getBoundingClientRect().width : track.clientWidth;
    }

    function currentIndex() {
      var w = slideWidth();
      if (!w) return 0;
      var i = Math.round(track.scrollLeft / w);
      return Math.max(0, Math.min(slides.length - 1, i));
    }

    /* The slide is animated here rather than handed to the browser's own
       smooth scrolling. scrollTo({behavior:"smooth"}) is the obvious way
       and it silently does nothing in several situations, which left the
       carousel jumping between reviews with no motion at all. Driving
       scrollLeft frame by frame always animates, and it also lets the
       duration and easing match the rest of the site.

       Snapping is turned off for the duration: with scroll-snap-type
       mandatory the snap fights a scrollLeft that is being set every
       frame, and the result stutters. The animation lands exactly on a
       snap position anyway, so it goes straight back on at the end. */

    var anim = null;
    var targetIndex = null;   // where an in-flight animation is heading

    /* Arrows step from the destination, not from wherever the track has
       got to so far. Reading the live scroll position means a second
       click while the first slide is still moving re-targets the slide
       it is already heading for, so clicking next twice quickly only
       advances one. People click arrows repeatedly. */
    function baseIndex() {
      return targetIndex === null ? currentIndex() : targetIndex;
    }

    function stopAnim() {
      if (anim !== null) {
        cancelAnimationFrame(anim);
        anim = null;
        track.style.scrollSnapType = "";
      }
      targetIndex = null;
    }

    function goTo(i) {
      i = Math.max(0, Math.min(slides.length - 1, i));

      var from = track.scrollLeft;
      var to = i * slideWidth();
      var dist = to - from;

      stopAnim();

      if (reduceMotion.matches || !dist) {
        track.scrollLeft = to;
        sync();
        return;
      }

      targetIndex = i;
      track.style.scrollSnapType = "none";

      var DURATION = 420;
      var start = null;

      function frame(now) {
        if (start === null) start = now;
        var p = Math.min(1, (now - start) / DURATION);
        // easeOutCubic: quick off the mark, settles gently.
        var eased = 1 - Math.pow(1 - p, 3);

        track.scrollLeft = from + dist * eased;

        if (p < 1) {
          anim = requestAnimationFrame(frame);
        } else {
          anim = null;
          targetIndex = null;
          track.scrollLeft = to;         // exact, so snapping has nothing to correct
          track.style.scrollSnapType = "";
          sync();
        }
      }

      anim = requestAnimationFrame(frame);
    }

    function sync() {
      var i = currentIndex();
      // 2px of slack: scrollLeft can land a fraction short of either end.
      var max = track.scrollWidth - track.clientWidth;
      prevBtn.disabled = track.scrollLeft <= 2;
      nextBtn.disabled = track.scrollLeft >= max - 2;
      for (var d = 0; d < dots.length; d++) {
        if (d === i) dots[d].setAttribute("aria-current", "true");
        else dots[d].removeAttribute("aria-current");
      }
    }

    prevBtn.addEventListener("click", function () { goTo(baseIndex() - 1); });
    nextBtn.addEventListener("click", function () { goTo(baseIndex() + 1); });

    for (var d = 0; d < dots.length; d++) {
      (function (i) {
        dots[i].addEventListener("click", function () { goTo(i); });
      })(d);
    }

    track.addEventListener("scroll", sync, { passive: true });

    /* If someone swipes, scrolls or drags while a slide is animating, they
       win: an animation still writing scrollLeft every frame would drag
       the track back out from under them. */
    ["pointerdown", "touchstart", "wheel"].forEach(function (evt) {
      track.addEventListener(evt, stopAnim, { passive: true });
    });

    /* Three triggers on purpose, because each one misses something.
       ResizeObserver catches the column changing width on its own, but its
       callbacks are throttled while the tab is hidden, which the resize
       listener covers. Images decode late and change the slot height, so
       re-check once each one lands. */
    if (window.ResizeObserver) new ResizeObserver(sync).observe(track);
    window.addEventListener("resize", sync);
    var shots = track.querySelectorAll("img");
    for (var s = 0; s < shots.length; s++) shots[s].addEventListener("load", sync);
    sync();
  }

  var reviewsTrack = document.querySelector("[data-carousel-track]");
  var reviewsNav = document.querySelector("[data-carousel-nav]");
  if (reviewsTrack && reviewsNav) initCarousel(reviewsTrack, reviewsNav);

  /* ── Banner slideshow ────────────────────────────────────
     Crossfades photos of the shop behind a page heading.

     The images are NOT all in the markup. The first one is; the rest are
     listed in data-slideshow-images and fetched one at a time, each just
     before its turn. Ten of these is 1.2MB, and a banner that costs a
     megabyte before anyone has read the heading is a bad trade. This way
     the page starts at one image and only pays for the others if the
     visitor stays to look.

     It stops when it cannot be seen: no advancing while the tab is in the
     background or the banner is scrolled off. And it never starts under
     prefers-reduced-motion, which is the whole point of that setting. */

  var shows = document.querySelectorAll("[data-slideshow]");

  Array.prototype.forEach.call(shows, function (show) {
    var queue = (show.getAttribute("data-slideshow-images") || "")
      .split("|").filter(function (s) { return s; });
    var first = show.querySelector(".slide");
    if (!first || !queue.length) return;

    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    var HOLD = 6000;          // how long each photo stays
    var slides = [first];
    var index = 0;
    var timer = null;
    var loading = false;
    var onScreen = true;

    // Fetch the next file and keep it as a slide, ready to fade in.
    function fetchNext(after) {
      if (loading || !queue.length) { if (after) after(); return; }
      loading = true;

      var src = queue.shift();
      var img = new Image();

      img.onload = function () {
        img.className = "slide";
        img.alt = "";
        /* Copy the box from the slide already in the markup, because the
           two banners use different sizes. Read the ATTRIBUTES, not
           img.width: on an <img> that property reports the rendered width
           once the element has been laid out, so it hands back the banner's
           size instead of the file's. */
        var w = first.getAttribute("width"), h = first.getAttribute("height");
        if (w) img.setAttribute("width", w);
        if (h) img.setAttribute("height", h);
        show.appendChild(img);
        slides.push(img);
        loading = false;
        if (after) after();
      };
      img.onerror = function () {
        // A missing file shouldn't stall the rotation: skip it and move on.
        loading = false;
        if (after) after();
      };
      img.src = src;
    }

    function step() {
      var advance = function () {
        if (slides.length < 2) return;
        slides[index].classList.remove("is-active");
        index = (index + 1) % slides.length;
        slides[index].classList.add("is-active");
        // Pull the following one in during this slide's turn, so it is
        // decoded and ready rather than popping in mid-fade.
        fetchNext();
      };

      if (slides.length < 2) fetchNext(advance);
      else advance();
    }

    function play() {
      if (timer || !onScreen || document.hidden) return;
      timer = setInterval(step, HOLD);
    }
    function pause() {
      clearInterval(timer);
      timer = null;
    }

    document.addEventListener("visibilitychange", function () {
      if (document.hidden) pause(); else play();
    });

    if (window.IntersectionObserver) {
      new IntersectionObserver(function (entries) {
        onScreen = entries[0].isIntersecting;
        if (onScreen) play(); else pause();
      }, { threshold: 0 }).observe(show);
    }

    // Load the second image straight away so the first change isn't a wait.
    fetchNext();
    play();
  });

  /* ── Flyer lightbox ──────────────────────
     Clicking an event flyer opens it larger in a dialog.

     The buttons are built here rather than written into the markup, so
     that with JavaScript off the flyers stay plain images instead of
     controls that do nothing when pressed.

     <dialog> rather than a hand-rolled overlay: it traps focus, closes on
     Escape, makes the rest of the page inert and returns focus to the
     button afterwards, all of which would otherwise have to be written
     and then maintained.

     Two kinds of image are skipped. The upcoming placeholder is a
     deliberate blur, so there is nothing to look at up close, and the
     banner slides are decoration behind the heading. */

  var flyers = document.querySelectorAll(".event-flyer:not(.is-placeholder)");

  if (flyers.length && window.HTMLDialogElement) {
    var box = document.createElement("dialog");
    box.className = "lightbox";
    box.setAttribute("aria-label", "Flyer");
    box.innerHTML =
      '<button type="button" class="lightbox-close" aria-label="Close">' +
        '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">' +
        '<path d="M6 6l12 12M18 6L6 18"/></svg></button>' +
      '<button type="button" class="lightbox-nav lightbox-prev" aria-label="Previous image" hidden>' +
        '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">' +
        '<path d="M15 5l-8 7 8 7"/></svg></button>' +
      '<button type="button" class="lightbox-nav lightbox-next" aria-label="Next image" hidden>' +
        '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">' +
        '<path d="M9 5l8 7-8 7"/></svg></button>' +
      '<img alt="">';
    document.body.appendChild(box);

    var boxImg = box.querySelector("img");
    var prevBtn = box.querySelector(".lightbox-prev");
    var nextBtn = box.querySelector(".lightbox-next");

    /* The set the arrows walk, and where in it we are. An entry with one
       image has a set of one and no arrows; the pair on the warehouse sale
       entry is a set of two. Grouping is by the listing the image sits in,
       so two entries' images never run into each other. */
    var group = [];
    var at = 0;

    function show(i) {
      var img = group[i];
      if (!img) return;
      at = i;
      /* Clear first, then set. Without this the dialog can show the
         previous flyer for a frame while the new one decodes. */
      boxImg.removeAttribute("src");
      boxImg.alt = img.alt || "";
      boxImg.src = img.currentSrc || img.src;
    }

    function step(by) {
      /* Wraps, so the arrows never dead-end on a set of two: one more tap
         brings you back rather than leaving a button that does nothing. */
      show((at + by + group.length) % group.length);
    }

    prevBtn.addEventListener("click", function () { step(-1); });
    nextBtn.addEventListener("click", function () { step(1); });

    /* Arrow keys as well as the buttons. The dialog already owns Escape. */
    box.addEventListener("keydown", function (e) {
      if (group.length < 2) return;
      if (e.key === "ArrowLeft") { e.preventDefault(); step(-1); }
      if (e.key === "ArrowRight") { e.preventDefault(); step(1); }
    });

    Array.prototype.forEach.call(flyers, function (img) {
      var btn = document.createElement("button");
      btn.type = "button";
      btn.className = "flyer-zoom";
      btn.setAttribute("aria-label", "View this flyer larger");

      // Wrap the image: the button takes its place in the grid, which is
      // why .flyer-zoom carries the same layout rules as .event-flyer.
      img.parentNode.insertBefore(btn, img);
      btn.appendChild(img);

      btn.addEventListener("click", function () {
        /* The listing this image belongs to is the gallery. Falling back to
           the image itself keeps a stray flyer outside an .event working as
           a set of one rather than throwing. */
        var entry = img.closest(".event");
        group = entry
          ? Array.prototype.slice.call(
              entry.querySelectorAll(".event-flyer:not(.is-placeholder)"))
          : [img];

        /* hidden, not display: a display here would defeat the attribute,
           the way it has on .carousel-nav and .vendor before. */
        prevBtn.hidden = nextBtn.hidden = group.length < 2;

        show(group.indexOf(img));
        box.showModal();
      });
    });

    box.querySelector(".lightbox-close").addEventListener("click", function () {
      box.close();
    });

    /* Clicking the backdrop closes it. The backdrop is not an element, so
       the click arrives on the dialog itself; anything inside the picture
       reports that child as the target instead. */
    box.addEventListener("click", function (e) {
      if (e.target === box) box.close();
    });
  }

  /* ── A listing with more than one flyer gets a carousel ──
     Two flyers side by side in half a column are two small flyers, and
     stacked they push the text that explains them off the screen. One at
     a time keeps each at full size in a slot that does not change height
     as you page through it.

     Built here rather than written into the markup: the slides are the
     .flyer-zoom buttons the lightbox put in above, so a slide is still
     clickable to open full size, and with JavaScript off the group stays
     the plain grid of images it is in the HTML. Nothing to author per
     entry beyond the second <img>. */

  var groups = document.querySelectorAll(".event-flyers");

  Array.prototype.forEach.call(groups, function (group) {
    var slides = group.children;
    if (slides.length < 2) return;

    group.classList.add("is-carousel");
    group.setAttribute("data-carousel-track", "");
    /* Announced as a region, but NOT focusable. The reviews track takes
       focus because it is user-scrollable and arrow keys need somewhere to
       land; this one is not, so a focus stop here would be a tab stop that
       does nothing. Each slide is a button, so the keyboard still reaches
       every flyer, and the arrows below are buttons too. */
    group.setAttribute("role", "region");
    group.setAttribute("aria-label", "Flyers for this listing");

    var nav = document.createElement("div");
    nav.className = "carousel-controls flyers-controls";
    nav.setAttribute("data-carousel-nav", "");

    var dots = "";
    for (var i = 0; i < slides.length; i++) {
      dots += '<button type="button" class="carousel-dot" aria-label="Flyer ' +
              (i + 1) + ' of ' + slides.length + '"' +
              (i === 0 ? ' aria-current="true"' : "") + "></button>";
    }

    nav.innerHTML =
      '<button type="button" class="carousel-btn" data-carousel-prev aria-label="Previous flyer">' +
      '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M15 4l-8 8 8 8"/></svg>' +
      "</button>" +
      '<div class="carousel-dots" data-carousel-dots>' + dots + "</div>" +
      '<button type="button" class="carousel-btn" data-carousel-next aria-label="Next flyer">' +
      '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M9 4l8 8-8 8"/></svg>' +
      "</button>";

    group.parentNode.insertBefore(nav, group.nextSibling);
    initCarousel(group, nav);
  });

  /* ── Vendor search ───────────────────────────────────────
     Filters the vendor list that is already in the page. No index and
     no fetch, so it works on any static host and keeps working if the
     list grows. The search box starts hidden in the markup and is only
     revealed here: with JavaScript off, a search field that filters
     nothing is worse than no search field, and the full list is still
     sitting there to read. */

  var vendorSearch = document.querySelector("[data-vendor-search]");
  var vendorList = document.querySelector("[data-vendor-list]");

  if (vendorSearch && vendorList) {
    var vendorInput = vendorSearch.querySelector("input");
    var vendorCount = document.querySelector("[data-vendor-count]");
    var vendorEmpty = document.querySelector("[data-vendor-empty]");
    var vendors = vendorList.querySelectorAll("[data-vendor]");

    // Match against the card's own text, so a vendor is findable by name,
    // by what they sell and by booth number without keeping that list in
    // two places. Normalised once up front rather than on every keystroke.
    var haystacks = [];
    for (var v = 0; v < vendors.length; v++) {
      haystacks.push(vendors[v].textContent.toLowerCase().replace(/\s+/g, " "));
    }

    vendorSearch.hidden = false;

    var filterTimer;

    function runFilter() {
      var q = vendorInput.value.trim().toLowerCase();
      var shown = 0;

      for (var i = 0; i < vendors.length; i++) {
        var hit = !q || haystacks[i].indexOf(q) !== -1;
        vendors[i].hidden = !hit;
        if (hit) shown++;
      }

      if (vendorEmpty) vendorEmpty.hidden = shown !== 0;

      /* Results are not grouped, so the bands would be labelling whatever
         survived the filter. Queried at call time because script.js adds
         them further down, after this function is defined. */
      var bands = vendorList.querySelectorAll("[data-vendors-band]");
      for (var b = 0; b < bands.length; b++) bands[b].hidden = !!q;

      if (vendorCount) {
        if (!q) {
          vendorCount.textContent =
            vendors.length + (vendors.length === 1 ? " vendor" : " vendors");
        } else {
          vendorCount.textContent =
            shown + (shown === 1 ? " vendor matches " : " vendors match ") + '"' + vendorInput.value.trim() + '"';
        }
      }
    }

    /* The count is a live region, so announcing on every keystroke would
       talk over someone still typing. A short pause lets them finish. */
    vendorInput.addEventListener("input", function () {
      clearTimeout(filterTimer);
      filterTimer = setTimeout(runFilter, 150);
    });

    // Enter would submit if this ever ends up inside a form; nothing to
    // submit to, so filter immediately instead.
    vendorInput.addEventListener("keydown", function (e) {
      if (e.key === "Enter") {
        e.preventDefault();
        clearTimeout(filterTimer);
        runFilter();
      }
    });

    runFilter();
  }

  /* ── "New" on a recently added vendor ────────────────────
     Each card carries data-added="YYYY-MM-DD", the day its card went up.
     The chip is written in here rather than typed into the HTML so the
     week rolls forward by itself and nobody has to remember to take a
     "New" off a card that has stopped being new.

     Both dates go through Date.UTC. `new Date("2026-10-07")` is parsed as
     UTC midnight while `new Date()` is local, so comparing the two drifts
     by a day either side of midnight depending on the reader's timezone.
     Building both from the same calendar fields removes the question.

     With JavaScript off there are no chips, which is the right failure:
     the cards themselves are all still there and in the same order. */
  /* Puts a flag in one of the card's two flag strips, making that strip if
     the card has not got it yet. "Featured" is written into the HTML and
     sits in the left strip, because it is an editorial decision that must
     survive JavaScript being off; "New" is added here, into the right one,
     because it expires and nobody should have to remember to remove it.

     Separate strips, not one: the two labels then never push each other
     along as one appears or lapses. The strip goes in as the card's first
     child so a screen reader reads the flags before the name rather than
     after the booth number. */
  function flagCard(card, kind, label, side) {
    var place = "vendor-flags-" + side;
    var strip = card.querySelector("." + place);
    if (!strip) {
      strip = document.createElement("ul");
      strip.className = "vendor-flags " + place;
      card.insertBefore(strip, card.firstChild);
    }

    var flag = document.createElement("li");
    flag.className = "vendor-flag vendor-flag-" + kind;
    flag.textContent = label;
    strip.appendChild(flag);
  }

  var NEW_FOR_DAYS = 7;

  /* Off until the market asks for it back. Everything else stays: the
     data-added dates on the cards, flagCard(), and the .vendor-flag styles.
     Flip this to true and the chips return, correct for whatever the date is
     that day — which is the whole reason the window is computed rather than
     typed in. Do not "clean up" the parts this switch currently makes
     unreachable. */
  var NEW_FLAGS_ON = false;

  var dated = document.querySelectorAll("[data-vendor][data-added]");
  if (NEW_FLAGS_ON && dated.length) {
    var now = new Date();
    var cutoff =
      Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()) -
      NEW_FOR_DAYS * 86400000;

    for (var n = 0; n < dated.length; n++) {
      var parts = dated[n].getAttribute("data-added").split("-");
      var added = Date.UTC(+parts[0], +parts[1] - 1, +parts[2]);
      /* >= rather than >, and written this way round so a malformed date
         gives NaN, fails the test and is simply left without a chip. */
      if (!(added >= cutoff)) continue;

      flagCard(dated[n], "new", "New", "end");
    }
  }

  /* ── Featured vendors float to the top ──────────────────
     The list in the HTML is alphabetical, one rule, easy to add to. The
     featured few are marked with data-featured, lifted out of it here and
     parked at the front, still alphabetical among themselves because they
     are taken in document order and re-inserted back to front.

     They are not labelled card by card. A "Featured" chip on each one said
     the same word four times over, in the busiest corner of the card, and
     the featured row ended up louder than the vendors in it. Instead a band
     goes above each group and says it once.

     The band is written here rather than in the HTML for the same reason
     the hoist is: a heading that says "Featured" over whatever happens to
     be alphabetically first would be wrong. With JavaScript off there is no
     band and no reordering — just the plain alphabetical list.

     The cap is real: four is what the row holds at full width, and a
     featured group that is most of the list features nothing. Anything past
     the fourth is left where alphabetical order puts it, and says so in the
     console. */
  var FEATURED_MAX = 4;

  if (vendorList) {
    var all = vendorList.querySelectorAll("[data-vendor]");
    var picked = [];
    for (var f = 0; f < all.length; f++) {
      if (all[f].hasAttribute("data-featured")) picked.push(all[f]);
    }

    while (picked.length > FEATURED_MAX) {
      var extra = picked.pop();
      extra.removeAttribute("data-featured");
      if (window.console && console.warn) {
        console.warn(
          "More than " + FEATURED_MAX + " featured vendors; ignoring " +
          (extra.querySelector(".vendor-name") || {}).textContent
        );
      }
    }

    /* No bands unless there is something to band off. Nobody featured means
       no "Featured" heading over an alphabetical list, and everybody
       featured means no "More vendors" heading over nothing — both would be
       labels that lie. The list simply renders as it stands. */
    if (picked.length && picked.length < all.length) {
      /* Back to front, each one to the head of the list, so they end up in
         the order they were found. */
      for (var g = picked.length - 1; g >= 0; g--) {
        vendorList.insertBefore(picked[g], vendorList.firstChild);
      }

      vendorList.insertBefore(band("Featured"), vendorList.firstChild);
      /* The first card that was not hoisted: the rest of the list starts
         here, so the second band goes immediately before it. */
      vendorList.insertBefore(
        band("More vendors", "rest"),
        picked[picked.length - 1].nextElementSibling
      );
    }
  }

  function band(label, kind) {
    var row = document.createElement("li");
    row.className = "vendors-band" + (kind ? " vendors-band-" + kind : "");
    row.setAttribute("data-vendors-band", "");
    /* Not a heading element: the vendor names are already h2s and the band
       does not contain them, so adding a heading here would claim a nesting
       that is not in the markup. */
    row.textContent = label;
    return row;
  }

  /* ── Events expire into the past list ────────────────────
     An entry stops being current the day AFTER its last date: a sale on the
     25th is still on all day on the 25th and belongs in the past list on the
     26th.

     That day is worked out from the <time> elements in the entry's own date
     line rather than typed in beside them. The date is already in the markup
     twice, as a real datetime and as the words next to it; a third copy in an
     attribute is a third thing to keep in step, and the one nobody would
     notice had gone stale. The latest <time> wins, so a sale spanning a
     weekend expires after the Sunday, not after the Saturday.

     Everything here fails towards leaving the entry alone: a date that will
     not parse is skipped, and an entry with nothing to go on never expires.
     The worst case is a stale entry somebody has to move by hand, which is
     the situation this replaced, rather than a live sale vanishing off the
     page the morning it opens.

     data-until overrides it: the LAST DAY the entry shows, and it moves to
     the past list the day after. For news that should stay up longer (or
     shorter) than its week, or an entry with no date to work from. The
     holiday hours post is the case: data-until="2027-01-02" keeps it up
     through the last day on its flyer. It is the same attribute, with the same
     meaning, as the holiday hours lines on the home page; it used to be
     data-expires, counted as the day it came DOWN, which was a day off from
     those lines and easy to get wrong.

     Dates are compared as UTC calendar days on both sides. `new
     Date("2026-10-26")` parses as UTC midnight while `new Date()` is local,
     and mixing the two moves the boundary by a day either side of midnight
     depending on the reader's clock.

     With JavaScript off nothing moves. The entry stays in the upcoming list
     with its date on it, which reads as a stale page rather than a broken
     one, and the market can still move it by hand. */
  function dayUTC(iso) {
    var p = String(iso).slice(0, 10).split("-");
    return Date.UTC(+p[0], +p[1] - 1, +p[2]);
  }

  /* A news item is not an event: there is no date to be over, so it runs for
     a week from the day it went up. Long enough that a regular visitor sees
     it, short enough that "now a Trust Acadiana member" is not still the
     market's latest news in March. */
  var NEWS_FOR_DAYS = 7;

  /* The floor under that week: this many of the most recently posted news
     items stay in the current column even once their week is up. News is
     occasional, and an empty "News" column reads as a market with nothing
     going on, which is worse than last week's news still being there. So
     the latest post holds its place until a newer one is posted, and then
     it ages out on its own schedule like everything else.

     Only for news. An event that is over is over: showing last Saturday's
     sale as current would send somebody to a car park with nobody in it.

     0 turns it off. The newest are picked by data-posted, so an item with
     no posting date can never be kept by this.

     A post with data-until is never kept either. That attribute is a
     stated last day: the holiday hours post shows through 2 January, and
     holding it as "the latest news" after that would show New Year's
     hours that have passed. Such a post simply does not count, so the
     newest post WITHOUT an end date is the one held, and it can sit beside
     the dated one while that runs. */
  var NEWS_ALWAYS_SHOW = 1;

  function postedDay(entry) {
    var posted = entry.getAttribute("data-posted");
    return posted ? dayUTC(posted) : NaN;
  }

  /* The n most recently posted entries in a list, leaving out any with a
     stated end date. Ties keep the order of the markup, which runs newest
     first, because sort is stable. */
  function newest(list, n) {
    if (!n) return [];
    var dated = [];
    for (var i = 0; i < list.length; i++) {
      if (list[i].hasAttribute("data-until")) continue;
      if (!isNaN(postedDay(list[i]))) dated.push(list[i]);
    }
    dated.sort(function (a, b) { return postedDay(b) - postedDay(a); });
    return dated.slice(0, n);
  }

  function expiryOf(entry) {
    /* 1. An explicit last day always wins, for anything that should linger
          or come down early. It shows through that day and expires the
          next. */
    var stated = entry.getAttribute("data-until");
    if (stated) return dayUTC(stated) + 86400000;

    /* 2. data-posted marks the entry as news, and news runs for a week from
          the day it went up.

          This is checked BEFORE the <time> below, and the order matters: a
          news entry shows its posting date in the same .event-when line an
          event shows its event date in, so both now have a <time>. Read the
          other way round, "posted on the 13th" would be treated as "happens
          on the 13th" and the item would come down on the 14th instead of
          the 20th. data-posted is the thing that says which kind it is. */
    var posted = entry.getAttribute("data-posted");
    if (posted) return dayUTC(posted) + NEWS_FOR_DAYS * 86400000;

    /* 3. An event expires the day after its last date. Only the date line
          counts, not every <time> in the entry: a date mentioned in the
          description ("on sale until...") would otherwise read as the
          entry's own and could hold it on the page for months. */
    var times = entry.querySelectorAll(".event-when time[datetime]");
    var last = null;
    for (var t = 0; t < times.length; t++) {
      var day = dayUTC(times[t].getAttribute("datetime"));
      /* > is false against NaN, so a malformed datetime is skipped rather
         than poisoning the result. */
      if (last === null || day > last) last = day;
    }
    if (last !== null) return last + 86400000;

    /* 4. Nothing to go on. It never expires, which is the safe way round:
          it stays put until somebody decides otherwise. */
    return NaN;
  }

  /* Current events are put in order here rather than trusted to the order
     they were typed in. Somebody who reads the top entry and stops should
     have read the thing they are most likely to miss.

     Two groups:

       1. UNDER WAY: today is on or after the entry's first date. These come
          first, and among them WHICHEVER ENDS SOONEST leads. That is the
          overlap rule. Merry Little Finds (13-24 December) and the Art Walk
          (19 December) both count as under way on the 19th, and the Art
          Walk ends that day, so it goes on top for its one day; from the
          20th it has moved to the past list and the promotion is back on
          top. On the 13th-18th the Art Walk has not started, so it waits in
          group 2 below the running promotion.

       2. NOT STARTED: after those, soonest start first, so a sale this
          Saturday is above one three weeks out.

     An undated entry counts as under way with no end, so it sits after the
     dated ones in group 1: a standing notice should not push a one-day
     event down on its day. Ties keep the order of the markup, because sort
     is stable.

     Only current events. Past lists run newest first and the News column
     is a handful of posts that do not need it. */
  function startOf(entry) {
    var times = entry.querySelectorAll(".event-when time[datetime]");
    var first = NaN;
    for (var t = 0; t < times.length; t++) {
      var day = dayUTC(times[t].getAttribute("datetime"));
      if (isNaN(day)) continue;
      if (isNaN(first) || day < first) first = day;
    }
    return first;
  }

  function sortSoonest(list) {
    var items = Array.prototype.slice.call(list.querySelectorAll(":scope > .event"));
    /* [group, day]: group 0 is under way, keyed by when it ends; group 1 is
       not started, keyed by when it starts. A finite stand-in rather than
       Infinity for "no end", so two of them compare as equal instead of
       Infinity - Infinity = NaN. */
    var NO_END = 8.64e15;
    var rank = function (el) {
      var start = startOf(el);
      if (!(todayUTC < start)) {            /* true for NaN: undated is on */
        var end = expiryOf(el);
        return [0, isNaN(end) ? NO_END : end];
      }
      return [1, start];
    };
    items.sort(function (a, b) {
      var ra = rank(a), rb = rank(b);
      return (ra[0] - rb[0]) || (ra[1] - rb[1]);
    });
    /* Re-appending moves each one to the end, so after the loop they sit
       in sorted order. Comments in the list stay where they are. */
    for (var i = 0; i < items.length; i++) list.appendChild(items[i]);
  }

  /* Two columns, two pairs of lists. An expired entry crosses into the
     past list of its OWN kind: a finished sale belongs under Previously >
     Events, a week-old announcement under Previously > News. Moving one
     into the other column would be the quickest way to make both columns
     untrustworthy. */
  var columns = [
    {
      from:  document.querySelector("[data-events-upcoming]"),
      to:    document.querySelector("[data-events-past]"),
      note:  document.querySelector("[data-events-empty]"),
      toCol: document.querySelector("[data-events-past-col]"),
      keep:  0,
      soonestFirst: true
    },
    {
      from:  document.querySelector("[data-news-upcoming]"),
      to:    document.querySelector("[data-news-past]"),
      note:  document.querySelector("[data-news-empty]"),
      toCol: document.querySelector("[data-news-past-col]"),
      keep:  NEWS_ALWAYS_SHOW
    }
  ];

  var stamp = new Date();
  var todayUTC = Date.UTC(stamp.getFullYear(), stamp.getMonth(), stamp.getDate());

  for (var c = 0; c < columns.length; c++) {
    var col = columns[c];
    if (!col.from || !col.to) continue;

    /* Sorted BEFORE anything expires, not after. The walk below sends
       finished entries to the head of the past list one at a time, so it
       has to meet them soonest first for the most recent to end on top.
       Sorting here means that holds even when the markup is out of order,
       and the past list stays newest first without being sorted itself. */
    if (col.soonestFirst) sortSoonest(col.from);

    var entries = col.from.querySelectorAll(".event");
    /* Chosen before anything moves, from everything authored as current. */
    var kept = newest(entries, col.keep);
    for (var e = 0; e < entries.length; e++) {
      /* Written this way round so NaN fails the test and leaves the entry
         exactly where the markup put it. */
      if (!(todayUTC >= expiryOf(entries[e]))) continue;
      if (kept.indexOf(entries[e]) !== -1) continue;

      /* The navy chip and the full-width flyer layout both belong to a
         current entry. A past one takes the plain caption. */
      entries[e].classList.remove("event-upcoming");

      /* To the head of the past list, which runs newest first. Entries are
         walked nearest-expiry first, so each one lands above the last and
         the most recently finished ends up on top. */
      col.to.insertBefore(entries[e], col.to.firstChild);
    }

    /* A current column with nothing left says so. A past one is hidden
       outright, heading and all, because "Previously: News" over an empty
       space is worse than no column. */
    if (col.note) col.note.hidden = col.from.querySelectorAll(".event").length !== 0;
    if (col.toCol) col.toCol.hidden = col.to.querySelectorAll(".event").length === 0;
  }

  /* ── Promotion popup ─────────────────────────────────────
     A <dialog data-promo="name"> on the home page opens on load until the
     visitor closes it. Reloading before they do brings it back; after they
     do, it stays closed on that browser for good. "Closed" is any way out:
     the Close button, Escape, a click on the dimmed page around it, or the
     button through to Events & News (they have seen it and gone to look,
     so it has done its job and should not greet them on the way back).

     Remembered per promotion: the key carries the data-promo name, so the
     next one with a new name is shown once to everyone, including people
     who closed this one.

     data-promo-until is the LAST DAY it shows, compared as a UTC calendar
     day: the same meaning as data-until on news and the holiday hours. It
     used to be the day it stopped, which was a day off from those.

     If localStorage is blocked (some private windows, strict privacy
     settings) the close cannot be remembered, and the popup opens on each
     visit to the home page. Rare, and the alternative, never showing it to
     those people at all, is worse. */
  var promo = document.querySelector("dialog[data-promo]");

  if (promo && typeof promo.showModal === "function") {
    var promoKey = "promo-closed:" + promo.getAttribute("data-promo");
    var promoUntil = promo.getAttribute("data-promo-until");

    var promoClosed = false;
    try { promoClosed = localStorage.getItem(promoKey) === "1"; } catch (e) {}

    var rememberPromo = function () {
      try { localStorage.setItem(promoKey, "1"); } catch (e) {}
    };

    var promoNow = new Date();
    var promoToday = Date.UTC(promoNow.getFullYear(), promoNow.getMonth(), promoNow.getDate());
    var promoOver = promoUntil ? promoToday > dayUTC(promoUntil) : false;

    /* The pill in the corner that brings it back, for someone who closed it
       and then wanted another look. Shown whenever the popup is closed while
       the promotion is running, hidden while it is open and once it ends. */
    var promoReopen = document.querySelector("[data-promo-reopen]");

    var openPromo = function () {
      var banner = promo.querySelector("img[data-src]");
      if (banner && !banner.getAttribute("src")) banner.src = banner.getAttribute("data-src");
      if (promoReopen) promoReopen.hidden = true;
      promo.showModal();
    };

    if (!promoOver) {
      /* Every way of closing a dialog fires "close", Escape included, so
         this one listener remembers them all and brings the pill out. */
      /* A dialog hands focus back to whatever opened it, but the pill is
         hidden while the dialog is up, so there is nothing to hand it back
         to and a keyboard user lands at the top of the page. When the pill
         opened it, focus goes back to the pill explicitly. */
      var openedFromPill = false;

      promo.addEventListener("close", function () {
        rememberPromo();
        if (promoReopen) {
          promoReopen.hidden = false;
          if (openedFromPill) promoReopen.focus();
        }
        openedFromPill = false;
      });

      if (promoReopen) promoReopen.addEventListener("click", function () {
        openedFromPill = true;
        openPromo();
      });

      Array.prototype.forEach.call(promo.querySelectorAll("[data-promo-close]"), function (btn) {
        btn.addEventListener("click", function () { promo.close(); });
      });

      /* The link navigates away, so "close" may never fire: remember first. */
      Array.prototype.forEach.call(promo.querySelectorAll("[data-promo-go]"), function (link) {
        link.addEventListener("click", rememberPromo);
      });

      /* A click on the backdrop lands on the <dialog> element itself; a
         click on the banner or the buttons lands on them instead. */
      promo.addEventListener("click", function (e) {
        if (e.target === promo) promo.close();
      });

      /* First visit (or not closed yet): open it. Closed before: just put
         the pill out, so it is there if they want it. */
      if (promoClosed) {
        if (promoReopen) promoReopen.hidden = false;
      } else {
        openPromo();
      }
    }
  }

  /* ── Linkable <details> ──────────────────────────────────
     Makes #send-your-links on the Our Vendors page work as a shareable
     link: the form is inside a closed <details>, and a plain anchor jump
     lands on a collapsed panel showing nothing.

     Newer browsers do open a <details> when a fragment points inside it,
     but not all of them, and not for the <details> element itself in every
     version. Twelve lines here means the link behaves the same everywhere
     rather than depending on which browser opened the email.

     Scrolled explicitly after opening: the browser did its jump while the
     panel was still shut, so by the time it expands the target has moved
     down the page. scroll-margin-top is left to the stylesheet's
     scroll-padding-top, which already accounts for the sticky header. */
  var openTarget = function () {
    var id = window.location.hash.slice(1);
    if (!id) return;

    var el = document.getElementById(id);

    /* A link to one entry on Events & News (events.html#art-walk-2026-12-19).
       The browser's own jump is aimed before this script has finished
       re-sorting the list and moving finished entries to the past list, and
       before the flyers above it have loaded, so it is aimed again here and
       on load. Same "instant" reasoning as below. */
    if (el && el.classList.contains("event")) {
      el.scrollIntoView({ block: "start", behavior: "instant" });
      return;
    }

    /* Also catch a link aimed at something INSIDE the panel, such as a
       field, not only at the panel itself. */
    var box = el && (el.tagName === "DETAILS" ? el : el.closest("details"));
    if (!box) return;

    box.open = true;
    /* "instant", not the site's default smooth: the page is arriving at
       this fragment, so it should already be there, not glide down from
       the top while the panel expands underneath. */
    box.scrollIntoView({ block: "start", behavior: "instant" });
  };

  openTarget();
  /* And once more when the page has finished loading. Two reasons: the
     browser makes its own jump to the fragment after this script runs, so
     the last word on where the page sits is not ours; and the banner image
     above the panel may still be arriving, which moves the target after an
     early scroll has already aimed at it. */
  window.addEventListener("load", openTarget);
  window.addEventListener("hashchange", openTarget);

  /* ── Dated lines (holiday hours) ─────────────────────────
     Anything with data-until="YYYY-MM-DD" shows up to and including that
     day and is hidden from the next. data-until="MM-DD" means that day
     every year. The elements are written hidden, so with JavaScript off
     none of them show: better no holiday hours than stale ones.

     Kept apart from the December theme on purpose: the New Year's Day line
     is dated 1 January, when the theme has already switched off.

     A [data-holiday-hours] block is shown only while at least one of its
     lines still applies, counting a December-only line (data-season-only)
     only in December. Compared as calendar days, by the visitor's date. */
  var dayNow = new Date();
  var dayToday = Date.UTC(dayNow.getFullYear(), dayNow.getMonth(), dayNow.getDate());
  var seasonNow = document.documentElement.getAttribute("data-season");

  /* :not(.event): event and news entries carry data-until too, with the
     same meaning, but they are MOVED to the past list by the code above,
     never hidden. */
  Array.prototype.forEach.call(document.querySelectorAll("[data-until]:not(.event)"), function (el) {
    var p = el.getAttribute("data-until").split("-");
    var until = p.length === 3
      ? Date.UTC(+p[0], +p[1] - 1, +p[2])
      : Date.UTC(dayNow.getFullYear(), +p[0] - 1, +p[1]);
    /* Written this way round so a date that will not parse (NaN) keeps the
       line hidden rather than showing it. */
    el.hidden = !(dayToday <= until);
  });

  Array.prototype.forEach.call(document.querySelectorAll("[data-holiday-hours]"), function (block) {
    var live = Array.prototype.some.call(block.querySelectorAll("[data-until]"), function (el) {
      var seasonOnly = el.getAttribute("data-season-only");
      return !el.hidden && (!seasonOnly || seasonOnly === seasonNow);
    });
    block.hidden = !live;
  });

  /* ── December snow ───────────────────────────────────────
     Falls in the top picture of each page while the December theme is on
     (the <head> switch has marked <html data-season="christmas">). Each
     flake is built here as its own pair of elements so it can turn by
     itself; the motion itself is all CSS (see "Snow" in styles.css), and
     this only scatters the flakes and gives each its own values.

     Never for anyone who has asked for less motion. */
  var snowOn = document.documentElement.getAttribute("data-season") === "christmas" &&
    !(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches);

  if (snowOn) {
    var rand = function (min, max) { return min + Math.random() * (max - min); };

    Array.prototype.forEach.call(
      document.querySelectorAll(".page-head-media, .hero-media"),
      function (box) {
        var snow = document.createElement("div");
        snow.className = "snow";
        snow.setAttribute("aria-hidden", "true");

        /* Enough to read as a light flurry, never a storm: roughly one
           flake per 15,000 square pixels, so about a dozen on the home
           photo and thirty across a full-width banner. */
        var area = box.clientWidth * box.clientHeight;
        var count = Math.max(8, Math.min(30, Math.round(area / 15000)));

        /* Spread evenly, but not in a grid. Purely random positions bunched
           up with this few flakes: one load put 15 of a banner's 30 in its
           left two-fifths and 3 in the fourth. So the width is cut into one
           strip per flake and each flake lands somewhere random inside its
           own strip; and the heights they start at are spread the same
           way, by giving each flake its own slot in a shuffled list. */
        var slots = [];
        for (var k = 0; k < count; k++) slots.push(k);
        for (var k2 = slots.length - 1; k2 > 0; k2--) {
          var j = Math.floor(Math.random() * (k2 + 1));
          var tmp = slots[k2]; slots[k2] = slots[j]; slots[j] = tmp;
        }
        /* The larger flakes in front go in every third strip, starting at a
           random one, so they are spread along the width too. */
        var frontOffset = Math.floor(Math.random() * 3);

        for (var i = 0; i < count; i++) {
          /* About a third in front: larger, detailed, faster, swaying and
             turning more. The rest at the back: small, simple, slow. */
          var front = i % 3 === frontOffset;
          var fallDur = front ? rand(10, 14) : rand(15, 22);
          var swayDur = front ? rand(2.4, 4) : rand(3, 5);

          var fall = document.createElement("span");
          fall.className = "snow-fall";
          var left = (i + rand(0.15, 0.85)) / count * 100;
          fall.style.setProperty("--left", left.toFixed(1) + "%");
          fall.style.setProperty("--fall-dur", fallDur.toFixed(1) + "s");
          /* Negative delays start each flake partway through its fall and
             its sway, so the picture is already snowing when it appears.
             How far through comes from the flake's shuffled slot, so the
             starting heights are spread down the picture too. */
          var phase = (slots[i] + rand(0.2, 0.8)) / count;
          fall.style.setProperty("--fall-delay", (-phase * fallDur).toFixed(1) + "s");

          var flake = document.createElement("span");
          flake.className = "snow-flake" + (front ? " is-detailed" : "");
          var size = front ? rand(12, 17) : rand(8, 11);
          fall.style.setProperty("--size", size.toFixed(1) + "px");
          flake.style.setProperty("--o", (front ? rand(0.9, 1) : rand(0.7, 0.85)).toFixed(2));
          flake.style.setProperty("--sway", (front ? rand(14, 26) : rand(8, 16)).toFixed(0) + "px");
          /* The turn goes with the sway: the same animation carries both,
             so a flake turns the way it is drifting. */
          flake.style.setProperty("--turn", (front ? rand(60, 120) : rand(35, 70)).toFixed(0) + "deg");
          flake.style.setProperty("--sway-dur", swayDur.toFixed(1) + "s");
          flake.style.setProperty("--sway-delay", (-rand(0, swayDur)).toFixed(1) + "s");

          fall.appendChild(flake);
          snow.appendChild(fall);
        }

        /* How far to fall: the picture's height, plus a margin so a flake
           is fully out of sight before it starts again. Re-measured when
           the picture changes size, e.g. turning a phone. */
        var measure = function () {
          snow.style.setProperty("--fall", (box.clientHeight + 24) + "px");
        };
        measure();
        if (window.ResizeObserver) new ResizeObserver(measure).observe(box);
        else window.addEventListener("resize", measure);

        box.appendChild(snow);
      });
  }

  /* ── Mailto forms ────────────────────────────────────────
     Every form with data-mailto is handled here: the contact form
     on the home page and the booth inquiry form on Become a Vendor.
     Each hands its message to the visitor's own email app,
     pre-filled. Deliberate: no form service to depend on, and the
     reply address comes from their mail app so it is always valid.
     If an action= is ever set on a form (Formspree, Netlify, etc.)
     we step aside and let the browser submit it normally. */

  var forms = document.querySelectorAll("form[data-mailto]");

  Array.prototype.forEach.call(forms, function (form) {
    if (form.getAttribute("action")) return;

    var note = form.querySelector(".form-note");
    var to = form.dataset.mailto;
    var cc = form.dataset.mailtoCc;

    /* A mailto can carry several addresses separated by commas, but each
       address has to be encoded on its own. Running encodeURIComponent over
       the whole list turns the separators into %2C and some mail apps then
       treat the lot as one malformed recipient. */
    var addrs = function (list) {
      return list.split(",").map(function (a) {
        return encodeURIComponent(a.trim());
      }).join(",");
    };

    var say = function (text, state) {
      if (!note) return;
      note.textContent = text;
      if (state) { note.dataset.state = state; } else { delete note.dataset.state; }
    };

    // Label text for a field, so extra fields can caption themselves
    // in the email body without the script knowing their names.
    var labelFor = function (el) {
      // Cloned repeat rows carry their own caption: they have no id, so
      // there is no <label for> to find.
      if (el.dataset && el.dataset.label) return el.dataset.label;
      var lab = el.id && form.querySelector('label[for="' + el.id + '"]');
      if (!lab) return el.name;
      // Drop the "optional" tag so it doesn't caption the email line.
      var copy = lab.cloneNode(true);
      Array.prototype.forEach.call(copy.querySelectorAll(".field-opt"), function (n) {
        n.parentNode.removeChild(n);
      });
      return copy.textContent.trim();
    };

    form.addEventListener("submit", function (e) {
      e.preventDefault();

      // Flag empty/invalid fields rather than relying on the browser
      // bubble, since we suppressed it with novalidate.
      var invalid = null;
      Array.prototype.forEach.call(form.elements, function (el) {
        if (!el.name) return;
        var bad = !el.checkValidity();
        el.setAttribute("aria-invalid", bad ? "true" : "false");
        if (bad && !invalid) invalid = el;
      });

      if (invalid) {
        say("Please fill in the required fields before sending.", "error");
        invalid.focus();
        return;
      }

      var data = new FormData(form);
      // A form may ask for one "name" or for first and last separately.
      var name = (data.get("name") ||
        ((data.get("firstName") || "") + " " + (data.get("lastName") || ""))).trim();

      // Anything beyond name and message gets its own line, captioned
      // with its label, so a form can add fields without touching this.
      var extras = [];
      Array.prototype.forEach.call(form.elements, function (el) {
        if (!el.name || !el.value.trim()) return;
        if (["name", "firstName", "lastName", "message"].indexOf(el.name) !== -1) return;
        /* data-raw prints the value on its own, with no caption. Used for
           the link rows: "Website or social media: facebook.com/x" three
           times over is noise when the URLs speak for themselves. The
           field keeps its data-label, which is what a screen reader reads
           on the cloned rows. */
        extras.push(el.hasAttribute("data-raw")
          ? el.value.trim()
          : labelFor(el) + ": " + el.value.trim());
      });

      // No email line in the signature: the visitor's mail app supplies
      // the real From address, which is why the forms don't ask for one.
      var subject = (form.dataset.subject || "Website inquiry") + " from " + name;
      // The message is optional on some forms, so only include it if given.
      var msg = (data.get("message") || "").trim();
      var body =
        (msg ? msg + "\n\n" : "") +
        "--\n" + name +
        (extras.length ? "\n" + extras.join("\n") : "");

      window.location.href =
        "mailto:" + addrs(to) +
        "?subject=" + encodeURIComponent(subject) +
        "&body=" + encodeURIComponent(body) +
        (cc ? "&cc=" + addrs(cc) : "");

      say("Opening your email app with the message ready to send. If nothing happens, email us at " + to + ".");
    });
  });
})();
