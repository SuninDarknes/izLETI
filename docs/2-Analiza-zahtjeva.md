# 2. Analiza zahtjeva

## 2.1 Funkcijski zahtjevi

### Prijava i korisničke uloge

| ID | Opis | Prioritet | Izvor | Kriteriji prihvaćanja |
| --- | --- | --- | --- | --- |
| F-01 | Prijava putem Google računa (OAuth). | Visok | Dogovor tima | Korisnik se prijavljuje Google računom i nakon uspješne prijave vidi funkcionalnosti svojih uloga; odustajanjem od prijave ostaje neprijavljen. |
| F-02 | Korisnik može imati više uloga, a dostupne funkcionalnosti ovise o njegovim ulogama. | Visok | Projektni zadatak | Korisniku s više uloga dostupne su funkcionalnosti svih njegovih uloga; stranice drugih uloga nisu mu dostupne. |
| F-03 | Admin može pretraživati korisnike te im dodjeljivati i oduzimati uloge. | Srednji | Dogovor tima | Admin pronalazi korisnika, dodaje mu ili oduzima ulogu, a promjena vrijedi pri sljedećem zahtjevu tog korisnika. |

### Aktivnosti, izleti i događaji

| ID | Opis | Prioritet | Izvor | Kriteriji prihvaćanja |
| --- | --- | --- | --- | --- |
| F-04 | Organiser može dodati aktivnost s opisom, lokacijom i kategorijom. | Visok | Projektni zadatak | Spremljena aktivnost ima opis, lokaciju i kategoriju te se može odabrati pri izradi izleta. |
| F-05 | Organiser može sastaviti izlet od jedne ili više aktivnosti u određenom redoslijedu. Može koristiti i već postojeće aktivnosti. | Visok | Dogovor tima | Spremljeni izlet prikazuje aktivnosti zadanim redoslijedom; ista aktivnost može biti dio više izleta. |
| F-06 | Organiser može napraviti događaj na temelju novog ili postojećeg izleta. Događaj ima termin, dostupne dodatke i dodijeljenog jednog ili više vodiča. | Visok | Projektni zadatak | Spremljeni događaj ima izlet, termin, dodatke i vodiče te se prikazuje u popisu događaja. |
| F-07 | Organiser određuje broj slobodnih mjesta na događaju i za dodatne usluge. | Visok | Projektni zadatak | Uz događaj i svaku dodatnu uslugu prikazuje se uneseni kapacitet i broj slobodnih mjesta. |
| F-21 | Aktivnosti se pridružuju slike na temelju lokacije i Google Places API-ja. | Vrlo nizak | Dogovor tima | Prilikom izrade aktivnosti na temelju odabrane lokacije nude se slike koje se mogu pridružiti aktivnosti. Organizator bira sliku te je ona vidljiva prilikom rezervacije događaja i na digitalnom vodiču. | 

### Pregled i rezervacije

| ID | Opis | Prioritet | Izvor | Kriteriji prihvaćanja |
| --- | --- | --- | --- | --- |
| F-08 | User može pregledavati, pretraživati i sortirati događaje prema parametrima poput naziva, datuma, cijene, mjesta polaska, kategorije, trajanja, broja slobodnih mjesta i vodiča. | Visok | Projektni zadatak | Odabirom filtera i sortiranja prikazuju se samo događaji koji im odgovaraju, zadanim redoslijedom. |
| F-09 | User može rezervirati događaj za određeni broj osoba i odabrati dostupne dodatne usluge, npr. prijevoz ili najam opreme. | Visok | Projektni zadatak | Nakon predaje rezervacija je spremljena s brojem osoba, odabranim uslugama i početnim statusom te je vidljiva u korisnikovim rezervacijama. |
| F-10 | Korisnik prima potvrdu rezervacije e-poštom. | Srednji | Projektni zadatak | Nakon potvrde rezervacije korisnik na svoju adresu e-pošte prima poruku s osnovnim podacima o događaju i rezervaciji. |
| F-11 | User može pregledavati svoje rezervacije, njihov status, podatke o izletu i aktivnosti na karti te otkazati rezervaciju. | Visok | Projektni zadatak | Korisnik vidi samo svoje rezervacije sa statusom i podacima o izletu; otkazana rezervacija dobiva status otkazane i oslobađa mjesta. |
| F-12 | Organiser može pregledavati i pretraživati događaje i njihove rezervacije te potvrditi ili odbiti rezervaciju. | Visok | Projektni zadatak | Organiser mijenja status rezervacije u potvrđenu ili odbijenu, a novi status vidi i korisnik. |
| F-15 | Sustav automatski vodi računa o raspoloživom kapacitetu i onemogućuje rezervacije nakon popunjavanja događaja ili dodatne usluge. | Visok | Projektni zadatak | Rezervacija koja bi premašila broj slobodnih mjesta odbija se s porukom, a popunjeni događaj nije moguće rezervirati. |

