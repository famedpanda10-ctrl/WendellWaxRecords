const sampleRecords = [
  { title: "Midnight Highway", artist: "The Night Signals", label: "#c36c4c" },
  { title: "Neon Coast", artist: "Velvet Current", label: "#5d7893" },
  { title: "Soft Signals", artist: "June Assembly", label: "#bba34d" },
  { title: "After the Rain", artist: "Low Season", label: "#7d9a72" }
];
const sheetCsvUrl = "https://docs.google.com/spreadsheets/d/1LaR8KYIFrr2TdECCZCly3nUv_ogF7C4pgonvK5igJEw/gviz/tq?tqx=out:csv&gid=0";
let featuredRecords = sampleRecords;
let currentFeaturedRecord = 0;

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

function featuredRecordsFromCsv(csv) {
  const rows = parseCsv(csv);
  if (rows.length < 2) return [];

  const headers = rows[0].map(header => header.trim().toLowerCase());
  const titleColumn = headers.indexOf("title");
  const artistColumn = headers.indexOf("artist");
  const colorColumn = headers.indexOf("covercolor");
  const featuredColumn = headers.indexOf("featured");

  if (titleColumn === -1 || artistColumn === -1 || featuredColumn === -1) {
    throw new Error("The sheet needs title, artist, and featured columns.");
  }

  return rows.slice(1)
    .filter(row => row[titleColumn] && row[artistColumn] && ["true", "yes", "1"].includes((row[featuredColumn] || "").toLowerCase()))
    .map((row, index) => {
      const color = colorColumn === -1 ? "" : row[colorColumn];
      return {
        title: row[titleColumn],
        artist: row[artistColumn],
        coverClass: `cover-${index % 4}`,
        label: /^#[\da-f]{3,8}$/i.test(color) ? color : sampleRecords[index % sampleRecords.length].label
      };
    });
}

function showRecord(index) {
  currentFeaturedRecord = (index % featuredRecords.length + featuredRecords.length) % featuredRecords.length;
  const record = featuredRecords[currentFeaturedRecord];
  document.querySelector("#turntable-record-title").textContent = record.title;
  document.querySelector("#turntable-record-artist").textContent = record.artist;
  document.querySelector("#cover-title").textContent = record.title;
  document.querySelector("#cover-artist").textContent = record.artist;
  document.querySelector("#vinyl-label").style.background = record.label;
  document.querySelector("#album-sleeve").className = `album-sleeve ${record.coverClass || `cover-${currentFeaturedRecord % 4}`}`;
  document.querySelector("#featured-record-position").textContent =
    `${String(currentFeaturedRecord + 1).padStart(2, "0")} / ${String(featuredRecords.length).padStart(2, "0")}`;
  document.querySelector("#previous-record").disabled = featuredRecords.length < 2;
  document.querySelector("#next-record").disabled = featuredRecords.length < 2;
}

document.querySelector("#previous-record").addEventListener("click", () => showRecord(currentFeaturedRecord - 1));
document.querySelector("#next-record").addEventListener("click", () => showRecord(currentFeaturedRecord + 1));

async function loadFeaturedRecords() {
  try {
    const response = await fetch(`${sheetCsvUrl}&refresh=${Date.now()}`, { cache: "no-store" });
    if (!response.ok) throw new Error(`Google Sheets returned ${response.status}.`);
    const records = featuredRecordsFromCsv(await response.text());
    if (records.length) featuredRecords = records;
  } catch (error) {
    console.error("Could not load featured records:", error);
  }
  showRecord(0);
}

showRecord(0);
loadFeaturedRecords();
