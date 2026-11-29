const HOST = "github";

const CONTENT_FOLDER = "content/";

const isLiveSite =
  location.protocol.indexOf("http") === 0 &&
  location.hostname !== "localhost" &&
  location.hostname !== "127.0.0.1";

function photoUrl(src, width) {
  if (!src) return "";

  if (src.indexOf("images.pexels.com") !== -1) {
    return src.replace(/([?&])w=\d+/, "$1w=" + width);
  }

  if (/^https?:\/\//.test(src)) return src;

  const path = "/" + src.replace(/^\/+/, "");
  if (isLiveSite && HOST === "netlify") {
    return "/.netlify/images?url=" + encodeURIComponent(path) + "&w=" + width;
  }
  if (isLiveSite && HOST === "cloudflare") {
    return "/cdn-cgi/image/width=" + width + ",format=auto" + path;
  }

  return path.slice(1);
}

function imgTag(src, width, alt, extra) {
  const original = /^https?:\/\//.test(src || "") ? src : (src || "").replace(/^\/+/, "");
  return '<img src="' + esc(photoUrl(src, width)) + '"' +
    ' data-original="' + esc(original) + '"' +
    ' alt="' + esc(alt || "") + '"' +

    (/space-screen-image/.test(extra || "") ? "" : ' loading="lazy"') +
    (extra || "") + ">";
}

const MISSING_COLOURS = { background: "#e8d3cc", ring: "#c9a26b", crest: "#a8834f" };
let missingTile = null;

function missingPhotoTile() {
  if (missingTile) return missingTile;
  missingTile = new Promise(function (resolve) {
    const canvas = document.createElement("canvas");
    canvas.width = 1200;
    canvas.height = 900;
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = MISSING_COLOURS.background;
    ctx.fillRect(0, 0, 1200, 900);
    ctx.strokeStyle = MISSING_COLOURS.ring;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(600, 450, 150, 0, Math.PI * 2);
    ctx.stroke();
    const finish = function () {
      try { resolve(canvas.toDataURL("image/png")); } catch (e) { resolve(""); }
    };

    const crestVar = getComputedStyle(document.documentElement).getPropertyValue("--crest");
    const match = crestVar.match(/url\(["']?([^"')]+)["']?\)/);
    const crest = new Image();
    crest.onload = function () {
      const w = 230, h = w * crest.naturalHeight / crest.naturalWidth;
      const tint = document.createElement("canvas");
      tint.width = w;
      tint.height = h;
      const t = tint.getContext("2d");
      t.drawImage(crest, 0, 0, w, h);
      t.globalCompositeOperation = "source-in";
      t.fillStyle = MISSING_COLOURS.crest;
      t.fillRect(0, 0, w, h);
      ctx.drawImage(tint, 600 - w / 2, 450 - h / 2);
      finish();
    };
    crest.onerror = finish;
    crest.src = match ? match[1] : "images/stables-logo.png";
  });
  return missingTile;
}

function useBackupPhoto(img) {
  if (!img || img.dataset.backupUsed) return;
  img.dataset.backupUsed = "true";
  img.classList.add("photo-missing");
  missingPhotoTile().then(function (url) { if (url) img.src = url; });
}

function setPhoto(img, src, width, alt) {
  if (!img) return;

  if (src === "" || src === null) { useBackupPhoto(img); return; }
  if (!src) return;
  img.dataset.original = /^https?:\/\//.test(src) ? src : src.replace(/^\/+/, "");
  img.src = photoUrl(src, width);
  if (alt !== undefined) img.alt = alt || "";
}

document.addEventListener("error", function (event) {
  const img = event.target;
  if (img.tagName !== "IMG" || !img.dataset.original) return;
  if (img.getAttribute("src") !== img.dataset.original) {
    img.src = img.dataset.original;
    event.stopImmediatePropagation();
  }
}, true);

function esc(text) {
  return String(text == null ? "" : text)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function paragraphs(text) {
  return String(text || "")
    .split(/\n\s*\n/)
    .map(function (p) { return p.trim(); })
    .filter(Boolean)
    .map(function (p) { return "<p>" + esc(p).replace(/\n/g, "<br>") + "</p>"; })
    .join("");
}

function slug(text) {
  return String(text || "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "") || "event";
}

function readDate(text) {
  const parts = String(text || "").slice(0, 10).split("-").map(Number);
  return new Date(parts[0], parts[1] - 1, parts[2]);
}

function longDate(text) {
  return readDate(text).toLocaleDateString("en-AU", {
    weekday: "long", day: "numeric", month: "long", year: "numeric"
  });
}

function shortDate(text) {
  return readDate(text).toLocaleDateString("en-AU", {
    weekday: "short", day: "numeric", month: "short"
  }).replace(",", "");
}

function isShown(item) {
  if (!item) return false;
  if (item.show === false) return false;
  return String(item.show == null ? "" : item.show).trim().toLowerCase() !== "no";
}

function shown(list) {
  return (list || []).filter(isShown);
}

function lastDay(e) {
  if (e.end_date && !isNaN(readDate(e.end_date)) && readDate(e.end_date) > readDate(e.date)) {
    return e.end_date;
  }
  return e.date;
}

function upcoming(events) {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return shown(events)
    .filter(function (e) { return e.photo && String(e.photo).trim(); })
    .filter(function (e) { return e.date && readDate(lastDay(e)) >= today; })
    .sort(function (a, b) { return readDate(a.date) - readDate(b.date); });
}

function eventDates(e) {
  const end = lastDay(e);
  if (end === e.date) return shortDate(e.date);
  const a = readDate(e.date), b = readDate(end);
  const day = function (d) { return d.toLocaleDateString("en-AU", { weekday: "short" }).replace(",", "") + " " + d.getDate(); };
  return a.getMonth() === b.getMonth() && a.getFullYear() === b.getFullYear()
    ? day(a) + " \u2013 " + shortDate(end)
    : shortDate(e.date) + " \u2013 " + shortDate(end);
}

function delay(i) {
  const d = (i % 3) * 0.12;
  return d ? ' style="--delay: ' + d + 's"' : "";
}

function registerLink(title) {
  return "connect?event=" +
    encodeURIComponent(String(title).replace(/^\[|\]$/g, "")) + "#enquire";
}

function load(name) {
  return fetch(CONTENT_FOLDER + name + ".json", { cache: "no-cache" })
    .then(function (response) { return response.ok ? response.json() : null; })
    .catch(function () { return null; });
}

function fillSite(site) {
  if (!site) return;
  if (site.crest) useCrest(photoUrl(site.crest, 900));
  if (site.name) {
    document.querySelectorAll(".brand-name").forEach(function (el) { el.textContent = site.name; });
    document.querySelectorAll(".brand[aria-label]").forEach(function (el) {
      el.setAttribute("aria-label", site.name + ", home");
    });
  }

  const art = document.querySelector(".cx-horse");
  if (art && site.contact_art) {
    const isPhoto = String(site.contact_art_style || "").toLowerCase() === "photo";
    setPhoto(art, site.contact_art, 1800);
    art.classList.toggle("is-photo", isPhoto);
    const hero = art.closest(".cx-hero");
    if (isPhoto && hero) {
      hero.classList.add("has-photo");
      hero.insertBefore(art, hero.firstChild);
    }
    if (isPhoto && site.contact_art_description) {
      art.alt = site.contact_art_description;
      art.removeAttribute("aria-hidden");
    }
  }
}

const CREST_MAX_WIDTH = 900;
const CREST_TOLERANCE = 18;

function setCrest(url) {
  document.documentElement.style.setProperty("--crest", 'url("' + url.replace(/"/g, "%22") + '")');
}

function useCrest(src) {
  const root = document.documentElement;
  let remembered = null;
  try { remembered = sessionStorage.getItem("crest:" + src); } catch (e) {  }
  if (remembered) { setCrest(remembered); return; }

  root.classList.add("crest-loading");
  const done = function (url) {
    setCrest(url);
    root.classList.remove("crest-loading");
  };
  const giveUp = window.setTimeout(function () { done(src); }, 4000);

  const img = new Image();
  img.crossOrigin = "anonymous";
  img.onload = function () {
    window.clearTimeout(giveUp);
    let url = src;
    try {
      url = seeThroughCrest(img) || src;
      if (url !== src) sessionStorage.setItem("crest:" + src, url);
    } catch (e) {  }
    done(url);
  };
  img.onerror = function () { window.clearTimeout(giveUp); done(src); };
  img.src = src;
}

function seeThroughCrest(img) {
  const scale = Math.min(1, CREST_MAX_WIDTH / img.naturalWidth);
  const w = Math.max(1, Math.round(img.naturalWidth * scale));
  const h = Math.max(1, Math.round(img.naturalHeight * scale));
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  ctx.drawImage(img, 0, 0, w, h);
  const data = ctx.getImageData(0, 0, w, h);
  const px = data.data;

  let clear = 0;
  for (let i = 3; i < px.length; i += 16) if (px[i] < 200) clear++;
  if (clear > px.length / 16 * 0.05) return null;

  const patch = Math.max(2, Math.round(Math.min(w, h) * 0.03));
  const bg = [0, 0, 0];
  let n = 0;
  [[0, 0], [w - patch, 0], [0, h - patch], [w - patch, h - patch]].forEach(function (c) {
    for (let y = c[1]; y < c[1] + patch; y++) {
      for (let x = c[0]; x < c[0] + patch; x++) {
        const i = (y * w + x) * 4;
        bg[0] += px[i]; bg[1] += px[i + 1]; bg[2] += px[i + 2]; n++;
      }
    }
  });
  bg[0] /= n; bg[1] /= n; bg[2] /= n;

  const far = new Float32Array(w * h);
  let farthest = 0;
  for (let p = 0; p < w * h; p++) {
    const i = p * 4;
    const d = Math.max(Math.abs(px[i] - bg[0]), Math.abs(px[i + 1] - bg[1]), Math.abs(px[i + 2] - bg[2]));
    far[p] = d;
    if (d > farthest) farthest = d;
  }
  if (farthest <= CREST_TOLERANCE) return null;

  const solidAt = CREST_TOLERANCE + (farthest - CREST_TOLERANCE) * 0.45;
  let top = h, bottom = -1, left = w, right = -1;
  for (let p = 0; p < w * h; p++) {
    const a = Math.round(255 * Math.min(1, Math.max(0, (far[p] - CREST_TOLERANCE) / (solidAt - CREST_TOLERANCE))));
    px[p * 4 + 3] = a;
    if (a > 24) {
      const x = p % w, y = (p - x) / w;
      if (y < top) top = y;
      if (y > bottom) bottom = y;
      if (x < left) left = x;
      if (x > right) right = x;
    }
  }
  ctx.putImageData(data, 0, 0);

  const pad = Math.round(Math.max(w, h) * 0.02);
  left = Math.max(0, left - pad); top = Math.max(0, top - pad);
  right = Math.min(w - 1, right + pad); bottom = Math.min(h - 1, bottom + pad);
  const out = document.createElement("canvas");
  out.width = right - left + 1;
  out.height = bottom - top + 1;
  out.getContext("2d").drawImage(canvas, left, top, out.width, out.height, 0, 0, out.width, out.height);
  return out.toDataURL("image/png");
}

function richText(text) {
  return esc(text).replace(/\*([^*]+)\*/g, "<em>$1</em>");
}

function paragraphs(text) {
  return String(text || "").split(/\n\s*\n/).map(function (p) { return p.trim(); })
    .filter(Boolean).map(function (p) { return "<p>" + richText(p).replace(/\n/g, "<br>") + "</p>"; }).join("");
}

function fillAbout(about) {
  if (!about || !document.querySelector("[data-about], [data-about-part]")) return;
  const get = function (path) {
    return path.split(".").reduce(function (o, k) { return o && o[k]; }, about);
  };

  document.querySelectorAll("[data-about]").forEach(function (el) {
    const value = get(el.dataset.about);
    if (value) el.innerHTML = richText(value);
  });

  document.querySelectorAll("[data-about-text]").forEach(function (el) {
    const value = get(el.dataset.aboutText);
    if (value) el.innerHTML = paragraphs(value);
  });

  ["story", "property"].forEach(function (part) {
    const img = document.querySelector('[data-about-part="' + part + '"] [data-about-photo]');
    const p = about[part];
    if (img && p && p.photo !== undefined) setPhoto(img, p.photo, 1000, p.photo_description || "");
  });

  const media = about.media || {};
  const mediaBox = document.querySelector('[data-about-part="media"]');
  if (mediaBox) {
    if (String(media.show || "").toLowerCase() === "no") {
      mediaBox.hidden = true;
    } else {
      const frame = mediaBox.querySelector("[data-about-video]");
      const player = media.video ? videoPlayerFor(media.video) : null;

      if (frame && player) frame.src = player.src.replace(/([?&])autoplay=1&?/, "$1").replace(/[?&]$/, "");
      if (frame && media.video_title) frame.title = media.video_title;
      const credit = mediaBox.querySelector("[data-about-credit]");
      if (credit && media.credit) credit.innerHTML = richText(media.credit);
      const full = mediaBox.querySelector("[data-about-full]");
      if (full) {
        if (media.full_link) {
          full.href = media.full_link;
          full.innerHTML = esc(media.full_link_label || "Watch the full episode");
        } else {
          full.hidden = true;
        }
      }
    }
  }

  const quote = about.quote || {};
  const q = document.querySelector("[data-about-quote]");
  if (q && quote.text) q.innerHTML = "&ldquo;" + richText(quote.text) + "&rdquo;";
  const c = document.querySelector("[data-about-quote-credit]");
  if (c && quote.credit) c.innerHTML = "&mdash; " + esc(quote.credit);

  const values = (about.mission && about.mission.values) || [];
  const list = document.querySelector("[data-about-values]");
  if (list && values.length) {
    list.innerHTML = values.filter(Boolean).map(function (v, i) {
      const n = (i + 1 < 10 ? "0" : "") + (i + 1);
      return '<li class="reveal"' + (i % 4 ? ' style="--delay: ' + (i % 4) * 0.1 + 's"' : "") + ">" +
        '<span class="value-number">' + n + '</span><span class="value-name">' + esc(v) + "</span></li>";
    }).join("");
  }
}

function fillHomePhotos(home) {
  if (!home) return;

  const video = document.querySelector(".hero video");
  if (video) {
    if (home.opening_photo) video.poster = photoUrl(home.opening_photo, 1920);
    if (home.play_video === false) {
      video.querySelectorAll("source").forEach(function (s) { s.remove(); });
      video.removeAttribute("autoplay");
      video.load();
    }
  }

  const collage = document.querySelectorAll(".collage-photos img");
  (home.collage || []).forEach(function (item, n) {
    if (item && collage[n]) setPhoto(collage[n], item.photo, 1000, item.photo_description);
  });

  setPhoto(document.querySelector(".closing-bg"), home.closing_photo, 1920, "");
}

function fillHomeEvents(events) {
  const box = document.querySelector(".next-event .scroll-fade");
  if (!box || !events) return;

  box.innerHTML = upcoming(events).map(function (e, i) {
    const facts = [e.time, e.where, e.cost].filter(Boolean).map(esc).join(" &middot; ");
    return (
      '<article class="featured-event' + (i === 0 ? " is-current" : "") + '" data-date="' + esc(e.date) + '"' +
        (lastDay(e) !== e.date ? ' data-end="' + esc(lastDay(e)) + '"' : "") + ">" +
        imgTag(e.photo, 1200, e.photo_description) +
        "<div>" +
          '<span class="featured-date">' + esc(e.date) + "</span>" +
          "<h3>" + esc(e.title) + "</h3>" +
          "<p>" + esc(e.description) + "</p>" +
          (facts ? "<p>" + facts + "</p>" : "") +
          '<div class="featured-actions">' +
            '<a href="' + registerLink(e.title) + '" class="button button-dark button-main">Register interest</a>' +
            '<a href="events#' + slug(e.title) + '" class="text-link">Event details &rarr;</a>' +
          "</div>" +
        "</div>" +
      "</article>"
    );
  }).join("");
}

function fillHomeSpaces(spaces) {
  if (!spaces) return;
  ["house", "stables", "garden"].forEach(function (key) {
    const panel = document.querySelector('.space-panel[href="spaces#' + key + '"]');
    const s = spaces[key];
    if (!panel || !s) return;
    if (s.photo) panel.querySelector("img").outerHTML = imgTag(s.photo, 1200, s.photo_description);
    if (s.tagline) panel.querySelector(".eyebrow").textContent = s.tagline;
  });
}

function eventShortDate(text) {
  return readDate(text).toLocaleDateString("en-AU", {
    weekday: "short", day: "numeric", month: "short"
  }).replace(",", "");
}

const PHOTO_FOCUS = { left: "25%", centre: "50%", center: "50%", right: "75%" };

function dateBadge(text) {
  const d = readDate(text);
  if (isNaN(d)) return "";
  const month = d.toLocaleDateString("en-AU", { month: "short" }).replace(".", "");
  return '<span class="ev-badge" aria-hidden="true">' +
    '<span class="ev-badge-month">' + esc(month) + "</span>" +
    '<span class="ev-badge-day">' + d.getDate() + "</span>" +
  "</span>";
}

function fillEventList(events) {
  const list = document.querySelector(".event-list");
  if (!list || !events) return;

  const items = upcoming(events);
  if (items.length === 0) {
    list.innerHTML = '<p class="content-empty">New events are on their way. Check back soon.</p>';
    return;
  }

  list.classList.add("ev-list");

  function card(e) {
    const id = slug(e.title);
    const title = esc(e.title);
    const date = eventShortDate(e.date);
    const dates = eventDates(e);
    const focus = PHOTO_FOCUS[String(e.photo_focus || "").toLowerCase()] || "50%";

    return (
      '<article class="ev-card" id="' + id + '" style="--focus: ' + focus + '">' +

        '<div class="ev-media reveal">' +
          '<button type="button" class="ev-photo" aria-expanded="false"' +
            ' aria-controls="' + id + '-details" aria-label="See more about ' + title + '">' +
            imgTag(e.photo, 1200, e.photo_description) +
            '<span class="ev-tone" aria-hidden="true"></span>' +
            '<span class="ev-veil" aria-hidden="true"></span>' +
            '<span class="ev-spine" aria-hidden="true">' + title + "</span>" +
            '<span class="ev-more" aria-hidden="true"><span class="ev-line"></span>See more</span>' +
            dateBadge(e.date) +
          "</button>" +
          '<div class="ev-caption">' +
            "<h3>" + title + "</h3>" +

            '<p class="ev-date visually-hidden">' + esc(date) + "</p>" +
          "</div>" +
        "</div>" +

        '<div class="ev-details" id="' + id + '-details" inert>' +
          '<div class="ev-details-inner">' +
            '<div class="ev-head">' +
              "<h3>" + title + "</h3>" +
              '<button type="button" class="ev-close"><span class="ev-line"></span>Close</button>' +
            "</div>" +
            (e.description ? '<p class="ev-about">' + esc(e.description) + "</p>" : "") +
            '<ul class="ev-facts">' +
              "<li><strong>When</strong> " + esc(dates) + (e.time ? " &middot; " + esc(e.time) : "") + "</li>" +
              (e.where ? "<li><strong>Where</strong> " + esc(e.where) + "</li>" : "") +
              (e.host ? "<li><strong>Host</strong> " + esc(e.host) + "</li>" : "") +
              (e.cost ? "<li><strong>Cost</strong> " + esc(e.cost) + "</li>" : "") +
            "</ul>" +
            '<a href="' + registerLink(e.title) + '" class="button button-dark button-main">Register interest</a>' +
          "</div>" +
        "</div>" +
      "</article>"
    );
  }

  let html = "";
  for (let i = 0; i < items.length; i += 3) {
    const row = items.slice(i, i + 3);
    const n = i / 3;
    html += '<div class="ev-row' + (n > 0 ? " is-later" : "") + '"' +
      (n > 0 ? ' data-batch="' + Math.ceil(n / 2) + '"' : "") + ">" +
      row.map(card).join("") + "</div>";
  }
  if (items.length > 3) {
    html += '<div class="ev-show">' +
      '<span class="ev-show-line" aria-hidden="true"></span>' +
      '<button type="button" class="ev-show-more" aria-expanded="false">' +
        '<span class="ev-show-arrow" aria-hidden="true">' +
          '<svg viewBox="0 0 120 16" focusable="false"><path d="M2 2 L60 14 L118 2" fill="none" stroke="currentColor" stroke-width="1.2"/></svg>' +
        "</span>" +
        '<span class="ev-show-label">More events</span>' +
      "</button>" +
      '<button type="button" class="ev-show-all">Show all ' + items.length + "</button>" +
    "</div>";
  }
  list.innerHTML = html;
}

function albumDate(a) {
  if (a.when) return a.when;
  if (!a.date) return "";
  const start = readDate(a.date);
  if (isNaN(start)) return "";
  const full = { day: "numeric", month: "long", year: "numeric" };
  const end = a.end_date ? readDate(a.end_date) : null;
  if (!end || isNaN(end) || end <= start) return start.toLocaleDateString("en-AU", full);
  if (start.getMonth() === end.getMonth() && start.getFullYear() === end.getFullYear()) {
    return start.getDate() + " \u2013 " + end.toLocaleDateString("en-AU", full);
  }
  return start.toLocaleDateString("en-AU", { day: "numeric", month: "long" }) + " \u2013 " +
    end.toLocaleDateString("en-AU", full);
}

function fillAlbums(albums) {
  const grid = document.querySelector(".album-grid");
  if (!grid || !albums) return;

  const list = shown(albums).filter(function (a) {
    return a.cover || [].concat(a.photos || []).filter(Boolean).length;
  }).map(function (a, i) { return { a: a, i: i }; })

    .sort(function (x, y) {
      const dx = x.a.date ? readDate(x.a.date).getTime() : -Infinity;
      const dy = y.a.date ? readDate(y.a.date).getTime() : -Infinity;
      return dy - dx || x.i - y.i;
    }).map(function (x) { return x.a; });

  if (list.length === 0) {
    grid.innerHTML = '<p class="content-empty">Photos from our events will appear here.</p>';
    return;
  }

  grid.classList.add("album-carousel");
  grid.innerHTML = list.map(function (a, i) {

    const photos = [].concat(a.photos || []).filter(Boolean);
    const cover = a.cover || photos[0];
    const meta = [albumDate(a), a.space].filter(Boolean).map(esc).join(" &middot; ");
    const count = photos.length + (photos.length === 1 ? " photo" : " photos");

    const strip = photos.slice(0, 4).map(function (p, n) {
      const more = n === 3 && photos.length > 4 ? '<span class="album-strip-more">+ ' + (photos.length - 4) + "</span>" : "";
      return '<button class="album-open album-thumb" type="button" data-start="' + n + '"' +
        ' aria-label="' + esc(a.title + ": open photo " + (n + 1)) + '">' +
        imgTag(p, 400, "") + more + "</button>";
    }).join("");
    return (
      '<article class="album' + (i === 0 ? " is-current" : "") + '" data-index="' + i + '">' +
        '<div class="album-feature">' +
          '<button class="album-open album-cover-button" type="button" aria-label="' + esc("Open the album: " + a.title) + '">' +
            '<span class="album-cover">' +
              imgTag(cover, 1400, a.title) +
              '<span class="album-count">' + count + "</span>" +
            "</span>" +
          "</button>" +
          (strip ? '<div class="album-strip">' + strip + "</div>" : "") +
        "</div>" +
        '<div class="album-text">' +
          (meta ? '<p class="album-when">' + meta + "</p>" : "") +
          "<h3>" + esc(a.title) + "</h3>" +
          (a.description ? '<p class="album-about">' + esc(a.description) + "</p>" : "") +
          '<button class="album-open album-view button button-light" type="button">View the album</button>' +
        "</div>" +
        '<div class="album-photos" hidden>' +
          photos.map(function (p, n) {
            return '<img data-src="' + esc(photoUrl(p, 1600)) + '" alt="' + esc(a.title + ", photo " + (n + 1)) + '">';
          }).join("") +
        "</div>" +
      "</article>"
    );
  }).join("");

  const head = document.querySelector(".past-events .section-head");
  if (head && list.length > 1 && !head.querySelector(".album-switcher")) {
    head.insertAdjacentHTML("beforeend",
      '<div class="event-switcher album-switcher">' +
        '<button class="event-switch album-prev" type="button" aria-label="Previous album">&larr;</button>' +
        '<span class="event-counter album-counter">1 / ' + list.length + "</span>" +
        '<button class="event-switch album-next" type="button" aria-label="Next album">&rarr;</button>' +
      "</div>");
  }

  if (list.length > 1) {
    const years = [];
    list.forEach(function (a, i) {
      const d = a.date ? readDate(a.date) : null;
      const year = d && !isNaN(d) ? String(d.getFullYear()) : "Earlier";
      let group = years[years.length - 1];
      if (!group || group.year !== year) { group = { year: year, items: [] }; years.push(group); }
      group.items.push({ a: a, i: i, d: d });
    });
    const index = years.map(function (group) {
      const busy = group.items.length > 4;
      let lastMonth = "";
      return '<section class="album-year">' +
        '<h3 class="album-year-title">' + esc(group.year) + "</h3>" +
        '<div class="album-year-grid">' +
          group.items.map(function (x) {
            const photos = [].concat(x.a.photos || []).filter(Boolean);
            const month = x.d && !isNaN(x.d) ? x.d.toLocaleDateString("en-AU", { month: "long" }) : "";

            const first = month && month !== lastMonth;
            const label = busy ? '<span class="album-month' + (first ? "" : " is-repeat") + '">' + esc(month || " ") + "</span>" : "";
            if (month) lastMonth = month;
            const when = x.a.date ? readDate(x.a.date).toLocaleDateString("en-AU", { day: "numeric", month: "short" }) : (x.a.when || "");
            return '<button class="album-tile" type="button" data-index="' + x.i + '">' +
                label +
                imgTag(x.a.cover || photos[0], 500, "") +
                '<span class="album-tile-name">' + esc(x.a.title) + "</span>" +
                '<span class="album-tile-when">' + esc(when) + "</span>" +
              "</button>";
          }).join("") +
        "</div>" +
      "</section>";
    }).join("");
    grid.insertAdjacentHTML("afterend",
      '<div class="album-all">' +
        '<button class="album-all-toggle" type="button" aria-expanded="false" aria-controls="album-index">' +
          'See all past events <span class="album-all-count">(' + list.length + ")</span>" +
        "</button>" +
        '<div class="album-index" id="album-index" hidden>' + index + "</div>" +
      "</div>");
  }
}

function categorySlug(name) {
  return String(name).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "other";
}

function fillGallery(projects) {
  const grid = document.querySelector(".project-grid");
  if (!grid || !projects) return;

  const oldNames = { portrait: "Portrait", fashion: "Fashion", product: "Product", bridal: "Bridal" };
  function categoriesOf(p) {
    if (Array.isArray(p.categories) && p.categories.length) return p.categories.filter(Boolean).map(String);
    if (p.category) return [oldNames[p.category] || String(p.category)];
    return [];
  }

  const list = shown(projects).filter(function (p) {
    return p.photo || [].concat(p.photos || []).filter(Boolean).length;
  }).map(function (p, i) { return { p: p, i: i }; })
    .sort(function (x, y) {
      const dx = x.p.date ? readDate(x.p.date).getTime() : -Infinity;
      const dy = y.p.date ? readDate(y.p.date).getTime() : -Infinity;
      return dy - dx || x.i - y.i;
    }).map(function (x) { return x.p; });

  grid.innerHTML = list.map(function (p, i) {
    const cats = categoriesOf(p);
    const eyebrow = cats.concat(p.space ? [p.space] : []).map(esc).join(" &middot; ");

    const tag = eyebrow ? '<span class="project-tag" aria-hidden="true">' + eyebrow + "</span>" : "";

    const extras = [].concat(p.photos || []).filter(Boolean);
    const all = extras.length ? [p.photo].concat(extras).filter(Boolean) : [];

    const picture = all.length
      ? '<button class="album-open project-open" type="button" aria-label="See all ' + all.length + ' photos">' +
          '<span class="project-media">' +
            imgTag(p.photo || extras[0], 900, p.photo_description) +
            tag +
            '<span class="album-count">' + all.length + " photos</span>" +
          "</span>" +
        "</button>" +
        '<div class="album-photos" hidden>' +
          all.map(function (src, n) {
            return '<img data-src="' + esc(photoUrl(src, 1600)) + '" alt="' + esc(p.title + ", photo " + (n + 1)) + '">';
          }).join("") +
        "</div>"
      : '<div class="project-media">' + imgTag(p.photo || extras[0], 900, p.photo_description) + tag + "</div>";

    return (
      '<article class="project reveal' + (all.length ? " album" : "") + '"' +
        ' data-categories="' + esc(cats.map(categorySlug).join(" ")) + '"' + delay(i) + ">" +
        picture +
        (eyebrow ? '<p class="eyebrow eyebrow-dark project-eyebrow">' + eyebrow + "</p>" : "") +
        "<h3>" + esc(p.title) + "</h3>" +
        (p.photographer ? '<p class="project-credit">Photographed by ' + esc(p.photographer) + "</p>" : "") +
        (p.link ? '<a href="' + esc(p.link) + '" class="text-link" target="_blank" rel="noopener">View their work &rarr;</a>' : "") +
        videoButton(p.video, p.title) +
      "</article>"
    );
  }).join("");

  const filters = document.querySelector(".gallery-filters");
  if (filters) {
    const counts = {};
    list.forEach(function (p) {
      categoriesOf(p).forEach(function (name) { counts[name] = (counts[name] || 0) + 1; });
    });
    const names = Object.keys(counts).sort(function (a, b) { return a.localeCompare(b); });
    const option = function (name, slug, count, active) {
      return '<li><button class="filter-button' + (active ? " is-active" : "") + '" type="button" data-filter="' + esc(slug) + '"' +
        ' aria-pressed="' + (active ? "true" : "false") + '">' +
        '<span class="filter-name">' + esc(name) + "</span>" +
        ' <span class="filter-count">' + count + "</span></button></li>";
    };
    filters.hidden = names.length === 0;
    filters.innerHTML =
      '<button class="gf-open" type="button" aria-expanded="false" aria-controls="gf-list">' +
        '<span class="gf-icon" aria-hidden="true"><i></i><i></i><i></i></span>Filter' +
      "</button>" +
      '<div class="gf-drop" hidden>' +
        '<span class="gf-label" id="gf-label">Show</span>' +
        '<button class="gf-current" type="button" aria-expanded="false" aria-controls="gf-list" aria-describedby="gf-label">' +
          '<span class="gf-current-name">All work</span>' +
          ' <span class="filter-count gf-current-count">' + list.length + "</span>" +
          '<span class="gf-arrow" aria-hidden="true">&#9662;</span>' +
        "</button>" +
        '<ul class="gf-list" id="gf-list" hidden>' +
          option("All work", "all", list.length, true) +
          names.map(function (n) { return option(n, categorySlug(n), counts[n], false); }).join("") +
        "</ul>" +
        '<button class="gf-clear" type="button" hidden>Clear <span aria-hidden="true">&times;</span></button>' +
      "</div>";
  }

  if (!grid.parentElement.querySelector(".gallery-more")) {
    grid.insertAdjacentHTML("afterend",
      '<div class="ev-show gallery-more" hidden>' +
        '<span class="ev-show-line" aria-hidden="true"></span>' +
        '<button type="button" class="ev-show-more gallery-more-button">' +
          '<span class="ev-show-arrow" aria-hidden="true">' +
            '<svg viewBox="0 0 120 16" focusable="false"><path d="M2 2 L60 14 L118 2" fill="none" stroke="currentColor" stroke-width="1.2"/></svg>' +
          "</span>" +
          '<span class="ev-show-label">More work</span>' +
        "</button>" +
      "</div>");
  }
}

const MONTH_NAMES = ["January", "February", "March", "April", "May", "June", "July",
  "August", "September", "October", "November", "December"];

function spotlightMonth(s) {
  if (!s.month) return "";
  const d = readDate(s.month);
  return isNaN(d) ? "" : MONTH_NAMES[d.getMonth()] + " " + d.getFullYear();
}

function fillSpotlight(list) {
  const section = document.querySelector(".potm");
  if (!section) return;
  const now = new Date();
  const thisMonth = now.getFullYear() * 12 + now.getMonth();
  const monthNumber = function (s) {
    if (!s.month) return -Infinity;
    const d = readDate(s.month);
    return d.getFullYear() * 12 + d.getMonth();
  };
  const items = shown(list).filter(function (s) {
    return s.photographer && s.photo && monthNumber(s) <= thisMonth;
  }).sort(function (a, b) { return monthNumber(b) - monthNumber(a); });

  section.hidden = items.length === 0;
  if (!items.length) return;

  function show(index) {
    const s = items[index];
    const extras = [].concat(s.photos || []).filter(Boolean).slice(0, 3);
    const all = [s.photo].concat(extras);
    const month = spotlightMonth(s);
    const meta = [s.shoot_type, s.space ? "shot in " + s.space : ""].filter(Boolean).map(esc).join(" &middot; ");
    const name = esc(s.photographer);
    const alt = s.photo_description || "Work by " + s.photographer;

    section.querySelector(".potm-feature").innerHTML =
      '<div class="potm-inner album">' +
        '<button class="album-open potm-photo" type="button" aria-label="' + esc("See " + s.photographer + "'s photos, full screen") + '">' +
          imgTag(s.photo, 1400, alt) +
        "</button>" +
        '<div class="potm-text">' +
          '<p class="potm-eyebrow">Photographer of the month</p>' +
          (month ? '<p class="potm-month">' + esc(month) + "</p>" : "") +
          '<h2 class="potm-name">' + name + "</h2>" +
          (meta ? '<p class="potm-meta">' + meta + "</p>" : "") +
          (s.description ? '<div class="potm-body">' + paragraphs(s.description) + "</div>" : "") +
          (extras.length
            ? '<div class="potm-thumbs">' + extras.map(function (src, n) {
                return '<button class="album-open potm-thumb" type="button" data-start="' + (n + 1) + '"' +
                  ' aria-label="' + esc("Photo " + (n + 2) + " by " + s.photographer) + '">' +
                  imgTag(src, 400, "") + "</button>";
              }).join("") + "</div>"
            : "") +
          '<div class="potm-links">' +
            (s.link ? '<a href="' + esc(s.link) + '" class="button button-light" target="_blank" rel="noopener">View their work</a>' : "") +
            (items.length > 1
              ? '<button class="potm-past-toggle" type="button" aria-expanded="false" aria-controls="potm-past">Past photographers of the month</button>'
              : "") +
          "</div>" +
          '<div class="album-photos" hidden>' +
            all.map(function (src, n) {
              return '<img data-src="' + esc(photoUrl(src, 1600)) + '" alt="' + esc(s.photographer + ", photo " + (n + 1)) + '">';
            }).join("") +
          "</div>" +
        "</div>" +
      "</div>";

    const past = section.querySelector(".potm-past");
    past.innerHTML =
      '<p class="potm-eyebrow">Past photographers of the month</p>' +
      '<ul class="potm-past-list">' +
        items.map(function (p, n) {
          if (n === index) return "";
          return '<li><button class="potm-past-item" type="button" data-index="' + n + '">' +
            imgTag(p.photo, 300, "") +
            '<span class="potm-past-name">' + esc(p.photographer) + "</span>" +
            '<span class="potm-past-month">' + esc(spotlightMonth(p)) + "</span>" +
          "</button></li>";
        }).join("") +
      "</ul>";
  }

  show(0);

  section.addEventListener("click", function (event) {
    const toggle = event.target.closest(".potm-past-toggle");
    const past = section.querySelector(".potm-past");
    if (toggle) {
      const open = past.hidden;
      past.hidden = !open;
      toggle.setAttribute("aria-expanded", open ? "true" : "false");
      return;
    }
    const pick = event.target.closest(".potm-past-item");
    if (pick) {
      show(Number(pick.dataset.index));
      past.hidden = true;
      section.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  });
}

function fillSpaces(spaces) {
  if (!spaces) return;
  ["house", "stables", "garden"].forEach(function (key) {
    const section = document.getElementById(key);
    const s = spaces[key];
    if (!section || !s || !section.classList.contains("space-screen")) return;

    if (s.photo) {
      const img = section.querySelector(".space-screen-image");
      img.outerHTML = imgTag(s.photo, 1920, s.photo_description, ' class="space-screen-image"');
    }
    if (s.description) section.querySelector(".space-overview p").textContent = s.description;
    if (s.hourly) {
      section.querySelector(".from-price").innerHTML = "From " + esc(s.hourly) + " <span>per hour</span>";
    }
    const prices = section.querySelectorAll(".rate-price");
    [s.hourly, s.half_day, s.full_day].forEach(function (price, n) {
      if (price && prices[n]) prices[n].textContent = price;
    });
    const note = section.querySelector(".rate-note");
    if (note) {
      note.textContent = s.note || "";
      note.hidden = !s.note;
    }
  });
}

function fillFaq(faq) {
  const section = document.querySelector(".faq");
  if (!section || !faq) return;

  section.querySelectorAll("details").forEach(function (d) { d.remove(); });
  section.insertAdjacentHTML("beforeend", shown(faq).map(function (item) {
    return (
      "<details>" +
        "<summary>" + esc(item.question) + "</summary>" +
        paragraphs(item.answer) +
      "</details>"
    );
  }).join(""));
}

function fillStories(stories) {
  if (!stories || !document.querySelector(".highlights")) return;

  const cards = document.querySelectorAll(".highlight");
  [["golden_child", "Golden Child of the Month"], ["misfit_spotlight", "Misfit Spotlight"]]
    .forEach(function (pair, n) {
      const h = stories[pair[0]];
      const card = cards[n];
      if (!h || !card) return;
      card.hidden = h.show === false;
      if (h.photo) card.querySelector("img").outerHTML = imgTag(h.photo, 900, h.photo_description || h.name);
      card.querySelector(".eyebrow").innerHTML = esc(pair[1]) + (h.month ? " &middot; " + esc(h.month) : "");
      card.querySelector("h3").textContent = h.name || "";
      const paras = card.querySelectorAll("p");
      paras[paras.length - 1].outerHTML = paragraphs(h.story) || "<p></p>";
      if (h.video) card.insertAdjacentHTML("beforeend", videoButton(h.video, h.name));
    });

  const quotes = document.querySelector(".testimonial-list");
  if (quotes && stories.testimonials) {
    const list = shown(stories.testimonials);
    quotes.innerHTML = list.map(function (t, i) {
      return (
        '<blockquote class="reveal"' + delay(i) + ">" +
          "<p>&ldquo;" + esc(t.quote) + "&rdquo;</p>" +
          (t.credit ? "<cite>" + esc(t.credit) + "</cite>" : "") +
        "</blockquote>"
      );
    }).join("");
    document.querySelector(".testimonials").hidden = list.length === 0;
  }

  const section = document.querySelector(".community-stories");
  const grid = document.querySelector(".story-grid");
  if (section && grid) {
    const list = shown(stories.community_stories);
    grid.innerHTML = list.map(function (s, i) {
      return (
        '<article class="story-card reveal"' + delay(i) + ">" +
          (s.photo ? '<div class="story-card-media">' + imgTag(s.photo, 800, s.title) + "</div>" : "") +
          '<p class="eyebrow eyebrow-dark">' + esc(s.name || "Anonymous") + "</p>" +
          "<h3>" + esc(s.title) + "</h3>" +
          '<div class="story-card-text">' + paragraphs(s.story) + "</div>" +
          videoButton(s.video, s.title) +
          '<button class="text-link story-more" type="button" aria-expanded="false">Read more &rarr;</button>' +
        "</article>"
      );
    }).join("");
    section.hidden = list.length === 0;

    grid.querySelectorAll(".story-card").forEach(function (card, n) {
      const button = card.querySelector(".story-more");
      if (String(list[n].story || "").length < 320) {
        button.remove();
        return;
      }
      card.classList.add("is-long");
      button.addEventListener("click", function () {
        const open = card.classList.toggle("is-open");
        button.setAttribute("aria-expanded", open ? "true" : "false");
        button.innerHTML = open ? "Show less &uarr;" : "Read more &rarr;";
      });
    });
  }
}

(function () {
  const thisScript = document.currentScript;
  const thenLoad = ((thisScript && thisScript.dataset.then) || "").split(/\s+/).filter(Boolean);

  const needs = {
    site: !!document.querySelector(".brand, .cx-horse"),
    about: !!document.querySelector("[data-about-part]"),
    home: !!document.querySelector(".hero"),
    events: !!document.querySelector(".next-event, .event-list"),
    albums: !!document.querySelector(".album-grid"),
    gallery: !!document.querySelector(".project-grid"),
    spotlight: !!document.querySelector(".potm"),
    spaces: !!document.querySelector(".space-panel, .space-screen"),
    stories: !!document.querySelector(".highlights"),
    faq: !!document.querySelector(".faq")
  };

  const names = Object.keys(needs).filter(function (n) { return needs[n]; });

  Promise.all(names.map(load)).then(function (results) {
    const data = {};
    names.forEach(function (n, i) { data[n] = results[i]; });

    [
      function () { fillSite(data.site); },
      function () { fillAbout(data.about); },
      function () { fillHomePhotos(data.home); },
      function () { fillHomeEvents(data.events); },
      function () { fillHomeSpaces(data.spaces); },
      function () { fillEventList(data.events); },
      function () { fillAlbums(data.albums); },
      function () { fillGallery(data.gallery); },
      function () { fillSpotlight(data.spotlight); },
      function () { fillSpaces(data.spaces); },
      function () { fillFaq(data.faq); },
      function () { fillStories(data.stories); }
    ].forEach(function (fill) {
      try { fill(); } catch (error) { console.warn("Content not loaded:", error); }
    });
  }).then(loadNext);

  function loadNext() {
    const file = thenLoad.shift();
    if (!file) return;
    const script = document.createElement("script");
    script.src = file;
    script.onload = loadNext;
    script.onerror = loadNext;
    document.body.appendChild(script);
  }
})();

function videoPlayerFor(link) {
  let url;
  try { url = new URL(String(link || "").trim()); } catch (e) { return null; }
  if (url.protocol !== "https:" && url.protocol !== "http:") return null;

  const host = url.hostname.replace(/^www\.|^m\./, "");
  const path = url.pathname;
  let m;

  if (host === "youtu.be") {
    return { src: "https://www.youtube-nocookie.com/embed/" + path.slice(1).split("/")[0] + "?autoplay=1&rel=0" };
  }
  if (host === "youtube.com" || host === "youtube-nocookie.com") {
    if (url.searchParams.get("v")) return { src: "https://www.youtube-nocookie.com/embed/" + url.searchParams.get("v") + "?autoplay=1&rel=0" };
    if ((m = path.match(/^\/(shorts|live|embed)\/([\w-]+)/))) {
      return { src: "https://www.youtube-nocookie.com/embed/" + m[2] + "?autoplay=1&rel=0", tall: m[1] === "shorts" };
    }
  }

  if (host === "vimeo.com" && (m = path.match(/^\/(\d+)(?:\/(\w+))?/))) {
    return { src: "https://player.vimeo.com/video/" + m[1] + "?autoplay=1" + (m[2] ? "&h=" + m[2] : "") };
  }
  if (host === "player.vimeo.com") return { src: url.href };

  if (host === "drive.google.com" && (m = path.match(/\/file\/d\/([\w-]+)/))) {
    return { src: "https://drive.google.com/file/d/" + m[1] + "/preview" };
  }

  if (host === "instagram.com" && (m = path.match(/^\/(p|reel|reels|tv)\/([\w-]+)/))) {
    return { src: "https://www.instagram.com/" + (m[1] === "p" ? "p" : "reel") + "/" + m[2] + "/embed", tall: true };
  }

  if (host === "tiktok.com" && (m = path.match(/\/video\/(\d+)/))) {
    return { src: "https://www.tiktok.com/embed/v2/" + m[1], tall: true };
  }

  if (host === "facebook.com" && /\/(videos|watch|reel)/.test(path + url.search)) {
    return { src: "https://www.facebook.com/plugins/video.php?show_text=false&href=" + encodeURIComponent(url.href) };
  }

  if (host === "loom.com" && (m = path.match(/^\/(?:share|embed)\/(\w+)/))) {
    return { src: "https://www.loom.com/embed/" + m[1] + "?autoplay=1" };
  }
  if (host === "dailymotion.com" && (m = path.match(/^\/video\/(\w+)/))) {
    return { src: "https://www.dailymotion.com/embed/video/" + m[1] + "?autoplay=1" };
  }
  if (host === "dai.ly") return { src: "https://www.dailymotion.com/embed/video/" + path.slice(1) + "?autoplay=1" };
  if (host === "streamable.com" && (m = path.match(/^\/(?:e\/)?(\w+)/))) {
    return { src: "https://streamable.com/e/" + m[1] + "?autoplay=1" };
  }

  if (/\.(mp4|webm|mov|m4v)$/i.test(path)) return { src: url.href, file: true };

  return null;
}

function videoButton(link, title) {
  if (!link || !/^https?:\/\//i.test(String(link).trim())) return "";
  const label = '<span class="video-play" aria-hidden="true"></span>Watch the video';
  if (videoPlayerFor(link)) {
    return '<button class="video-open text-link" type="button" data-video="' + esc(String(link).trim()) +
      '" data-title="' + esc(title || "Video") + '">' + label + "</button>";
  }
  return '<a class="video-open text-link" href="' + esc(String(link).trim()) +
    '" target="_blank" rel="noopener">' + label + " &#8599;</a>";
}

(function () {
  let modal = null, lastFocus = null;

  function close() {
    if (!modal) return;
    modal.remove();
    modal = null;
    document.documentElement.classList.remove("video-modal-open");
    if (lastFocus) lastFocus.focus();
  }

  function open(link, title) {
    const player = videoPlayerFor(link);
    if (!player) { window.open(link, "_blank", "noopener"); return; }
    lastFocus = document.activeElement;

    modal = document.createElement("div");
    modal.className = "video-modal";
    modal.setAttribute("role", "dialog");
    modal.setAttribute("aria-modal", "true");
    modal.setAttribute("aria-label", title);

    const frame = document.createElement("div");
    frame.className = "video-modal-frame" + (player.tall ? " is-tall" : "");

    let media;
    if (player.file) {
      media = document.createElement("video");
      media.src = player.src;
      media.controls = true;
      media.autoplay = true;
      media.playsInline = true;
    } else {
      media = document.createElement("iframe");
      media.src = player.src;
      media.title = title;
      media.allow = "autoplay; fullscreen; picture-in-picture; encrypted-media";
      media.allowFullscreen = true;
      media.referrerPolicy = "strict-origin-when-cross-origin";
    }
    frame.appendChild(media);

    const shut = document.createElement("button");
    shut.className = "video-modal-close";
    shut.type = "button";
    shut.setAttribute("aria-label", "Close video");
    shut.innerHTML = "&times;";

    const source = document.createElement("a");
    source.className = "video-modal-source";
    source.href = link;
    source.target = "_blank";
    source.rel = "noopener";
    source.textContent = "Open on its own site ↗";

    modal.appendChild(frame);
    modal.appendChild(shut);
    modal.appendChild(source);
    document.body.appendChild(modal);
    document.documentElement.classList.add("video-modal-open");
    shut.focus();

    shut.addEventListener("click", close);
    modal.addEventListener("click", function (event) {
      if (event.target === modal) close();
    });
  }

  document.addEventListener("click", function (event) {
    const button = event.target.closest && event.target.closest("button.video-open");
    if (!button) return;
    event.preventDefault();
    event.stopPropagation();
    open(button.dataset.video, button.dataset.title);
  });

  document.addEventListener("keydown", function (event) {
    if (event.key === "Escape" && modal) close();
  });
})();
