# GeoGuesser Polska

GeoGuesser Polska to przeglądarkowa gra geograficzna stworzona w Next.js. W każdej z pięciu rund aplikacja losuje miasto w Polsce, a gracz zaznacza na mapie miejsce, w którym według niego znajduje się to miasto.

Po każdym strzale aplikacja:

- sprawdza współrzędne kliknięcia,
- pokazuje poprawną lokalizację miasta,
- oblicza odległość od celu,
- przyznaje punkty od 0 do 5000 za rundę,
- zapisuje wynik po zakończeniu całej gry.

Łączny wynik gry może wynosić maksymalnie 25 000 punktów. Wyniki zakończonych gier są pobierane do rankingu Top 20.

## Technologie

- Next.js 16 — App Router i endpointy API
- React 19
- TypeScript
- Tailwind CSS
- Leaflet i React Leaflet
- Supabase REST API — losowanie miast i zapisywanie wyników
- kafelki mapowe CARTO

## Jak działa gra

1. Użytkownik wpisuje nick na stronie głównej.
2. Aplikacja przenosi go do strony gry i rozpoczyna nową sesję.
3. Serwer losuje pierwsze miasto za pomocą funkcji RPC Supabase.
4. Użytkownik klika obszar Polski na mapie i zatwierdza strzał.
5. Serwer porównuje współrzędne strzału ze współrzędnymi celu przy użyciu wzoru Haversine.
6. Liczba punktów jest obliczana według wzoru:

   ```text
   punkty = 5000 * exp(-odległość_km / 150)
   ```

7. Po potwierdzeniu wyniku użytkownik przechodzi do kolejnej rundy.
8. Po piątej rundzie wynik jest zapisywany w Supabase.
9. Strona główna pobiera ranking ukończonych gier i pozwala rozwijać wyniki rund.

Stan aktywnej gry jest przechowywany w pamięci serwera. Po restarcie aplikacji lub przebudzeniu niewspółdzielonej instancji serwera stan nie będzie już dostępny.

## Wymagania

- Node.js 20 lub nowszy
- npm
- projekt Supabase z funkcją RPC losującą miasto
- opcjonalnie klucz API do kafelków CARTO

## Instalacja i uruchomienie

1. Sklonuj repozytorium i przejdź do katalogu projektu:

   ```bash
   git clone https://github.com/Veresek/geoguesser.git
   cd geoguesser
   ```

2. Zainstaluj zależności:

   ```bash
   npm install
   ```

3. Utwórz plik `.env.local` na podstawie `.env.example`:

   ```bash
   cp .env.example .env.local
   ```

4. Uzupełnij zmienne środowiskowe opisane poniżej.

5. Uruchom aplikację w trybie deweloperskim:

   ```bash
   npm run dev
   ```

6. Otwórz `http://localhost:3000`.

Wersję produkcyjną można zbudować i uruchomić poleceniami:

```bash
npm run build
npm start
```

Kontrola jakości:

```bash
npm run lint
```

## Konfiguracja środowiska

| Zmienna | Opis |
| --- | --- |
| `GET_RANDOM_COUNTRY` | Pełny adres REST lub RPC Supabase zwracający losowe miasto wraz z nazwą i współrzędnymi `city`, `lat`, `lng`. |
| `SUPABASE_API_KEY` | Klucz API do Supabase używany przez REST API. |
| `CARTO_API_KEY` | Klucz do płatnych/usługowych kafelków CARTO. |
| `SUPABASE_URL` | Kody REST do zapisu i rankingu wyznaczają także origin z `GET_RANDOM_COUNTRY`. |

Można także użyć alternatywnych nazw klucza z kodu aplikacji:

- `NEXT_PUBLIC_SUPABASE_API_KEY`
- `SUPABASE_ANON_KEY`

Przykładowy plik konfiguracyjny:

```dotenv
CARTO_API_KEY=plik-api-carto
GET_RANDOM_COUNTRY=https://twoj-projekt.supabase.co/rest/v1/rpc/nazwa_funkcji
SUPABASE_API_KEY=twoj-klucz-api
```

### Funkcja losująca miasto

`GET_RANDOM_COUNTRY` musi wskazywać na Supabase RPC lub endpoint zwracający jeden rekord albo tablicę rekordów z polami:

```json
{
  "city": "Warszawa",
  "lat": 52.2297,
  "lng": 21.0122
}
```

Dodatkowe pola, np. `id` i `admin_name`, są obsługiwane, ale nie są wymagane do działania gry. Rekordy bez tekstowej nazwy miasta albo wartości liczbowych `lat` i `lng` są pomijane.

## Struktura projektu

