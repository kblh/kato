---
name: kato-add
description: Přidá nové lekce a položky (česky — italsky) do kato-data/lessons z bloku `=== kato` z ita-voc/ita-tra. Použij, když uživatel vloží blok `=== kato`, řekne "přidej lekci do kata", "kato-add", nebo chce ukládat slovíčka do aplikace kato.
---

# kato-add

Přidává lekce do vaultu `kato-data/lessons/` aplikace kato. Vstup je blok z `/ita-voc` (příkaz `=== kato` v ita-voc nebo ita-tra):

```
=== kato
lekce: Cestování
- nádraží — la stazione
- Kdy jede vlak? — Quando parte il treno?
- jízdenka — il biglietto
    - pozn.: v Italsku nutno označit před jízdou
```

## Postup

1. Ulož blok do souboru ve scratchpadu (nebo ho pošli přes stdin) a nejdřív spusť náhled:
   `node scripts/kato-add.js --dry-run <soubor>`
   - Když chybí řádek `lekce:`, skript skončí s kódem 2 → **zeptej se uživatele**, kam položky patří (existující lekce nebo nový název), a pak přidej `--lesson "Název"`.
   - Nové lekci lze nastavit tagy: `--tags a1,jidlo`.
2. Skript normalizuje vstup do tvaru `- česky — italsky` + vnořené `pozn.:` a **přeskočí duplicity podle italského textu** napříč všemi lekcemi. Oznam uživateli, které položky už existují a kde.
3. Spusť skutečný zápis (bez `--dry-run`): založí `kato-data/lessons/<id>.md` (ID ze slugu názvu, další `order`) nebo přidá položky na konec existující lekce; poté sám spustí `npm run add-ids` a `npm run build`.
4. Ukaž souhrn (lekce, kolik položek přibylo a kolik bylo přeskočeno) a změnu commitni (`git add kato-data && git commit -m "kato: lekce <název> (+N položek)"`).

## Pravidla

- Existující ID **nikdy neměň ani nemaž**. ID přiděluje výhradně `npm run add-ids`.
- Italská strana je ve tvaru, v jakém se má zkoušet (u podstatných jmen se členem).
- Data lekcí jinak ručně neupravuj (kromě oprav překlepů).
- Selže-li build, ukaž chyby a nic necommituj.
