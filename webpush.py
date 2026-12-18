"""Gyoshido — envoi de notifications Web Push (iPhone, Android, navigateurs), en Python pur.

Aucune bibliothèque externe : ce module tourne tel quel dans Gyoshido (Python portable des testeurs) et dans la tâche
GitHub Actions du compagnon iPhone. Il contient :
  - la courbe P-256 (ECDH pour le chiffrement, ECDSA pour la signature VAPID) ;
  - AES-128-GCM et HKDF ;
  - le chiffrement « aes128gcm » des messages (RFC 8291 / RFC 8188) et l'en-tête VAPID (RFC 8292).
Vérifié avec l'exemple chiffré de la RFC 8291 (test()), puis contre un vrai service de notifications."""
import base64
import hashlib
import hmac
import json
import secrets
import struct
import time
import urllib.error
import urllib.parse
import urllib.request


def b64u(b):
    return base64.urlsafe_b64encode(b).rstrip(b"=").decode()


def unb64u(s):
    s = s.strip()
    return base64.urlsafe_b64decode(s + "=" * (-len(s) % 4))


# ---------------------------------------------------------------- courbe P-256
P = 2 ** 256 - 2 ** 224 + 2 ** 192 + 2 ** 96 - 1
A = P - 3
B = 0x5ac635d8aa3a93e7b3ebbd55769886bc651d06b0cc53b0f63bce3c3e27d2604b
N = 0xffffffff00000000ffffffffffffffffbce6faada7179e84f3b9cac2fc632551
G = (0x6b17d1f2e12c4247f8bce6e563a440f277037d812deb33a0f4a13945d898c296,
     0x4fe342e2fe1a7f9b8ee7eb4a7c0f9e162bce33576b315ececbb6406837bf51f5)


def _add(p1, p2):
    if p1 is None:
        return p2
    if p2 is None:
        return p1
    (x1, y1), (x2, y2) = p1, p2
    if x1 == x2:
        if (y1 + y2) % P == 0:
            return None
        l = (3 * x1 * x1 + A) * pow(2 * y1, -1, P) % P
    else:
        l = (y2 - y1) * pow(x2 - x1, -1, P) % P
    x3 = (l * l - x1 - x2) % P
    return x3, (l * (x1 - x3) - y1) % P


def _mul(k, pt):
    r = None
    while k:
        if k & 1:
            r = _add(r, pt)
        pt = _add(pt, pt)
        k >>= 1
    return r


def _on_curve(pt):
    x, y = pt
    return (y * y - (x * x * x + A * x + B)) % P == 0


def pub_bytes(pt):
    return b"\x04" + pt[0].to_bytes(32, "big") + pt[1].to_bytes(32, "big")


def pub_point(b):
    if len(b) != 65 or b[0] != 4:
        raise ValueError("clé publique P-256 attendue (65 octets, non compressée)")
    pt = (int.from_bytes(b[1:33], "big"), int.from_bytes(b[33:], "big"))
    if not _on_curve(pt):
        raise ValueError("point hors de la courbe")
    return pt


def new_key():
    """(clé privée en entier, clé publique en 65 octets)"""
    d = secrets.randbelow(N - 1) + 1
    return d, pub_bytes(_mul(d, G))


def ecdh(d, pub):
    return _mul(d, pub_point(pub))[0].to_bytes(32, "big")


def sign(d, msg):
    """ECDSA P-256 / SHA-256, signature brute r||s (format JWT ES256)."""
    z = int.from_bytes(hashlib.sha256(msg).digest(), "big")
    while True:
        k = secrets.randbelow(N - 1) + 1
        r = _mul(k, G)[0] % N
        if not r:
            continue
        s = pow(k, -1, N) * (z + r * d) % N
        if s:
            return r.to_bytes(32, "big") + s.to_bytes(32, "big")


def verify(pub, msg, sig):
    z = int.from_bytes(hashlib.sha256(msg).digest(), "big")
    r, s = int.from_bytes(sig[:32], "big"), int.from_bytes(sig[32:], "big")
    if not (0 < r < N and 0 < s < N):
        return False
    w = pow(s, -1, N)
    pt = _add(_mul(z * w % N, G), _mul(r * w % N, pub_point(pub)))
    return pt is not None and pt[0] % N == r


