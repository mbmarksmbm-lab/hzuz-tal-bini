"""TestFlight: create the external tester group, add the newest build, invite testers, send for beta review.
Env: ASC_KEY_ID, ASC_ISSUER_ID, ASC_P8, APP_ID, TESTERS (comma-separated emails)."""
import os, time
import jwt, requests

KEY_ID = os.environ["ASC_KEY_ID"]; ISSUER = os.environ["ASC_ISSUER_ID"]; APP_ID = os.environ["APP_ID"]
p8 = os.environ["ASC_P8"].replace("\r", "").strip()
if "BEGIN" not in p8:
    p8 = "-----BEGIN PRIVATE KEY-----\n" + "\n".join(l.strip() for l in p8.splitlines() if l.strip()) + "\n-----END PRIVATE KEY-----"
BASE = "https://api.appstoreconnect.apple.com"
TESTERS = [e.strip() for e in os.environ.get("TESTERS", "").split(",") if e.strip()]
GROUP = "Testers"

def tok():
    now = int(time.time())
    return jwt.encode({"iss": ISSUER, "iat": now, "exp": now + 1100, "aud": "appstoreconnect-v1"}, p8,
                      algorithm="ES256", headers={"kid": KEY_ID, "typ": "JWT"})

def call(method, path, body=None, params=None, ok=(200, 201, 204)):
    r = requests.request(method, BASE + path, headers={"Authorization": "Bearer " + tok(), "Content-Type": "application/json"},
                         json=body, params=params, timeout=60)
    if r.status_code not in ok:
        print(f"!! {method} {path} -> {r.status_code}: {r.text[:500]}"); return None
    return r.json() if r.text else {}

def data(path, params=None): return (call("GET", path, params=params) or {}).get("data", [])

# test information (needed for external testers)
locs = data(f"/v1/apps/{APP_ID}/betaAppLocalizations")
battrs = {"feedbackEmail": "mbmarks.mbm@gmail.com", "marketingUrl": "https://stupendous-puppy-6a5dfd.netlify.app/",
          "privacyPolicyUrl": "https://stupendous-puppy-6a5dfd.netlify.app/privacy.html",
          "description": "Calculator for Maltese stone arches and stairs: setting out, full-size PDF moulds and DXF files. "
                         "Please try the arches, the stairs, the PDF and DXF downloads and the purchases (free in TestFlight)."}
if locs:
    call("PATCH", f"/v1/betaAppLocalizations/{locs[0]['id']}", {"data": {"type": "betaAppLocalizations", "id": locs[0]["id"], "attributes": battrs}})
else:
    call("POST", "/v1/betaAppLocalizations", {"data": {"type": "betaAppLocalizations", "attributes": dict(battrs, locale="en-GB"),
         "relationships": {"app": {"data": {"type": "apps", "id": APP_ID}}}}})
call("PATCH", f"/v1/betaAppReviewDetails/{APP_ID}", {"data": {"type": "betaAppReviewDetails", "id": APP_ID, "attributes": {
    "contactFirstName": "Matthew", "contactLastName": "Borg Marks", "contactPhone": "+35679210844",
    "contactEmail": "mbmarks.mbm@gmail.com", "demoAccountRequired": False,
    "notes": "App screens are in Maltese. Free features: 'Arkipjan' and 'Ħnejja kumpass'. Full/Pro via in-app purchase."}}})
print("test information set")

# group
groups = data(f"/v1/apps/{APP_ID}/betaGroups")
g = next((x for x in groups if x["attributes"]["name"] == GROUP), None)
if not g:
    g = call("POST", "/v1/betaGroups", {"data": {"type": "betaGroups", "attributes": {"name": GROUP},
             "relationships": {"app": {"data": {"type": "apps", "id": APP_ID}}}}})["data"]
    print("group created")
gid = g["id"]

# newest processed build
builds = data("/v1/builds", {"filter[app]": APP_ID, "sort": "-uploadedDate", "limit": 10, "filter[processingState]": "VALID"})
b = builds[0]; bid = b["id"]; print("build:", b["attributes"]["version"])
if b["attributes"].get("usesNonExemptEncryption") is None:
    call("PATCH", f"/v1/builds/{bid}", {"data": {"type": "builds", "id": bid, "attributes": {"usesNonExemptEncryption": False}}})
bl = data(f"/v1/builds/{bid}/betaBuildLocalizations")
wn = {"whatsNew": "First iPhone test. Try the arches and stairs, the PDF and DXF files, and the purchases (free while testing)."}
if bl:
    call("PATCH", f"/v1/betaBuildLocalizations/{bl[0]['id']}", {"data": {"type": "betaBuildLocalizations", "id": bl[0]["id"], "attributes": wn}})
else:
    call("POST", "/v1/betaBuildLocalizations", {"data": {"type": "betaBuildLocalizations", "attributes": dict(wn, locale="en-GB"),
         "relationships": {"build": {"data": {"type": "builds", "id": bid}}}}})
call("POST", f"/v1/betaGroups/{gid}/relationships/builds", {"data": [{"type": "builds", "id": bid}]})
print("build added to group")

# testers
for e in TESTERS:
    r = call("POST", "/v1/betaTesters", {"data": {"type": "betaTesters", "attributes": {"email": e},
             "relationships": {"betaGroups": {"data": [{"type": "betaGroups", "id": gid}]}}}}, ok=(200, 201, 204, 409))
    print("tester added:", e.split("@")[0][:3] + "…")

# beta app review
r = call("POST", "/v1/betaAppReviewSubmissions", {"data": {"type": "betaAppReviewSubmissions",
         "relationships": {"build": {"data": {"type": "builds", "id": bid}}}}}, ok=(200, 201, 409))
print("sent for TestFlight review" if r is not None else "review submission problem")
print("done")
