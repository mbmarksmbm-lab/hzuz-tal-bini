// Ħżuż tal-Bini – app layer: tiers, Google Play purchases, ads, screenshot block, native file saving.
(function(){
"use strict";
window.HZ_APP=true;

// ===== SETTINGS TO CHANGE BEFORE RELEASE =====
const ADS_TEST=false;                                         // real AdMob IDs below (set true only for testing)
const AD_BANNER_ID="ca-app-pub-2840164562016649/6988011252";  // AdMob banner "Banner bottom"
// Product IDs – create these with the same IDs in Play Console → Monetise
const PRODUCTS={
  full_lifetime:"Full – ħlas ta' darba (€250)",
  pro_lifetime:"Pro – ħlas ta' darba (€375)",
  pro_upgrade_lifetime:"Minn Full għal Pro (€125)",
  // the same three at 25% off, offered only after a client discount code is entered
  full_lifetime_c25:"Full – ħlas ta' darba, skont (€187.50)",
  pro_lifetime_c25:"Pro – ħlas ta' darba, skont (€281.25)",
  pro_upgrade_lifetime_c25:"Minn Full għal Pro, skont (€93.75)"
};
// subscriptions, each with one base plan billed every 4 months
const ON_IOS=!!(window.Capacitor&&window.Capacitor.getPlatform&&window.Capacitor.getPlatform()==="ios");
const PER=ON_IOS?3:4; // App Store: every 3 months; Google Play: every 4 months
// one project: unlocks one arch type (or the stairs) with PDF and DXF for 7 days on this phone (consumable)
const PROJECT="project_one",PROJECT_DAYS=7;
const SUBS={sub_full:"Full – €30.99 kull "+PER+" xhur",sub_pro:"Pro – €43.99 kull "+PER+" xhur"};
const DEFAULT_PRICE={full_lifetime:"€250",pro_lifetime:"€375",pro_upgrade_lifetime:"€125",sub_full:"€30.99",sub_pro:"€43.99",
  full_lifetime_c25:"€187.50",pro_lifetime_c25:"€281.25",pro_upgrade_lifetime_c25:"€93.75",project_one:"€4.99"};
// =============================================

const FREE_ARCH=["arkipjan","kumpass"];
const RANK={free:0,full:1,pro:2};
let storeEnt="free",ent="free";
try{storeEnt=localStorage.getItem("hzEnt")||"free";}catch(e){}
// test codes (5-day codes from the code generator) unlock Pro until they expire
function testInfo(){try{const c=localStorage.getItem("hzTest");if(!c||typeof checkCode!=="function")return null;const e=checkCode(c);return e!==null&&dayNum(Date.now())<=e?e:null;}catch(x){return null;}}
// client discount code: one-time purchases at 25% off while the code is valid
function discInfo(){try{const c=localStorage.getItem("hzDisc");if(!c||typeof checkDisc!=="function")return null;const e=checkDisc(c);return e!==null&&dayNum(Date.now())<=e?e:null;}catch(x){return null;}}
const D=id=>discInfo()!==null?id+"_c25":id;
const best=()=>{const t=testInfo();return t!==null&&RANK[storeEnt]<2?"pro":storeEnt;};
ent=storeEnt;
// ---- one-project passes: [{t:"arch:hames"|"stairs",exp:ms}] and unused credits
const LS=(k,d)=>{try{const v=localStorage.getItem(k);return v===null?d:JSON.parse(v);}catch(e){return d;}};
const LSset=(k,v)=>{try{localStorage.setItem(k,JSON.stringify(v));}catch(e){}};
const passes=()=>LS("hzPass",[]).filter(p=>p&&p.exp>Date.now());
const hasPass=t=>passes().some(p=>p.t===t);
const passFor=t=>passes().find(p=>p.t===t);
const credits=()=>Math.max(0,+LS("hzCredits",0)||0);
const cur=()=>window.HZ_CUR?window.HZ_CUR():"arch:kumpass";
function activate(t){
  if(!t||credits()<1)return false;
  const ps=passes().filter(p=>p.t!==t);ps.push({t,exp:Date.now()+PROJECT_DAYS*864e5});
  LSset("hzPass",ps);LSset("hzCredits",credits()-1);return true;
}
window.HZ_ALLOW=f=>{
  if(f.startsWith("arch:"))return RANK[ent]>=1||FREE_ARCH.includes(f.slice(5))||hasPass(f);
  if(f==="pdf")return RANK[ent]>=1||hasPass(cur());
  if(f==="dxf")return RANK[ent]>=2||hasPass(cur());
  if(f==="stairs")return RANK[ent]>=2||hasPass("stairs");
  return true;
};
const PL=()=>(window.Capacitor&&window.Capacitor.Plugins)||{};
const isNative=()=>!!(window.Capacitor&&window.Capacitor.isNativePlatform&&window.Capacitor.isNativePlatform());
const $=id=>document.getElementById(id);

// ---- save PDF/DXF on the phone: ask "save" or "share"
function askSaveOrShare(filename){
  return new Promise(res=>{
    const d=document.createElement("div");d.id="hzSave";
    d.innerHTML=`<div class="hzbox" role="dialog" aria-modal="true" aria-labelledby="hzSaveT" style="gap:10px">
      <h2 id="hzSaveT" style="font-size:1.15rem">${filename}</h2>
      <button type="button" data-a="save">Salva fuq il-mowbajl (Documents › Hzuz tal-Bini)</button>
      <button type="button" class="hzalt" data-a="share">Ibgħat / Aqsam (WhatsApp, email, Drive…)</button>
      <button type="button" class="hzalt" data-a="">Ikkanċella</button></div>`;
    d.style.cssText="position:fixed;inset:0;z-index:31;background:rgba(10,16,18,.55);display:flex;align-items:flex-end;justify-content:center";
    d.addEventListener("click",e=>{const b=e.target.closest("button");if(b||e.target===d){d.remove();res(b?b.dataset.a:"");}});
    document.body.appendChild(d);
  });
}
window.HZ_SAVE={save:async({filename,data})=>{
  const {Filesystem,Share}=PL();
  if(!Filesystem||!Share)throw new Error("Il-fajl ma setax jiġi salvat.");
  const how=await askSaveOrShare(filename);
  if(!how){const e=new Error("");e.code="declined";throw e;}
  const b64=await new Promise((res,rej)=>{const r=new FileReader();r.onload=()=>res(String(r.result).split(",")[1]);r.onerror=rej;r.readAsDataURL(data);});
  if(how==="share"){
    const w=await Filesystem.writeFile({path:filename,data:b64,directory:"CACHE"});
    await Share.share({title:filename,files:[w.uri],dialogTitle:"Ibgħat "+filename});
    return {status:"saved"};
  }
  try{const st=await Filesystem.checkPermissions();if(st.publicStorage!=="granted")await Filesystem.requestPermissions();}catch(e){}
  let name=filename;
  try{const ls=await Filesystem.readdir({path:"Hzuz tal-Bini",directory:"DOCUMENTS"});const have=new Set(ls.files.map(f=>f.name||f));
    if(have.has(name)){const dot=name.lastIndexOf(".");let k=2;while(have.has(name.slice(0,dot)+" ("+k+")"+name.slice(dot)))k++;name=name.slice(0,dot)+" ("+k+")"+name.slice(dot);}}catch(e){}
  await Filesystem.writeFile({path:"Hzuz tal-Bini/"+name,data:b64,directory:"DOCUMENTS",recursive:true});
  window.HZ_LAST_SAVED="Il-fajl ġie salvat f'Documents › Hzuz tal-Bini › "+name;
  return {status:"saved"};
}};

// ---- mould orders: open the email app with the order filled in and the project attached
window.HZ_ORDER_SEND=async o=>{
  const {EmailComposer,Filesystem,Share}=PL();
  const b64=btoa(unescape(encodeURIComponent(o.json)));
  if(EmailComposer){
    await EmailComposer.open({to:[o.to],subject:o.subject,body:o.body,attachments:[{type:"base64",path:b64,name:o.filename}]});
    return;
  }
  if(Filesystem&&Share){
    const w=await Filesystem.writeFile({path:o.filename,data:b64,directory:"CACHE"});
    await Share.share({title:o.subject,text:"Ibgħat lil: "+o.to+"\n\n"+o.body,files:[w.uri],dialogTitle:"Ibgħat l-ordni lil "+o.to});
    return;
  }
  throw new Error("no mail");
};

// ---- paywall UI
const css=document.createElement("style");
css.textContent=`
#hzPay{position:fixed;inset:0;z-index:30;background:rgba(10,16,18,.55);display:flex;align-items:flex-end;justify-content:center;padding:env(safe-area-inset-top,0px) 0 0}
#hzPay[hidden]{display:none}
.hzbox{background:var(--panel);color:var(--ink);width:100%;max-width:640px;max-height:92vh;overflow:auto;border-radius:12px 12px 0 0;padding:18px max(16px,env(safe-area-inset-left,0px)) calc(18px + env(safe-area-inset-bottom,0px));display:flex;flex-direction:column;gap:12px;box-sizing:border-box}
.hzbox h2{margin:0;font-size:1.3rem;text-transform:none;letter-spacing:0}
.hzcards{display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:12px}
.hzcard{border:1px solid var(--line);border-radius:8px;padding:12px;display:flex;flex-direction:column;gap:8px}
.hzcard.on{border-color:var(--accent);box-shadow:0 0 0 2px var(--accent) inset}
.hzcard h3{margin:0;font-size:1.15rem}
.hzcard ul{margin:0;padding-left:18px;color:var(--muted);font-size:.92rem}
.hzbuy{width:100%;text-align:left;display:flex;justify-content:space-between;gap:8px}
.hzbuy small{font-weight:400;opacity:.85}
.hzalt{background:transparent;color:var(--accent);border:1px solid var(--accent)}
.hzrow{display:flex;flex-wrap:wrap;gap:10px;align-items:center;justify-content:space-between}
#hzAcct{background:transparent;color:var(--accent);border:1px solid var(--accent);padding:8px 14px}
#hzBadge{font-size:.8rem;color:var(--muted)}
body.hzads .wrap{padding-bottom:calc(80px + env(safe-area-inset-bottom,0px))}
`;
document.head.appendChild(css);
const box=document.createElement("div");box.id="hzPay";box.hidden=true;
box.innerHTML=`<div class="hzbox" role="dialog" aria-modal="true" aria-labelledby="hzT">
  <h2 id="hzT">Ħżuż tal-Bini – verżjoni sħiħa</h2>
  <p class="note" id="hzWhy" style="margin:0"></p>
  <section class="hzcard" id="hzCardOne" hidden><h3>Proġett wieħed – <span id="hzOneName"></span></h3>
    <ul><li id="hzOneWhat">Din il-ħnejja bil-mollijiet PDF u DXF</li><li>Għal ${PROJECT_DAYS} ijiem fuq dan il-mowbajl</li><li>Mingħajr abbonament – tħallas darba biss</li></ul>
    <button type="button" class="hzbuy" data-buy="project"><span id="hzOneLbl">Ixtri dan il-proġett</span><b data-p="project">€4.99</b></button>
  </section>
  <div class="hzcards">
    <section class="hzcard" id="hzCardFull"><h3>Full</h3>
      <ul><li>Il-ħnejjiet kollha (11-il tip)</li><li>Mollijiet f'format PDF fuq skala 1:1</li><li>Bla reklami</li></ul>
      <button type="button" class="hzbuy hzalt" data-buy="full_month"><span>Kull ${PER} xhur</span><b data-p="full_month">€30.99</b></button>
      <button type="button" class="hzbuy" data-buy="full_once"><span>Ħlas ta' darba</span><b data-p="full_once">€250</b></button>
    </section>
    <section class="hzcard" id="hzCardPro"><h3>Pro</h3>
      <ul><li>Kollox li hemm f'Full</li><li>It-turġien kollha (5 tipi)</li><li>Fajls DXF għall-CAD u għas-CNC</li></ul>
      <button type="button" class="hzbuy hzalt" data-buy="pro_month"><span>Kull ${PER} xhur</span><b data-p="pro_month">€43.99</b></button>
      <button type="button" class="hzbuy" data-buy="pro_once"><span>Ħlas ta' darba</span><b data-p="pro_once">€375</b></button>
    </section>
  </div>
  <p class="note" style="margin:0">L-abbonament jiġġedded awtomatikament kull ${PER} xhur. Tista' tikkanċellah meta trid minn ${ON_IOS?"Settings → ismek → Abbonamenti":"Google Play → Abbonamenti"}. Meta jintemm il-perjodu tal-abbonament, l-app terġa' lura għall-verżjoni b'xejn. Jekk għandek il-verżjoni Full u taqleb għal Pro, tħallas biss id-differenza.</p>
  ${ON_IOS?'<p class="note" style="margin:0"><a href="https://stupendous-puppy-6a5dfd.netlify.app/privacy.html" target="_blank" rel="noopener">Politika tal-privatezza</a> · <a href="https://www.apple.com/legal/internet-services/itunes/dev/stdeula/" target="_blank" rel="noopener">Termini tal-użu (EULA)</a></p>':''}
  <div class="hzrow" style="justify-content:flex-start"><label for="hzCode" style="flex:1;min-width:150px">Kodiċi ta' prova jew skont<input id="hzCode" type="text" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="XXXX-XXXX"></label><button type="button" class="hzalt" id="hzCodeBtn" style="align-self:flex-end">Daħħal</button></div>
  <p class="note" id="hzMsg" style="margin:0;font-weight:600"></p>
  <div class="hzrow"><button type="button" class="hzalt" id="hzRestore">Irrestawra x-xiri</button><button type="button" id="hzClose">Agħlaq</button></div>
</div>`;
document.body.appendChild(box);
const msg=t=>{$("hzMsg").textContent=t||"";};
let target=null;
const tName=t=>{if(t==="stairs")return "Taraġ";const o=document.querySelector('#type option[value="'+(t||"").slice(5)+'"]');return o?(o.dataset.t||o.textContent).replace(/\s*·\s*Full$/,""):"Ħnejja";};
window.HZ_PAYWALL=(why,ctx)=>{
  target=(ctx&&ctx.t)||(why?cur():null);
  $("hzWhy").textContent=why==="pro"?"It-turġien u l-fajls DXF huma disponibbli fil-verżjoni Pro.":why==="full"?"Din il-funzjoni hija disponibbli fil-verżjoni Full jew Pro. Il-verżjoni b'xejn tinkludi l-arkipjan u l-ħnejja kumpass.":"Agħżel verżjoni.";
  msg("");updatePaywall();box.hidden=false;
};
$("hzClose").addEventListener("click",()=>box.hidden=true);
box.addEventListener("click",e=>{if(e.target===box)box.hidden=true;});

// account button in the top bar
const top=document.querySelector(".topbar");
if(top){const w=document.createElement("div");w.className="hzrow";w.style.gap="8px";
  w.innerHTML='<span id="hzBadge"></span><button type="button" id="hzAcct">Ix-xiri</button>';top.appendChild(w);
  $("hzAcct").addEventListener("click",()=>window.HZ_PAYWALL(""));}

// ---- applying the tier: labels, ads, screenshot block
let adsOn=false,adsInit=false;
async function ads(show){
  const {AdMob}=PL();if(!AdMob||!isNative()||ON_IOS)return; // no ads on iPhone for now
  try{
    if(show&&!adsOn){
      if(!adsInit){await AdMob.initialize({initializeForTesting:ADS_TEST});adsInit=true;
        try{const ci=await AdMob.requestConsentInfo();if(ci.isConsentFormAvailable&&ci.status==="REQUIRED")await AdMob.showConsentForm();}catch(e){}}
      await AdMob.showBanner({adId:AD_BANNER_ID,adSize:"ADAPTIVE_BANNER",position:"BOTTOM_CENTER",margin:0,isTesting:ADS_TEST});adsOn=true;
    }else if(!show&&adsOn){await AdMob.removeBanner();adsOn=false;}
  }catch(e){}
  document.body.classList.toggle("hzads",show);
}
function applyTier(){
  document.querySelectorAll("#type option").forEach(o=>{o.dataset.t=o.dataset.t||o.textContent;o.textContent=o.dataset.t+(window.HZ_ALLOW("arch:"+o.value)?"":"  · Full");});
  const ms=$("mStair");if(ms)ms.textContent=RANK[ent]>=2?"Taraġ":"Taraġ · Pro";
  const ti=testInfo(),bd=$("hzBadge");
  const np=passes().length;
  if(bd)bd.textContent=ti!==null&&RANK[storeEnt]<2?"Pro (test sal-"+dayStr(ti)+")":ent==="pro"?"Pro":ent==="full"?"Full"+(np?" + "+np+" proġett":""):np?"B'xejn + "+np+" proġett":"B'xejn";
  const {PrivacyScreen}=PL();
  if(PrivacyScreen&&isNative()){(ent==="free"?PrivacyScreen.enable():PrivacyScreen.disable()).catch(()=>{});}
  ads(ent==="free");
}
function setEnt(e){
  storeEnt=e;try{localStorage.setItem("hzEnt",e);}catch(x){}
  const nb=best(),changed=nb!==ent;ent=nb;
  applyTier();
  if(changed&&window.HZ_REFRESH)window.HZ_REFRESH();
}

// ---- Google Play / App Store billing (cordova-plugin-purchase)
let store=null,ready=false;
const IOS=()=>!!(window.Capacitor&&Capacitor.getPlatform&&Capacitor.getPlatform()==="ios");
const PLAT=()=>IOS()?CdvPurchase.Platform.APPLE_APPSTORE:CdvPurchase.Platform.GOOGLE_PLAY;
const own1=id=>{if(!store)return false;const p=store.get(id,PLAT());return !!(p&&p.owned);};
const own=id=>own1(id)||(id in PRODUCTS&&own1(id+"_c25"));
function compute(){
  const pro=own("pro_lifetime")||(own("full_lifetime")&&own("pro_upgrade_lifetime"))||own("sub_pro");
  const full=pro||own("full_lifetime")||own("sub_full");
  return pro?"pro":full?"full":"free";
}
const price=id=>{try{const p=store&&store.get(id,PLAT()),o=p&&p.getOffer(),ph=o&&o.pricingPhases&&o.pricingPhases[0];return (ph&&ph.price)||DEFAULT_PRICE[id];}catch(e){return DEFAULT_PRICE[id];}};
function updateOne(){
  const card=$("hzCardOne");if(!card)return;
  const avail=!ready||!!(store&&store.get(PROJECT,PLAT())&&store.get(PROJECT,PLAT()).getOffer());
  card.hidden=!target||RANK[ent]>=2||(ready&&!avail&&credits()<1);
  if(card.hidden)return;
  $("hzOneName").textContent=tName(target);
  $("hzOneWhat").textContent=(target==="stairs"?"It-turġien kollha":"Din il-ħnejja")+" bil-mollijiet PDF u DXF";
  const p=passFor(target),b=document.querySelector('[data-buy="project"]');
  if(p){$("hzOneLbl").textContent="Diġà għandek dan il-proġett";b.querySelector("b").textContent="sal-"+new Date(p.exp).toLocaleDateString("en-GB");b.disabled=true;}
  else if(credits()>0){$("hzOneLbl").textContent="Uża proġett li diġà xtrajt ("+credits()+")";b.querySelector("b").textContent="Iftaħ";b.disabled=false;}
  else{$("hzOneLbl").textContent="Ixtri dan il-proġett";b.querySelector("b").textContent=price(PROJECT);b.disabled=false;}
}
function updatePaywall(){
  updateOne();
  const fullL=own("full_lifetime"),subF=own("sub_full");
  $("hzCardFull").classList.toggle("on",ent==="full");$("hzCardPro").classList.toggle("on",ent==="pro");
  const set=(k,t,dis)=>{const b=document.querySelector(`[data-buy="${k}"]`);b.querySelector("b").textContent=t;b.disabled=!!dis;};
  const have=RANK[ent];
  const off=discInfo()!==null?" (-25%)":"";
  set("full_once",have>=1?"Għandek":price(D("full_lifetime"))+off,have>=1);
  set("full_month",have>=1?"Għandek":price("sub_full"),have>=1);
  set("pro_once",have>=2?"Għandek":fullL?price(D("pro_upgrade_lifetime"))+" (upgrade)"+off:price(D("pro_lifetime"))+off,have>=2);
  set("pro_month",have>=2?"Għandek":price("sub_pro")+(subF?" (upgrade)":""),have>=2||(fullL&&!subF));
}
async function order(id,extra){
  const p=store&&store.get(id,PLAT()),o=p&&p.getOffer();
  if(!o){msg("Il-prodott bħalissa mhux disponibbli. Iċċekkja l-konnessjoni mal-internet u erġa' pprova.");return;}
  const err=await o.order(extra);
  if(err&&err.code!==CdvPurchase.ErrorCode.PAYMENT_CANCELLED)msg("Ix-xiri ma setax jitlesta: "+(err.message||err.code));
}
document.querySelectorAll("[data-buy]").forEach(b=>b.addEventListener("click",async()=>{
  if(b.dataset.buy==="project"&&credits()>0&&target){if(activate(target)){box.hidden=true;setEnt(storeEnt);window.HZ_GO&&window.HZ_GO(target);}return;}
  if(!ready){msg(isNative()?"Il-ħanut għadu qed jitgħabba. Erġa' pprova fi ftit ħin.":"Tista' tixtri biss mill-app imniżżla mill-Play Store jew mill-App Store.");return;}
  msg("");const k=b.dataset.buy;
  if(k==="project"){
    LSset("hzPending",target);return order(PROJECT);}
  if(k==="full_once")return order(D("full_lifetime"));
  if(k==="pro_once")return order(D(own("full_lifetime")?"pro_upgrade_lifetime":"pro_lifetime"));
  if(k==="full_month")return order("sub_full");
  if(k==="pro_month"){
    // Full subscriber moving to Pro: Google swaps the plan and charges only the difference
    let extra;try{const tok=store.findInLocalReceipts&&store.findInLocalReceipts(store.get("sub_full",PLAT()));
      const t=tok&&tok.transaction&&tok.transaction.purchaseToken;
      if(!IOS()&&own("sub_full")&&t)extra={googlePlay:{oldPurchaseToken:t,prorationMode:CdvPurchase.GooglePlay.ProrationMode.IMMEDIATE_AND_CHARGE_PRORATED_PRICE}};}catch(e){}
    return order("sub_pro",extra);}
}));
$("hzCodeBtn").addEventListener("click",()=>{
  const c=$("hzCode").value.trim();
  if(typeof checkCode!=="function"){msg("Erġa' pprova fi ftit ħin.");return;}
  const d=typeof checkDisc==="function"?checkDisc(c):null;
  if(d!==null){
    if(dayNum(Date.now())>d){msg("Dan il-kodiċi tal-iskont skada fil-"+dayStr(d)+".");return;}
    try{localStorage.setItem("hzDisc",c);}catch(x){}
    updatePaywall();msg("Il-kodiċi tal-iskont ġie aċċettat: 25% inqas fuq il-ħlas ta' darba (Full u Pro) sal-"+dayStr(d)+".");return;
  }
  const e=checkCode(c);
  if(e===null){msg("Dan il-kodiċi mhuwiex validu. Iċċekkja li daħħaltu sew.");return;}
  if(dayNum(Date.now())>e){msg("Dan il-kodiċi skada fil-"+dayStr(e)+".");return;}
  try{localStorage.setItem("hzTest",c);}catch(x){}
  setEnt(storeEnt);updatePaywall();msg("Il-kodiċi ġie aċċettat. Għandek aċċess għall-verżjoni Pro sal-"+dayStr(e)+".");
});
$("hzRestore").addEventListener("click",async()=>{
  if(!ready){msg("Tista' tixtri biss mill-app imniżżla mill-Play Store jew mill-App Store.");return;}
  msg("Qed infittxu x-xiri tiegħek…");
  try{await store.restorePurchases();}catch(e){}
  setEnt(compute());updatePaywall();msg(ent==="free"?"Ma nstab l-ebda xiri fuq dan il-kont.":"Ix-xiri tiegħek ġie restawrat: "+(ent==="pro"?"Pro":"Full")+".");
});

function initStore(){
  if(!window.CdvPurchase||!isNative())return;
  const {ProductType,Platform}=CdvPurchase;
  store=CdvPurchase.store;
  store.verbosity=CdvPurchase.LogLevel.WARNING;
  store.register(Object.keys(PRODUCTS).map(id=>({id,type:ProductType.NON_CONSUMABLE,platform:PLAT()}))
    .concat(Object.keys(SUBS).map(id=>({id,type:ProductType.PAID_SUBSCRIPTION,platform:PLAT()})))
    .concat([{id:PROJECT,type:ProductType.CONSUMABLE,platform:PLAT()}]));
  store.when()
    .approved(t=>{
      if(t.products&&t.products.some(p=>p.id===PROJECT)){
        // count each project purchase once, then open it for the arch/stairs the buyer was on
        const done=LS("hzTx",[]),id=t.transactionId||(t.purchaseId)||"";
        if(!id||!done.includes(id)){LSset("hzCredits",credits()+1);if(id){done.push(id);LSset("hzTx",done.slice(-50));}
          const tg=LS("hzPending",null);LSset("hzPending",null);
          if(tg&&activate(tg)){box.hidden=true;setEnt(storeEnt);window.HZ_GO&&window.HZ_GO(tg);
            setTimeout(()=>{const n=$("pdfMsg")||$("sPdfMsg");if(n)n.textContent="Grazzi! Il-proġett \""+tName(tg)+"\" huwa miftuħ għal "+PROJECT_DAYS+" ijiem.";},300);}}
      }
      t.finish();})
    .finished(t=>{
      setEnt(compute());updatePaywall();
      if(ent!=="free")msg("Grazzi! Issa għandek aċċess għall-verżjoni "+(ent==="pro"?"Pro":"Full")+".");
    })
    .productUpdated(()=>{if(ready){updatePaywall();}})
    .receiptUpdated(()=>{if(ready)setEnt(compute());});
  store.initialize([PLAT()]).then(()=>{ready=true;setEnt(compute());updatePaywall();});
}
applyTier();
window.addEventListener("load",()=>setEnt(storeEnt));
document.addEventListener("visibilitychange",()=>{if(!document.hidden)setEnt(storeEnt);});
document.addEventListener("deviceready",initStore,false);
})();
// open outside links (WhatsApp, email) in the phone's own apps
document.addEventListener("click",e=>{const a=e.target.closest&&e.target.closest('a[target="_blank"]');if(a&&window.HZ_APP){e.preventDefault();window.location.href=a.href;}});
