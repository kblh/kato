# kato

Osobní aplikace na opakování italských slovíček a vět (spaced repetition, FSRS). Lekce se píšou v Obsidianu (`kato-data/`), aplikace běží na GitHub Pages a průběh se synchronizuje přes soukromý GitHub Gist. Podrobnosti: `zadani/`.

```
npm install
npm run add-ids   # doplní chybějící ID položek (^abcde)
npm run build     # validace + public/data.json
npm test
npm run serve     # http://localhost:8080
```

- **Přidání lekce**: skill `kato-add` (`.claude/skills/kato-add`) z bloku `=== kato` z ita-voc.
- **Synchronizace**: v Nastavení vlož fine-grained token (jen *Gists: read & write*); první zařízení založí gist, další vloží jeho ID.
- **Nasazení**: push na `main` → GitHub Actions (test, build, Pages). V repu zapni Pages se zdrojem „GitHub Actions“.
- FSRS: `ts-fsrs` 5.4.2 v `public/vendor/`, výchozí parametry, retence 0,9, fuzz vypnutý (stav jde přesně přepočítat z logu).
