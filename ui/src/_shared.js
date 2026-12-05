// Pieces every page shares. The harness pastes them into the node sources where the __NAME__ markers are.
// They end up inside template strings and n8n expressions, so: no backticks, no ${ and no {{ in here.
const FLAG_SE = '<svg viewBox="0 0 16 10" aria-hidden="true"><rect width="16" height="10" fill="#006AA7"/><rect x="5" width="2" height="10" fill="#FECC00"/><rect y="4" width="16" height="2" fill="#FECC00"/></svg>';
const FLAG_GB = '<svg viewBox="0 0 60 30" aria-hidden="true"><clipPath id="uk"><path d="M30,15h30v15zv15h-30zh-30v-15zv-15h30z"/></clipPath><path d="M0,0v30h60v-30z" fill="#012169"/><path d="M0,0 60,30M60,0 0,30" stroke="#fff" stroke-width="6"/><path d="M0,0 60,30M60,0 0,30" clip-path="url(#uk)" stroke="#C8102E" stroke-width="4"/><path d="M30,0v30M0,15h60" stroke="#fff" stroke-width="10"/><path d="M30,0v30M0,15h60" stroke="#C8102E" stroke-width="6"/></svg>';

const ICON_MOON = '<svg class="moon" viewBox="0 0 24 24" aria-hidden="true"><path d="M20 14.5A8.5 8.5 0 0 1 9.5 4a7 7 0 1 0 10.5 10.5z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/></svg>';
const ICON_SUN = '<svg class="sun" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="4.2" fill="none" stroke="currentColor" stroke-width="2"/><path d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3M5.3 5.3l2.1 2.1M16.6 16.6l2.1 2.1M5.3 18.7l2.1-2.1M16.6 7.4l2.1-2.1" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>';

