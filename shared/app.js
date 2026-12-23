// بيخلّي الموقع يتثبّت كتطبيق: بيسجّل sw.js (اللي بيفتح الألعاب من غير نت)، وبيمسك عرض التثبيت بتاع Chrome عشان الصالة تعرض زرار «ثبّت».
// لو الصفحة مفتوحة من ملف على الجهاز أو جوه Claude، مش بيعمل حاجة.
(function(){
  var me = document.currentScript, root = me ? new URL('../', me.src) : null;
  var A = window.BarApp = { canInstall: false, installed: false, install: null, onChange: null };
  try { A.installed = matchMedia('(display-mode: standalone)').matches || navigator.standalone === true; } catch (e) {}
  if (!root || !/^https?:$/.test(location.protocol) || !('serviceWorker' in navigator)) return;
  addEventListener('load', function(){
    navigator.serviceWorker.register(new URL('sw.js', root).href, { scope: root.href }).catch(function(){});
  });
  var ask = null;
  function tell(){ if (typeof A.onChange === 'function') try { A.onChange(A); } catch (e) {} }
  addEventListener('beforeinstallprompt', function(e){
    e.preventDefault(); ask = e; A.canInstall = true; tell();
  });
  addEventListener('appinstalled', function(){ ask = null; A.canInstall = false; A.installed = true; tell(); });
  A.install = function(){
    if (!ask) return Promise.resolve(false);
    var p = ask; ask = null; A.canInstall = false;
    p.prompt();
    return p.userChoice.then(function(c){ tell(); return c && c.outcome === 'accepted'; }, function(){ tell(); return false; });
  };
})();