### Statistika, karta i digitalni vodič

| ID | Opis | Prioritet | Izvor | Kriteriji prihvaćanja |
| --- | --- | --- | --- | --- |
| F-13 | Owner može pregledavati statistiku broja rezervacija, popunjenosti izleta, prihoda, najtraženijih aktivnosti i dodatnih usluga. | Srednji | Projektni zadatak | Stranica statistike prikazuje navedene podatke za odabrano razdoblje, usklađene s podacima u bazi. |
| F-14 | Prikaz korisnikove lokacije te lokacija aktivnosti i znamenitosti na karti. | Srednji | Projektni zadatak | Karta prikazuje aktivnosti izleta kao oznake; ako korisnik dopusti geolokaciju, prikazuje se i njegov položaj. |
| F-16 | Owner može izvesti odabrane statističke podatke u standardnom formatu (npr. CSV). | Nizak | Projektni zadatak | Preuzeta datoteka otvara se u programu za tablice i sadrži iste podatke kao prikaz statistike. |
| F-17 | Tijekom izleta aplikacija na mobilnom uređaju prema GPS lokaciji prepoznaje blizinu aktivnosti izleta i prikazuje osnovne informacije o njoj. | Srednji | Projektni zadatak | Kada je korisnik unutar zadanog radijusa od aktivnosti izleta, prikazuju se njezin naziv, opis i zanimljivosti. |

### Recenzije vodiča i izleta

| ID | Opis | Prioritet | Izvor | Kriteriji prihvaćanja |
| --- | --- | --- | --- | --- |
| F-18 | Korisnik može ostaviti ocjenu i komentar za izlet nakon što je izlet završio. Prilikom pretraživanja događaja vidljiva je prosječna ocjena i komentari. | Nizak | Dogovor tima | Korisnik može ostaviti recenziju nakon što je događaj završio. Recenzija se povezuje s izletom iz kojeg je napravljen događaj te se prikazuje na budućim događajima koji su stvoreni iz istog izleta. Prosječna ocjena je vidljiva u statistici. |
| F-19 | Korisnik može ostaviti ocjenu za vodiča koji mu je dodijeljen na događaju nakon što je izlet završio. Prilikom rezervacije događaja vidljiva je prosječna ocjena dostupnih vodiča. | Nizak | Dogovor tima | Korisnik može ostaviti ocjenu za vodiča koji je odabran za događaj nakon što događaj završi. Prosječna ocjena je vidljiva u statistici. |
| F-20 | Korisnik može odabrati vodiča kojega želi na osnovi njegove prosječne ocjene te jezika koje govori. | Nizak | Dogovor tima | Prilikom rezervacije događaja korisnik bira vodiča. Uz ime vodiča piše i jezik kojim govori te njegova prosječna ocjena. Vodič ima ograničen broj polaznika u svojoj grupi. |

## 2.2 Nefunkcijski zahtjevi

