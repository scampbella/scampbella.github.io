const feature = document.querySelector(".feature");
const archive = document.querySelector(".archive");
const more = document.querySelector(".more");
const sort = document.querySelector(".sort");
const search = document.querySelector(".search input");
const searchStatus = document.querySelector(".search-status");
const status = document.querySelector("#status");
const pageSize = 6;

let latest;
let latestBody;
let posts = [];
let results = [];
let archiveLimit = 3;
let shown = 0;
let active = null;

function dateText(date) {
    return new Date(date + "T12:00:00").toLocaleDateString("en-US", {
        month: "short", day: "numeric", year: "numeric"
    });
}

function duration(ms) {
    return Math.floor(ms / 60000) + ":" + String(Math.floor(ms / 1000) % 60).padStart(2, "0");
}

// The site-owned JSON contains both formatted essays and plain paragraphs with inline markup.
function postBody(post) {
    const body = document.createElement("div");
    const text = post.blurb.trim();
    body.innerHTML = text.startsWith("<p") ? text :
        text.split(/\n{2,}/).map(paragraph => `<p>${paragraph}</p>`).join("");
    return body;
}

// Split at a text offset so the first paragraph can contain italics or links.
function splitOpening(post) {
    const body = postBody(post);
    const first = body.firstElementChild;
    const opening = document.createElement("div");
    opening.innerHTML = post.blurbPreview || "";
    const prefix = opening.textContent.trim();
    if (!prefix || !body.textContent.startsWith(prefix)) {
        first.remove();
        return { lead: first, rest: body };
    }

    const range = document.createRange();
    range.setStart(body, 0);
    const walker = document.createTreeWalker(body, NodeFilter.SHOW_TEXT);
    let length = prefix.length;
    while (walker.nextNode()) {
        const node = walker.currentNode;
        if (length <= node.length) {
            range.setEnd(node, length);
            break;
        }
        length -= node.length;
    }
    const lead = range.extractContents();
    if (!first.textContent.trim()) first.remove();
    return { lead, rest: body };
}

function fillCard(card, post, field) {
    card.id = post.slug;
    const image = card.querySelector("img");
    image.src = "/assets/images/albums/" + post.slug + "-md.avif";
    image.alt = post.coverAlt || post.name + " cover";
    card.querySelector("h2, h3").textContent = post.name;

    const credit = post.artist || (post.author ? "By " + post.author : "");
    const time = card.querySelector("time");
    time.dateTime = field === "releaseDate" && post.releaseDate ? post.releaseDate : post.date;
    time.textContent = dateText(time.dateTime);
    if (field === "durationMs" && post.durationMs) {
        time.dateTime = "PT" + Math.floor(post.durationMs / 1000) + "S";
        time.textContent = duration(post.durationMs);
    }

    if (card === feature) {
        const { lead, rest } = splitOpening(post);
        feature.querySelector(".lead").append(lead);
        feature.querySelector(".artist").textContent = post.artist || "";
        latestBody = rest;
    } else {
        card.querySelector(".by span").textContent = credit;
    }

    if (card === feature && !latestBody.textContent.trim()) {
        const button = card.querySelector(".read");
        card.querySelector(".cover").disabled = true;
        button.hidden = true;
        if (post.spotify) button.after(spotifyLink(post));
        return;
    }
    function togglePost() {
        if (active?.card === card) closePost();
        else openPost(card, post);
    }
    setExpanded(card, post, false);
    card.querySelector(".cover").addEventListener("click", togglePost);
    card.querySelector(".read").addEventListener("click", togglePost);
}

function setExpanded(card, post, expanded) {
    const label = expanded ? "Show less" : "Read post";
    card.querySelector(".read").textContent = label;
    for (const button of card.querySelectorAll(".cover, .read")) {
        button.setAttribute("aria-label", label + " about " + post.name);
        button.setAttribute("aria-expanded", expanded);
        if (expanded) button.setAttribute("aria-controls", "open-post");
        else button.removeAttribute("aria-controls");
    }
}

function spotifyLink(post) {
    const link = document.querySelector("#spotify-link").content.firstElementChild.cloneNode(true);
    link.href = post.spotify;
    return link;
}

