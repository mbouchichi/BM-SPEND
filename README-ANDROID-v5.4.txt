BM-SPEND Android v5.4 (Capacitor 6)
===================================
Application Android native (sans PWA, sans Netlify, sans CDN à l'exécution).

Contenu :
- www/ : application BM-SPEND v5.4 (Design Material 3, Sombre/Clair/Auto, tabular-nums,
  barre de navigation 4 onglets à pastille ovale, FAB + Dépense, bottom sheets glissables,
  Biométrie avec repli PIN, FLAG_SECURE en option désactivé par défaut, Retours haptiques).
- android-icons/ : icônes adaptatives Android (mipmap-mdpi à xxxhdpi).
- .github/workflows/build-apk.yml : compilation APK automatique (Release signé si les secrets
  KEYSTORE_BASE64, KEYSTORE_PASSWORD, KEY_ALIAS, KEY_PASSWORD sont définis, sinon Debug),
  versionCode = github.run_number, versionName = 5.4, pont natif FLAG_SECURE et barres système.
- GUIDE-SIGNATURE-v5.4.txt : commande locale keytool pour créer bm-spend-release.jks (25 ans).
- package.json & capacitor.config.json : configuration Capacitor 6 (version 5.4).

Compilation rapide :
1. Déposez le contenu de cette archive sur votre dépôt GitHub.
2. Lancez l'action "Build BM-SPEND Android APK (v5.4)" dans l'onglet Actions.
3. Téléchargez l'artefact BM-SPEND-Android-v5.4-APK.
