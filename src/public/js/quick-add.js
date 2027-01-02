/**
 * dodavanje nove kategorije ili oznake unutar forme (nadovezuje se s partials/quick-add.ejs)
 */
(() => {
  async function submit(container) {
    const input = container.querySelector("input");
    const button = container.querySelector("button");
    const error = container.querySelector("[data-quick-add-error]");
    const name = input.value.trim();

    error.hidden = true;
    if (!name) {
      input.focus();
      return;
    }

    button.disabled = true;
    try {
      const response = await fetch(container.dataset.quickAdd, {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify({ name }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error);

      input.value = "";
      container.dispatchEvent(new CustomEvent("quick-add:created", { bubbles: true, detail: result }));
    } catch (err) {
      const known = err instanceof Error && err.name === "Error" && err.message;
      error.textContent = known || "Spremanje nije uspjelo. Provjerite jeste li prijavljeni i pokušajte ponovno.";
      error.hidden = false;
    } finally {
      button.disabled = false;
    }
  }

  document.addEventListener("click", event => {
    const button = event.target.closest("[data-quick-add] button");
    if (button) submit(button.closest("[data-quick-add]"));
  });

  // enter dodaje stavku umjesto da pošalje cijelu formu
  document.addEventListener("keydown", event => {
    if (event.key !== "Enter" || !event.target.matches("[data-quick-add] input")) return;
    event.preventDefault();
    submit(event.target.closest("[data-quick-add]"));
  });

  // nova kategorija: dodaj je u sve izbornike kategorija i odaberi u onom pokraj polja
  document.addEventListener("quick-add:created", event => {
    const ownSelect = event.target.parentElement.querySelector("select[data-category-select]");
    if (!ownSelect) return;

    const { id, name } = event.detail;
    const roots = [document, ...Array.from(document.querySelectorAll("template"), t => t.content)];
    roots.forEach(root => root.querySelectorAll("select[data-category-select]").forEach(select => {
      const exists = Array.from(select.options).some(option => option.value === String(id));
      if (!exists) select.add(new Option(name, String(id)));
    }));
    ownSelect.value = String(id);
  });
})();