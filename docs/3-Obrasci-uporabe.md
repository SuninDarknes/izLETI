# 3. Obrasci uporabe

Oznake F-01, F-02 itd. odnose se na [analizu zahtjeva](2-Analiza-zahtjeva.md). Prioriteti zahtjeva navedeni su u odjeljku 2.1.

## 3.1 Dijagram obrazaca uporabe

![Dijagram obrazaca uporabe](./assets/diagrams/3-1-izleti-usecase-UC.svg)

**PlantUML izvor:** [izvor](./puml/3-1-izleti-usecase-UC.puml)

## 3.2 Specifikacije obrazaca uporabe

### UC-01: Prijava

| Element specifikacije | Opis |
| :--- | :--- |
| **Primarni akter** | Korisnik aplikacije (sekundarni: Google OAuth) |
| **Povezani zahtjevi** | F-01, F-02 |
| **Preduvjeti** | Korisnik ima Google račun i nije prijavljen. |
| **Glavni uspješni tok** | 1. Korisnik odabire prijavu Google računom.<br>2. Aplikacija preusmjerava korisnika na Google.<br>3. Korisnik se prijavljuje i dopušta pristup.<br>4. Aplikacija dohvaća korisnikove podatke i uloge te prikazuje funkcionalnosti njegovih uloga. |
| **Alternativni tokovi / Iznimke** | **3a - Korisnik odustaje ili prijava ne uspije:** aplikacija ostaje na početnoj stranici i korisnik ostaje neprijavljen.<br>**4a - Prva prijava:** aplikacija stvara novi korisnički račun s početnom ulogom User. |
| **Posljedice (ishod)** | Korisnik je prijavljen i vidi funkcionalnosti svojih uloga. |

### UC-02: Pretraživanje događaja

| Element specifikacije | Opis |
| :--- | :--- |
| **Primarni akter** | User |
| **Povezani zahtjevi** | F-08 |
| **Preduvjeti** | Nema. |
| **Glavni uspješni tok** | 1. Korisnik otvara popis događaja.<br>2. Unosi filtere (naziv, datum, cijena, mjesto polaska, kategorija, trajanje, slobodna mjesta, vodič) i odabire sortiranje.<br>3. Aplikacija prikazuje događaje koji odgovaraju filterima. |
| **Alternativni tokovi / Iznimke** | **3a - Nema rezultata:** aplikacija javlja da nema događaja za zadane filtere i nudi poništavanje filtera. |
| **Posljedice (ishod)** | Korisnik pronalazi događaje koji ga zanimaju. |

### UC-03: Rezervacija događaja

| Element specifikacije | Opis |
| :--- | :--- |
| **Primarni akter** | User (sekundarni: Guide) |
| **Povezani zahtjevi** | F-09, F-10, F-15, F-20 |
| **Preduvjeti** | Korisnik je prijavljen; događaj je planiran i ima slobodnih mjesta. |
| **Glavni uspješni tok** | 1. Korisnik odabire događaj i otvara obrazac za rezervaciju.<br>2. Unosi broj osoba i po želji bira dostupne dodatne usluge.<br>3. Aplikacija prikazuje vodiče dodijeljene događaju (korisnici s ulogom Guide) s jezicima kojima govore, prosječnom ocjenom i brojem slobodnih mjesta u grupi; korisnik odabire vodiča.<br>4. Predaje rezervaciju.<br>5. Aplikacija provjerava slobodna mjesta na događaju i za odabrane usluge i vodiča.<br>6. Aplikacija sprema rezervaciju u stanju *Pending* i prikazuje potvrdu predaje. |
| **Alternativni tokovi / Iznimke** | **4a - Nema dovoljno mjesta:** aplikacija javlja koliko je mjesta slobodno, ne sprema rezervaciju i korisnik može promijeniti broj osoba ili usluge.<br>**4b - Događaj se popunio u međuvremenu:** aplikacija odbija rezervaciju i javlja da je događaj popunjen.<br>**5a - Odabrani vodič nema mjesta u grupi:** aplikacija javlja grešku i korisnik bira drugog vodiča.<br>**5b - Spremanje nije uspjelo:** aplikacija javlja grešku i ne prikazuje lažnu potvrdu. |
| **Posljedice (ishod)** | Rezervacija je spremljena u stanju *Pending* i povezana s odabranim vodičem, a broj slobodnih mjesta na događaju, u dodatnim uslugama i u vodičevoj grupi je smanjen. Ako su zauzeta sva mjesta, događaj prelazi u stanje *Full*. Potvrda e-poštom šalje se nakon potvrde organizatora (UC-07). |

