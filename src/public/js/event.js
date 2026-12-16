// "Dodaj" / "Ukloni" buttons update the total price
const base  = Number(document.getElementById('osnovna').dataset.price);
const total = document.getElementById('ukupno');

function recalc() {
    let sum = base;
    document.querySelectorAll('[data-extra][aria-pressed="true"]').forEach(b => sum += Number(b.dataset.price));
    total.textContent = sum;
}

document.querySelectorAll('[data-extra]').forEach(btn => {
    btn.addEventListener('click', () => {
        const on = btn.getAttribute('aria-pressed') !== 'true';
        btn.setAttribute('aria-pressed', on);
        btn.textContent = on ? 'Ukloni' : 'Dodaj';
        btn.classList.toggle('btn-dark', !on);
        btn.classList.toggle('btn-outline-dark', on);
        recalc();
    });
});