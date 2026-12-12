(() => {
  "use strict";

  const byId = id => document.getElementById(id);
  const list = byId("tools");
  const search = byId("search");
  const filters = byId("filters");
  const preview = byId("preview");
  const previewBody = byId("preview-body");
  const template = byId("tool-card");
  let selection = "";
  let opener = null;

  const directory = tool => "./tools/" + encodeURIComponent(tool.slug) + "/";
  const entry = tool => directory(tool) + "index.html";
  const normalize = value => value.normalize("NFKC").toLocaleLowerCase("ko").trim();

  function openPreview(tool, button) {
    if (typeof preview.showModal !== "function") {
      location.assign(entry(tool));
      return;
    }
    opener = button;
    byId("preview-title").textContent = tool.name;
    byId("preview-open").href = entry(tool);
    const frame = document.createElement("iframe");
    frame.title = tool.name + " 미리 보기";
    frame.src = entry(tool);
    previewBody.replaceChildren(frame);
    preview.showModal();
    document.body.classList.add("in-preview");
    byId("close").focus();
  }

  function makeCard(tool) {
    const card = template.content.firstElementChild.cloneNode(true);
    const cover = card.querySelector(".cover");
    const image = card.querySelector("img");
    if (tool.cover) {
      image.src = directory(tool) + encodeURIComponent(tool.cover);
    } else {
      cover.remove();
      card.classList.add("text-card");
    }
    card.querySelector(".category").textContent = tool.category;
    card.querySelector(".tool-name").textContent = tool.name;
    card.querySelector(".description").textContent = tool.description;
    const specs = card.querySelector(".specs");
    for (const feature of tool.features || []) {
      const item = document.createElement("li");
      item.textContent = feature;
      specs.append(item);
    }
    if (!specs.children.length) specs.remove();
    const link = card.querySelector(".open-tool");
    link.href = entry(tool);
    link.setAttribute("aria-label", tool.name + " 열기");
    const button = card.querySelector(".try-tool");
    button.setAttribute("aria-label", tool.name + " 미리 보기");
    button.addEventListener("click", () => openPreview(tool, button));
    return card;
  }

  function render() {
    const words = normalize(search.value).split(/\s+/).filter(Boolean);
    const matches = publicTools.filter(tool => {
      if (selection && tool.category !== selection) return false;
      const text = normalize([tool.name, tool.slug, tool.category, tool.description,
        ...(tool.features || []), ...(tool.keywords || [])].join(" "));
      return words.every(word => text.includes(word));
    });
    list.replaceChildren(...matches.map(makeCard));
    byId("empty").hidden = matches.length > 0;
    byId("results").textContent = "도구 " + matches.length + "개";
    for (const button of filters.children) {
      button.setAttribute("aria-pressed", String(button.dataset.category === selection));
    }
  }

  for (const category of ["", ...new Set(publicTools.map(tool => tool.category))]) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "filter";
    button.dataset.category = category;
    button.textContent = category || "전체";
    if (!category) {
      const count = document.createElement("span");
      count.textContent = String(publicTools.length);
      button.append(" ", count);
    }
    button.addEventListener("click", () => { selection = category; render(); });
    filters.append(button);
  }
  search.addEventListener("input", render);
  byId("reset").addEventListener("click", () => {
    selection = ""; search.value = ""; render(); search.focus();
  });
  byId("close").addEventListener("click", () => preview.close());
  preview.addEventListener("click", event => {
    if (event.target !== preview) return;
    const box = preview.getBoundingClientRect();
    if (event.clientX < box.left || event.clientX > box.right || event.clientY < box.top || event.clientY > box.bottom) preview.close();
  });
  preview.addEventListener("close", () => {
    // Removing the browsing context also releases any sound started in the preview.
    previewBody.replaceChildren();
    document.body.classList.remove("in-preview");
    opener?.focus();
    opener = null;
  });
  window.addEventListener("pagehide", () => { if (preview.open) preview.close(); });
  byId("toolbar").hidden = false;
  render();
})();