# ---------------------------------------------------------------- AES-128-GCM
_SBOX = bytes.fromhex(
    "637c777bf26b6fc53001672bfed7ab76ca82c97dfa5947f0add4a2af9ca472c0b7fd9326363ff7cc34a5e5f171d8311504c723c31896059a071280e2eb27b27509832c1a1b6e5aa0523bd6b329e32f8453d100ed20fcb15b6acbbe394a4c58cfd0efaafb434d338545f9027f503c9fa851a3408f929d38f5bcb6da2110fff3d2cd0c13ec5f974417c4a77e3d645d197360814fdc222a908846eeb814de5e0bdbe0323a0a4906245cc2d3ac629195e479e7c8376d8dd54ea96c56f4ea657aae08ba78252e1ca6b4c6e8dd741f4bbd8b8a703eb5664803f60e613557b986c11d9ee1f8981169d98e949b1e87e9ce5528df8ca1890dbfe6426841992d0fb054bb16")


def _xt(a):
    a <<= 1
    return (a ^ 0x1b) & 0xff if a & 0x100 else a


def _expand(key):
    w = [list(key[i:i + 4]) for i in range(0, 16, 4)]
    rc = 1
    for i in range(4, 44):
        t = list(w[i - 1])
        if i % 4 == 0:
            t = [_SBOX[b] for b in t[1:] + t[:1]]
            t[0] ^= rc
            rc = _xt(rc)
        w.append([a ^ b for a, b in zip(w[i - 4], t)])
    return [sum(w[r * 4:r * 4 + 4], []) for r in range(11)]


def _block(rk, blk):
    s = [a ^ b for a, b in zip(blk, rk[0])]
    for r in range(1, 11):
        s = [_SBOX[b] for b in s]
        s = [s[(c * 4 + i * 5) % 16] for c in range(4) for i in range(4)]   # ShiftRows (colonnes de 4 octets)
        if r < 10:
            m = []
            for c in range(4):
                a = s[c * 4:c * 4 + 4]
                x = a[0] ^ a[1] ^ a[2] ^ a[3]
                m += [a[i] ^ x ^ _xt(a[i] ^ a[(i + 1) % 4]) for i in range(4)]
            s = m
        s = [a ^ b for a, b in zip(s, rk[r])]
    return bytes(s)


def _gmul(x, y):
    z, R = 0, 0xe1 << 120
    for i in range(127, -1, -1):
        if (y >> i) & 1:
            z ^= x
        x = (x >> 1) ^ R if x & 1 else x >> 1
    return z


