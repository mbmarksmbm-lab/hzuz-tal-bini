"""Prepare (and optionally submit) the App Store review for version 1.0 with its in-app purchases.
Env: ASC_KEY_ID, ASC_ISSUER_ID, ASC_P8, APP_ID, SUBMIT ("yes" to actually send for review)."""
import os, time, hashlib
import jwt, requests

KEY_ID = os.environ["ASC_KEY_ID"]; ISSUER = os.environ["ASC_ISSUER_ID"]; APP_ID = os.environ["APP_ID"]
p8 = os.environ["ASC_P8"].replace("\r", "").strip()
if "BEGIN" not in p8:
    p8 = "-----BEGIN PRIVATE KEY-----\n" + "\n".join(l.strip() for l in p8.splitlines() if l.strip()) + "\n-----END PRIVATE KEY-----"
BASE = "https://api.appstoreconnect.apple.com"
SUBMIT = os.environ.get("SUBMIT", "") == "yes"
SHOT = "store/ios/paywall.png"

def tok():
    now = int(time.time())
    return jwt.encode({"iss": ISSUER, "iat": now, "exp": now + 1100, "aud": "appstoreconnect-v1"}, p8,
                      algorithm="ES256", headers={"kid": KEY_ID, "typ": "JWT"})

def call(method, path, body=None, params=None, ok=(200, 201, 204)):
    r = requests.request(method, BASE + path, headers={"Authorization": "Bearer " + tok(), "Content-Type": "application/json"},
                         json=body, params=params, timeout=90)
    if r.status_code not in ok:
        print(f"!! {method} {path} -> {r.status_code}: {r.text[:600]}"); return None
    return r.json() if r.text else {}

def data(path, params=None): return (call("GET", path, params=params) or {}).get("data", [])

def upload(kind, rel, rid, endpoint):
    raw = open(SHOT, "rb").read()
    d = call("POST", endpoint, {"data": {"type": kind, "attributes": {"fileName": "paywall.png", "fileSize": len(raw)},
             "relationships": {rel: {"data": {"type": "inAppPurchases" if rel == "inAppPurchaseV2" else "subscriptions", "id": rid}}}}})
    if not d: return
    s = d["data"]
    for op in s["attributes"]["uploadOperations"]:
        requests.request(op["method"], op["url"], data=raw[op["offset"]:op["offset"] + op["length"]],
                         headers={h["name"]: h["value"] for h in op["requestHeaders"]}, timeout=120)
    call("PATCH", f"{endpoint}/{s['id']}", {"data": {"type": kind, "id": s["id"],
         "attributes": {"uploaded": True, "sourceFileChecksum": hashlib.md5(raw).hexdigest()}}})

# 1. review screenshots + submit each one-time purchase
for iap in data(f"/v1/apps/{APP_ID}/inAppPurchasesV2"):
    a = iap["attributes"]; iid = iap["id"]
    if not (call("GET", f"/v2/inAppPurchases/{iid}/appStoreReviewScreenshot", ok=(200, 404)) or {}).get("data"):
        upload("inAppPurchaseAppStoreReviewScreenshots", "inAppPurchaseV2", iid, "/v1/inAppPurchaseAppStoreReviewScreenshots")
    print("IAP", a["productId"], "state:", a.get("state"))
    if a.get("state") in ("READY_TO_SUBMIT", "MISSING_METADATA"):
        call("POST", "/v1/inAppPurchaseSubmissions", {"data": {"type": "inAppPurchaseSubmissions",
             "relationships": {"inAppPurchaseV2": {"data": {"type": "inAppPurchases", "id": iid}}}}}, ok=(200, 201, 409))

# 2. same for subscriptions
for grp in data(f"/v1/apps/{APP_ID}/subscriptionGroups"):
    for s in data(f"/v1/subscriptionGroups/{grp['id']}/subscriptions"):
        a = s["attributes"]; sid = s["id"]
        if not (call("GET", f"/v1/subscriptions/{sid}/appStoreReviewScreenshot", ok=(200, 404)) or {}).get("data"):
            upload("subscriptionAppStoreReviewScreenshots", "subscription", sid, "/v1/subscriptionAppStoreReviewScreenshots")
        print("SUB", a["productId"], "state:", a.get("state"))
        if a.get("state") in ("READY_TO_SUBMIT", "MISSING_METADATA"):
            call("POST", "/v1/subscriptionSubmissions", {"data": {"type": "subscriptionSubmissions",
                 "relationships": {"subscription": {"data": {"type": "subscriptions", "id": sid}}}}}, ok=(200, 201, 409))

# 3. content rights
call("PATCH", f"/v1/apps/{APP_ID}", {"data": {"type": "apps", "id": APP_ID,
     "attributes": {"contentRightsDeclaration": "DOES_NOT_USE_THIRD_PARTY_CONTENT"}}})

# 4. pick the newest valid 1.0 build for the App Store version
ver = data(f"/v1/apps/{APP_ID}/appStoreVersions", {"filter[platform]": "IOS"})[0]; vid = ver["id"]
builds = data("/v1/builds", {"filter[app]": APP_ID, "filter[preReleaseVersion.version]": ver["attributes"]["versionString"],
                              "filter[processingState]": "VALID", "sort": "-uploadedDate", "limit": 1})
if builds:
    b = builds[0]
    if b["attributes"].get("usesNonExemptEncryption") is None:
        call("PATCH", f"/v1/builds/{b['id']}", {"data": {"type": "builds", "id": b["id"], "attributes": {"usesNonExemptEncryption": False}}})
    call("PATCH", f"/v1/appStoreVersions/{vid}/relationships/build", {"data": {"type": "builds", "id": b["id"]}})
    print("version", ver["attributes"]["versionString"], "build:", b["attributes"]["version"])
else:
    print("!! no valid build for version", ver["attributes"]["versionString"])

# 5. review submission with the version
subs = data("/v1/reviewSubmissions", {"filter[app]": APP_ID, "filter[platform]": "IOS", "filter[state]": "READY_FOR_REVIEW"})
rs = subs[0] if subs else (call("POST", "/v1/reviewSubmissions", {"data": {"type": "reviewSubmissions", "attributes": {"platform": "IOS"},
     "relationships": {"app": {"data": {"type": "apps", "id": APP_ID}}}}}) or {}).get("data")
if rs:
    items = data(f"/v1/reviewSubmissions/{rs['id']}/items")
    if not items:
        call("POST", "/v1/reviewSubmissionItems", {"data": {"type": "reviewSubmissionItems", "relationships": {
             "reviewSubmission": {"data": {"type": "reviewSubmissions", "id": rs["id"]}},
             "appStoreVersion": {"data": {"type": "appStoreVersions", "id": vid}}}}})
    print("review submission ready:", rs["id"], "items:", len(data(f"/v1/reviewSubmissions/{rs['id']}/items")))
    if SUBMIT:
        r = call("PATCH", f"/v1/reviewSubmissions/{rs['id']}", {"data": {"type": "reviewSubmissions", "id": rs["id"], "attributes": {"submitted": True}}})
        print("SUBMITTED FOR APP REVIEW" if r is not None else "submit failed")
    else:
        print("not submitted yet (SUBMIT != yes)")
print("done")
