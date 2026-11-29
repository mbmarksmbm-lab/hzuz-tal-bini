"""Fill in the App Store listing for Ħżuż tal-Bini (text, categories, age rating, price, screenshots, review contact).
Safe to re-run. Env: ASC_KEY_ID, ASC_ISSUER_ID, ASC_P8, APP_ID."""
import os, time, glob, hashlib
import jwt, requests

KEY_ID = os.environ["ASC_KEY_ID"]; ISSUER = os.environ["ASC_ISSUER_ID"]; APP_ID = os.environ["APP_ID"]
p8 = os.environ["ASC_P8"].replace("\r", "").strip()
if "BEGIN" not in p8:
    p8 = "-----BEGIN PRIVATE KEY-----\n" + "\n".join(l.strip() for l in p8.splitlines() if l.strip()) + "\n-----END PRIVATE KEY-----"
BASE = "https://api.appstoreconnect.apple.com"
LOCALE = "en-GB"
SITE = "https://stupendous-puppy-6a5dfd.netlify.app/"

SUBTITLE = "Stone arches, stairs & moulds"
KEYWORDS = "stone,arch,stairs,mason,limestone,mould,template,voussoir,DXF,CNC,Malta,Gozo,builder,spiral"
PROMO = "Setting out for Maltese stone arches and stairs, with full-size PDF moulds and DXF files."
DESCRIPTION = """Ħżuż tal-Bini works out the setting out of stone arches (ħnejjiet) and stairs (turġien) the way it is taught in the Maltese "Kors dwar is-Sengħa tal-Bini" course, and gives you full-size moulds ready to print. The app screens are in Maltese, with the trade's own terms.

ARCHES – 11 types: arkipjan, ħnejja kumpass, tal-vojt, tal-vojt tal-kalament, three-centre, ellipse, four-centre, five-centre, kwart, terz and rampanti (raking).
• Enter the span, the rise and the voussoir (samrott) height – the app works out the centres, radii and drawing.
• Odd number of voussoirs with equal joint length, with the mortar joint taken off.
• Tells you how many voussoirs come out of a block and the minimum block size.

STAIRS – 5 types: straight, with landings, winding round a well (with balanced correction), elliptical and spiral (garigor).
• Equal risers and treads, 2 risers + tread = 23"–25", headroom check.
• Plan and section of the stair, and the mould of each step.

MOULDS AND FILES
• 1:1 PDF on A4, A3 or A2 (or plotter), one mould for each matching pair of stones.
• DXF files for AutoCAD and CNC, always in millimetres.
• Work in feet and inches (2' 5 ½"), centimetres or millimetres.
• Save projects, send them to others, and order cut moulds.

The free version includes the arkipjan and ħnejja kumpass. Full (all arches and PDF) or Pro (also stairs and DXF) – one-time purchase, or a subscription every 3 months that you can cancel at any time in Settings.

Terms of use: https://www.apple.com/legal/internet-services/itunes/dev/stdeula/"""
REVIEW_NOTES = ("The app is in Maltese (a calculator for stonemasons). Free features: choose 'Arkipjan' or 'Ħnejja kumpass' "
                "under 'Tip ta' ħnejja'. Full and Pro are unlocked with the in-app purchases. "
                "Contact: Matthew Borg Marks, mbmarks.mbm@gmail.com, +356 79210844.")

def tok():
    now = int(time.time())
    return jwt.encode({"iss": ISSUER, "iat": now, "exp": now + 1100, "aud": "appstoreconnect-v1"}, p8,
                      algorithm="ES256", headers={"kid": KEY_ID, "typ": "JWT"})

def call(method, path, body=None, params=None, ok=(200, 201, 204)):
    r = requests.request(method, path if path.startswith("http") else BASE + path,
                         headers={"Authorization": "Bearer " + tok(), "Content-Type": "application/json"},
                         json=body, params=params, timeout=90)
    if r.status_code not in ok:
        print(f"!! {method} {path} -> {r.status_code}: {r.text[:700]}"); return None
    return r.json() if r.text else {}

