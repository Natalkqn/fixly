/* Posilani e-mailu pres sluzbu Resend (https://resend.com).

   Nastaveni v .env:
     RESEND_API_KEY=re_...                       klic z Resend -> API Keys
     EMAIL_OD=Fixly <noreply@getfixly.site>      odesilatel (domena musi byt v Resendu overena)

   Bez RESEND_API_KEY se e-mail neodesle, jen se vypise do konzole serveru -
   na vlastnim pocitaci tak jde obnovu hesla vyzkouset i bez Resendu. */

const { esc } = require('./pomocne');

const EMAIL_OD = process.env.EMAIL_OD || 'Fixly <noreply@getfixly.site>';

async function poslatEmail({ komu, predmet, text, html }) {
  const klic = process.env.RESEND_API_KEY;

  if (!klic) {
    console.log('\n--- E-MAIL (neodeslán, chybí RESEND_API_KEY v .env) ---');
    console.log('Komu:    ' + komu);
    console.log('Předmět: ' + predmet);
    console.log(text);
    console.log('-------------------------------------------------------\n');
    return;
  }

  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: 'Bearer ' + klic,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({ from: EMAIL_OD, to: [komu], subject: predmet, text, html })
  });

  if (!res.ok) {
    const odpoved = await res.text().catch(() => '');
    throw new Error('Resend odmítl e-mail (' + res.status + '): ' + odpoved);
  }
}

/* E-mail s odkazem na nastaveni noveho hesla */
function poslatObnovuHesla(komu, jmeno, odkaz) {
  const text =
    'Dobrý den' + (jmeno ? ', ' + jmeno : '') + ',\n\n' +
    'někdo (nejspíš vy) požádal o obnovení hesla k účtu Fixly.\n' +
    'Nové heslo si nastavíte na tomto odkazu (platí 1 hodinu):\n\n' +
    odkaz + '\n\n' +
    'Pokud jste o obnovení nežádali, e-mail ignorujte – heslo zůstane stejné.\n\n' +
    'Fixly';

  const html =
    '<div style="font-family:Arial,sans-serif;max-width:480px;margin:0 auto;color:#2b2b2b;line-height:1.5">' +
      '<h1 style="font-size:22px;color:#4F6D7A">fixly</h1>' +
      '<p>Dobrý den' + (jmeno ? ', ' + esc(jmeno) : '') + ',</p>' +
      '<p>někdo (nejspíš vy) požádal o obnovení hesla k účtu Fixly.</p>' +
      '<p style="margin:28px 0">' +
        '<a href="' + esc(odkaz) + '" style="background:#4F6D7A;color:#fff;padding:12px 22px;border-radius:10px;text-decoration:none;font-weight:bold">Nastavit nové heslo</a>' +
      '</p>' +
      '<p style="font-size:13px;color:#666">Odkaz platí 1 hodinu a jde použít jen jednou. ' +
        'Pokud tlačítko nefunguje, zkopírujte do prohlížeče:<br>' + esc(odkaz) + '</p>' +
      '<p style="font-size:13px;color:#666">Pokud jste o obnovení nežádali, e-mail ignorujte – heslo zůstane stejné.</p>' +
    '</div>';

  return poslatEmail({ komu, predmet: 'Fixly – obnovení hesla', text, html });
}

/* Uvitaci e-mail po registraci */
function poslatUvitani(komu, jmeno, odkaz) {
  /* Stavba schvalne podobna e-mailu s obnovou hesla - ten skolni Outlook pousti.
     Zadne "ucet vytvoren + prihlasovaci udaje + odpovezte" - to filtry berou jako phishing. */
  const text =
    'Dobrý den' + (jmeno ? ', ' + jmeno : '') + ',\n\n' +
    'děkujeme za registraci do aplikace Fixly.\n' +
    'Teď můžete nahlašovat závady ve škole a sledovat, jak se řeší:\n\n' +
    odkaz + '\n\n' +
    'Pokud jste se neregistrovali, e-mail ignorujte.\n\n' +
    'Fixly';

  const html =
    '<div style="font-family:Arial,sans-serif;max-width:480px;margin:0 auto;color:#2b2b2b;line-height:1.5">' +
      '<h1 style="font-size:22px;color:#4F6D7A">fixly</h1>' +
      '<p>Dobrý den' + (jmeno ? ', ' + esc(jmeno) : '') + ',</p>' +
      '<p>děkujeme za registraci do aplikace Fixly. Teď můžete nahlašovat závady ve škole a sledovat, jak se řeší.</p>' +
      '<p style="margin:28px 0">' +
        '<a href="' + esc(odkaz) + '" style="background:#4F6D7A;color:#fff;padding:12px 22px;border-radius:10px;text-decoration:none;font-weight:bold">Otevřít Fixly</a>' +
      '</p>' +
      '<p style="font-size:13px;color:#666">Pokud tlačítko nefunguje, zkopírujte do prohlížeče:<br>' + esc(odkaz) + '</p>' +
      '<p style="font-size:13px;color:#666">Pokud jste se neregistrovali, e-mail ignorujte.</p>' +
    '</div>';

  return poslatEmail({ komu, predmet: 'Fixly – registrace', text, html });
}

module.exports = { poslatEmail, poslatObnovuHesla, poslatUvitani };
