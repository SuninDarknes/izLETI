CREATE TABLE Users
(
  id INT GENERATED ALWAYS AS IDENTITY,
  email VARCHAR(255) NOT NULL,
  googleId VARCHAR(255) NOT NULL,
  phone VARCHAR(20),
  createdAt TIMESTAMP NOT NULL,
  username VARCHAR(100) NOT NULL,
  active BOOLEAN NOT NULL,
  firstname VARCHAR(100),
  lastname VARCHAR(100),
  picture TEXT,
  locale VARCHAR(20),
  emailverified BOOLEAN NOT NULL DEFAULT FALSE,
  PRIMARY KEY (id),
  UNIQUE (email),
  UNIQUE (googleId)
);

CREATE TABLE Roles
(
  id INT GENERATED ALWAYS AS IDENTITY,
  name VARCHAR(50) NOT NULL,
  PRIMARY KEY (id),
  UNIQUE (name)
);

CREATE TABLE Trips
(
  id INT GENERATED ALWAYS AS IDENTITY,
  name VARCHAR(150) NOT NULL,
  description VARCHAR(1000) NOT NULL,
  durationMinutes INT,
  meetingPointLatitude NUMERIC(9,6) NOT NULL,
  meetingPointLongitude NUMERIC(9,6) NOT NULL,
  maxParticipants INT NOT NULL,
  basePrice NUMERIC(10,2) NOT NULL,
  createdAt TIMESTAMP NOT NULL,
  active BOOLEAN NOT NULL,
  PRIMARY KEY (id),
  CHECK (maxParticipants > 0),
  CHECK (basePrice >= 0)
);

CREATE TABLE EventStates
(
  id INT GENERATED ALWAYS AS IDENTITY,
  name VARCHAR(50) NOT NULL,
  PRIMARY KEY (id),
  UNIQUE (name)
);

CREATE TABLE Events
(
  id INT GENERATED ALWAYS AS IDENTITY,
  startDatetime TIMESTAMP NOT NULL,
  capacity INT NOT NULL CHECK(capacity > 0),
  tripId INT NOT NULL,
  stateId INT NOT NULL,
  PRIMARY KEY (id),
  FOREIGN KEY (tripId) REFERENCES Trips(id),
  FOREIGN KEY (stateId) REFERENCES EventStates(id)
);

CREATE TABLE ActivityCategories
(
  id INT GENERATED ALWAYS AS IDENTITY,
  name VARCHAR(50) NOT NULL,
  active BOOLEAN NOT NULL,
  PRIMARY KEY (id)
);
CREATE UNIQUE INDEX uq_activitycategories_active_name ON ActivityCategories(name) WHERE active;

CREATE TABLE Activities
(
  id INT GENERATED ALWAYS AS IDENTITY,
  name VARCHAR(150) NOT NULL,
  description VARCHAR(1000) NOT NULL,
  locationName VARCHAR(150) NOT NULL,
  latitude NUMERIC(9,6) NOT NULL,
  longitude NUMERIC(9,6) NOT NULL,
  durationMinutes INT,
  categoryId INT NOT NULL,
  active BOOLEAN NOT NULL,
  PRIMARY KEY (id),
  FOREIGN KEY (categoryId) REFERENCES ActivityCategories(id)
);

CREATE TABLE Addons
(
  id INT GENERATED ALWAYS AS IDENTITY,
  name VARCHAR(100) NOT NULL,
  defaultPrice NUMERIC(10,2) NOT NULL,
  active BOOLEAN NOT NULL,
  PRIMARY KEY (id)
);

CREATE TABLE ReservationStates
(
  id INT GENERATED ALWAYS AS IDENTITY,
  name VARCHAR(50) NOT NULL,
  PRIMARY KEY (id),
  UNIQUE (name)
);