def data(path, params=None):
    d = call("GET", path, params=params); return (d or {}).get("data", [])

# ---------- app info: subtitle, privacy URL, categories, age rating ----------
info = data(f"/v1/apps/{APP_ID}/appInfos")[0]; iid = info["id"]
locs = data(f"/v1/appInfos/{iid}/appInfoLocalizations")
loc = next((l for l in locs if l["attributes"]["locale"] == LOCALE), None)
attrs = {"subtitle": SUBTITLE, "privacyPolicyUrl": SITE + "privacy.html"}
if loc:
    call("PATCH", f"/v1/appInfoLocalizations/{loc['id']}", {"data": {"type": "appInfoLocalizations", "id": loc["id"], "attributes": attrs}})
print("app info: subtitle + privacy URL")
call("PATCH", f"/v1/appInfos/{iid}", {"data": {"type": "appInfos", "id": iid, "relationships": {
    "primaryCategory": {"data": {"type": "appCategories", "id": "UTILITIES"}},
    "secondaryCategory": {"data": {"type": "appCategories", "id": "PRODUCTIVITY"}}}}})
print("categories: Utilities / Productivity")
age = call("GET", f"/v1/appInfos/{iid}/ageRatingDeclaration")
if age and age.get("data"):
    a = age["data"]
    print("age attributes now:", {k: v for k, v in a["attributes"].items()})
    BOOL = {"gambling", "gamblingSimulated", "unrestrictedWebAccess", "lootBox", "messagingAndChat", "parentalControls",
            "ageAssurance", "userGeneratedContent", "advertising", "healthOrWellnessTopics", "seventeenPlus"}
    SKIP = {"kidsAgeBand", "ageRatingOverride", "ageRatingOverrideV2", "koreaAgeRatingOverride", "developerAgeRatingInfoUrl",
            "gracRatingClassificationNumber", "gracRatingClassificationNumberV2"}
    new = {}
    for k, v in a["attributes"].items():
        if k in SKIP: continue
        if k in BOOL or isinstance(v, bool): new[k] = False
        elif v is None or isinstance(v, str): new[k] = "NONE"
    import re as _re
    for attempt in range(8):  # Apple says which fields want true/false instead of NONE: switch them and retry
        r = requests.patch(f"{BASE}/v1/ageRatingDeclarations/{a['id']}", headers={"Authorization": "Bearer " + tok(), "Content-Type": "application/json"},
                           json={"data": {"type": "ageRatingDeclarations", "id": a["id"], "attributes": new}}, timeout=60)
        if r.ok: print("age rating: done"); break
        errs = r.json().get("errors", []); changed = False
        for e in errs:
            d = e.get("detail", ""); m = _re.search(r"attribute '(\w+)'", d)
            if not m: continue
            k = m.group(1)
            if "Expected a BOOLEAN" in d: new[k] = False; changed = True
            elif "Expected a STRING" in d or "NONE" in d: new[k] = "NONE"; changed = True
            elif "must provide a value" in d: new[k] = False; changed = True
            elif "cannot be set" in d: new.pop(k, None); changed = True
        if not changed: print("!! age rating:", r.text[:600]); break

# ---------- version: description, keywords, URLs, copyright ----------
ver = next(v for v in data(f"/v1/apps/{APP_ID}/appStoreVersions", {"filter[platform]": "IOS"}))
vid = ver["id"]
call("PATCH", f"/v1/appStoreVersions/{vid}", {"data": {"type": "appStoreVersions", "id": vid,
     "attributes": {"copyright": "2026 Matthew Borg Marks"}}})
vlocs = data(f"/v1/appStoreVersions/{vid}/appStoreVersionLocalizations")
vloc = next((l for l in vlocs if l["attributes"]["locale"] == LOCALE), None)
vattrs = {"description": DESCRIPTION, "keywords": KEYWORDS, "promotionalText": PROMO, "supportUrl": SITE, "marketingUrl": SITE}
if vloc:
    call("PATCH", f"/v1/appStoreVersionLocalizations/{vloc['id']}", {"data": {"type": "appStoreVersionLocalizations", "id": vloc["id"], "attributes": vattrs}})
