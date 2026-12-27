# Kuke Browser vs Brave: stan po 2. turze (baza d3e8e66, pliki kumulatywne)

## Audyt wyjściowy
Były: karty, historia, zakładki, zoom, find, druk, pełny ekran, przywracanie kart, czyszczenie danych. Nie było blokowania reklam ani wyszukiwania z paska; przypinanie, incognito i pobieranie nie mają komend w Rust.

## Wdrożone
- Tarcze (przycisk ⛨): blokada 28 domen reklam/trackerów (403), licznik na kartę, przełączniki zapamiętywane per domena.
- Fingerprinting (podstawowy: liczba rdzeni, pamięć, opis GPU), ukrywanie popularnych okien cookies (nie klika zgody ani odmowy), blokada skryptów, odmowa kamery, mikrofonu, lokalizacji i powiadomień.
- Lista „Do przeczytania” (same adresy, bez offline), eksport/import JSON.
- Brave Search, czyszczenie parametrów śledzących i przekierowań (pasek adresu), tryb czytania, tłumaczenie.
- Poprawki: błąd kompilacji w `tabs.rs` (był w repo); odczyt wybranej wyszukiwarki (błąd z 1. tury).

## Testy
- `cargo check --target x86_64-pc-windows-gnu`: przechodzi (tymczasowa ikona zastępcza). MSVC niesprawdzony.
- JS: `node --check`, 8 asercji adresów, reader w jsdom, import kopii.
- Testu jednostkowego w `shields.rs` nie uruchomiono. Aplikacji nie uruchamiano.

## Do sprawdzenia na Windows
`cargo test`, `cargo run`; potem licznik na portalu z reklamami, przełączniki po restarcie, panel przy zmianie rozmiaru okna.

## Ograniczenia
- Lista domen jest krótka, to nie odpowiednik EasyList.
- „Blokuj skrypty” wyłącza na tej stronie także skróty Ctrl z treści strony.
- Pierwsze żądania karty otwieranej od razu z adresem mogą ominąć Tarcze.
- Istniejące „wyczyść dane” może usuwać też zakładki i historię (localStorage). Zrób najpierw eksport.

## Nie zrobione
Grupy kart, karty pionowe, split view, asystent AI, czyszczenie przy zamknięciu, blokada autoplay, ciasteczka firm trzecich (brak przełącznika, bo nie działałby pewnie per domena), playlist, import HTML, hasła. VPN, Tor, Wallet, Rewards, IPFS: wymagają osobnej infrastruktury.
