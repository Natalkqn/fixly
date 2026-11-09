document.getElementById('login-form').addEventListener('submit', async (e) => {
  e.preventDefault();

  const email = document.getElementById('email-input').value;
  const heslo = document.getElementById('password-input').value;

  try {
    const res = await fetch(`${API_URL}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, heslo })
    });

    const data = await res.json();

    if (res.ok) {
      // Uložíme token a informace o uživateli do prohlížeče
      localStorage.setItem('token', data.token);
      localStorage.setItem('user', JSON.stringify(data.user));

      alert('Přihlášení úspěšné!');
      window.location.href = '/index.html'; // Přesměrování na hlavní stránku
    } else {
      alert(data.error || 'Chyba při přihlašování');
    }
  } catch (err) {
    console.error('Server je nedostupný:', err);
  }
});