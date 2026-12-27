// Round home button that takes you back to the Kids' Projects dashboard.
(function(){
 if(document.getElementById('kp-home'))return;
 var s=document.createElement('style');
 s.textContent='#kp-home{position:fixed;z-index:2147483000;top:max(10px,env(safe-area-inset-top));right:max(10px,env(safe-area-inset-right));width:48px;height:48px;border-radius:50%;display:flex;align-items:center;justify-content:center;background:rgba(11,15,36,.78);border:2px solid rgba(255,209,102,.9);box-shadow:0 4px 12px rgba(0,0,0,.35);-webkit-backdrop-filter:blur(6px);backdrop-filter:blur(6px);-webkit-tap-highlight-color:transparent}#kp-home:hover{background:rgba(11,15,36,.95)}#kp-home:focus-visible{outline:3px solid #ffd166;outline-offset:3px}#kp-home svg{width:26px;height:26px}@media print{#kp-home{display:none}}';
 document.head.appendChild(s);
 var a=document.createElement('a');
 a.id='kp-home';a.href='../';a.title="Back to Kids' Projects";a.setAttribute('aria-label',"Back to Kids' Projects");
 a.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 11.5 12 4l9 7.5" fill="none" stroke="#ffd166" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/><path d="M5.5 10v9.5h5v-5h3v5h5V10" fill="none" stroke="#ffd166" stroke-width="2.4" stroke-linejoin="round"/></svg>';
 document.body.appendChild(a);
})();
