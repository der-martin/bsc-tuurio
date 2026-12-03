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
- Nur Adressen aus `ALLOWED_EMAILS` dürfen sich anmelden. Mit `ALLOWED_EMAILS=*` darf sich jedes Tuurio-Konto anmelden, das Mitglied im Verein ist. Nach 8 Fehlversuchen in 15 Minuten wird eine IP gesperrt.
- Schreibende Aufrufe prüfen Herkunft und einen eigenen Header (Schutz vor CSRF).
- Keine Abhängigkeiten außer Node.js, keine Datenbank, kein Tracking.

## Betrieb auf dem AWS-Host (CloudBridge)

- **Build:** Jeder Push auf `main` baut per GitHub Actions das Image `ghcr.io/der-martin/bsc-tuurio:latest` (wie bei Brainjump). Das Paket muss einmalig auf „Public“ gestellt werden (GitHub → Packages → bsc-tuurio → Package settings → Change visibility), weil der Host ohne Registry-Login zieht.
- **Stack:** `/opt/stacks/bsc-app/docker-compose.yml` plus `.env` (Rechte 600). Container `bsc-hockey-app` im Docker-Netz `proxy`, Port 8080 nur intern.
- **Proxy:** Nginx Proxy Manager, Proxy-Host `bsc-app.martinbuescher.de` → `bsc-hockey-app:8080`, Let's-Encrypt-Zertifikat, „Force SSL“, „HTTP/2“, „HSTS“.
- **DNS:** A-Record `bsc-app` bei GoDaddy auf `44.247.184.60`.
- **Update:** Push auf `main`, Action abwarten, dann auf dem Host `cd /opt/stacks/bsc-app && docker compose pull && docker compose up -d`. Sitzungen bleiben im Volume erhalten.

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
| 502 im Proxy | Container läuft nicht oder falscher Hostname. | `docker logs bsc-hockey-app`, Proxy-Ziel `bsc-hockey-app:8080` prüfen. |

## Wichtig

- Die Tuurio-API ist **nicht offiziell**. Sie kann sich jederzeit ändern. Die App ist für deine persönliche Nutzung gedacht.
- **Zusagen und Check-ins wirken direkt in Tuurio.** Teste die erste Zusage und den ersten Check-in bitte an einem eigenen Testtermin. Die Endpunkte stammen aus dem Tuurio-Code und wurden gegen einen Nachbau getestet, aber noch nicht gegen das echte Tuurio.
- Die App speichert keine Mitgliederdaten dauerhaft, nur deine verschlüsselte Sitzung.
