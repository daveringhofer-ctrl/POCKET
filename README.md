# Pocket – Personal Finance Manager

Umsetzung des Gesamtkonzepts (Version 1.0) mit HTML5, CSS3 und JavaScript (ES-Module), ohne externe Bibliotheken.

## Datenspeicherung: lokal am Gerät

Alle Eingaben (Buchungen, Kategorien, Sparziele, Fixkosten, Einstellungen, Bilder) werden **dauerhaft und nur lokal**
im Browser des Geräts gespeichert (IndexedDB, Datenbank `pocket`). Es wird nichts an einen Server geschickt.
Die Daten bleiben nach Neuladen, Schließen und Neustart erhalten.

- `js/storage/StorageManager.js` kapselt IndexedDB. Die API (`get`, `getAll`, `put`, `putBlob`, `delete`, `clear`, `batch`) ist gleich geblieben,
  Services und Views mussten nicht angepasst werden.
- Beim Start bittet die App per `navigator.storage.persist()` darum, dass der Browser die Daten nicht automatisch löscht.
- Ist IndexedDB nicht verfügbar, läuft die App im Arbeitsspeicher weiter und zeigt in den Einstellungen einen Hinweis.
- *Mehr → Einstellungen → Alle Daten löschen* leert die lokale Datenbank.

### Backup (Export / Import)

Unter *Mehr → Einstellungen → Daten*:

- **Backup exportieren** erstellt `pocket-backup-JJJJ-MM-TT.json` mit allen Daten inkl. Bildern.
  Am Handy öffnet sich das Teilen-Menü (z. B. „In Dateien sichern“ → iCloud Drive, AirDrop, Mail), am Computer ein Download.
- **Backup importieren** liest so eine Datei ein, zeigt Datum und Inhalt an und ersetzt nach Bestätigung alle Daten.
  Der Import läuft in einer einzigen Datenbank-Transaktion: Schlägt er fehl, bleiben die alten Daten unverändert.
- Darunter steht, wann zuletzt ein Backup gemacht wurde.
- Logik in `js/services/BackupService.js`, die Datei wird nirgends hochgeladen.

**iPhone-Hinweis:** Safari kann Website-Daten löschen, wenn eine Seite länger als 7 Tage nicht geöffnet wurde.
Über „Zum Home-Bildschirm“ installiert gilt diese Regel nicht – Pocket deshalb am besten als App installieren.

## Offline nutzen

Der Service Worker (`service-worker.js`) lädt beim ersten Aufruf **alle** App-Dateien in den Cache.
Danach startet Pocket komplett ohne Internet – im Browser und als installierte App vom Home-Bildschirm.

- Veröffentlichte Version: *Cache zuerst* → sofortiger Start, auch im Flugmodus.
- Auf `localhost` / `127.0.0.1` (Live Server): *Netzwerk zuerst*, damit Änderungen beim Entwickeln sofort sichtbar sind.
- **Nach Änderungen an der App** in `service-worker.js` die Zahl `CACHE_VERSION` erhöhen und neue Dateien in `ASSETS` eintragen.
  Das Update wird beim nächsten Öffnen geladen und ist danach aktiv.
- Service Worker funktionieren nur über **HTTPS** (oder `localhost`). Zum Installieren am Handy die App also auf einem
  HTTPS-Hosting ablegen (z. B. GitHub Pages, Netlify), einmal öffnen und dann „Zum Home-Bildschirm“ wählen.

## Hosting auf GitHub Pages

Das Repository ist so aufgebaut, dass `index.html` direkt im Hauptordner liegt – GitHub Pages kann es ohne Build-Schritt ausliefern.

1. Auf GitHub ein neues **öffentliches** Repository anlegen (z. B. `pocket`).
2. **Den Inhalt dieses Ordners** hochladen (nicht den Ordner selbst), sodass `index.html` ganz oben im Repo liegt.
   Wichtig: die versteckte Datei `.nojekyll` mit hochladen – sie verhindert, dass GitHub die Dateien durch Jekyll schickt.
3. *Settings → Pages → Build and deployment*: Source **Deploy from a branch**, Branch **main**, Ordner **/ (root)** → *Save*.
4. Nach 1–2 Minuten ist die App unter `https://<benutzername>.github.io/<repo-name>/` erreichbar (HTTPS ist automatisch aktiv).
5. Am iPhone die Adresse in Safari öffnen → Teilen → **Zum Home-Bildschirm**.

Alle Pfade in der App sind relativ (`./…`), deshalb funktioniert sie unter jedem Repo-Namen und auch mit eigener Domain.

**Updates veröffentlichen:** Dateien ändern, in `service-worker.js` `CACHE_VERSION` um 1 erhöhen, committen/pushen.
Die installierte App lädt die neue Version beim nächsten Öffnen.

**Datenschutz:** Das Repository enthält nur den Programmcode. Die Finanzdaten der Nutzer liegen ausschließlich lokal
im Browser des jeweiligen Geräts und landen nie auf GitHub.

## Starten (Visual Studio Code)

ES-Module und `fetch()` für die Übersetzungen funktionieren nicht über `file://`. Deshalb:

1. Ordner `Pocket/` in VS Code öffnen
2. Erweiterung **Live Server** installieren, dann `index.html` → „Open with Live Server“
   (alternativ: `python3 -m http.server` im Ordner)
3. Unter *Mehr → Einstellungen → Beispieldaten laden* gibt es Testdaten

**iPhone:** Die Neigungssteuerung der Spar-Kugel braucht HTTPS (z. B. per Tunnel wie `ngrok` oder einem Hosting mit HTTPS).
Danach in Safari „Zum Home-Bildschirm“ → läuft als PWA.

## Architektur

| Ordner | Inhalt |
|---|---|
| `js/models` | Transaction, Category, UserSettings, SavingsGoal, SavingsContribution, Budget, RecurringExpense |
| `js/services` | Geschäftslogik (alle Services laut Konzept + SettingsService, DemoDataService, BackupService) |
| `js/storage` | StorageManager (IndexedDB, lokal am Gerät) |
| `js/views` | Bildschirme, FinancialChartView (Aktiengraph), ViewHelpers (Sheets, Toasts) |
| `js/components` | SavingsOrb, GlassLayer, LiquidLayer, ProgressLayer, DonutChart, BarChart |
| `js/animation` | LiquidAnimationController (Feder-Dämpfer-Physik der Flüssigkeit) |
| `js/translations` | de.json, en.json |

Umgesetzte Architekturregeln:

- Beträge immer als Ganzzahl in Cent
- Kontostand aus Transaktionen, Sparstand aus Beiträgen berechnet
- Views ohne Geschäftslogik, Services ohne HTML
- Alle Texte über den LanguageService
- Währung = nur Formatierung

**Budget:** Fixkosten werden geplant abgezogen. Echte Buchungen, die einer Fixkostenposition zugeordnet sind,
werden nicht noch einmal abgezogen.
