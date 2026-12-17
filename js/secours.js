// Wayline : filet de sécurité (fichier séparé depuis la V1.3, politique de sécurité : aucun script écrit dans la page).
// Si l'app ne démarre pas, on propose de réessayer au lieu d'une page vide.
setTimeout(function () {
  var r = document.getElementById('app')
  if (!r || r.children.length) return
  r.innerHTML = '<main style="max-width:420px;margin:80px auto;padding:0 20px;font-family:system-ui;text-align:center"><h1>Wayline</h1><p>L\'application n\'a pas pu démarrer.</p><button type="button" style="padding:12px 20px;border-radius:12px;border:0;background:#1f5266;color:#fff;font-size:16px">Réessayer</button></main>'
  r.querySelector('button').addEventListener('click', function () { location.reload() })
}, 4000)
