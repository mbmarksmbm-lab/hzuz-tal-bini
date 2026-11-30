"""Create the App Store in-app products for Ħżuż tal-Bini through the App Store Connect API.
Safe to run more than once: existing products are found and only missing parts are added.
Needs env: ASC_KEY_ID, ASC_ISSUER_ID, ASC_P8 (private key text), APP_ID."""
import os, time, json, sys
import jwt, requests

KEY_ID = os.environ["ASC_KEY_ID"]; ISSUER = os.environ["ASC_ISSUER_ID"]; APP_ID = os.environ["APP_ID"]
p8 = os.environ["ASC_P8"].replace("\r", "").strip()
if "BEGIN" not in p8:
    p8 = "-----BEGIN PRIVATE KEY-----\n" + "\n".join(l.strip() for l in p8.splitlines() if l.strip()) + "\n-----END PRIVATE KEY-----"
BASE = "https://api.appstoreconnect.apple.com"
TERR = "MLT"  # prices are set for Malta (VAT included); Apple fills other countries with equivalents

def tok():
    now = int(time.time())
    return jwt.encode({"iss": ISSUER, "iat": now, "exp": now + 1100, "aud": "appstoreconnect-v1"}, p8,
                      algorithm="ES256", headers={"kid": KEY_ID, "typ": "JWT"})

def call(method, path, body=None, params=None, ok=(200, 201, 204)):
    r = requests.request(method, BASE + path, headers={"Authorization": "Bearer " + tok(), "Content-Type": "application/json"},
                         json=body, params=params, timeout=60)
    if r.status_code not in ok:
        print(f"!! {method} {path} -> {r.status_code}: {r.text[:800]}"); return None
    return r.json() if r.text else {}

def all_pages(path, params=None):
    out, url, p = [], path, dict(params or {}, limit=200)
    while url:
        d = call("GET", url, params=p)
        if not d: break
        out += d.get("data", [])
        nxt = d.get("links", {}).get("next")
        url, p = (nxt.replace(BASE, "") if nxt else None), None
    return out

def pick_point(points, want):
    best = min(points, key=lambda x: abs(float(x["attributes"]["customerPrice"]) - want))
    print(f"   price point for €{want}: €{best['attributes']['customerPrice']}")
    return best

ONE_TIME = [
    ("full_lifetime", "Full – lifetime", "Full – for life", "All arches and 1:1 PDF moulds, no ads. Pay once.", 250),
    ("pro_lifetime", "Pro – lifetime", "Pro – for life", "Full plus staircases and DXF files. Pay once.", 375),
    ("pro_upgrade_lifetime", "Full to Pro upgrade", "Upgrade to Pro", "For Full owners: adds staircases and DXF files.", 125),
    # 25% off, only shown in the app after a client discount code
    ("full_lifetime_c25", "Full – lifetime (client 25%)", "Full – for life (client)", "All arches, 1:1 PDF moulds, no ads. Client price.", 187.5),
    ("pro_lifetime_c25", "Pro – lifetime (client 25%)", "Pro – for life (client)", "Full plus stairs and DXF files. Client price.", 281.25),
    ("pro_upgrade_lifetime_c25", "Full to Pro upgrade (client 25%)", "Upgrade to Pro (client)", "Adds staircases and DXF files. Client price.", 93.75),
]
SUBS = [
    ("sub_full", "Full – every 3 months", "Full", "All arches and 1:1 PDF moulds, no ads.", 30.99, 2),
    ("sub_pro", "Pro – every 3 months", "Pro", "Full plus staircases and DXF files.", 43.99, 1),
]

territories = [t["id"] for t in all_pages("/v1/territories")]
print("territories:", len(territories))

# ---------- one-time purchases ----------
existing = {i["attributes"]["productId"]: i for i in all_pages(f"/v1/apps/{APP_ID}/inAppPurchasesV2")}
for pid, ref, name, desc, price in ONE_TIME:
    print("==", pid)
    iap = existing.get(pid)
    if not iap:
        d = call("POST", "/v2/inAppPurchases", {"data": {"type": "inAppPurchases", "attributes": {
            "name": ref, "productId": pid, "inAppPurchaseType": "NON_CONSUMABLE", "familySharable": False},
            "relationships": {"app": {"data": {"type": "apps", "id": APP_ID}}}}})
        if not d: continue
        iap = d["data"]; print("   created")
    iid = iap["id"]
    if not all_pages(f"/v2/inAppPurchases/{iid}/inAppPurchaseLocalizations"):
        call("POST", "/v1/inAppPurchaseLocalizations", {"data": {"type": "inAppPurchaseLocalizations",
             "attributes": {"locale": "en-GB", "name": name, "description": desc},
             "relationships": {"inAppPurchaseV2": {"data": {"type": "inAppPurchases", "id": iid}}}}}); print("   localization added")
    pts = all_pages(f"/v2/inAppPurchases/{iid}/pricePoints", {"filter[territory]": TERR})
    if pts:
        pp = pick_point(pts, price)
        call("POST", "/v1/inAppPurchasePriceSchedules", {"data": {"type": "inAppPurchasePriceSchedules",
             "relationships": {"inAppPurchase": {"data": {"type": "inAppPurchases", "id": iid}},
                               "baseTerritory": {"data": {"type": "territories", "id": TERR}},
                               "manualPrices": {"data": [{"type": "inAppPurchasePrices", "id": "${p1}"}]}}},
             "included": [{"type": "inAppPurchasePrices", "id": "${p1}", "attributes": {"startDate": None},
                           "relationships": {"inAppPurchasePricePoint": {"data": {"type": "inAppPurchasePricePoints", "id": pp["id"]}}}}]})
        print("   price set")
    call("POST", "/v1/inAppPurchaseAvailabilities", {"data": {"type": "inAppPurchaseAvailabilities",
         "attributes": {"availableInNewTerritories": True},
         "relationships": {"inAppPurchase": {"data": {"type": "inAppPurchases", "id": iid}},
                           "availableTerritories": {"data": [{"type": "territories", "id": t} for t in territories]}}}}, ok=(200, 201, 204, 409))
    print("   availability: all countries")

