const headerSearchToggle = document.querySelector("#header-search-toggle");
const headerSearch = document.querySelector("#header-search");

if (headerSearchToggle && headerSearch) {
  function closeHeaderSearch() {
    headerSearch.hidden = true;
    headerSearchToggle.setAttribute("aria-expanded", "false");
  }

  headerSearchToggle.addEventListener("click", () => {
    const isExpanded = headerSearchToggle.getAttribute("aria-expanded") === "true";
    headerSearch.hidden = isExpanded;
    headerSearchToggle.setAttribute("aria-expanded", String(!isExpanded));
    if (!isExpanded) headerSearch.querySelector("input").focus();
  });

  document.addEventListener("keydown", event => {
    if (event.key === "Escape" && !headerSearch.hidden) {
      closeHeaderSearch();
      headerSearchToggle.focus();
    }
  });
}
