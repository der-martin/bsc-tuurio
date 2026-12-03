# BSC Hockey App

Eigene, mobil optimierte Oberfläche für Tuurio mit Live-Daten. Persönliche Nutzung mit dem eigenen Tuurio-Konto.

## Was die App kann (Version 1)

- **Start:** nächster Termin, offene Rückmeldungen der nächsten drei Wochen mit Schnell-Buttons, ungelesene Chats, neueste News.
- **Termine:** Tagesleiste, Team-Filter, Liste oder Wochenraster (ab Tablet-Breite), Detail mit Beschreibung, Route, Zusage/Vielleicht/Absage (auch für verknüpfte Kinder), Teilnehmerliste mit Absagen und Notizen.
- **Check-in:** Für Termine, die du bearbeiten darfst, ab eine Stunde vor Beginn. Einzeln oder „Alle Zusagen bestätigen“.
- **Neuigkeiten:** News mit Suche und Bildern, Broadcast-Kanäle.
- **Chats** (Liste, Öffnen in Tuurio), **Pinnwand**, **Dateien** (Ordner), **Umfragen** (Ansicht), **Ergebnisse** (Spiele aus dem Kalender), **Account** mit Abmelden.
- **Bilder** in Vollansicht und zum Speichern. Der Server liefert sie mit korrektem Bildformat aus, anders als Tuurio.
- Hell- und Dunkelmodus nach Systemeinstellung, installierbar als App auf dem Homescreen.

Noch nicht enthalten: Chats lesen und schreiben, Termine anlegen und bearbeiten, Nachrichten an Teilnehmer, Abstimmen in Umfragen. Diese Funktionen öffnen vorerst Tuurio.

## Wie es funktioniert

```
Browser ──(Sitzungscookie)──▶ BSC-App-Server ──(X-Firebase-Auth)──▶ api.tuurio.com
                                   │
                                   └─▶ Firebase-Login (nur bei Anmeldung und Token-Erneuerung)
```

- Du meldest dich mit deinen Tuurio-Zugangsdaten an. Das Passwort geht einmal an Firebase und wird nicht gespeichert.
- Der Server hält das Tuurio-Token. Der Browser bekommt nur ein httpOnly-Cookie und sieht das Token nie.
- Sitzungen liegen AES-verschlüsselt im Volume `/data` und überstehen einen Neustart. Standardlaufzeit 30 Tage.
- Nur Adressen aus `ALLOWED_EMAILS` dürfen sich anmelden. Nach 8 Fehlversuchen in 15 Minuten wird eine IP gesperrt.
- Schreibende Aufrufe prüfen Herkunft und einen eigenen Header (Schutz vor CSRF).
- Keine Abhängigkeiten außer Node.js, keine Datenbank, kein Tracking.

## Einrichtung über Portainer

1. **Vereins-ID holen:** In Tuurio im Browser anmelden. Die Adresse lautet `https://tuurio.com/dashboard/#/dashboard/<ID>/feed`. Die 24-stellige `<ID>` ist `TUURIO_SCHOOL_ID`.
2. **Dateien auf den Host:** Den Ordner nach `/opt/bsc-app` kopieren (zum Beispiel per `scp -r bsc-app user@host:/opt/`).
3. **DNS:** Subdomain, zum Beispiel `tuurio.martinbuescher.de`, als A-Record auf den Docker-Host.
4. **Stack anlegen:** Portainer → Stacks → Add stack → Web editor, Inhalt von `portainer-stack.yml` einfügen.
5. **Variablen setzen** (Environment variables, siehe `.env.example`):
   - `TUURIO_SCHOOL_ID`
   - `ALLOWED_EMAILS`, deine Tuurio-Mail
   - `PUBLIC_ORIGIN`, zum Beispiel `https://tuurio.martinbuescher.de`
   - `SESSION_SECRET`, erzeugt mit `openssl rand -base64 48`
   - `PROXY_NETWORK`, das Docker-Netz deines Reverse Proxys
6. **Deploy.** Portainer baut das Image aus `/opt/bsc-app`. Wird der Build aus dem Web-Editor nicht ausgeführt, auf dem Host einmal `cd /opt/bsc-app && docker build -t bsc-hockey-app:latest .` ausführen und den Stack neu deployen.
7. **Reverse Proxy:** die Subdomain auf `bsc-hockey-app:8080` leiten. HTTPS und HSTS macht der Proxy.
8. Die Adresse öffnen und anmelden.

Ein Update geht so: Dateien in `/opt/bsc-app` ersetzen, Image neu bauen, Stack neu deployen. Die Sitzungen bleiben erhalten.

## Lokal ausprobieren

```bash
TUURIO_SCHOOL_ID=<id> ALLOWED_EMAILS=<mail> SESSION_SECRET=$(openssl rand -base64 48) \
PUBLIC_ORIGIN=http://localhost:8080 DATA_DIR=./data node server.js
```

Danach `http://localhost:8080` öffnen.

## Fehlersuche

| Meldung | Ursache | Abhilfe |
|---|---|---|
| „Tuurio erlaubt den Login von diesem Server nicht (API-Key gesperrt)“ | Der Firebase-Key der Tuurio-Web-App ist auf tuurio.com beschränkt. | Dann ist der Server-Login so nicht möglich. Bitte melden, es gibt Alternativen (z. B. Token-Übernahme per Bookmarklet). |
| „Firebase-Key nicht gefunden“ | Tuurio hat den Webclient geändert. | `TUURIO_FIREBASE_KEY` manuell setzen. Er steht im Tuurio-Quelltext und beginnt mit `AIza`. |
| „Dieses Konto ist für die App nicht freigeschaltet“ | Mail nicht in `ALLOWED_EMAILS`. | Variable ergänzen, Stack neu deployen. |
| „Tuurio antwortet mit 4xx/5xx“ | Tuurio hat die API geändert oder ist gestört. | Container-Log prüfen (`docker logs bsc-hockey-app`). |
| Seite leer, 404 | Bauordner falsch. | `build.context` in `portainer-stack.yml` prüfen. |

## Wichtig

- Die Tuurio-API ist **nicht offiziell**. Sie kann sich jederzeit ändern. Die App ist für deine persönliche Nutzung gedacht.
- **Zusagen und Check-ins wirken direkt in Tuurio.** Teste die erste Zusage und den ersten Check-in bitte an einem eigenen Testtermin. Die Endpunkte stammen aus dem Tuurio-Code und wurden gegen einen Nachbau getestet, aber noch nicht gegen das echte Tuurio.
- Die App speichert keine Mitgliederdaten dauerhaft, nur deine verschlüsselte Sitzung.