| ID | Opis | Prioritet | Izvor | Način provjere |
| --- | --- | --- | --- | --- |
| NF-02 | Sučelje treba biti responzivno na računalima, tabletima i mobilnim uređajima. | Srednji | Projektni zadatak | Glavni tijekovi (pretraživanje, rezervacija, karta, digitalni vodič) ispravno se prikazuju na širinama 360 px, 768 px i 1366 px: nema vodoravnog pomicanja stranice, a sve kontrole su vidljive i dostupne. Provjera alatom za uređaje u pregledniku (DevTools). |
| NF-03 | Aplikacija treba podržavati istovremeni rad više korisnika. | Srednji | Projektni zadatak | Ispitni scenarij: 20 istovremenih zahtjeva za rezervaciju zadnjih 5 slobodnih mjesta događaja. Zbroj osoba u spremljenim rezervacijama (stanja *Pending* i *Confirmed*) nikad ne prelazi kapacitet događaja; višak zahtjeva odbija se porukom o popunjenosti. |
| NF-04 | Stranice se moraju učitavati dovoljno brzo za normalan rad. | Srednji | Dogovor tima | Uz 20 istovremenih korisnika i bazu s barem 1000 događaja, 95 % zahtjeva za popis događaja (`/events`) i detalje događaja vraća odgovor poslužitelja za manje od 1 s. Mjeri se alatom za opterećenje (npr. `autocannon`) na produkcijskom poslužitelju. |
| NF-05 | Podaci i sesije korisnika moraju biti zaštićeni. | Visok | Dogovor tima | Sav promet ide preko HTTPS-a (HTTP se preusmjerava, 301). Kolačić sesije ima oznake `HttpOnly`, `Secure` i `SameSite=Lax`. Svaki zahtjev na zaštićenu rutu bez odgovarajuće uloge vraća 403 ili preusmjerenje na prijavu (provjera za svaku rutu iz tablice ruta). Svi SQL upiti su parametrizirani. |
| NF-06 | Aplikacija mora biti dostupna i nakon pogreške ili neuspjele objave nove inačice. | Srednji | Dogovor tima | `/health` vraća 200 dok su aplikacija i baza dostupne. Nakon pada spremnik se sam ponovno pokreće za manje od 1 min. Neuspjela objava vraća prethodnu inačicu. Prije svake objave radi se sigurnosna kopija baze. |
| NF-07 | Aplikacija mora raditi u uobičajenim preglednicima. | Nizak | Dogovor tima | Glavni tijekovi rade u posljednjim inačicama preglednika Chrome, Firefox, Edge i Safari (iOS) bez grešaka u konzoli. |

## 2.3 Dionici i akteri

| ID aktera | Uloga | Relevantni zahtjevi |
| --- | --- | --- |
| A-01 | User - pregled i rezervacija događaja | F-08, F-09, F-10, F-11, F-14, F-17, F-18 |
| A-02 | Organiser - upravljanje aktivnostima, izletima, događajima i rezervacijama | F-04, F-05, F-06, F-07, F-12 |
| A-03 | Admin - upravljanje korisničkim ulogama | F-03 |
| A-04 | Owner - pregled i izvoz statistike | F-13, F-16 |
| A-05 | Google OAuth - vanjski sustav za prijavu (sekundarni akter) | F-01 |
| A-06 | Guide - korisnik s ulogom Guide. Sekundarni akter: organizator ga dodjeljuje događaju (UC-06), korisnik ga bira pri rezervaciji (UC-03) i ocjenjuje nakon izleta (UC-12). Nema zasebnih funkcija u aplikaciji. | F-06, F-19, F-20 |
| A-07 | Google Places API - vanjski sustav za pridruživanje slika lokaciji | F-21 |
| A-08 | Usluga za slanje e-pošte | F-10 |
| A-09 | Usluga za prikaz karte | F-17 |

## 2.4 Ograničenja i pretpostavke

| ID | Tip | Opis ograničenja ili pretpostavke | Izvor | Posljedica / provjera |
| --- | --- | --- | --- | --- |
| C-01 | Ograničenje | Prijava isključivo putem Google OAutha; nema lokalnih lozinki. | Dogovor tima | Nema registracije ni oporavka lozinke; uloge se vežu uz Google račun. |
| C-02 | Ograničenje | Tehnologije: PostgreSQL, TypeScript, Node.js, Express, EJS, Bootstrap. | Dogovor tima |  |
| C-03 | Ograničenje | Digitalni vodič je dio web aplikacije. | Projektni zadatak | Web aplikacija radi na mobilnom uređaju te dobavlja GPS lokaciju korisnika prilikom korištenja digitalnog vodiča. |
| C-04 | Ograničenje | Pristup bazi isključivo kroz sučelje koje pruža [model podataka](/src/model/) | Ni jedan drugi dio aplikacije ne smije raditi upite na bazu. Manja međuovisnost. |
| AS-01 | Pretpostavka | Svaka aktivnost ima valjane koordinate. | Procjena tima | Provjeriti pri unosu aktivnosti. |
| AS-02 | Pretpostavka | Korisnik na izletu dopušta pristup lokaciji i ima mobilnu vezu. | Procjena tima | Ako geolokacija nije dopuštena, prikazati kartu i popis aktivnosti bez automatskog prepoznavanja blizine. |
| AS-03 | Pretpostavka | Karta će koristiti OpenStreetMap i Leaflet. | Procjena tima | Nije konačno potvrđeno; potvrditi prije izrade F-14. |

