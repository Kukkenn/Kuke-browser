# Kuke Browser: menedżer haseł + grupy/split/karty pionowe (baza 652ae91, komplet)

## Menedżer haseł (przycisk ⚿)
- Sejf `passwords.bin` w katalogu danych aplikacji: DPAPI z dodatkową entropią z hasła głównego (Argon2id). Poza Windows odmawia zapisu.
- Lista, wyszukiwarka, dodawanie/edycja, usuwanie, pokaż/kopiuj, generator, import/eksport CSV (`url,username,password`; eksport do Pobranych po ponownym haśle).
- Po wysłaniu formularza pojawia się ⚿•; zapis i wypełnienie tylko po kliknięciu.
- Tylko `https`, dokładny origin, sprawdzany w Rust i ponownie na stronie.
- Blokada po 5 minutach bez użycia sejfu.

## Grupy, split, karty pionowe
Jak w poprzedniej turze: prawy przycisk lub przeciąganie (grupy), ◫ / Ctrl+Shift+E (split), ▯ i ⇔ (pion).

## Testy
`cargo check --target x86_64-pc-windows-gnu` przechodzi; `node --check`; generator i CSV w Node; panel haseł w jsdom z atrapą Tauri. DPAPI, przechwytywanie i autouzupełnianie **nie były uruchomione**. MSVC niesprawdzony.

## Sprawdź na Windows (na testowych hasłach)
1. Utworzenie sejfu, restart, złe i dobre hasło.
2. Propozycja zapisu i wypełnienie na prawdziwym formularzu; brak przycisku na innej domenie.
3. Konsola strony po wysłaniu formularza: handler Tauri też dostaje tę wiadomość i powinien ją odrzucić bez wypisywania treści.
4. Blokada po 5 minutach, import i eksport.

## Ograniczenia bezpieczeństwa
- Nie chroni przed złośliwym programem działającym na Twoim koncie (keylogger, odczyt pamięci).
- Klucz i hasła nie są zerowane w pamięci; przechwycone, niezatwierdzone hasło leży w niej do decyzji lub zamknięcia.
- Skrypt na stronie (także wstrzyknięty) widzi wypełnione hasło i może podsunąć fałszywą propozycję zapisu dla własnej domeny. Przy zapisie sprawdź domenę i login.
- Schowek czyszczony po 30 s, ale historia schowka Windows (Win+V) może zachować kopię.
- CSV jest jawnym tekstem.
- Bez hasła głównego sejfu nie da się odzyskać; DPAPI wiąże go też z kontem Windows. Zmiany hasła głównego jeszcze nie ma.
- Nie wykrywa logowań w ramkach, dwuetapowych formularzy ani wysyłki bez zdarzenia `submit`; nie działa przy blokadzie skryptów.
- Zarządzanie jest w panelu bocznym, nie w osobnej karcie, żeby strony nie miały dostępu do komend.
