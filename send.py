"""Tâche GitHub Actions (toutes les 5 min) : envoie les notifications programmées par Gyoshido quand le PC ne l'a pas fait.

Entrées : plan.txt (branche data, chiffré par Gyoshido avec le secret GY_KEY), sent.json (branche sent : ce qui est
déjà parti). Règles :
  - jamais rien d'antérieur au dernier dépôt du PC (il était allumé à cette heure-là : il s'en est occupé) ;
  - si le PC a donné signe de vie il y a moins de 20 min, on lui laisse 15 min de plus pour s'en charger ;
  - rien de plus vieux que 6 h (un rappel d'écriture de la veille n'a plus de sens).
Usage : python send.py plan.txt sent.json  → réécrit sent.json ; code de sortie 0."""
import base64
import json
import os
import sys
import time

import webpush


def main(plan_path, sent_path):
    if not os.path.exists(plan_path) or not os.environ.get("GY_KEY"):
        print("rien à faire (pas de planning ou pas de secret GY_KEY)")
        return
    raw = base64.b64decode(open(plan_path).read())
    d = json.loads(webpush.aes_gcm(webpush.unb64u(os.environ["GY_KEY"]), raw[:12], raw[12:], decrypt=True))
    try:
        sent = json.load(open(sent_path))
    except (OSError, ValueError):
        sent = {}
    now, up = time.time(), d["uploaded"]
    vd, vp = int(d["vapid_d"], 16), webpush.unb64u(d["vapid_pub"])
    n = 0
    for it in d["items"]:
        at = it["at"]
        if it["id"] in sent or at > now or at <= up or now - at > 6 * 3600:
            continue
        if now - up < 20 * 60 and now < at + 15 * 60:
            continue
        snap = dict(d.get("snap") or {}, stale=1)
        for s in d["subs"]:
            try:
                code = webpush.send(s, {"t": it["t"], "b": it["b"], "u": it.get("u", ""), "tag": it["id"], "ts": at, "snap": snap},
                                    vd, vp, ttl=4 * 3600)
                print(it["id"], "→", code)
            except OSError as e:
                print(it["id"], "erreur réseau", e)
        sent[it["id"]] = int(now)
        n += 1
    sent = {k: v for k, v in sent.items() if v > now - 7 * 86400}
    json.dump(sent, open(sent_path, "w"))
    print("%d notification(s) envoyée(s) · PC vu il y a %d min · %d prévues" % (n, (now - up) // 60, len(d["items"])))


if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2])
