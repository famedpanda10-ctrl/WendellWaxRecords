const sampleRecords = [
  { label: "#c36c4c" },
  { label: "#5d7893" },
  { label: "#bba34d" },
  { label: "#7d9a72" }
];
const sheetCsvUrl = "https://docs.google.com/spreadsheets/d/1LaR8KYIFrr2TdECCZCly3nUv_ogF7C4pgonvK5igJEw/gviz/tq?tqx=out:csv&gid=0";
const sheetImageBridgeUrl = "";
let inventoryItems = [];
let inventoryPage = 1;
let inventoryLoadState = "loading";
let inventorySortDirection = "asc";
const inventoryPageSize = 8;
const inventorySearch = document.querySelector("#inventory-search");
const inventoryFilter = document.querySelector("#inventory-filter");
const inventorySort = document.querySelector("#inventory-sort");
const sortAscendingButton = document.querySelector("#sort-ascending");
const sortDescendingButton = document.querySelector("#sort-descending");
const sortDirectionLabel = document.querySelector("#sort-direction-label");
const inventoryGrid = document.querySelector("#inventory-grid");
const inventoryResultsCount = document.querySelector("#inventory-results-count");
const inventoryEmptyState = document.querySelector("#inventory-empty-state");
const inventoryImageBridgeStatus = document.querySelector("#inventory-image-bridge-status");
const inventoryPageStatus = document.querySelector("#inventory-page-status");
const previousInventoryPage = document.querySelector("#inventory-page-previous");
const nextInventoryPage = document.querySelector("#inventory-page-next");
const refreshInventoryButton = document.querySelector("#refresh-inventory");
const headerSearchInput = document.querySelector("#header-search-input");

function parseCsv(csv) {
  const rows = [];
  let row = [];
  let cell = "";
  let quoted = false;

  for (let index = 0; index < csv.length; index += 1) {
    const character = csv[index];
    if (character === '"' && quoted && csv[index + 1] === '"') {
      cell += '"';
      index += 1;
    } else if (character === '"') {
      quoted = !quoted;
    } else if (character === "," && !quoted) {
      row.push(cell.trim());
      cell = "";
    } else if ((character === "\n" || character === "\r") && !quoted) {
      row.push(cell.trim());
      if (row.some(value => value !== "")) rows.push(row);
      row = [];
      cell = "";
      if (character === "\r" && csv[index + 1] === "\n") index += 1;
    } else {
      cell += character;
    }
  }

  row.push(cell.trim());
  if (row.some(value => value !== "")) rows.push(row);
  return rows;
}