### Pravila statusa rezervacije

Rezervacija u stanju *Pending* ili *Confirmed* zauzima mjesta na događaju i u odabranim dodatnim uslugama. Stanja *Rejected*, *Cancelled* i *Completed* ne zauzimaju mjesta.

| Iz stanja | U stanje | Okidač | Tko | Posljedica |
| --- | --- | --- | --- | --- |
| — | *Pending* | Korisnik predaje rezervaciju (UC-03), uz dovoljno slobodnih mjesta | User | Zauzimaju se mjesta; ako su popunjena sva mjesta, događaj prelazi u *Full*. |
| *Pending* | *Confirmed* | Organizator potvrđuje rezervaciju (UC-07) | Organiser | Korisniku se šalje potvrda e-poštom (F-10). |
| *Pending* | *Rejected* | Organizator odbija rezervaciju (UC-07) | Organiser | Mjesta se oslobađaju; popunjeni događaj vraća se u *Scheduled*. |
| *Pending*, *Confirmed* | *Cancelled* | Korisnik otkazuje najkasnije 24 sata prije početka događaja (UC-04) | User | Mjesta se oslobađaju; popunjeni događaj vraća se u *Scheduled*. |
| *Pending*, *Confirmed* | *Cancelled* | Organizator otkazuje događaj | Organiser | Sve aktivne rezervacije događaja prelaze u *Cancelled*. |
| *Confirmed* | *Completed* | Događaj je završio | Sustav | Korisnik može ocijeniti izlet i vodiča (UC-12). |
| *Pending* | *Rejected* | Događaj je počeo, a rezervacija nije potvrđena | Sustav | Rezervacija se više ne može potvrditi. |

*Rejected*, *Cancelled* i *Completed* su završna stanja. Manje od 24 sata prije početka korisnik ne može otkazati rezervaciju, nego se mora javiti organizatoru.

![Dijagram stanja rezervacije](./assets/diagrams/2-4-izleti-reservation-SM.svg)

**Slika 2.1. Dijagram stanja rezervacije**  
**PlantUML izvor:** [izvor](./puml/2-4-izleti-reservation-SM.puml)

### Riješena pitanja

| Pitanje | Odluka |
| --- | --- |
| Pravila otkazivanja i prijelazi između statusa rezervacije | Definirani u tablici iznad. |
| Format izvoza statistike | CSV (F-16), implementirano u `/dashboard/export`. |
| Radijus za prepoznavanje blizine aktivnosti (F-17) | 50 m od koordinata aktivnosti. |
| Evidencija ostalih resursa organizatora | Izvan opsega: aplikacija vodi samo vodiče i dodatne usluge s kapacitetom. |

## 2.5 Značajne promjene zahtjeva

