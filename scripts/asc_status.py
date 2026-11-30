"""Print App Store / TestFlight status. Env: ASC_KEY_ID, ASC_ISSUER_ID, ASC_P8, APP_ID."""
import os, time, jwt, requests
p8 = os.environ["ASC_P8"].replace("\r", "").strip()
if "BEGIN" not in p8:
    p8 = "-----BEGIN PRIVATE KEY-----\n" + "\n".join(l.strip() for l in p8.splitlines() if l.strip()) + "\n-----END PRIVATE KEY-----"
A = os.environ["APP_ID"]; B = "https://api.appstoreconnect.apple.com"
def g(p, q=None):
    t = jwt.encode({"iss": os.environ["ASC_ISSUER_ID"], "iat": int(time.time()), "exp": int(time.time()) + 600, "aud": "appstoreconnect-v1"},
                   p8, algorithm="ES256", headers={"kid": os.environ["ASC_KEY_ID"], "typ": "JWT"})
    r = requests.get(B + p, headers={"Authorization": "Bearer " + t}, params=q, timeout=60); return r.json().get("data", []) if r.ok else (print("!!", p, r.status_code, r.text[:300]) or [])
for s in g("/v1/betaAppReviewSubmissions", {"filter[build]": ",".join(b["id"] for b in g("/v1/builds", {"filter[app]": A, "sort": "-uploadedDate", "limit": 5}))}):
    print("beta review:", s["attributes"].get("betaReviewState"), s["attributes"].get("submittedDate"))
for b in g("/v1/builds", {"filter[app]": A, "sort": "-uploadedDate", "limit": 3}):
    d = g(f"/v1/builds/{b['id']}/buildBetaDetail"); d = d if isinstance(d, dict) else {}
    print("build", b["attributes"]["version"], b["attributes"]["processingState"], "| external:", d.get("attributes", {}).get("externalBuildState"))
for gr in g(f"/v1/apps/{A}/betaGroups"):
    ts = g(f"/v1/betaGroups/{gr['id']}/betaTesters")
    print("group", gr["attributes"]["name"], "testers:", len(ts))
    for t in ts: print("   tester", t["attributes"].get("email","?").split("@")[0], t["attributes"].get("state"))
for v in g(f"/v1/apps/{A}/appStoreVersions"):
    print("app store version", v["attributes"]["versionString"], v["attributes"]["appStoreState"])
