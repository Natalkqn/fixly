async function nactiHlaseni() {
  try {
    const res = await apiFetch('/reports');
    if (!res) return;

    const hlaseni = await res.json();
    const container = document.getElementById('reports-list');
    container.innerHTML = '';

    hlaseni.forEach(item => {
      // Vytvoříme HTML kartu pro každé hlášení
      container.innerHTML += `
        <div class="report-card" data-id="${item.id}">
          <h3>${item.titulek}</h3>
          <p>${item.popis}</p>
          <div class="meta">
            <span>Místnost: ${item.mistnost_nazev}</span> | 
            <span>Kategorie: ${item.kategorie_nazev}</span> | 
            <span>Autor: ${item.autor_jmeno}</span> | 
            <strong class="stav-${item.stav}">Stav: ${item.stav}</strong>
          </div>
        </div>
      `;
    });
  } catch (err) {
    console.error('Chyba při načítání hlášení:', err);
  }
}

// Spustíme načtení po načtení stránky
document.addEventListener('DOMContentLoaded', nactiHlaseni);