| Datum | ID zahtjeva | Promjena i razlog | Dogovoreno s / dokaz |
| --- | --- | --- | --- |
| 2.11.2026. | F-15, F-16, F-17 | Dodani zahtjevi iz projektnog zadatka koji su bili navedeni samo kao otvorena pitanja (kapacitet, izvoz statistike, GPS digitalni vodič). | Projektni zadatak |
| 2.11.2026. | Svi | Dodani prioriteti, izvori i kriteriji prihvaćanja. | Predložak dokumentacije kolegija |
| 18.11.2026. | NF-01 | Uklonjen NF-01 jer je uspostavljeno da je ekvivalentan F-02. | Dogovor tima |
| 18.11.2026. | F-18, F-19, F-20 | Dodani funkcijski zahtjevi vezani za recenzije izleta i vodiča. | Dogovor tima |
| 18.11.2026. | F-21 | Dodan funkcijski zahtjev za dobavljanje slika uz pomoć Google Places API-ja. | Dogovor tima |
| 14.12.2026. | NF-02 – NF-07 | Nefunkcijskim zahtjevima dodane mjerljive vrijednosti; dodani NF-04 (performanse), NF-05 (sigurnost), NF-06 (dostupnost) i NF-07 (preglednici). | Povratna informacija nastavnika |
| 14.12.2026. | F-11, F-12, F-17 | Zatvorena otvorena pitanja: pravila i prijelazi statusa rezervacije, rok otkazivanja, radijus blizine. | Povratna informacija nastavnika |

## 2.6 Sljedivost zahtjeva

| ID zahtjeva | Obrazac uporabe | Arhitekturna realizacija | Stanje | Ispitivanje ili provjera |
| --- | --- | --- | --- | --- |
| F-01 | UC-01 | `auth.routes.ts` | Implementirano | [Ručno ispitano](./5.-Ispitivanje.md#524-sustavski-testovi-web-aplikacije) |
| F-02 | UC-01, UC-08 | `users.model.ts` | Implementirano | [Ručno ispitano](./5.-Ispitivanje.md#524-sustavski-testovi-web-aplikacije) |
| F-03 | UC-08 | `/admin` | Implementirano | [Ručno ispitano](./5.-Ispitivanje.md#524-sustavski-testovi-web-aplikacije) |
| F-04 | UC-05 | `activities.routes.ts`, `activities.model.ts` | Implementirano | [testovi](/tests/modeli.test.cjs), [Ručno ispitano](./5.-Ispitivanje.md#524-sustavski-testovi-web-aplikacije) |
| F-05 | UC-05.5 | `trips.routes.ts` | Nije implementirano | *na čekanju* |
| F-06 | UC-06 | `events.routes.ts` | Nije implementirano | *na čekanju* |
| F-07 | UC-06 | `events.routes.ts` | Nije implementirano | *na čekanju* |
| F-08 | UC-02 | `events.routes.ts` (`/events`) | Djelomično implementirano - hardkodirani frontend | *na čekanju* |
| F-09 | UC-03 | `events.routes.ts` (`/events/:id/reserve`) | Nije implementirano | *na čekanju* |
| F-10 | UC-03, UC-07 | *na čekanju* (slanje e-pošte) | Nije implementirano | *na čekanju* |
| F-11 | UC-04, UC-10 | `reservations.routes.ts` | Nije implementirano | *na čekanju* |
| F-12 | UC-07 | `reservations.routes.ts` | Nije implementirano | *na čekanju* |
| F-13 | UC-09 | `/dashboard` | Nije implementirano | *na čekanju* |
| F-14 | UC-10, UC-11 | *na čekanju* (karta) | Nije implementirano | *na čekanju* |
| F-15 | UC-03 | *na čekanju* (provjera slobodnih mjesta) | Nije implementirano | *na čekanju* |
| F-16 | UC-09 | `/dashboard` | Nije implementirano | *na čekanju* |
| F-17 | UC-11 | *na čekanju* (digitalni vodič) | Nije implementirano | *na čekanju* |
| F-18 | UC-12 | `reservations.routes.ts` (`/reservations/:id/rate-event`)| Nije implementirano | *na čekanju* |
| F-19 | UC-12 | `reservations.routes.ts` (`/reservations/:id/rate-guide`)| Nije implementirano | *na čekanju* |
| F-20 | UC-03, UC-06 | `events.routes.ts` (`/events/:id/reserve`) | Nije implementirano | *na čekanju* |
| F-21 | UC-05 | `activities.routes.ts` | Nije implementirano | *na čekanju* |

## 2.7 Pregled zahtjeva

| Kontrolna točka | Povratna informacija ili nalaz | Odluka o zahtjevu ili opsegu |
| --- | --- | --- |
| Iteracija 1 |  | Implementirani zahtjevi: F-01, F-02, F-03, F-04, djelomično implementirani F-08  |
| Demo 2 |  |  |
| Završni pregled |  |  |