module.exports = {
  // Colours for the light and the dark theme. --ink is text and lines, --paper the sheets, --inv is text on an --ink background.
  __VARS__: ':root{--ink:#1F1A17;--inv:#fff;--paper:#fff;--desk:#F2F0ED;--muted:#655C55;--orange:#EC6F00;--hl:#FFE25A;--onhl:#1F1A17;--hlbg:#FFF7CF;--blue:#1D4FBF;--bluebg:#DCE8FF;--green:#1F7A4D;--greenbg:#D5EEDD;--greybg:#ECE9E5;--shadow:#1f1a1722;--d:"Source Serif 4","Times New Roman",Times,Georgia,serif;--u:"Libre Franklin","Helvetica Neue",Arial,sans-serif}'
    + 'html[data-theme=dark]{color-scheme:dark;--ink:#F3EEE8;--inv:#16130F;--paper:#241F1A;--desk:#14110E;--muted:#B5AAA0;--orange:#FF8A1F;--hlbg:#3B3313;--blue:#9DBBFF;--bluebg:#1F2F58;--green:#74D6A0;--greenbg:#173F2A;--greybg:#30291F;--shadow:#0009}',
  // Sets the language before the page is drawn: the last choice, else Swedish for Swedish browsers and English for others.
  __HEAD_SCRIPT__: '<script>try{var l=localStorage.getItem("mmLang")||((navigator.language||"").slice(0,2)==="sv"?"sv":"en");document.documentElement.setAttribute("data-lang",l);document.documentElement.lang=l;var t=localStorage.getItem("mmTheme")||(window.matchMedia&&matchMedia("(prefers-color-scheme: dark)").matches?"dark":"light");document.documentElement.setAttribute("data-theme",t);}catch(e){}</script>',
  __FONTS__: '<link rel="preconnect" href="https://fonts.googleapis.com"><link href="https://fonts.googleapis.com/css2?family=Source+Serif+4:opsz,wght@8..60,600;8..60,700&family=Libre+Franklin:wght@400;600&display=swap" rel="stylesheet">',
  __LANG_SWITCH__: '<div class="tools"><button type="button" class="theme" id="th" aria-label="Byt mellan ljust och mörkt / Switch light and dark" title="Ljust / mörkt · Light / dark">' + ICON_MOON + ICON_SUN + '</button><div class="lang" role="group" aria-label="Språk / Language"><button type="button" data-l="sv" lang="sv">' + FLAG_SE + 'Svenska</button><button type="button" data-l="en" lang="en">' + FLAG_GB + 'English</button></div></div>',
  __LANG_CSS__: 'html[data-lang=sv] .en,html[data-lang=en] .sv{display:none}'
    + '.tools{display:flex;gap:10px;align-items:center;align-self:start}.lang{display:flex;border:1.5px solid var(--ink);border-radius:999px;overflow:hidden}'
    + '.theme{width:38px;height:38px;border-radius:50%;border:1.5px solid var(--ink);background:var(--paper);color:var(--ink);display:grid;place-items:center;cursor:pointer;padding:0}.theme svg{width:20px;height:20px}.theme:focus-visible{outline:2.5px solid var(--orange);outline-offset:2px}'
    + '.theme .sun,html[data-theme=dark] .theme .moon{display:none}html[data-theme=dark] .theme .sun{display:block}'
    + '.lang button{display:flex;align-items:center;gap:7px;border:0;background:var(--paper);color:var(--ink);font:600 14px/1 var(--u);padding:10px 14px;cursor:pointer}'
    + '.lang button[aria-pressed=true]{background:var(--ink);color:var(--inv)}.lang button:focus-visible{outline:2.5px solid var(--orange);outline-offset:-3px}'
    + '.lang svg{width:22px;height:14px;border-radius:2px;flex:none;box-shadow:0 0 0 1px #fff8}',
  // Whole stylesheet of the small pages (saved, result, error).
  __PAGE_CSS__: '*{box-sizing:border-box}body{margin:0;background:var(--desk);color:var(--ink);font:17px/1.5 "Libre Franklin","Helvetica Neue",Arial,sans-serif}'
    + '.h{background:var(--paper);border-bottom:3px solid var(--orange);padding:12px 24px;display:flex;align-items:center;gap:14px}.h img{width:64px;height:64px;display:block;border-radius:50%}.h b{font:600 22px/1.1 var(--d);flex:1}'
    + '.c{max-width:660px;margin:32px auto;background:var(--paper);border:1.5px solid var(--ink);border-radius:6px;box-shadow:5px 5px 0 var(--shadow);padding:28px 30px}.c.bad{border-color:var(--ink);border-top:10px solid var(--hl)}'
    + 'h1{font:600 33px/1.12 var(--d);letter-spacing:-.01em;margin:0 0 12px}p{margin:0 0 10px}'
    + '.o{background:var(--hlbg);border-left:6px solid var(--hl);border-radius:4px;padding:11px 14px;margin:14px 0}.o ul{margin:6px 0 0;padding-left:20px}.m{color:var(--muted);font-size:15px}'
    + '.b{display:inline-block;margin:14px 10px 0 0;padding:12px 22px;border-radius:999px;font:600 16px/1 var(--u);text-decoration:none;border:1.5px solid var(--ink);cursor:pointer;background:var(--paper);color:var(--ink)}'
    + '.b.k{background:var(--orange);color:#1F1A17;box-shadow:3px 3px 0 var(--ink)}.b:focus-visible{outline:2.5px solid var(--ink);outline-offset:3px}'
    + '@media (max-width:700px){.h{padding:10px 14px;flex-wrap:wrap}.h img{width:48px;height:48px}.c{margin:16px 12px;padding:22px 20px}h1{font-size:25px} }',
  // Makes the light/dark button work (every page).
  __THEME_JS__: '<script>(function(){var r=document.documentElement,t=document.getElementById("th");if(t)t.onclick=function(){var d=r.getAttribute("data-theme")==="dark"?"light":"dark";r.setAttribute("data-theme",d);try{localStorage.setItem("mmTheme",d);}catch(e){} };})();</script>',
  // Makes the language buttons work on the small pages.
  __LANG_JS__: '<script>(function(){var r=document.documentElement,b=[].slice.call(document.querySelectorAll(".lang button"));function set(l){r.setAttribute("data-lang",l);r.lang=l;try{localStorage.setItem("mmLang",l);}catch(e){}b.forEach(function(x){x.setAttribute("aria-pressed",x.getAttribute("data-l")===l?"true":"false");});}b.forEach(function(x){x.onclick=function(){set(x.getAttribute("data-l"));};});set(r.getAttribute("data-lang")==="en"?"en":"sv");})();</script>',
};