CREATE TABLE EventGuides
(
  id INT GENERATED ALWAYS AS IDENTITY,
  eventId INT NOT NULL,
  guideId INT NOT NULL,
  PRIMARY KEY (id),
  FOREIGN KEY (eventId) REFERENCES Events(id),
  FOREIGN KEY (guideId) REFERENCES Users(id),
  UNIQUE (eventId, guideId),
  UNIQUE (eventId, id)
);

CREATE TABLE Reservations
(
  id INT GENERATED ALWAYS AS IDENTITY,
  numPeople INT NOT NULL,
  createdAt TIMESTAMP NOT NULL,
  userId INT NOT NULL,
  eventId INT NOT NULL,
  stateId INT NOT NULL,
  eventGuideId INT NOT NULL,
  PRIMARY KEY (id),
  FOREIGN KEY (userId) REFERENCES Users(id),
  FOREIGN KEY (eventId) REFERENCES Events(id),
  FOREIGN KEY (stateId) REFERENCES ReservationStates(id),
  FOREIGN KEY (eventId, eventGuideId) REFERENCES EventGuides(eventId, id),
  CHECK (numPeople > 0)
);

CREATE TABLE TripTags
(
  id INT GENERATED ALWAYS AS IDENTITY,
  name VARCHAR(50) NOT NULL,
  active BOOLEAN NOT NULL,
  PRIMARY KEY (id)
);
CREATE UNIQUE INDEX uq_triptags_active_name ON TripTags(name) WHERE active;

CREATE TABLE EventAddons
(
  id INT GENERATED ALWAYS AS IDENTITY,
  description VARCHAR(1000) NOT NULL,
  price NUMERIC(10,2) NOT NULL,
  capacity INT NOT NULL,
  eventId INT NOT NULL,
  addonId INT NOT NULL,
  active BOOLEAN NOT NULL,
  PRIMARY KEY (id),
  FOREIGN KEY (eventId) REFERENCES Events(id),
  FOREIGN KEY (addonId) REFERENCES Addons(id),
  CHECK (capacity >= 0)
);
CREATE UNIQUE INDEX uq_eventaddons_active_eventId_addonId ON EventAddons(eventId, addonId) WHERE active;

CREATE TABLE UserRole
(
  id INT GENERATED ALWAYS AS IDENTITY,
  roleId INT NOT NULL,
  userId INT NOT NULL,
  PRIMARY KEY (id),
  FOREIGN KEY (roleId) REFERENCES Roles(id),
  FOREIGN KEY (userId) REFERENCES Users(id),
  UNIQUE (roleId, userId)
);

CREATE TABLE TripActivity
(
  id INT GENERATED ALWAYS AS IDENTITY,
  sequenceOrder INT NOT NULL,
  tripId INT NOT NULL,
  activityId INT NOT NULL,
  PRIMARY KEY (id),
  FOREIGN KEY (tripId) REFERENCES Trips(id),
  FOREIGN KEY (activityId) REFERENCES Activities(id),
  UNIQUE (tripId, sequenceOrder),
  UNIQUE (tripId, activityId)
);

CREATE TABLE TripTag
(
  id INT GENERATED ALWAYS AS IDENTITY,
  tripId INT NOT NULL,
  tagId INT NOT NULL,
  PRIMARY KEY (id),
  FOREIGN KEY (tripId) REFERENCES Trips(id),
  FOREIGN KEY (tagId) REFERENCES TripTags(id),
  UNIQUE (tripId, tagId)
);

CREATE TABLE ReservationAddon
(
  id INT GENERATED ALWAYS AS IDENTITY,
  quantity INT NOT NULL,
  eventAddonId INT NOT NULL,
  reservationId INT NOT NULL,
  PRIMARY KEY (id),
  FOREIGN KEY (eventAddonId) REFERENCES EventAddons(id),
  FOREIGN KEY (reservationId) REFERENCES Reservations(id),
  UNIQUE (eventAddonId, reservationId)
);

