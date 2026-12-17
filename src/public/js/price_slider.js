const minInput = document.getElementById('cijenaMin');
const maxInput = document.getElementById('cijenaMax');
const fill     = document.getElementById('cijenaFill');
const minLabel = document.getElementById('cijenaMinVal');
const maxLabel = document.getElementById('cijenaMaxVal');
const LIMIT = Number(maxInput.max);

function updatePrice(e) {
    let lo = Number(minInput.value);
    let hi = Number(maxInput.value);

    if (lo > hi) { //da se ne prelaze tocke
        if (e && e.target === minInput) { lo = hi; minInput.value = lo; }
        else                            { hi = lo; maxInput.value = hi; }
    }

    fill.style.left  = (lo / LIMIT * 100) + '%';
    fill.style.right = (100 - hi / LIMIT * 100) + '%';
    minLabel.textContent = lo;
    maxLabel.textContent = hi;

    //ako su obje tocke desno na kraju, minimalna je na vrhu
    minInput.style.zIndex = lo > LIMIT / 2 ? 3 : 1;
    maxInput.style.zIndex = 2;
    }

minInput.addEventListener('input', updatePrice);
maxInput.addEventListener('input', updatePrice);
updatePrice();