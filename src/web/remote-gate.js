// Church Lower Thirds — the door of the panel on the network. Whoever arrives types the
// access code shown in the settings (the QR code brings it already typed) and, when one was
// set, the password. Past the door, the panel opens.
const $ = (s) => document.querySelector(s);
const T = {
  'pt-BR': {
    text: 'Digite o código de acesso que aparece nas configurações do Church Lower Thirds, em OBS e atalhos.',
    password: 'Este painel pede uma senha.',
    passwordField: 'Senha',
    enter: 'Abrir o painel',
    code: 'Código incorreto. Confira nas configurações do programa.',
    wrong: 'Senha incorreta. Tente de novo.',
    wait: 'Muitas tentativas erradas. Espere alguns minutos e tente de novo.',
    offline:
      'Sem conexão com o computador. Confira se está na mesma rede e se o programa está aberto.',
    by: 'Desenvolvido por',
  },
  'pt-PT': {
    text: 'Introduza o código de acesso que aparece nas definições do Church Lower Thirds, em OBS e atalhos.',
    password: 'Este painel pede uma palavra-passe.',
    passwordField: 'Palavra-passe',
    enter: 'Abrir o painel',
    code: 'Código incorreto. Confirme nas definições do programa.',
    wrong: 'Palavra-passe incorreta. Tente de novo.',
    wait: 'Demasiadas tentativas erradas. Aguarde alguns minutos e tente de novo.',
    offline:
      'Sem ligação ao computador. Confirme se está na mesma rede e se o programa está aberto.',
    by: 'Desenvolvido por',
  },
  es: {
    text: 'Escribe el código de acceso que aparece en la configuración de Church Lower Thirds, en OBS y atajos.',
    password: 'Este panel pide una contraseña.',
    passwordField: 'Contraseña',
    enter: 'Abrir el panel',
    code: 'Código incorrecto. Compruébalo en la configuración del programa.',
    wrong: 'Contraseña incorrecta. Inténtalo de nuevo.',
    wait: 'Demasiados intentos fallidos. Espera unos minutos e inténtalo de nuevo.',
    offline:
      'Sin conexión con el ordenador. Comprueba que estás en la misma red y que el programa está abierto.',
    by: 'Desarrollado por',
  },
  en: {
    text: 'Type the access code shown in the Church Lower Thirds settings, under OBS and shortcuts.',
    password: 'This panel asks for a password.',
    passwordField: 'Password',
    enter: 'Open the panel',
    code: 'Wrong code. Check it in the program settings.',
    wrong: 'Wrong password. Try again.',
    wait: 'Too many wrong attempts. Wait a few minutes and try again.',
    offline:
      'No connection to the computer. Check that you are on the same network and that the program is open.',
    by: 'Developed by',
  },
  it: {
    text: 'Digita il codice di accesso mostrato nelle impostazioni di Church Lower Thirds, in OBS e scorciatoie.',
    password: 'Questo pannello richiede una password.',
    passwordField: 'Password',
    enter: 'Apri il pannello',
    code: 'Codice errato. Controllalo nelle impostazioni del programma.',
    wrong: 'Password errata. Riprova.',
    wait: 'Troppi tentativi errati. Attendi qualche minuto e riprova.',
    offline:
      'Nessuna connessione al computer. Controlla di essere sulla stessa rete e che il programma sia aperto.',
    by: 'Sviluppato da',
  },
  de: {
    text: 'Gib den Zugangscode ein, der in den Einstellungen von Church Lower Thirds unter OBS und Tastenkürzel steht.',
    password: 'Dieses Bedienfeld verlangt ein Passwort.',
    passwordField: 'Passwort',
    enter: 'Bedienfeld öffnen',
    code: 'Falscher Code. Prüfe ihn in den Einstellungen des Programms.',
    wrong: 'Falsches Passwort. Versuche es noch einmal.',
    wait: 'Zu viele Fehlversuche. Warte ein paar Minuten und versuche es erneut.',
    offline:
      'Keine Verbindung zum Computer. Prüfe, ob du im selben Netzwerk bist und das Programm läuft.',
    by: 'Entwickelt von',
  },
  fr: {
    text: "Tapez le code d'accès affiché dans les réglages de Church Lower Thirds, dans OBS et raccourcis.",
    password: 'Ce panneau demande un mot de passe.',
    passwordField: 'Mot de passe',
    enter: 'Ouvrir le panneau',
    code: 'Code incorrect. Vérifiez-le dans les réglages du programme.',
    wrong: 'Mot de passe incorrect. Réessayez.',
    wait: 'Trop de tentatives erronées. Attendez quelques minutes et réessayez.',
    offline:
      "Pas de connexion à l'ordinateur. Vérifiez que vous êtes sur le même réseau et que le programme est ouvert.",
    by: 'Développé par',
  },
};
const mine = (navigator.language || 'pt-BR').toLowerCase();
const lang = mine.startsWith('pt')
  ? mine === 'pt-pt'
    ? 'pt-PT'
    : 'pt-BR'
  : ['es', 'en', 'it', 'de', 'fr'].find((l) => mine.startsWith(l)) || 'en';
const tr = (k) => T[lang][k];
document.documentElement.lang = lang;
$('#text').textContent = tr('text');
$('#enter').textContent = tr('enter');
$('#password').placeholder = tr('passwordField');
$('#by').textContent = tr('by');

const code = $('#code'),
  password = $('#password'),
  note = $('#note');
// As it is shown in the settings: ABCD-EFGH.
code.oninput = () => {
  const typed = code.value
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 8);
  code.value = typed.length > 4 ? `${typed.slice(0, 4)}-${typed.slice(4)}` : typed;
};
async function enter() {
  note.textContent = '';
  $('#enter').disabled = true;
  try {
    const r = await fetch('/pair', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ code: code.value, password: password.value }),
      cache: 'no-store',
    });
    if (r.ok) return location.replace('/dock');
    const why = r.status === 429 ? 'wait' : (await r.json().catch(() => ({}))).error || 'code';
    if (why === 'password') {
      // The code was right: now the password.
      password.hidden = false;
      $('#text').textContent = tr('password');
      password.focus();
    } else {
      note.textContent = tr(T[lang][why] ? why : 'code');
      if (why === 'wrong') password.select();
    }
  } catch {
    note.textContent = tr('offline');
  }
  $('#enter').disabled = false;
}
$('#form').onsubmit = (e) => {
  e.preventDefault();
  if (code.value.replace(/[^A-Za-z0-9]/g, '').length >= 8) enter();
  else code.focus();
};
// The QR code brings the code after the # of the address, which is never sent anywhere.
function fromAddress() {
  const brought = new URLSearchParams(location.hash.slice(1)).get('c');
  if (!brought) return false;
  history.replaceState(null, '', location.pathname);
  code.value = brought;
  code.oninput();
  enter();
  return true;
}
addEventListener('hashchange', fromAddress);
if (!fromAddress()) code.focus();
