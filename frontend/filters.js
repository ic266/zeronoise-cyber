import {countries,facetValues,involvement} from "./facets.js";

export function initFilters(render, loadRange) {
  const by = id => document.getElementById(id);
  const root = by("facet-groups");
  const panel = by("filters-panel");
  const dialog = by("filter-drawer");
  const toggle = by("toggle-filters");
  const mobile = matchMedia("(max-width: 800px)");
  let desktopExpanded = true;
  let sourceOptions = "";
  const sections = new Map();
  const values = {};
  const buttons = new Map();
  const definitions = [
    ["topics","Topics",facetValues.topics],
    ["countries","Countries",countries],
    ["roles","Country involvement",involvement],
    ["actors","Threat actors",facetValues.actors],
    ["industries","Industries",facetValues.industries],
    ["threatStatuses","Threat status",facetValues.threatStatuses],
    ["sources","Sources",[]],
  ];

  function populate(key, options) {
    const list = sections.get(key);
    list.replaceChildren();
    for (const option of options) {
      const [value, name] = Array.isArray(option) ? option : [option,option];
      const label = document.createElement("label");
      const box = document.createElement("input");
      box.type = "checkbox";
      box.checked = values[key].has(value);
      box.onchange = () => {
        if (box.checked) values[key].add(value);
        else values[key].delete(value);
        render();
      };
      label.dataset.search = (name + " " + value).toLowerCase().normalize("NFD").replace(/\p{M}/gu,"");
      label.append(box, document.createTextNode(name));
      list.append(label);
    }
  }

  for (const [key,title,options] of definitions) {
    const section = document.createElement("details");
    const summary = document.createElement("summary");
    summary.textContent = title;
    buttons.set(key,summary);
    section.append(summary);
    const list = document.createElement("div");
    list.className = "facet-options";
    if (key === "countries") {
      const search = document.createElement("input");
      search.type = "search";
      search.id = "country-search";
      search.placeholder = "Search countries";
      search.setAttribute("aria-label","Search countries");
      search.oninput = () => {
        const query = search.value.trim().toLowerCase().normalize("NFD").replace(/\p{M}/gu,"");
        for (const label of list.children) label.hidden = !label.dataset.search.includes(query);
      };
      section.append(search);
    }
    section.append(list);
    root.append(section);
    sections.set(key,list);
    values[key] = new Set();
    populate(key,key === "sources" ? options : [...options,"Unknown"]);
  }

  function placePanel() {
    if (mobile.matches) {
      dialog.append(panel);
      panel.hidden = false;
    } else {
      if (dialog.open) dialog.close();
      by("filter-sidebar").append(panel);
      panel.hidden = !desktopExpanded;
    }
    toggle.setAttribute("aria-expanded",String(mobile.matches ? dialog.open : desktopExpanded));
    toggle.setAttribute("aria-controls",mobile.matches ? dialog.id : panel.id);
  }

  mobile.addEventListener("change",placePanel);
  toggle.onclick = () => {
    if (mobile.matches) {
      dialog.showModal();
      toggle.setAttribute("aria-expanded","true");
    } else {
      desktopExpanded = !desktopExpanded;
      panel.hidden = !desktopExpanded;
      toggle.setAttribute("aria-expanded",String(!panel.hidden));
    }
  };
  dialog.addEventListener("close",() => toggle.setAttribute("aria-expanded",String(!mobile.matches && desktopExpanded)));
  by("close-filters").onclick = () => dialog.close();
  by("time-frame").onchange = () => {
    by("custom-dates").hidden = by("time-frame").value !== "custom";
    render();
    loadRange();
  };
  for (const id of ["date-start","date-end"]) by(id).onchange = () => {
    render();
    loadRange();
  };
  placePanel();

  return {
    values,
    setSources(sources) {
      const options = [...new Set([...sources,...values.sources])].sort();
      const signature = JSON.stringify(options);
      if (signature === sourceOptions) return;
      sourceOptions = signature;
      populate("sources",options);
    },
    updateCounts() {
      for (const [key,title] of definitions) {
        const count = values[key].size;
        buttons.get(key).textContent = count ? title + " (" + count + ")" : title;
      }
    },
    clear() {
      for (const [key,selected] of Object.entries(values)) {
        selected.clear();
        for (const box of sections.get(key).querySelectorAll("input")) box.checked = false;
      }
      const search = by("country-search");
      search.value = "";
      search.oninput();
      by("time-frame").value = "";
      by("date-start").value = "";
      by("date-end").value = "";
      by("custom-dates").hidden = true;
    },
  };
}

export function dateBounds(value, start, end, now = Date.now()) {
  if (value === "custom") {
    return [start ? Date.parse(start + "T00:00:00Z") : -Infinity,
      end ? Date.parse(end + "T00:00:00Z") + 86400000 : Infinity];
  }
  const days = {"24h":1,"7d":7,"30d":30}[value];
  return days ? [now - days * 86400000,now + 1] : [-Infinity,Infinity];
}
