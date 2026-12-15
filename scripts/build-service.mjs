// Builds site/mollijiet/index.html: the web order page (arches only, no downloads, no sizes shown).
import fs from "fs";import path from "path";
const root=path.resolve(path.dirname(new URL(import.meta.url).pathname),"..");
let h=fs.readFileSync(path.join(root,"src/calculator.html"),"utf8");
const i18n=fs.readFileSync(path.join(root,"src/i18n.js"),"utf8");
const svc=fs.readFileSync(path.join(root,"src/service.js"),"utf8");
const rep=(a,b)=>{if(!h.includes(a))throw new Error("build-service: not found: "+a.slice(0,60));h=h.split(a).join(b);};
// only arches are allowed; no PDF/DXF, no stairs
rep("const allow=f=>window.HZ_ALLOW?window.HZ_ALLOW(f):true;","const allow=f=>f.startsWith(\"arch:\")||f===\"lehja\";");
// no test-code gate on the order page
rep("if(window.HZ_APP||(window.claude&&window.claude.use))return;","if(window.HZ_SERVICE||window.HZ_APP||(window.claude&&window.claude.use))return;");
// tag the sections to hide
rep('<section class="panel">\n    <h2>Skeda tas-samrotti</h2>','<section class="panel" id="tblSec">\n    <h2>Skeda tas-samrotti</h2>');
rep('<section class="panel">\n    <h2>Irraporta problema</h2>','<section class="panel" id="bugSec" hidden>\n    <h2>Irraporta problema</h2>');
// remove contact details from the page entirely
h=h.replace(/<div id="bugSend"[\s\S]*?<\/div>/,'<div id="bugSend" hidden><a id="bugWa"></a></div>');
rep('const BUG_TO="mbmarks.mbm@gmail.com jew WhatsApp +356 7921 0844";','const BUG_TO="";');
rep('$("bugWa").href="https://wa.me/35679210844?text="+encodeURIComponent(rep);','');
rep('const ORDER_TO="mbmarks.mbm@gmail.com";','const ORDER_TO="";');
rep('err("L-email ma nfetħitx. Uża \\"Ibgħat / Salva\\" biex tibgħat il-proġett lil "+ORDER_TO+".");','err("L-ordni ma ntbagħtitx. Erġa\' pprova, jew ibgħatilna messaġġ fuq il-paġna ta\' Facebook.");');
if(/79210844|mbmarks\.mbm/.test(h))throw new Error("build-service: contact details still in page");
rep("Ladarba tibgħat l-ordni, nikkonfermawha u nibagħtulek ħolqa biex tħallas. Naqtgħu l-mollijiet wara li nirċievu l-ħlas, normalment fi żmien ftit jiem.","Wara li tibgħat l-ordni, tħallas bil-quddiem b'Revolut. Naqtgħu l-mollijiet wara li jasal il-ħlas, normalment fi żmien ftit jiem.");
rep("Naqtgħu l-mollijiet bil-lejżer fuq kartun iebes","Naqtgħu l-mollijiet bil-'laser' fuq kartun iebes");
rep("<h1>Ħnejjiet u Taraġ</h1>","<h1>Ordna l-mollijiet</h1>");
rep("<title>Ħnejjiet u Taraġ</title>","<title>Ordna l-mollijiet – Ħżuż tal-Bini</title>");
// the confirmation box: the customer confirms the sizes they typed in
rep("Iċċekkjajt il-qisien u nieħu r-responsabbiltà għall-eżattezza tagħhom. Il-mollijiet se jinqatgħu skont il-qisien imniżżla fil-proġett.","Iċċekkjajt il-qisien li daħħalt u nieħu r-responsabbiltà għall-eżattezza tagħhom. Il-mollijiet se jinqatgħu skont dawn il-qisien.");
// scripts: language first, then the calculator, then the order layer
rep("<script>\nwindow.LAST=null;","<script>window.HZ_SERVICE=true;</script>\n<script>\n"+i18n+"\n</script>\n<script>\nwindow.LAST=null;");
h=h.replace(/<\/script>\s*$/,"</script>\n<script>\n"+svc+"\n</script>\n");
// Netlify form (detected at deploy time) for the orders
const form='<form name="mollijiet" data-netlify="true" netlify-honeypot="bot-field" hidden><input name="bot-field"><input name="subject"><textarea name="body"></textarea><textarea name="project"></textarea></form>\n';
const head='<!doctype html><html lang="mt"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><meta property="og:title" content="Ordna l-mollijiet tal-ħnejjiet"><meta property="og:description" content="Daħħal il-qisien tal-ħnejja u aħna naqtgħulek il-mollijiet bil-&#39;laser&#39;."><style>:root{color-scheme:light;padding-top:env(safe-area-inset-top);padding-bottom:env(safe-area-inset-bottom)}body{margin:0;font:14px system-ui,sans-serif}img{max-width:100%}[hidden]{display:none!important}</style></head><body>';
fs.mkdirSync(path.join(root,"site/mollijiet"),{recursive:true});
fs.writeFileSync(path.join(root,"site/mollijiet/index.html"),head+form+h+"</body></html>");
console.log("site/mollijiet built");