// Keep the open post below its entire row, including when the grid changes width.
function placeReader() {
    if (!active) return;
    const { card, panel } = active;
    let after = card;
    if (card !== feature) {
        const columns = Number(getComputedStyle(archive).getPropertyValue("--columns"));
        const cards = archive.querySelectorAll(".entry");
        const index = Array.from(cards).indexOf(card);
        const nextRow = (Math.floor(index / columns) + 1) * columns;
        after = cards[Math.min(nextRow, cards.length) - 1];
    }
    if (after.nextElementSibling !== panel) after.after(panel);
}

function closePost(updateUrl = true) {
    const { panel, card, post } = active;
    active = null;
    panel.remove();
    setExpanded(card, post, false);
    if (updateUrl) history.pushState(null, "", location.pathname + location.search);
}

function openPost(card, post, fromLink = false) {
    const button = card.querySelector(".read");
    const buttonTop = button.getBoundingClientRect().top;
    if (active) closePost(false);
    const panel = document.querySelector("#reader").content.firstElementChild.cloneNode(true);
    panel.id = "open-post";
    panel.querySelector("h3").textContent = post.name;
    const release = panel.querySelector(".release");
    if (post.artist && post.releaseDate) {
        release.textContent = "Released " + dateText(post.releaseDate);
        if (post.durationMs) release.append(" · " + duration(post.durationMs));
    } else {
        release.remove();
    }
    panel.querySelector(".copy").append(card === feature ? latestBody : postBody(post));
    const close = panel.querySelector("button");
    if (post.spotify) close.before(spotifyLink(post));
    close.addEventListener("click", () => {
        closePost();
        button.focus({ preventScroll: true });
        button.scrollIntoView({ block: "nearest" });
    });
    setExpanded(card, post, true);
    active = { card, post, panel };
    placeReader();
    panel.focus({ preventScroll: true });
    if (fromLink) return;

    // A plain hash assignment would scroll the card to the top of the page.
    history.pushState(null, "", "#" + post.slug);

    // Removing a previous story above this row can move the clicked button.
    const shift = button.getBoundingClientRect().top - buttonTop;
    if (shift) window.scrollBy(0, shift);

    // Leave the card and excerpt in view. Reveal only the first few lines if needed.
    const reveal = Math.min(180, window.innerHeight * 0.3);
    const overflow = panel.getBoundingClientRect().top + reveal - window.innerHeight;
    if (overflow > 0) {
        window.scrollBy({
            top: overflow,
            behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth"
        });
    }
}

const labels = {
    date: ["Newest first", "Oldest first"],
    name: ["Title A–Z", "Title Z–A"],
    artist: ["Artist A–Z", "Artist Z–A"],
    releaseDate: ["Newest release", "Oldest release"],
    durationMs: ["Longest first", "Shortest first"]
};

const sortKey = "music-archive-sort";

function restoreSort() {
    try {
        const saved = localStorage.getItem(sortKey);
        if (!saved) return;
        const { field, direction } = JSON.parse(saved);
        if (!Object.hasOwn(labels, field) || !["1", "-1"].includes(direction)) return;
        for (const input of sort.querySelectorAll("input")) {
            if (input.value === (input.name === "field" ? field : direction)) input.checked = true;
        }
    } catch {
        // Keep the default order when storage is unavailable or invalid.
    }
}

function appendPosts(count) {
    const field = sort.querySelector("[name=field]:checked").value;
    const entries = results.slice(shown, shown + count);
    for (const post of entries) {
        const card = document.querySelector("#entry").content.firstElementChild.cloneNode(true);
        fillCard(card, post, field);
        archive.append(card);
    }
    shown += entries.length;
    more.hidden = shown === results.length;
    if (results === posts) archiveLimit = shown;
    placeReader();
}

