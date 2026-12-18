# Gyoshido sur iPhone

Compagnon de [Gyoshido](https://github.com/alecdek/gyoshido) : ses notifications sur l'iPhone, même PC éteint, et un mini tableau de bord.

- **Web app** (cette page, GitHub Pages) : à ajouter à l'écran d'accueil de l'iPhone (Partager → Sur l'écran d'accueil), puis à relier au PC avec le code affiché dans Gyoshido (Réglages → Notifications).
- **Notifications immédiates** : envoyées par Gyoshido depuis le PC.
- **Notifications programmées** (rappels d'écriture, deadlines) : Gyoshido dépose son planning, chiffré, sur la branche `data` ; la tâche GitHub Actions `Notifications` les envoie quand le PC ne l'a pas fait. Le secret `GY_KEY_MOB` du dépôt déchiffre le planning.

Aucune bibliothèque : `webpush.py` implémente Web Push (RFC 8291/8292) en Python pur.