def aes_gcm(key, iv, data, decrypt=False):
    """Chiffre (texte → texte chiffré + étiquette de 16 octets) ou déchiffre (l'inverse, ValueError si altéré)."""
    rk = _expand(key)
    H = int.from_bytes(_block(rk, b"\0" * 16), "big")
    j0 = iv + b"\0\0\0\1"
    if decrypt:
        data, tag = data[:-16], data[-16:]
    out = bytearray()
    for i in range(0, len(data), 16):
        ks = _block(rk, iv + struct.pack(">I", i // 16 + 2))
        out += bytes(a ^ b for a, b in zip(data[i:i + 16], ks))
    ct = data if decrypt else bytes(out)
    g = 0
    for i in range(0, len(ct), 16):
        g = _gmul(g ^ int.from_bytes(ct[i:i + 16].ljust(16, b"\0"), "big"), H)
    g = _gmul(g ^ (len(ct) * 8), H)
    t = bytes(a ^ b for a, b in zip(g.to_bytes(16, "big"), _block(rk, j0)))
    if decrypt:
        if not hmac.compare_digest(t, tag):
            raise ValueError("message altéré ou mauvaise clé")
        return bytes(out)
    return bytes(out) + t


def _hmac(k, m):
    return hmac.new(k, m, hashlib.sha256).digest()


# ---------------------------------------------------------------- Web Push
def encrypt(sub, payload, _as=None, _salt=None):
    """Chiffre payload (octets) pour un abonnement {"endpoint", "keys": {"p256dh", "auth"}} (RFC 8291, aes128gcm)."""
    ua = unb64u(sub["keys"]["p256dh"])
    auth = unb64u(sub["keys"]["auth"])
    d, as_pub = _as or new_key()
    salt = _salt or secrets.token_bytes(16)
    ikm = _hmac(_hmac(auth, ecdh(d, ua)), b"WebPush: info\0" + ua + as_pub + b"\1")
    prk = _hmac(salt, ikm)
    cek = _hmac(prk, b"Content-Encoding: aes128gcm\0\1")[:16]
    nonce = _hmac(prk, b"Content-Encoding: nonce\0\1")[:12]
    return salt + struct.pack(">IB", 4096, 65) + as_pub + aes_gcm(cek, nonce, payload + b"\2")


def vapid_header(endpoint, vapid_d, vapid_pub, contact="https://github.com/alecdek/gyoshido"):
    u = urllib.parse.urlsplit(endpoint)
    head = b64u(json.dumps({"typ": "JWT", "alg": "ES256"}, separators=(",", ":")).encode())
    claims = b64u(json.dumps({"aud": "%s://%s" % (u.scheme, u.netloc), "exp": int(time.time()) + 12 * 3600,
                              "sub": contact}, separators=(",", ":")).encode())
    msg = ("%s.%s" % (head, claims)).encode()
    return "vapid t=%s.%s, k=%s" % (msg.decode(), b64u(sign(vapid_d, msg)), b64u(vapid_pub))


def send(sub, data, vapid_d, vapid_pub, ttl=86400, urgency="high", timeout=20):
    """Envoie data (dict, JSON ≤ ~3,9 Ko) à un abonnement. Renvoie le code HTTP (201 = accepté ;
    404/410 = abonnement expiré, à oublier)."""
    body = encrypt(sub, json.dumps(data, ensure_ascii=False, separators=(",", ":")).encode("utf-8"))
    req = urllib.request.Request(sub["endpoint"], data=body, method="POST", headers={
        "TTL": str(ttl), "Urgency": urgency, "Content-Encoding": "aes128gcm",
        "Content-Type": "application/octet-stream",
        "Authorization": vapid_header(sub["endpoint"], vapid_d, vapid_pub)})
    try:
        with urllib.request.urlopen(req, timeout=timeout) as r:
            return r.status
    except urllib.error.HTTPError as e:
        return e.code


def test():
    """Exemple de la RFC 8291 (annexe A) + AES-GCM (NIST) + signature."""
    assert aes_gcm(b"\0" * 16, b"\0" * 12, b"\0" * 16).hex() == \
        "0388dace60b6a392f328c2b971b2fe78ab6e47d42cec13bdf53a67b21257bddf"
    sub = {"endpoint": "", "keys": {"p256dh": "BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4",
                                    "auth": "BTBZMqHH6r4Tts7J_aSIgg"}}
    d = int.from_bytes(unb64u("yfWPiYE-n46HLnH0KqZOF1fJJU3MYrct3AELtAQ-oRw"), "big")
    out = encrypt(sub, b"When I grow up, I want to be a watermelon", _as=(d, pub_bytes(_mul(d, G))),
                  _salt=unb64u("DGv6ra1nlYgDCS1FRnbzlw"))
    assert b64u(out) == ("DGv6ra1nlYgDCS1FRnbzlwAAEABBBP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6Tlz"
                         "AC8wEqKK6PBru3jl7A_yl95bQpu6cVPTpK4Mqgkf1CXztLVBSt2Ks3oZwbuwXPXLWyouBWLVWGNWQexSgSxsj_Qulcy4a-fN"), b64u(out)
    k, pub = new_key()
    assert verify(pub, b"abc", sign(k, b"abc")) and not verify(pub, b"abd", sign(k, b"abc"))
    return True


if __name__ == "__main__":
    print("ok" if test() else "échec")