### UC-04: Pregled i otkazivanje rezervacije

| Element specifikacije | Opis |
| :--- | :--- |
| **Primarni akter** | User |
| **Povezani zahtjevi** | F-11 |
| **Preduvjeti** | Korisnik je prijavljen i ima barem jednu rezervaciju za izlet koji još nije održan. |
| **Glavni uspješni tok** | 1. Korisnik otvara svoje rezervacije.<br>2. Odabire rezervaciju i pregledava status te podatke o izletu i aktivnostima.<br>3. Po potrebi odabire otkazivanje i potvrđuje ga.<br>4. Aplikacija mijenja stanje rezervacije u *Cancelled* i oslobađa mjesta. |
| **Alternativni tokovi / Iznimke** | **2a - Prikaz na karti:** korisnik otvara kartu aktivnosti (UC-10).<br>**3a - Korisnik odustaje od otkazivanja:** rezervacija ostaje nepromijenjena.<br>**4a - Do početka događaja je manje od 24 sata:** aplikacija ne dopušta otkazivanje i upućuje korisnika na organizatora (pravila u [2.4](./2-Analiza-zahtjeva.md#pravila-statusa-rezervacije)). |
| **Posljedice (ishod)** | Korisnik je pregledao rezervaciju ili je rezervacija otkazana. |

### UC-05: Kreiranje aktivnosti

| Element specifikacije | Opis |
| :--- | :--- |
| **Primarni akter** | Organiser (sekundarni: Google Places API) |
| **Povezani zahtjevi** | F-04, F-21 |
| **Preduvjeti** | Korisnik je prijavljen i ima ulogu Organiser. |
| **Glavni uspješni tok** | 1. Organizator otvara izradu aktivnosti.<br>2. Dodaje novu aktivnost (opis, lokacija, kategorija).<br>3. Nude mu se slike vezane za zadanu lokaciju, bira jednu. <br>4. Sprema aktivnost. |
| **Alternativni tokovi / Iznimke** | **2a - Nedostaju podaci aktivnosti:** aplikacija označava neispunjena polja i ne sprema aktivnost.<br>**3a - Ne postoji ni jedna slika koja odgovara odabranoj lokaciji:** Aplikacija postavlja generičku *placeholder* sliku za aktivnost. |
| **Posljedice (ishod)** | Aktivnost je spremljena te se može dodati u izlete. |

### UC-05.5: Kreiranje izleta

| Element specifikacije | Opis |
| :--- | :--- |
| **Primarni akter** | Organiser |
| **Povezani zahtjevi** | F-05 |
| **Preduvjeti** | Korisnik je prijavljen i ima ulogu Organiser. |
| **Glavni uspješni tok** | 1. Organizator otvara izradu izleta.<br>2. Organizator bira aktivnosti od kojih se izlet sastoji te ih poreda u željenom redoslijedu. <br>3. Postavlja ostale parametre izleta (mjesto polaska, trajanje...) <br>4. Sprema izlet. |
| **Alternativni tokovi / Iznimke** | **2a - Ne postoje sve aktivnosti od kojih se izlet sastoji:** aplikacija omogućuje kreiranje novih aktivnosti unutar sučelja za kreiranje izleta. Nakon kreiranja izleta ove aktivnosti se spremaju te se mogu koristiti i u drugim izletima. <br>**4a - Izlet nema nijednu aktivnost:** aplikacija javlja grešku i ne sprema izlet. |
| **Posljedice (ishod)** | Izlet je spremljen s aktivnostima u odabranom redoslijedu i ostalim parametrima. Nove aktivnosti stvorene u koraku 2a spremljene su kao zasebne aktivnosti. Izlet se može odabrati pri kreiranju događaja (UC-06), a sam po sebi nije vidljiv korisnicima dok za njega ne postoji događaj. |

### UC-06: Kreiranje događaja

| Element specifikacije | Opis |
| :--- | :--- |
| **Primarni akter** | Organiser (sekundarni: Guide) |
| **Povezani zahtjevi** | F-06, F-07, F-20 |
| **Preduvjeti** | Korisnik je prijavljen i ima ulogu Organiser. |
| **Glavni uspješni tok** | 1. Organizator bira postojeći izlet ili izrađuje novi (UC-05.5).<br>2. Određuje termin događaja; aplikacija nudi popis korisnika s ulogom Guide i jezicima kojima govore, a organizator dodjeljuje jednog ili više vodiča.<br>3. Unosi kapacitet događaja te dostupne dodatne usluge i njihove kapacitete.<br>4. Bira stanje događaja (*hidden* ili *scheduled*) koje se kasnije može mijenjati.<br>5. Sprema događaj. |
| **Alternativni tokovi / Iznimke** | **2a - Nema slobodnog vodiča u terminu:** aplikacija javlja da vodič nije dostupan i organizator bira drugog vodiča ili termin. |
| **Posljedice (ishod)** | Događaj je spremljen s dodijeljenim vodičima. Vidljiv je korisnicima ako mu je dodijeljeno stanje *scheduled*, a korisnici pri rezervaciji mogu odabrati jednog od dodijeljenih vodiča (UC-03). |

### UC-07: Obrada rezervacije

| Element specifikacije | Opis |
| :--- | :--- |
| **Primarni akter** | Organiser (sekundarni: usluga za slanje e-pošte) |
| **Povezani zahtjevi** | F-12, F-10 |
| **Preduvjeti** | Korisnik je prijavljen i ima ulogu Organiser; postoji rezervacija u stanju *Pending*. |
| **Glavni uspješni tok** | 1. Organizator otvara događaj i njegove rezervacije.<br>2. Odabire rezervaciju.<br>3. Potvrđuje je ili odbija.<br>4. Aplikacija mijenja stanje rezervacije u *Confirmed* ili *Rejected*; kod potvrde šalje korisniku potvrdu e-poštom. |
| **Alternativni tokovi / Iznimke** | **4a - Slanje e-pošte nije uspjelo:** status je promijenjen, a aplikacija bilježi da potvrda nije poslana.<br>**4b - Odbijena rezervacija:** oslobađaju se rezervirana mjesta; ako je događaj bio *Full*, vraća se u *Scheduled*. |
| **Posljedice (ishod)** | Rezervacija je potvrđena ili odbijena, a korisnik vidi novi status te prima obavijest e-poštom. |

### UC-08: Dodjeljivanje korisničkih uloga

| Element specifikacije | Opis |
| :--- | :--- |
| **Primarni akter** | Admin |
| **Povezani zahtjevi** | F-02, F-03 |
| **Preduvjeti** | Korisnik je prijavljen i ima ulogu Admin. |
| **Glavni uspješni tok** | 1. Administrator pretražuje korisnike.<br>2. Odabire korisnika i dodjeljuje mu ili oduzima ulogu.<br>3. Aplikacija sprema promjenu. |
| **Alternativni tokovi / Iznimke** | **1a - Korisnik nije pronađen:** aplikacija prikazuje prazan rezultat.<br>**2a - Admin sam sebi oduzima ulogu Admin:** aplikacija traži potvrdu. |
| **Posljedice (ishod)** | Korisnikove uloge su ažurirane. |

### UC-09: Pregled i izvoz statistike

| Element specifikacije | Opis |
| :--- | :--- |
| **Primarni akter** | Owner |
| **Povezani zahtjevi** | F-13, F-16 |
| **Preduvjeti** | Korisnik je prijavljen i ima ulogu Owner. |
| **Glavni uspješni tok** | 1. Owner otvara stranicu statistike.<br>2. Odabire razdoblje.<br>3. Aplikacija prikazuje broj rezervacija, popunjenost, prihode te najtraženije aktivnosti i dodatne usluge. |
| **Alternativni tokovi / Iznimke** | **3a - Izvoz:** Owner odabire izvoz i preuzima podatke u standardnom formatu (npr. CSV).<br>**3b - Nema podataka za razdoblje:** aplikacija prikazuje prazne vrijednosti uz obavijest. |
| **Posljedice (ishod)** | Prikazana je statistika, a po potrebi preuzeta datoteka s podacima. |

### UC-10: Prikaz lokacija na karti

| Element specifikacije | Opis |
| :--- | :--- |
| **Primarni akter** | User (sekundarni: usluga za prikaz karte) |
| **Povezani zahtjevi** | F-11, F-14 |
| **Preduvjeti** | Korisnik ima rezervaciju za neki događaj. |
| **Glavni uspješni tok** | 1. Korisnik otvara prikaz rezervacije ili izleta.<br>2. Otvara kartu.<br>3. Aplikacija prikazuje aktivnosti i znamenitosti izleta kao oznake te korisnikov položaj. |
| **Alternativni tokovi / Iznimke** | **3a - Korisnik ne dopusti lokaciju:** karta prikazuje samo aktivnosti bez korisnikova položaja. |
| **Posljedice (ishod)** | Prikazane su lokacije na karti. |

### UC-11: Digitalni vodič tijekom izleta

| Element specifikacije | Opis |
| :--- | :--- |
| **Primarni akter** | User (sekundarni: usluga za prikaz karte) |
| **Povezani zahtjevi** | F-14, F-17 |
| **Preduvjeti** | Korisnik ima potvrđenu rezervaciju za događaj koji je u tijeku i koristi aplikaciju na mobilnom uređaju. |
| **Glavni uspješni tok** | 1. Korisnik otvara rezervaciju za izlet u tijeku i dopušta pristup lokaciji.<br>2. Aplikacija prati korisnikovu GPS lokaciju i prikazuje je na karti s aktivnostima izleta.<br>3. Kada korisnik dođe na manje od 50 m od aktivnosti, aplikacija prikazuje njezin naziv, opis i zanimljivosti. |
| **Alternativni tokovi / Iznimke** | **1a - Korisnik ne dopusti lokaciju:** aplikacija prikazuje kartu i popis aktivnosti, a informacije korisnik otvara ručno.<br>**2a - GPS signal nije dostupan:** aplikacija javlja da lokacija trenutno nije poznata i nastavlja kada se signal vrati. |
| **Posljedice (ishod)** | Korisnik dobiva informacije o lokacijama koje posjećuje. |

### UC-12: Recenzije izleta i vodiča

| Element specifikacije | Opis |
| :--- | :--- |
| **Primarni akter** | User (sekundarni: Guide) |
| **Povezani zahtjevi** | F-18, F-19 |
| **Preduvjeti** | Korisnik ima rezervaciju u stanju *Completed*. |
| **Glavni uspješni tok** | 1. Korisnik ocjenjuje izlet. <br> 2. Korisnik ostavlja komentar na izlet. <br> 3. Korisnik ocjenjuje vodiča kojeg je odabrao pri rezervaciji; ocjena se sprema uz tog vodiča. <br> (sva tri koraka su opcionalna)|
| **Alternativni tokovi / Iznimke** | **1a - Korisnik je već ocijenio taj događaj:** aplikacija prikazuje korisnikovu bivšu ocjenu te mu dopušta da ju promijeni. <br>**2a - Korisnik je već ostavio komentar na taj događaj:** aplikacija prikazuje korisnikov bivši komentar te mu dopušta da ga promijeni. <br>**3a - Korisnik je već ocijenio tog vodiča za taj događaj:** aplikacija prikazuje korisnikovu bivšu ocjenu te mu dopušta da ju promijeni.|
| **Posljedice (ishod)** | Mijenjaju se prosječne ocjene izleta i vodiča. Pri rezervaciji budućih događaja vezanih za isti izlet vidi se komentar, a uz vodiča njegova nova prosječna ocjena (UC-03). |

## 3.3 Provjera dosljednosti obrazaca uporabe

Povezivanje zahtjev - obrazac uporabe - ispitivanje održava se samo u [tablici sljedivosti zahtjeva](2-Analiza-zahtjeva.md#26-sljedivost-zahtjeva).

Provjera je provedena 14. 12. 2026. nad specifikacijama iz 3.2, zahtjevima iz poglavlja 2 i dijagramom iz 3.1.

| Provjera | Postupak | Rezultat | Poduzeta radnja |
| --- | --- | --- | --- |
| Svaki obrazac uporabe ima zahtjev | Za svaki od 13 obrazaca (UC-01 – UC-12 i UC-05.5) provjereno je postoji li svaki zahtjev iz retka *Povezani zahtjevi* u 2.1. | 13/13 obrazaca povezano je s postojećim zahtjevima; nema poveznica na nepostojeće zahtjeve. | — |
| Svaki funkcijski zahtjev ima obrazac | Za svaki od 21 funkcijskog zahtjeva (F-01 – F-21) traženo je barem jedno pojavljivanje u obrascima. | 21/21 zahtjeva pokriveno je barem jednim obrascem. | — |
| Sljedivost u 2.6 odgovara obrascima | Uspoređeni su stupac *Obrazac uporabe* u [2.6](./2-Analiza-zahtjeva.md#26-sljedivost-zahtjeva) i retci *Povezani zahtjevi*. | 1 nesklad: F-20 (odabir vodiča) u 2.6 je bio vezan samo uz UC-03, a dodjela vodiča događaju je u UC-06. | F-20 je u 2.6 vezan uz UC-03 i UC-06. |
| Akteri odgovaraju ulogama iz 2.3 | Svaki primarni i sekundarni akter iz specifikacija uspoređen je s A-01 – A-09. | Svi akteri postoje u 2.3. Vanjski sustavi A-07, A-08 i A-09 bili su samo na dijagramu, ali ne i u specifikacijama UC-05, UC-07, UC-10 i UC-11. Guide (A-06) bio je naveden kao primarni akter u UC-06 i UC-12, iako u njima ne pokreće nikakvu radnju. | Sekundarni akteri upisani su u UC-05, UC-07, UC-10 i UC-11. Guide je sekundarni akter u UC-03, UC-06 i UC-12, a njegova uloga opisana je u koracima tih obrazaca. |
| Potpunost specifikacija | Provjereno je ima li svaki obrazac svih 6 elemenata specifikacije. | 12/13 je bilo potpuno; UC-05.5 nije imao *Posljedice (ishod)*. | Posljedice dodane u UC-05.5. |
| Obrasci na dijagramu | Uspoređeni su obrasci na dijagramu 3.1 s obrascima u 3.2. | Svih 13 obrazaca nalazi se na dijagramu. | Na dijagramu je Guide prebačen među sekundarne aktere (UC-03, UC-06, UC-12). |
| Dosljednost stanja | Stanja spomenuta u obrascima uspoređena su s [pravilima statusa rezervacije](./2-Analiza-zahtjeva.md#pravila-statusa-rezervacije) i dijagramom stanja događaja (4.4.2). | Obrasci su opisivali stanja neodređeno („početni status”, „pravila otkazivanja još nisu definirana”). | UC-03, UC-04, UC-07 i UC-12 sada navode konkretna stanja (*Pending*, *Confirmed*, *Rejected*, *Cancelled*, *Completed*) i rok otkazivanja od 24 sata. |