```text
src/
├── app/
│   ├── page.tsx                 # strona startowa i ranking
│   ├── game/page.tsx            # strona gry
│   └── api/
│       ├── game/route.ts        # tworzenie gry
│       ├── game/round/route.ts  # losowanie kolejnej rundy
│       ├── game/complete/route.ts
│       ├── guess/route.ts       # sprawdzanie strzału
│       └── leaderboard/route.ts
├── components/
│   ├── StartScreen.tsx          # formularz, ranking i lista rund
│   ├── PolandMap.tsx            # mapa, znaczniki i podsumowanie
│   └── PolandMapWrapper.tsx     # dynamiczne ładowanie Leaflet po stronie klienta
├── data/
│   └── poland-outline.json      # kontur Polski
└── lib/
    ├── game-server.ts           # stan gry i obliczanie wyniku
    ├── game-types.ts            # wspólne typy gry
    ├── random-cities.ts         # pobieranie i deduplikacja miast
    └── supabase-rest.ts         # konfiguracja REST Supabase
```

## Opis tabel Supabase

Projekt używa dwóch tabel bazy danych:

- `games` — jedna główna tabela dla każdej ukończonej lub rozpoczynanej gry,
- `rounds` — osobny rekord dla wyniku każdej rundy.

Tabela `rounds` powinna być powiązana z `games` relacją wielu rekordów do jednej gry przez `game_id`.

### Tabela `games`

| Kolumna | Typ sugerowany | Opis |
| --- | --- | --- |
| `id` | `bigint` lub `text` | Unikalny identyfikator gry zwracany przez Supabase. |
| `username` | `text` | Nick gracza. Kod aplikacji ogranicza go do 24 znaków podczas zapisu. |
| `points` | `integer` | Suma punktów ze wszystkich pięciu rund. |
| `is_finished` | `boolean` | Czy gra została ukończona. Ranking pobiera tylko wartość `true`. |

Przy tworzeniu gry rekord zawiera początkowo `is_finished = false`, ponieważ rundy mogą być jeszcze rozgrywane. Po zapisaniu wszystkich rund aplikacja wykonuje `PATCH` i zmienia wartość na `true`.

Przykładowy schemat:

```sql
create table public.games (
  id bigint generated by default as identity primary key,
  username text not null,
  points integer not null,
  is_finished boolean not null default false
);
```

Przykładowy rekord:

```json
{
  "id": 42,
  "username": "MapaMistrz",
  "points": 18750,
  "is_finished": true
}
```

### Tabela `rounds`

| Kolumna | Typ sugerowany | Opis |
| --- | --- | --- |
| `id` | `bigint` lub `text` | Opcjonalny identyfikator rekordu rundy. API rankingu sortuje rundy po `id`. |
| `game_id` | identyczny typ jak `games.id` | Odwołanie do gry z tabeli `games`. |
| `city_name` | `text` | Nazwa miasta losowanego w tej rundzie. |
| `points` | `integer` | Punkty zdobyte w tej rundzie, od 0 do 5000. |

Przykładowy schemat:

```sql
create table public.rounds (
  id bigint generated by default as identity primary key,
  game_id bigint not null references public.games(id) on delete cascade,
  city_name text not null,
  points integer not null
);
```

Przykładowe rekordy jednej gry:

```json
[
  { "game_id": 42, "city_name": "Warszawa", "points": 4800 },
  { "game_id": 42, "city_name": "Gdańsk", "points": 3900 },
  { "game_id": 42, "city_name": "Kraków", "points": 3200 },
  { "game_id": 42, "city_name": "Wrocław", "points": 4300 },
  { "game_id": 42, "city_name": "Poznań", "points": 2550 }
]
```

### Uprawnienia Supabase

Aplikacja korzysta z REST API po stronie serwera. Projekt musi mieć skonfigurowane uprawnienia dla tabel i sekwencji:

```sql
grant usage, select on all sequences in schema public to service_role;
grant select, insert, update on table public.games to service_role;
grant select, insert on table public.rounds to service_role;
```

Dla odczytu rankingu aplikacja również korzysta z klucza API po stronie serwera i pobiera tabele `games` oraz `rounds`. Jeśli ranking nie działa, sprawdź uprawnienia `SELECT` dla roli `service_role`.

Jeśli kolumny lub nazwy tabel są inne niż opisane w tym README, należy dostosować endpointy REST i kod w:

- `src/app/api/game/complete/route.ts`
- `src/app/api/leaderboard/route.ts`
- `src/lib/supabase-rest.ts`

## Endpointy API

| Metoda i ścieżka | Opis |
| --- | --- |
| `POST /api/game` | Tworzy grę i losuje pierwsze miasto. |
| `POST /api/game/round` | Losuje i zwraca miasto dla kolejnej rundy. |
| `POST /api/guess` | Sprawdza strzał i zwraca odległość oraz punkty. |
| `POST /api/game/complete` | Zapisuje rundy i wyniki gry w Supabase. |
| `GET /api/leaderboard` | Zwraca 20 najlepszych ukończonych gier i ich rundy. |