CREATE TABLE Languages
(
  id INT GENERATED ALWAYS AS IDENTITY,
  name VARCHAR(50) NOT NULL,
  active BOOLEAN NOT NULL,
  PRIMARY KEY (id)
);
CREATE UNIQUE INDEX uq_languages_active_name ON Languages(name) WHERE active;

CREATE TABLE GuideLanguage
(
  id INT GENERATED ALWAYS AS IDENTITY,
  userId INT NOT NULL,
  languageId INT NOT NULL,
  PRIMARY KEY (id),
  FOREIGN KEY (userId) REFERENCES Users(id),
  FOREIGN KEY (languageId) REFERENCES Languages(id),
  UNIQUE (userId, languageId)
);

CREATE TABLE GuideRatings
(
  id INT GENERATED ALWAYS AS IDENTITY,
  rating INT NOT NULL,
  comment VARCHAR(500),
  createdAt TIMESTAMP NOT NULL,
  reservationId INT NOT NULL,
  active BOOLEAN NOT NULL,
  PRIMARY KEY (id),
  FOREIGN KEY (reservationId) REFERENCES Reservations(id),
  CHECK (rating BETWEEN 1 AND 5)
);
CREATE UNIQUE INDEX uq_guideratings_active_reservationid ON GuideRatings(reservationId) WHERE active;

CREATE TABLE TripRatings
(
  id INT GENERATED ALWAYS AS IDENTITY,
  rating INT NOT NULL,
  comment VARCHAR(500),
  createdAt TIMESTAMP NOT NULL,
  reservationId INT NOT NULL,
  active BOOLEAN NOT NULL,
  PRIMARY KEY (id),
  FOREIGN KEY (reservationId) REFERENCES Reservations(id),
  CHECK (rating BETWEEN 1 AND 5)
);
CREATE UNIQUE INDEX uq_tripratings_active_reservationid ON TripRatings(reservationId) WHERE active;

CREATE FUNCTION check_addon_matches_event() RETURNS TRIGGER AS $$
BEGIN
  IF (SELECT eventId FROM EventAddons WHERE id = NEW.eventAddonId) !=
     (SELECT eventId FROM Reservations WHERE id = NEW.reservationId) THEN
    RAISE EXCEPTION 'Addon (eventAddonId=%) nije dostupan na eventu rezervacije (reservationId=%)', NEW.eventAddonId, NEW.reservationId;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_check_addon_event
BEFORE INSERT OR UPDATE ON ReservationAddon
FOR EACH ROW EXECUTE FUNCTION check_addon_matches_event();

-- ---------------------------------------------------------------------------
-- Pogled za statistiku: ukupan iznos po rezervaciji.
-- Osnovna cijena izleta puta broj osoba, uvecano za odabrane dodatke.
-- Koriste ga prihod, popunjenost, najtrazeniji izleti i najtrazeniji dodatci,
-- pa je izracun na jednom mjestu umjesto da se ponavlja u svakom upitu.
-- ---------------------------------------------------------------------------
CREATE VIEW ReservationTotals AS
SELECT
  r.id AS reservationId,
  r.userId AS userId,
  r.eventId AS eventId,
  e.tripId AS tripId,
  e.startDatetime AS eventStart,
  r.createdAt AS reservedAt,
  rs.name AS reservationState,
  r.numPeople AS numPeople,
  t.basePrice * r.numPeople AS baseAmount,
  COALESCE(a.addonAmount, 0) AS addonAmount,
  t.basePrice * r.numPeople + COALESCE(a.addonAmount, 0) AS totalAmount
FROM Reservations r
JOIN Events e ON e.id = r.eventId
JOIN Trips t ON t.id = e.tripId
JOIN ReservationStates rs ON rs.id = r.stateId
LEFT JOIN (
  SELECT ra.reservationId, SUM(ea.price * ra.quantity) AS addonAmount
  FROM ReservationAddon ra
  JOIN EventAddons ea ON ea.id = ra.eventAddonId
  GROUP BY ra.reservationId
) a ON a.reservationId = r.id;
