// 1. Načtení místností do výběrového pole (selectu)
async function nactiMistnosti() {
  const res = await fetch(`${API_URL}/reports/mistnosti`);
  const mistnosti = await res.json();
  const select = document.getElementById('select-mistnost');

  mistnosti.forEach(m => {
    select.innerHTML += `<option value="${m.id}">${m.nazev}</option>`;
  });
}

// 2. Odeslání nového hlášení
document.getElementById('report-form').addEventListener('submit', async (e) => {
  e.preventDefault();

  const novyTicket = {
    mistnost_id: parseInt(document.getElementById('select-mistnost').value),
    kategorie_id: parseInt(document.getElementById('select-kategorie').value),
    titulek: document.getElementById('input-titulek').value,
    popis: document.getElementById('input-popis').value
  };

  const res = await apiFetch('/reports', {
    method: 'POST',
    body: JSON.stringify(novyTicket)
  });

  if (res && res.ok) {
    alert('Hlášení úspěšně vytvořeno!');
    window.location.href = '/index.html';
  }
});

document.addEventListener('DOMContentLoaded', nactiMistnosti);