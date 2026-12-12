(() => {
  "use strict";

  const byId = id => document.getElementById(id);
  const list = byId("tools");
  const search = byId("search");
  const filters = byId("filters");
  const preview = byId("preview");
  const previewBody = byId("preview-body");
  const template = byId("tool-card");
  const text = PublicToolsLanguage.text;
  let selection = "";
  let previewTool = null;

  const directory = tool => "./tools/" + encodeURIComponent(tool.slug) + "/";
  const entry = tool => directory(tool) + "index.html";
  const normalize = value => value.normalize("NFKC").toLowerCase().trim();
  const localize = tool => ({ ...tool, ...tool.translations?.[document.documentElement.lang] });
  const searchIndex = new Map(publicTools.map(tool => {
    const versions = [tool, ...Object.values(tool.translations || {})];
    const terms = versions.flatMap(item => [item.name, item.category, item.description,
      ...(item.features || []), ...(item.keywords || [])]);
    return [tool, normalize([tool.slug, ...terms].join(" "))];
  }));

  function updatePreviewLabels() {
    if (!previewTool) return;
    const { name } = localize(previewTool);
    byId("preview-title").textContent = name;
    previewBody.firstElementChild.title = text(name + " 미리 보기", name + " preview");
  }

  function openPreview(tool) {
    if (typeof preview.showModal !== "function") {
      location.assign(entry(tool));
      return;
    }
    previewTool = tool;
    byId("preview-open").href = entry(tool);
    const frame = document.createElement("iframe");
    frame.src = entry(tool);
    previewBody.replaceChildren(frame);
    updatePreviewLabels();
    preview.showModal();
    document.body.classList.add("in-preview");
    byId("close").focus();
  }

  function makeCard(tool) {
    const copy = localize(tool);
    const card = template.content.firstElementChild.cloneNode(true);
    const cover = card.querySelector(".cover");
    const image = card.querySelector("img");
    if (copy.cover) {
      image.src = directory(tool) + encodeURIComponent(copy.cover);
    } else {
      cover.remove();
      card.classList.add("text-card");
    }
    card.querySelector(".category").textContent = copy.category;
    card.querySelector(".tool-name").textContent = copy.name;
    card.querySelector(".description").textContent = copy.description;
    const specs = card.querySelector(".specs");
    specs.setAttribute("aria-label", text("주요 기능", "Key features"));
    for (const feature of copy.features || []) {
      const item = document.createElement("li");
      item.textContent = feature;
      specs.append(item);
    }
    if (!specs.children.length) specs.remove();
    const link = card.querySelector(".open-tool");
    link.href = entry(tool);
    link.textContent = text("도구 열기", "Open tool");
    link.setAttribute("aria-label", text(copy.name + " 열기", "Open " + copy.name));
    const button = card.querySelector(".try-tool");
    button.id = "preview-" + tool.slug;
    button.textContent = text("미리 보기", "Preview");
    button.setAttribute("aria-label", text(copy.name + " 미리 보기", "Preview " + copy.name));
    button.addEventListener("click", () => openPreview(tool));
    return card;
  }

  function render() {
    const words = normalize(search.value).split(/\s+/).filter(Boolean);
    const matches = publicTools.filter(tool => {
      if (selection && tool.category !== selection) return false;
      return words.every(word => searchIndex.get(tool).includes(word));
    });
    list.replaceChildren(...matches.map(makeCard));
    byId("empty").hidden = matches.length > 0;
    byId("results").textContent = text("도구 " + matches.length + "개", matches.length + (matches.length === 1 ? " tool" : " tools"));
    for (const button of filters.children) {
      button.setAttribute("aria-pressed", String(button.dataset.category === selection));
    }
  }

  function renderFilters() {
    const categories = new Map([["", text("전체", "All")]]);
    for (const tool of publicTools) {
      const label = localize(tool).category;
      if (!categories.has(tool.category) || label !== tool.category) categories.set(tool.category, label);
    }
    filters.replaceChildren();
    for (const [category, label] of categories) {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "filter";
      button.dataset.category = category;
      button.textContent = label;
      if (!category) {
        const count = document.createElement("span");
        count.textContent = String(publicTools.length);
        button.append(" ", count);
      }
      button.addEventListener("click", () => { selection = category; render(); });
      filters.append(button);
    }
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
    if (previewTool) byId("preview-" + previewTool.slug)?.focus();
    previewTool = null;
  });
  window.addEventListener("pagehide", () => { if (preview.open) preview.close(); });
  byId("toolbar").hidden = false;
  PublicToolsLanguage.connect(byId("language"), () => {
    renderFilters();
    render();
    updatePreviewLabels();
  });
})();
