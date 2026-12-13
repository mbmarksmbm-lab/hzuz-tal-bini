// Ħżuż tal-Bini – web order page (site/mollijiet). Arches only, no PDF/DXF, no measurements shown.
// The customer enters the arch, sees the shape and the price, and orders the moulds (orders go to a Netlify form).
(function(){
"use strict";
const $=id=>document.getElementById(id);
const EN=window.HZ_LANG==="en";
const T=(mt,en)=>EN?en:mt;
// hide everything that is not needed on the order page
["mStair","projPanel","pdfPanel","sPdfPanel","stairMode","sOut","tblSec","bugSec","gateBadge"].forEach(id=>{const e=$(id);if(e)e.hidden=true;});
const seg=document.querySelector(".seg");if(seg)seg.hidden=true;
document.querySelector("header h1").textContent=T("Ordna l-mollijiet","Order your templates");
const sub=$("modeSub");
const setSub=()=>{sub.textContent=T("Agħżel il-ħnejja, daħħal il-qisien, u aħna naqtgħulek il-mollijiet bil-lejżer fuq kartun ta' 1 mm, fuq skala 1:1.","Choose the arch, enter the sizes, and we laser-cut the templates for you on 1 mm card, full size.");};
setSub();new MutationObserver(()=>{if(!sub.textContent.startsWith(T("Agħżel","Choose")))setSub();}).observe(sub,{childList:true,characterData:true,subtree:true});

// order box under the drawing
const box=document.createElement("section");box.className="panel";box.id="svcBox";
box.innerHTML=`<h2>${T("Prezz tal-mollijiet","Template price")}</h2>
<p class="info" id="svcPrice">–</p>
<p class="note" id="svcHow" style="margin:4px 0 12px"></p>
<button type="button" id="svcOrder">${T("Ordna l-mollijiet","Order the templates")}</button>
<p class="note" id="svcMsg" style="margin:10px 0 0"></p>`;
$("out").after(box);

// keep sizes off the screen: only stone numbers and point letters stay on the drawing
const KEEP=/^\s*(\d{1,3}|[A-Z]\d?'?)\s*$/;
function clean(){
  const out=$("out");
  out.querySelectorAll("svg text").forEach(t=>{if(!KEEP.test(t.textContent))t.remove();});
  out.querySelectorAll(".dims").forEach(e=>e.remove());
  out.querySelectorAll(".info span").forEach(e=>e.remove());
  const tb=$("tbl");if(tb&&tb.innerHTML)tb.innerHTML="";
  const tn=$("tblNote");if(tn)tn.textContent="";
  price();
}
const mo=new MutationObserver(()=>{mo.disconnect();try{clean();}finally{mo.observe($("out"),{childList:true,subtree:true});}});
mo.observe($("out"),{childList:true,subtree:true});

function price(){
  const p=$("svcPrice"),h=$("svcHow"),b=$("svcOrder");
  const st=window.LAST&&typeof mouldStats==="function"?mouldStats("arch"):null;
  if(!st){p.textContent="–";h.textContent=T("Daħħal il-qisien tal-ħnejja.","Enter the arch sizes.");b.disabled=true;return;}
  const pr=orderPrice(st,1,"gbir");b.disabled=false;
  p.textContent=eur(pr.tot)+" · "+st.n+" "+(st.n===1?T("moll","template"):T("mollijiet","templates"));
  h.textContent=T("€2 + €0.80 kull moll. Mollijiet kbar jgħoddu skont kemm jieħdu mill-folja ta' 60×90 cm. Konsenja: b'xejn jekk tiġborhom mix-Xagħra, €5 f'Għawdex, €12 f'Malta.",
    "€2 + €0.80 per template. Large templates count by how much of a 60×90 cm sheet they take. Delivery: free if collected from Xagħra, €5 in Gozo, €12 in Malta.");
}
// orders go to the Netlify form "mollijiet"; if that fails, fall back to email
window.HZ_ORDER_SEND=async o=>{
  const f=new URLSearchParams({"form-name":"mollijiet",subject:o.subject,body:o.body,project:o.json});
  const r=await fetch("/",{method:"POST",headers:{"Content-Type":"application/x-www-form-urlencoded"},body:f.toString()});
  if(!r.ok)throw new Error("form "+r.status);
  const m=o.subject.match(/H[0-9A-Z]{4,}/),ref=m?m[0]:"",tot=o.subject.split("–").pop().trim(),amt=tot.replace(/[^\d.]/g,"");
  showPay(ref,tot,amt);
};
// payment: Revolut link with the amount filled in, or pay on collection/delivery
const REVOLUT="https://revolut.me/matthe993o";
function showPay(ref,tot,amt){
  const box=$("svcBox");
  box.innerHTML=`<h2>${T("Grazzi! L-ordni waslitilna","Thank you! Order received")}</h2>
  <p class="info">${T("Ordni","Order")} ${esc(ref)} · ${esc(tot)}</p>
  <p class="note" style="margin:6px 0 12px">${T("Tista' tħallas issa b'Revolut. Fin-nota tal-ħlas ikteb in-numru tal-ordni","You can pay now with Revolut. In the payment note write the order number")} <b>${esc(ref)}</b>.</p>
  <a class="btnlink" id="svcPay" href="${REVOLUT}/${amt}" target="_blank" rel="noopener" style="display:inline-block;text-align:center">${T("Ħallas","Pay")} ${esc(tot)} ${T("b'Revolut","with Revolut")}</a>
  <button type="button" class="alt" id="svcLater" style="margin-top:10px">${T("Inħallas meta niġborhom jew jaslu","I'll pay on collection or delivery")}</button>
  <p class="note" id="svcMsg" style="margin:10px 0 0">${T("Nikkuntattjawk dalwaqt biex nikkonfermaw l-ordni.","We'll contact you shortly to confirm the order.")}</p>`;
  $("svcLater").addEventListener("click",()=>{$("svcMsg").textContent=T("Ok! Tħallas "+tot+" meta tiġbor il-mollijiet jew meta jaslulek. Nikkuntattjawk dalwaqt.","OK! You'll pay "+tot+" when you collect the templates or when they're delivered. We'll contact you shortly.");});
  box.scrollIntoView({behavior:"smooth",block:"start"});
}
$("svcOrder").addEventListener("click",()=>{
  const d=new Date().toLocaleDateString("en-GB");
  orderOpen(snapshot(T("Ħnejja","Arch")+" "+d));
});
clean();
})();