else:
    vloc = call("POST", "/v1/appStoreVersionLocalizations", {"data": {"type": "appStoreVersionLocalizations", "attributes": dict(vattrs, locale=LOCALE),
           "relationships": {"appStoreVersion": {"data": {"type": "appStoreVersions", "id": vid}}}}})["data"]
print("version text: description, keywords, support URL")

# ---------- review contact ----------
rd = call("GET", f"/v1/appStoreVersions/{vid}/appStoreReviewDetail", ok=(200, 404))
rattrs = {"contactFirstName": "Matthew", "contactLastName": "Borg Marks", "contactPhone": "+35679210844",
          "contactEmail": "mbmarks.mbm@gmail.com", "demoAccountRequired": False, "notes": REVIEW_NOTES}
if rd and rd.get("data"):
    call("PATCH", f"/v1/appStoreReviewDetails/{rd['data']['id']}", {"data": {"type": "appStoreReviewDetails", "id": rd["data"]["id"], "attributes": rattrs}})
else:
    call("POST", "/v1/appStoreReviewDetails", {"data": {"type": "appStoreReviewDetails", "attributes": rattrs,
         "relationships": {"appStoreVersion": {"data": {"type": "appStoreVersions", "id": vid}}}}})
print("review contact set")

# ---------- price: free ----------
pts = data(f"/v1/apps/{APP_ID}/appPricePoints", {"filter[territory]": "USA", "limit": 200})
free = next((p for p in pts if float(p["attributes"]["customerPrice"]) == 0), None)
if free:
    call("POST", "/v1/appPriceSchedules", {"data": {"type": "appPriceSchedules", "relationships": {
        "app": {"data": {"type": "apps", "id": APP_ID}},
        "baseTerritory": {"data": {"type": "territories", "id": "USA"}},
        "manualPrices": {"data": [{"type": "appPrices", "id": "${p}"}]}}},
        "included": [{"type": "appPrices", "id": "${p}", "attributes": {"startDate": None},
                      "relationships": {"appPricePoint": {"data": {"type": "appPricePoints", "id": free["id"]}}}}]})
    print("price: free")

# ---------- screenshots (6.7" iPhone, 1290 x 2796) ----------
sets = data(f"/v1/appStoreVersionLocalizations/{vloc['id']}/appScreenshotSets")
ss = next((s for s in sets if s["attributes"]["screenshotDisplayType"] == "APP_IPHONE_67"), None)
if not ss:
    ss = call("POST", "/v1/appScreenshotSets", {"data": {"type": "appScreenshotSets", "attributes": {"screenshotDisplayType": "APP_IPHONE_67"},
              "relationships": {"appStoreVersionLocalization": {"data": {"type": "appStoreVersionLocalizations", "id": vloc["id"]}}}}})["data"]
have = {s["attributes"]["fileName"] for s in data(f"/v1/appScreenshotSets/{ss['id']}/appScreenshots")}
for f in sorted(glob.glob("store/ios/*.png")):
    name = "hzuz-" + os.path.basename(f)
    if name in have: continue
    raw = open(f, "rb").read()
    sh = call("POST", "/v1/appScreenshots", {"data": {"type": "appScreenshots", "attributes": {"fileName": name, "fileSize": len(raw)},
              "relationships": {"appScreenshotSet": {"data": {"type": "appScreenshotSets", "id": ss["id"]}}}}})
    if not sh: continue
    sh = sh["data"]
    for op in sh["attributes"]["uploadOperations"]:
        part = raw[op["offset"]:op["offset"] + op["length"]]
        requests.request(op["method"], op["url"], data=part, headers={h["name"]: h["value"] for h in op["requestHeaders"]}, timeout=120)
    call("PATCH", f"/v1/appScreenshots/{sh['id']}", {"data": {"type": "appScreenshots", "id": sh["id"],
         "attributes": {"uploaded": True, "sourceFileChecksum": hashlib.md5(raw).hexdigest()}}})
    print("screenshot uploaded:", name)
print("done")