function imageUrlFromCell(value) {
  const formulaMatch = value.trim().match(/^=IMAGE\(\s*["']([^"']+)["']/i);
  const candidate = formulaMatch ? formulaMatch[1] : value.trim();

  try {
    const url = new URL(candidate);
    if (!["https:", "http:"].includes(url.protocol)) return "";

    if (url.hostname === "drive.google.com") {
      const driveFileMatch = url.pathname.match(/^\/file\/d\/([^/]+)/i);
      const driveId = driveFileMatch ? driveFileMatch[1] : url.searchParams.get("id");
      if (driveId) {
        return `https://drive.google.com/uc?export=view&id=${encodeURIComponent(driveId)}`;
      }
    }

    return url.href;
  } catch {
    return "";
  }
}

function inventoryFromCsv(csv) {
  const rows = parseCsv(csv);
  if (rows.length < 2) return [];

  const headers = rows[0].map(header => header.trim().toLowerCase());
  const titleColumn = headers.indexOf("title");
  const artistColumn = headers.indexOf("artist");
  const colorColumn = headers.indexOf("covercolor");
  const imageColumn = headers.indexOf("image");
  const dateAddedColumn = headers.indexOf("dateadded");
  const featuredColumn = headers.indexOf("featured");

  if (titleColumn === -1 || artistColumn === -1 || featuredColumn === -1) {
    throw new Error("The sheet needs title, artist, and featured columns.");
  }

  return rows.slice(1)
    .filter(row => row[titleColumn] && row[artistColumn])
    .map((row, index) => {
      const color = colorColumn === -1 ? "" : row[colorColumn];
      const dateAdded = dateAddedColumn === -1 ? "" : row[dateAddedColumn] || "";
      const parsedDate = Date.parse(dateAdded);
      return {
        title: row[titleColumn],
        artist: row[artistColumn],
        coverClass: `cover-${index % 4}`,
        label: /^#[\da-f]{3,8}$/i.test(color) ? color : sampleRecords[index % sampleRecords.length].label,
        imageUrl: imageColumn === -1 ? "" : imageUrlFromCell(row[imageColumn] || ""),
        dateAdded: Number.isNaN(parsedDate) ? null : parsedDate,
        rowOrder: index,
        featured: ["true", "yes", "1"].includes((row[featuredColumn] || "").toLowerCase())
      };
    });
}

function inventoryFromBridge(records) {
  if (!Array.isArray(records)) throw new Error("The image bridge returned an invalid inventory list.");

  return records
    .filter(record => record.title && record.artist)
    .map((record, index) => {
      const color = String(record.coverColor || "");
      const parsedDate = Date.parse(record.dateAdded || "");
      return {
        title: String(record.title).trim(),
        artist: String(record.artist).trim(),
        coverClass: `cover-${index % 4}`,
        label: /^#[\da-f]{3,8}$/i.test(color) ? color : sampleRecords[index % sampleRecords.length].label,
        imageUrl: imageUrlFromCell(String(record.imageUrl || "")),
        dateAdded: Number.isNaN(parsedDate) ? null : parsedDate,
        rowOrder: Number.isFinite(record.rowOrder) ? record.rowOrder : index,
        featured: record.featured === true || ["true", "yes", "1"].includes(String(record.featured || "").toLowerCase())
      };
    });
}

function loadInventoryFromBridge(endpoint) {
  return new Promise((resolve, reject) => {
    const callbackName = `receiveInventory${Date.now()}${Math.floor(Math.random() * 10000)}`;
    const script = document.createElement("script");
    const endpointUrl = new URL(endpoint);
    let timeoutId;

    function cleanup() {
      clearTimeout(timeoutId);
      delete window[callbackName];
      script.remove();
    }

    window[callbackName] = payload => {
      cleanup();
      if (payload.error) {
        reject(new Error(payload.error));
      } else if (!Array.isArray(payload.records)) {
        reject(new Error("The image bridge returned an invalid response."));
      } else {
        resolve(payload.records);
      }
    };

    endpointUrl.searchParams.set("callback", callbackName);
    endpointUrl.searchParams.set("refresh", String(Date.now()));
    script.async = true;
    script.src = endpointUrl.href;
    script.onerror = () => {
      cleanup();
      reject(new Error("The image bridge could not be reached."));
    };
    timeoutId = setTimeout(() => {
      cleanup();
      reject(new Error("The image bridge timed out."));
    }, 15000);
    document.head.append(script);
  });
}

function updateSortDirectionControls() {
  const alphabeticalSort = inventorySort.value === "title";
  const ascending = inventorySortDirection === "asc";
  const ascendingLabel = alphabeticalSort ? "A to Z" : "Oldest first";
  const descendingLabel = alphabeticalSort ? "Z to A" : "Newest first";

  sortAscendingButton.classList.toggle("active", ascending);
  sortAscendingButton.setAttribute("aria-pressed", String(ascending));
  sortAscendingButton.setAttribute("aria-label", alphabeticalSort ? "Sort A to Z" : "Show oldest added first");
  sortDescendingButton.classList.toggle("active", !ascending);
  sortDescendingButton.setAttribute("aria-pressed", String(!ascending));
  sortDescendingButton.setAttribute("aria-label", alphabeticalSort ? "Sort Z to A" : "Show newest added first");
  sortDirectionLabel.textContent = ascending ? ascendingLabel : descendingLabel;
}

function renderInventory() {
  const query = inventorySearch.value.trim().toLocaleLowerCase();
  const filter = inventoryFilter.value;
  const filteredItems = inventoryItems.filter(item => {
    const matchesQuery = `${item.title} ${item.artist}`.toLocaleLowerCase().includes(query);
    return matchesQuery && (filter === "all" || item.featured);
  });
  const hasCompleteAddedDates = filteredItems.every(item => item.dateAdded !== null);
  filteredItems.sort((first, second) => {
    let comparison;
    if (inventorySort.value === "title") {
      comparison = first.title.localeCompare(second.title, undefined, { sensitivity: "base" });
      if (comparison === 0) comparison = first.artist.localeCompare(second.artist, undefined, { sensitivity: "base" });
      if (comparison === 0) comparison = first.rowOrder - second.rowOrder;
    } else if (hasCompleteAddedDates) {
      comparison = first.dateAdded - second.dateAdded;
    } else {
      comparison = first.rowOrder - second.rowOrder;
    }
    return inventorySortDirection === "asc" ? comparison : -comparison;
  });

  updateSortDirectionControls();
  const pageCount = Math.max(1, Math.ceil(filteredItems.length / inventoryPageSize));
  inventoryPage = Math.min(Math.max(1, inventoryPage), pageCount);
  const startIndex = (inventoryPage - 1) * inventoryPageSize;
  const pageItems = filteredItems.slice(startIndex, startIndex + inventoryPageSize);

  inventoryGrid.replaceChildren();
  pageItems.forEach(item => {
    const card = document.createElement("article");
    card.className = "inventory-card";
    card.style.setProperty("--record-accent", item.label);

    if (item.imageUrl) {
      card.classList.add("has-image");
      const image = document.createElement("img");
      image.className = "inventory-card-image";
      image.src = item.imageUrl;
      image.alt = `Cover art for ${item.title} by ${item.artist}`;
      image.loading = "lazy";
      image.addEventListener("error", () => {
        image.replaceWith(Object.assign(document.createElement("p"), {
          className: "inventory-image-error",
          textContent: "Image unavailable"
        }));
      }, { once: true });
      card.append(image);
    }

    const copy = document.createElement("div");
    copy.className = "inventory-card-copy";
    const label = document.createElement("span");
    label.className = "inventory-card-label";
    label.textContent = item.featured ? "Featured spin" : "In-store record";
    const title = document.createElement("h3");
    title.textContent = item.title;
    const artist = document.createElement("p");
    artist.className = "inventory-card-artist";
    artist.textContent = item.artist;
    copy.append(label, title, artist);
    card.append(copy);
    inventoryGrid.append(card);
  });

  let emptyMessage = "";
  if (inventoryLoadState === "loading") {
    inventoryResultsCount.textContent = "Loading inventory from your sheet…";
  } else if (inventoryLoadState === "error") {
    inventoryResultsCount.textContent = "Inventory could not be loaded.";
    emptyMessage = "Check that the sheet is shared for viewing, then try refreshing.";
  } else if (!inventoryItems.length) {
    inventoryResultsCount.textContent = "0 records";
    emptyMessage = "No records yet. Add rows with a title and artist to your inventory sheet.";
  } else if (!filteredItems.length) {
    inventoryResultsCount.textContent = "0 records found";
    if (query) {
      emptyMessage = `No records match “${inventorySearch.value.trim()}” with this filter.`;
    } else if (filter === "featured") {
      emptyMessage = "No records are currently marked as featured.";
    } else {
      emptyMessage = "No records match the current search.";
    }
  } else {
    const endIndex = Math.min(startIndex + inventoryPageSize, filteredItems.length);
    const recordLabel = filteredItems.length === 1 ? "record" : "records";
    inventoryResultsCount.textContent = `Showing ${startIndex + 1}-${endIndex} of ${filteredItems.length} ${recordLabel}`;
  }

  inventoryEmptyState.textContent = emptyMessage;
  inventoryEmptyState.hidden = !emptyMessage;
  inventoryPageStatus.textContent = `Page ${inventoryPage} of ${pageCount}`;
  previousInventoryPage.disabled = inventoryPage === 1 || !filteredItems.length;
  nextInventoryPage.disabled = inventoryPage === pageCount || !filteredItems.length;
}

function setInventorySearch(query) {
  inventorySearch.value = query;
  headerSearchInput.value = query;
  inventoryPage = 1;
  renderInventory();
}

inventorySearch.value = new URLSearchParams(window.location.search).get("q") || "";
headerSearchInput.value = inventorySearch.value;

inventorySearch.addEventListener("input", () => setInventorySearch(inventorySearch.value));
inventoryFilter.addEventListener("change", () => {
  inventoryPage = 1;
  renderInventory();
});
inventorySort.addEventListener("change", () => {
  inventorySortDirection = inventorySort.value === "title" ? "asc" : "desc";
  inventoryPage = 1;
  renderInventory();
});
sortAscendingButton.addEventListener("click", () => {
  inventorySortDirection = "asc";
  inventoryPage = 1;
  renderInventory();
});
sortDescendingButton.addEventListener("click", () => {
  inventorySortDirection = "desc";
  inventoryPage = 1;
  renderInventory();
});
headerSearchInput.addEventListener("input", () => setInventorySearch(headerSearchInput.value));
previousInventoryPage.addEventListener("click", () => {
  inventoryPage -= 1;
  renderInventory();
});
nextInventoryPage.addEventListener("click", () => {
  inventoryPage += 1;
  renderInventory();
});
refreshInventoryButton.addEventListener("click", loadInventory);

async function loadInventory() {
  refreshInventoryButton.disabled = true;
  refreshInventoryButton.textContent = "Refreshing…";
  inventoryLoadState = "loading";
  renderInventory();
  inventoryImageBridgeStatus.hidden = !sheetImageBridgeUrl;
  if (sheetImageBridgeUrl) inventoryImageBridgeStatus.textContent = "Loading inventory and sheet images…";

  try {
    if (sheetImageBridgeUrl) {
      const bridgeRecords = await loadInventoryFromBridge(sheetImageBridgeUrl);
      inventoryItems = inventoryFromBridge(bridgeRecords);
      inventoryImageBridgeStatus.textContent = "Sheet images are connected and visible to website visitors.";
    } else {
      const response = await fetch(`${sheetCsvUrl}&refresh=${Date.now()}`, { cache: "no-store" });
      if (!response.ok) throw new Error(`Google Sheets returned ${response.status}.`);
      inventoryItems = inventoryFromCsv(await response.text());
    }

    inventoryLoadState = "loaded";
    inventoryPage = 1;
    renderInventory();
  } catch (error) {
    console.error("Could not load store inventory:", error);
    inventoryItems = [];
    inventoryLoadState = "error";
    if (sheetImageBridgeUrl) inventoryImageBridgeStatus.textContent = `Inventory or image bridge error: ${error.message}`;
    renderInventory();
  } finally {
    refreshInventoryButton.disabled = false;
    refreshInventoryButton.textContent = "Refresh from sheet";
  }
}

renderInventory();
loadInventory();
