<div align="center">

# Kuke Browser

**Minimalna przeglądarka desktopowa z monochromatycznym interfejsem.**

Kuke Browser to aplikacja Rust + Tauri 2. Strony internetowe renderuje systemowy WebView: WebView2 na Windows i WebKitGTK na Linuksie. Interfejs przeglądarki jest napisany w HTML, CSS i JavaScript.

<br>

![Kuke Browser — glass new tab](docs/screenshots/glass.png)

</div>

---

## Dostępne funkcje

- Karty: otwieranie, przełączanie i zamykanie; pasek adresu obsługuje adresy HTTP(S) i wyszukiwanie.
- Nowa karta z zegarem, wyszukiwarką, edytowalnymi skrótami do stron i ostatnio odwiedzanymi adresami.
- Historia i zakładki przechowywane lokalnie w profilu WebView.
- Grupy kart, karty pionowe, widok dzielony i przywracanie kart z zapisanych grup.
- Panel boczny z listą „Do przeczytania”, eksportem i importem wybranych danych JSON.
- Tryb czytania, tłumaczenie strony, czyszczenie parametrów śledzących w pasku adresu.
- Powiększanie, drukowanie, tryb pełnoekranowy, znajdowanie tekstu na stronie i ostatnio zamknięta karta.
- Blokowanie wybranych reklam i trackerów oraz ustawienia tarcz. Przechwytywanie żądań tarcz działa obecnie tylko z integracją WebView2 na Windows.
- Sejf haseł z ochroną DPAPI jest dostępny wyłącznie na Windows.

Automatyczne aktualizacje, pobieranie plików z własnym menedżerem, tryb incognito, odzyskiwanie sesji po awarii, przypinanie kart i rozszerzenia nie są obecnie zaimplementowane. Ustawienie automatycznych aktualizacji jest z tego powodu nieaktywne. Przywracanie ostatnio zamkniętej karty działa tylko w bieżącym uruchomieniu aplikacji.

## Skróty klawiaturowe

| Skrót | Działanie |
|---|---|
| `Ctrl+T` | Nowa karta |
| `Ctrl+W` | Zamknij kartę |
| `Ctrl+Shift+T` | Przywróć ostatnio zamkniętą kartę |
| `Ctrl+L` | Fokus na pasku adresu |
| `Ctrl+F` | Znajdź tekst na stronie |
| `Ctrl+Tab` | Następna karta |
| `Ctrl+H` | Historia (gdy fokus ma interfejs przeglądarki) |
| `Ctrl+P` | Drukuj |
| `F11` | Przełącz pełny ekran |
| `F12` | Narzędzia deweloperskie (jeśli dostępne w kompilacji) |

## Stos technologiczny

- **Rust + Tauri 2** — natywne okno, zarządzanie kartami i logika aplikacji.
- **WebView2** na Windows oraz **WebKitGTK** na Linuksie — renderowanie stron.
- **Vanilla HTML / CSS / JS** w `ui/` — bez frameworka frontendowego.

## Struktura projektu

```
src-tauri/   backend Rust, konfiguracja Tauri i uprawnienia
ui/          interfejs, nowa karta i strony wbudowane
docs/        dokumentacja i zrzuty ekranu
```

## Budowanie i sprawdzanie

Wymagany jest Rust 1.92 lub nowszy. Windows wymaga środowiska WebView2. Na Linuksie wymagane są biblioteki deweloperskie GTK/WebKitGTK potrzebne przez Tauri.

```bash
cargo run --manifest-path src-tauri/Cargo.toml
cargo build --release --manifest-path src-tauri/Cargo.toml
cargo test --manifest-path src-tauri/Cargo.toml
cargo fmt --manifest-path src-tauri/Cargo.toml -- --check
cargo clippy --manifest-path src-tauri/Cargo.toml -- -D warnings
node --test ui/tests/*.test.cjs
```

Frontend nie ma manifestu npm ani osobnego skryptu build/lint; pliki z `ui/` są ładowane bezpośrednio przez Tauri.

## Licencja

Repozytorium nie zawiera obecnie pliku licencji.