# ---------- subscriptions ----------
groups = all_pages(f"/v1/apps/{APP_ID}/subscriptionGroups")
grp = next((g for g in groups if g["attributes"]["referenceName"] == "Hzuz tal-Bini"), None)
if not grp:
    grp = call("POST", "/v1/subscriptionGroups", {"data": {"type": "subscriptionGroups", "attributes": {"referenceName": "Hzuz tal-Bini"},
               "relationships": {"app": {"data": {"type": "apps", "id": APP_ID}}}}})["data"]
    print("== subscription group created")
gid = grp["id"]
if not all_pages(f"/v1/subscriptionGroups/{gid}/subscriptionGroupLocalizations"):
    call("POST", "/v1/subscriptionGroupLocalizations", {"data": {"type": "subscriptionGroupLocalizations",
         "attributes": {"locale": "en-GB", "name": "Ħżuż tal-Bini"},
         "relationships": {"subscriptionGroup": {"data": {"type": "subscriptionGroups", "id": gid}}}}})
subs = {s["attributes"]["productId"]: s for s in all_pages(f"/v1/subscriptionGroups/{gid}/subscriptions")}
for pid, ref, name, desc, price, level in SUBS:
    print("==", pid)
    s = subs.get(pid)
    if not s:
        d = call("POST", "/v1/subscriptions", {"data": {"type": "subscriptions", "attributes": {
            "name": ref, "productId": pid, "subscriptionPeriod": "THREE_MONTHS", "groupLevel": level, "familySharable": False},
            "relationships": {"group": {"data": {"type": "subscriptionGroups", "id": gid}}}}})
        if not d: continue
        s = d["data"]; print("   created")
    sid = s["id"]
    if not all_pages(f"/v1/subscriptions/{sid}/subscriptionLocalizations"):
        call("POST", "/v1/subscriptionLocalizations", {"data": {"type": "subscriptionLocalizations",
             "attributes": {"locale": "en-GB", "name": name, "description": desc},
             "relationships": {"subscription": {"data": {"type": "subscriptions", "id": sid}}}}}); print("   localization added")
    call("POST", "/v1/subscriptionAvailabilities", {"data": {"type": "subscriptionAvailabilities",
         "attributes": {"availableInNewTerritories": True},
         "relationships": {"subscription": {"data": {"type": "subscriptions", "id": sid}},
                           "availableTerritories": {"data": [{"type": "territories", "id": t} for t in territories]}}}}, ok=(200, 201, 204, 409))
    pts = all_pages(f"/v1/subscriptions/{sid}/pricePoints", {"filter[territory]": TERR})
    if not pts: continue
    pp = pick_point(pts, price)
    cur = call("GET", f"/v1/subscriptions/{sid}/prices", params={"filter[territory]": TERR, "include": "subscriptionPricePoint", "limit": 50}) or {}
    have = [i["attributes"].get("customerPrice") for i in cur.get("included", []) if i["type"] == "subscriptionPricePoints"]
    start = None
    if have:
        if any(abs(float(h) - float(pp["attributes"]["customerPrice"])) < 0.005 for h in have):
            print("   price already", pp["attributes"]["customerPrice"]); continue
        import datetime
        start = (datetime.date.today() + datetime.timedelta(days=2)).isoformat()  # change from the day after tomorrow (Apple minimum); current subscribers keep their price
        print("   changing price from", have, "starting", start)
    eq = all_pages(f"/v1/subscriptionPricePoints/{pp['id']}/equalizations", {"include": "territory"})
    allpts = [(TERR, pp["id"])] + [(e["relationships"]["territory"]["data"]["id"], e["id"]) for e in eq
                                   if e.get("relationships", {}).get("territory", {}).get("data")]
    n = 0
    for terr, ppid in allpts:
        if call("POST", "/v1/subscriptionPrices", {"data": {"type": "subscriptionPrices", "attributes": {"startDate": start, "preserveCurrentPrice": start is not None},
                "relationships": {"subscription": {"data": {"type": "subscriptions", "id": sid}},
                                  "territory": {"data": {"type": "territories", "id": terr}},
                                  "subscriptionPricePoint": {"data": {"type": "subscriptionPricePoints", "id": ppid}}}}}) is not None:
            n += 1
    print(f"   prices set in {n} countries")
print("done")
