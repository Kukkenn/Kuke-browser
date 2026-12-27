# Kuke Browser w Rust — architektura

Cel: wygląd 1:1 jak przeglądarka z filmiku (instalator, splash, nowa karta,
menu, aktualizacje), cała logika w Rust, własna nazwa/logo/grafika.

## Dlaczego Tauri, a nie czysty Rust GUI

- Silnik stron musi być prawdziwą przeglądarką: na Windows to WebView2
  (Chromium). Tauri daje Rust jako rdzeń i WebView2 do renderowania stron.
- Czyste GUI w Rust (egui/iced) nie wyświetli stron internetowych.
- Fork Chromium to projekt na lata i gigabajty kodu — odpada.
- UI chrome (karty, omnibox, menu, nowa karta) to HTML/CSS/JS w webview,
  bo tylko tak da się odwzorować wygląd 1:1. Logika, karty, historia,
  zakładki, instalator i aktualizacje — Rust.

## Karty

Tauri 2 multiwebview (feature `unstable`): jedno okno, webview chrome na górze
i child webview aktywnej karty pod spodem. Nieaktywne karty ukryte
(`hide()`), geometria liczona w Rust przy resize. Tworzenie webview tylko
z komend async (Windows: deadlock w komendach synchronicznych).
Strony zewnętrzne bez uprawnień Tauri (capabilities tylko dla chrome).

## Moduły Rust

- `tabs` — lista kart, aktywna karta, nawigacja, tytuły, favicony
- `history` — historia odwiedzin (SQLite)
- `bookmarks` — zakładki i szybkie linki nowej karty
- `settings` — przełączniki: meteory, splash, zegar (JSON)
- `updater` — sprawdzanie wersji, pobieranie instalatora, kopia zapasowa
- `installer` — osobny binarny program: okno 820×520, układ 40/60,
  folder, skróty, pasek postępu, ekran „gotowe”, folder `_backup`

## Ekrany 1:1 z filmiku

1. Instalator: panel graficzny 40%, treść 60%, jeden jasny przycisk,
   checkboxy menu Start i pulpitu, ścieżka w AppData (bez admina).
   Poprawki: pasek postępu, rozmiar, Anuluj.
2. Splash: czarne tło, logo i nazwa w centrum, fade-in, spinner.
3. Nowa karta: grafika 46% / treść 54%, zegar, wielka nazwa,
   wyszukiwarka-pigułka, 5 kafelków, pauza animacji, gwiazdy i meteory.
4. Menu: panel 302 px z prawej, ikony, skróty klawiszowe, rozmycie tła.
5. Aktualizacje `kuke://updates`: karta hero, przełączniki, historia wersji.

## Kolejność prac (małe zadania dla Claude)

1. Szkielet Tauri 2 + okno bez ramek, chrome z prototypu `static/`.
2. Jedna karta WebView2 pod chrome, omnibox ładuje adresy i wyszukiwanie.
3. Wiele kart: dodawanie, zamykanie, przełączanie, tytuły.
4. Nowa karta 1:1 + gwiazdy/meteory + zegar + szybkie linki.
5. Menu i strona aktualizacji, ustawienia zapisywane w Rust.
6. Historia i zakładki (SQLite), tryb incognito (osobny profil WebView2).
7. Instalator Rust 1:1 + skróty + kopia zapasowa przy aktualizacji.
8. Ikona, podpis, auto-aktualizacja z GitHub Releases.
