// Při vývoji běží na localhostu, po nasazení na server se změní URL
const API_URL = 'http://localhost:5000/api';

// Pomocná funkce pro volání chráněných endpointů
async function apiFetch(endpoint, options = {}) {
  const token = localStorage.getItem('token');
  
  const headers = {
    'Content-Type': 'application/json',
    ...options.headers
  };

  // Pokud máme token, přibalíme ho do hlavičky Authorization
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }

  const response = await fetch(`${API_URL}${endpoint}`, {
    ...options,
    headers
  });

  // Pokud token vypršel nebo je neplatný, odhlásíme uživatele
  if (response.status === 401 || response.status === 403) {
    localStorage.removeItem('token');
    localStorage.removeItem('user');
    window.location.href = '/login.html';
    return;
  }

  return response;
}