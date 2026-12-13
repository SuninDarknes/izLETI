(() => {
  const dataElement = document.getElementById('stats-chart-data');
  if (!dataElement) return;

  const data = JSON.parse(dataElement.textContent);
  const canvasIds = ['reservationChart', 'revenueChart', 'activitiesChart', 'addonsChart'];
  if (typeof Chart === 'undefined') {
    canvasIds.forEach(id => {
      const canvas = document.getElementById(id);
      if (canvas) canvas.replaceWith(Object.assign(document.createElement('p'), {
        className: 'small text-secondary',
        textContent: 'Graf nije dostupan. Provjerite internetsku vezu; popisi i iznosi prikazani su iznad i ispod grafova.'
      }));
    });
    return;
  }

  const purple = '#7763c4';
  const teal = '#44a99a';
  const euros = amount => new Intl.NumberFormat('hr-HR', {style: 'currency', currency: 'EUR'}).format(amount);
  const number = amount => new Intl.NumberFormat('hr-HR').format(amount);

  function periodLabel(value) {
    const date = new Date(value + 'T00:00:00');
    if (Number.isNaN(date.getTime())) return value;
    if (data.groupBy === 'year') return String(date.getFullYear());
    if (data.groupBy === 'month') return new Intl.DateTimeFormat('hr-HR', {month:'short', year:'numeric'}).format(date);
    if (data.groupBy === 'week') return 'od ' + new Intl.DateTimeFormat('hr-HR', {day:'numeric', month:'numeric', year:'numeric'}).format(date);
    return new Intl.DateTimeFormat('hr-HR', {day:'numeric', month:'short'}).format(date);
  }

  const grid = 'rgba(77, 65, 123, .09)';
  Chart.defaults.font.family = 'system-ui, -apple-system, "Segoe UI", sans-serif';
  Chart.defaults.color = '#747089';
  Chart.defaults.plugins.legend.labels.usePointStyle = true;

  function chartOptions(extra = {}) {
    return {
      responsive: true,
      maintainAspectRatio: false,
      interaction: { intersect: false, mode: 'index' },
      plugins: {
        legend: { position: 'bottom', labels: { padding: 16, boxWidth: 10, boxHeight: 10 } },
        tooltip: { backgroundColor:'#27233d', padding: 11, cornerRadius: 9 }
      },
      scales: {
        x: { grid: { display: false }, ticks: { maxRotation: 0, autoSkip: true, maxTicksLimit: 7 } },
        y: { beginAtZero: true, grid: { color: grid }, ticks: { precision: 0 } }
      },
      ...extra
    };
  }

  const reservationCanvas = document.getElementById('reservationChart');
  if (reservationCanvas) {
    new Chart(reservationCanvas, {
      type:'line',
      data: {
        labels: data.reservations.map(item => periodLabel(item.periodStart)),
        datasets: [
          {label:'Rezervacije', data:data.reservations.map(item => item.reservations), borderColor:purple, backgroundColor:'rgba(119,99,196,.12)', fill:true, pointRadius:3, pointHoverRadius:5, tension:.3},
          {label:'Osobe', data:data.reservations.map(item => item.people), borderColor:teal, backgroundColor:'rgba(68,169,154,.09)', pointRadius:3, pointHoverRadius:5, tension:.3}
        ]
      },
      options: chartOptions()
    });
  }

  const revenueCanvas = document.getElementById('revenueChart');
  if (revenueCanvas) {
    const options = chartOptions();
    options.scales.x.stacked = true;
    options.scales.y.stacked = true;
    options.scales.y.ticks.callback = value => euros(value);
    options.plugins.tooltip.callbacks = {label: item => `${item.dataset.label}: ${euros(item.parsed.y)}`};
    new Chart(revenueCanvas, {
      type: 'bar',
      data: {
        labels: data.revenue.map(item => periodLabel(item.periodStart)),
        datasets: [
          { label: 'Osnovna cijena', data: data.revenue.map(item => item.base), backgroundColor: purple, borderRadius: 5, maxBarThickness: 45 },
          { label: 'Dodatne usluge', data: data.revenue.map(item => item.addons), backgroundColor: teal, borderRadius: 5, maxBarThickness: 45 }
        ]
      },
      options
    });
  }

  function rankedBar(canvasId, items, key, color) {
    const canvas = document.getElementById(canvasId);
    if (!canvas || !items.length) return;
    const options = chartOptions();
    options.indexAxis = 'y';
    options.plugins.legend.display = false;
    options.scales.x.ticks.precision = 0;
    options.scales.y.ticks = { display: true, autoSkip: false, font: { size: 11 } };
    options.plugins.tooltip.callbacks = {
      title: contexts => items[contexts[0].dataIndex].name,
      label: context => `${key === 'quantity' ? 'Količina' : 'Osobe'}: ${number(context.parsed.x)}`
    };
    new Chart(canvas, {
      type: 'bar',
      data: {
        labels: items.map(item => item.name.length > 23 ? item.name.slice(0, 22) + '…' : item.name),
        datasets: [{ data: items.map(item => item[key]), backgroundColor: color, borderRadius: 6, maxBarThickness: 23 }]
      },
      options
    });
  }

  rankedBar('activitiesChart', data.activities, 'people', purple);
  rankedBar('addonsChart', data.addons, 'quantity', teal);
})();
