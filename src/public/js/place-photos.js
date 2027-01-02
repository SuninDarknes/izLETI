async function findPhotos(locationName, lat, lng) {
    if (!googlePhotosEnabled) {
        return [];
    }

    const { Place } = await google.maps.importLibrary("places");
    const area = { center: { lat, lng }, radius: 200 };

    if (locationName) {
        const { places } = await Place.searchByText({
            textQuery: locationName,
            fields: ["location", "photos"],
            locationBias: area,
            maxResultCount: 1,
        });
        const place = places[0];
        // isti naziv može postojati i u drugom gradu
        const isNear = place?.location &&
            Math.abs(place.location.lat() - lat) < 0.02 &&
            Math.abs(place.location.lng() - lng) < 0.02;
        if (isNear && place.photos?.length > 0) {
            return place.photos;
        }
    }

    // Obična adresa nema slike pa uzimamo najbližu znamenitost
    const { places } = await Place.searchNearby({
        fields: ["photos"],
        locationRestriction: area,
        includedTypes: ["tourist_attraction", "museum", "park"],
        rankPreference: "DISTANCE",
        maxResultCount: 5,
    });
    return places.find(place => place.photos?.length > 0)?.photos ?? [];
}

function fillPhotoSlot(slot, photo, alt) {
    slot.querySelector("figure")?.remove();
    slot.classList.toggle("loading", Boolean(photo));
    if (!photo) {
        return;
    }

    const figure = document.createElement("figure");
    const img = document.createElement("img");
    img.alt = alt;
    img.onload = () => {
        if (figure.isConnected) {
            slot.classList.remove("loading");
        }
    };
    img.onerror = () => {
        if (figure.isConnected) {
            fillPhotoSlot(slot, null);
        }
    };
    figure.append(img);

    // Google traži da uz sliku piše autor
    const author = photo.authorAttributions?.[0];
    if (author) {
        const caption = document.createElement("figcaption");
        const link = document.createElement("a");
        link.href = author.uri;
        link.target = "_blank";
        link.rel = "noopener noreferrer";
        link.textContent = author.displayName;
        caption.append(link);
        figure.append(caption);
    }

    slot.append(figure);
    img.src = photo.getURI({ maxWidth: 800 });
}

let lastPhotoRequest = 0;

async function showActivityPhotos(locationName, lat, lng) {
    const slots = document.querySelectorAll("#activity-photos .photo-slot");
    if (slots.length === 0) {
        return;
    }
    const message = document.getElementById("activity-photos-message");
    const request = ++lastPhotoRequest;

    message?.classList.add("invisible");
    slots.forEach(slot => {
        slot.querySelector("figure")?.remove();
        slot.classList.add("loading");
    });

    let photos = [];
    try {
        photos = await findPhotos(locationName, lat, lng);
    } catch (error) {
        console.error("Slike lokacije nisu dohvaćene:", error);
    }

    if (request !== lastPhotoRequest) {
        return;
    }

    slots.forEach((slot, i) => fillPhotoSlot(slot, photos[i], locationName));
    message?.classList.toggle("invisible", photos.length > 0 || !googlePhotosEnabled);
}

async function showEventPhoto(slot) {
    const { name, locationName, lat, lng } = slot.dataset;

    let photos = [];
    try {
        photos = await findPhotos(locationName, Number(lat), Number(lng));
    } catch (error) {
        console.error("Slika događaja nije dohvaćena:", error);
    }
    fillPhotoSlot(slot, photos[0], name);
}

function initEventPhotos() {
    // slike se dohvaćaju tek kad kartica dođe na ekran, da se ne troši API
    const observer = new IntersectionObserver(entries => {
        entries.filter(entry => entry.isIntersecting).forEach(entry => {
            observer.unobserve(entry.target);
            showEventPhoto(entry.target);
        });
    });
    document.querySelectorAll(".event-photo").forEach(slot => observer.observe(slot));
}