function searchText(text) {
    return text.toLowerCase().normalize("NFD").replace(/[\p{M}'’]/gu, "");
}

function renderArchive(updateUrl = true) {
    const query = searchText(search.value).trim();
    // Keep the search field in place when only a few results remain.
    document.body.style.minHeight = query ? `calc(100dvh + ${Math.max(0, scrollY)}px)` : "";
    if (active && active.card !== feature) closePost(updateUrl);
    const words = query.split(/\s+/);
    results = query ? posts.filter(post => {
        const text = searchText(post.name + " " + (post.artist || post.author || ""));
        return words.every(word => text.includes(word));
    }) : posts;

    const count = results.length;
    searchStatus.classList.toggle("sr-only", count > 0);
    if (!query) searchStatus.textContent = "";
    else if (!count) searchStatus.textContent = "No matches. Try another album or artist.";
    else searchStatus.textContent = count + (count === 1 ? " result" : " results");
    archive.replaceChildren();
    shown = 0;
    appendPosts(query ? count : archiveLimit);
}

function sortArchive() {
    const field = sort.querySelector("[name=field]:checked").value;
    const choices = sort.querySelectorAll("[name=direction]");
    choices.forEach((input, index) => {
        input.nextElementSibling.textContent = labels[field][index];
    });
    const direction = choices[0].checked ? 1 : -1;
    const label = labels[field][direction === 1 ? 0 : 1];
    sort.querySelector("#sort-label").textContent = label;
    sort.querySelector("summary").setAttribute("aria-label", "Sort archive, " + label);

    const order = field === "name" || field === "artist" ? direction : -direction;
    posts.sort((a, b) => {
        const left = a[field], right = b[field];
        if (left === right) return b.date.localeCompare(a.date);
        if (left == null || right == null) return Number(left == null) - Number(right == null);
        return order * (typeof left === "number" ? left - right : left.localeCompare(right));
    });
}

function changeSort(event) {
    if (event.target.name === "field") sort.querySelector("[name=direction]").checked = true;
    sortArchive();
    try {
        localStorage.setItem(sortKey, JSON.stringify({
            field: sort.querySelector("[name=field]:checked").value,
            direction: sort.querySelector("[name=direction]:checked").value
        }));
    } catch {
        // Sorting still works for the current visit.
    }
    renderArchive();
}

function positionSort() {
    const menu = sort.querySelector(".options");
    const rect = sort.getBoundingClientRect();
    const gap = 15; // 7px from the trigger plus 8px at the viewport edge.
    const above = rect.top - gap;
    const below = window.innerHeight - rect.bottom - gap;
    const openAbove = below < menu.scrollHeight + 2 && above > below;
    sort.classList.toggle("above", openAbove);
    menu.style.setProperty("--menu-space", Math.max(0, openAbove ? above : below) + "px");
}

sort.addEventListener("toggle", () => {
    if (sort.open) {
        positionSort();
        window.addEventListener("resize", positionSort);
    } else {
        window.removeEventListener("resize", positionSort);
    }
});
sort.addEventListener("change", changeSort);
sort.addEventListener("keydown", event => {
    if (event.key === "Escape") {
        sort.open = false;
        sort.querySelector("summary").focus();
    }
});
sort.addEventListener("click", event => {
    if (event.target.name === "direction" && event.detail) {
        sort.open = false;
        sort.querySelector("summary").focus();
    }
});
for (const type of ["pointerdown", "focusin"]) {
    document.addEventListener(type, event => {
        if (!sort.contains(event.target)) sort.open = false;
    });
}

search.addEventListener("input", () => renderArchive());
more.addEventListener("click", () => {
    const start = shown;
    appendPosts(pageSize);
    archive.querySelectorAll(".entry")[start].querySelector(".read").focus({ preventScroll: true });
});
new ResizeObserver(placeReader).observe(archive);

function followLink() {
    const slug = location.hash.slice(1);
    const post = slug === latest.slug ? latest : posts.find(entry => entry.slug === slug);
    if (!post) {
        if (active) closePost(false);
        return;
    }
    // Back or Forward can reopen a post outside the current search.
    if (post !== latest && !results.includes(post)) {
        search.value = "";
        renderArchive(false);
    }
    const index = results.indexOf(post);
    if (index >= shown) appendPosts(index + 1 - shown);
    const card = document.getElementById(slug);
    if (active?.card !== card && !card.querySelector(".read").hidden) openPost(card, post, true);
    card.scrollIntoView();
}

async function loadPosts() {
    const response = await fetch("/assets/data/albums.json");
    if (!response.ok) throw new Error("Music data returned " + response.status);
    const data = await response.json();
    if (!data.length) {
        status.textContent = "No posts yet.";
        return;
    }
    [latest, ...posts] = data.sort((a, b) => b.date.localeCompare(a.date));
    restoreSort();
    sortArchive();
    fillCard(feature, latest);
    status.textContent = "";
    document.querySelector("#posts").hidden = false;
    document.querySelector(".archive-heading").hidden = posts.length === 0;
    renderArchive();
    followLink();
    window.addEventListener("hashchange", followLink);
}

loadPosts().catch(error => {
    console.error(error);
    status.textContent = "Couldn’t load the music archive. Please refresh to try again.";
});
