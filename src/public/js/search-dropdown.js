/**
 * Padajući izbornik s pretraživanjem po imenu (isti kao u formi za događaj)
 *
 * @param input     polje za upis (type="search")
 * @param menu      .dropdown-menu s gumbima [data-search-option data-search-label="..."]
 *                  i jednim elementom [data-search-empty] za poruku "nema rezultata"
 * @param isSelected (option) => true ako je opcija već odabrana (tada se skriva)
 * @param onSelect   (option) => poziva se na klik; ako vrati true, tekst ostaje u polju,
 *                   inače se polje isprazni (za odabir više stavki)
 */
function setupSearchDropdown(input, menu, isSelected, onSelect) {
  if (!input || !menu) return;

  const options = Array.from(menu.querySelectorAll("[data-search-option]"));
  const emptyMessage = menu.querySelector("[data-search-empty]");

  function close() {
    menu.classList.remove("show");
    input.setAttribute("aria-expanded", "false");
  }

  function update() {
    const query = input.value.trim().toLocaleLowerCase();
    let visibleCount = 0;
    options.forEach(option => {
      const matches = option.dataset.searchLabel.toLocaleLowerCase().includes(query) &&
        !isSelected(option);
      option.hidden = !matches;
      if (matches) visibleCount += 1;
    });
    if (emptyMessage) emptyMessage.hidden = visibleCount > 0;
    const isOpen = document.activeElement === input;
    menu.classList.toggle("show", isOpen);
    input.setAttribute("aria-expanded", String(isOpen));
  }

  input.addEventListener("focus", update);
  input.addEventListener("input", update);
  input.addEventListener("keydown", event => {
    if (event.key === "Escape") close();
    // Enter ne smije poslati cijelu formu; umjesto toga odabire prvu vidljivu opciju.
    if (event.key === "Enter") {
      event.preventDefault();
      options.find(option => !option.hidden)?.click();
    }
  });
    function bindOption(option) {
    option.addEventListener("click", () => {
      const keepInput = onSelect(option) === true;
      if (keepInput) {
        close();
      } else {
        input.value = "";
        input.focus();
        update();
      }
    });
  }
  options.forEach(bindOption);

  // Dodaje novu opciju u izbornik nakon učitavanja stranice (npr. novu oznaku).
  function addOption(option) {
    bindOption(option);
    options.push(option);
    menu.insertBefore(option, emptyMessage);
  };
  document.addEventListener("click", event => {
    if (!menu.parentElement.contains(event.target)) close();
  });

  return { update, addOption };
}