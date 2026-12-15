// Karta za aktivnosti (Google Maps JavaScript API).
// Na formi (data-editable="true") klik na kartu ili povlačenje oznake postavlja
// koordinate u skrivena polja i popunjava naziv lokacije ako je prazan.
// Na stranici aktivnosti karta samo prikazuje oznaku.

const ZAGREB = { lat: 45.815, lng: 15.9819 };

async function initActivityMap() {
    const mapElement = document.getElementById("activity-map");
    if (!mapElement) {
        return;
    }

    const { Map } = await google.maps.importLibrary("maps");
    const { AdvancedMarkerElement } = await google.maps.importLibrary("marker");
    const { Geocoder } = await google.maps.importLibrary("geocoding");

    const editable = mapElement.dataset.editable === "true";
    const latitudeInput = document.getElementById("latitude");
    const longitudeInput = document.getElementById("longitude");
    const locationNameInput = document.getElementById("locationName");

    const startLat = parseFloat(mapElement.dataset.lat);
    const startLng = parseFloat(mapElement.dataset.lng);
    const hasPosition = Number.isFinite(startLat) && Number.isFinite(startLng);
    const startPosition = hasPosition ? { lat: startLat, lng: startLng } : ZAGREB;

    const map = new Map(mapElement, {
        center: startPosition,
        zoom: hasPosition ? 15 : 12,
        mapId: mapElement.dataset.mapId || "DEMO_MAP_ID",
        streetViewControl: false,
    });

    const marker = new AdvancedMarkerElement({
        map: hasPosition ? map : null,
        position: startPosition,
        gmpDraggable: editable,
    });

    if (!editable) {
        return;
    }

    const geocoder = new Geocoder();

    function setPosition(position, fillLocationName) {
        const lat = typeof position.lat === "function" ? position.lat() : position.lat;
        const lng = typeof position.lng === "function" ? position.lng() : position.lng;

        marker.position = { lat, lng };
        marker.map = map;
        latitudeInput.value = lat.toFixed(6);
        longitudeInput.value = lng.toFixed(6);

        if (fillLocationName && locationNameInput.value.trim() === "") {
            geocoder.geocode({ location: { lat, lng } })
                .then(({ results }) => {
                    if (results.length > 0) {
                        locationNameInput.value = results[0].formatted_address;
                    }
                })
                .catch(() => {
                    // naziv lokacije nije obavezan, korisnik ga može upisati sam
                });
        }
    }

    map.addListener("click", event => setPosition(event.latLng, true));
    marker.addListener("dragend", () => setPosition(marker.position, true));

    // Pretraga adrese: pomakne kartu i oznaku na prvi rezultat
    const searchInput = document.getElementById("map-search");
    const searchButton = document.getElementById("map-search-button");
    const searchError = document.getElementById("map-search-error");

    function search() {
        const address = searchInput.value.trim();
        if (address === "") {
            return;
        }

        geocoder.geocode({ address })
            .then(({ results }) => {
                searchError.classList.add("d-none");
                const place = results[0];
                map.setCenter(place.geometry.location);
                map.setZoom(15);
                locationNameInput.value = place.formatted_address;
                setPosition(place.geometry.location, false);
            })
            .catch(() => {
                searchError.classList.remove("d-none");
            });
    }

    searchButton.addEventListener("click", search);
    searchInput.addEventListener("keydown", event => {
        // Enter u tražilici ne smije poslati cijelu formu
        if (event.key === "Enter") {
            event.preventDefault();
            search();
        }
    });

    // Skrivena polja preglednik ne provjerava pa to radimo sami
    mapElement.closest("form").addEventListener("submit", event => {
        // gumb Izbriši ima formnovalidate, njega ne blokiramo
        if (event.submitter?.formNoValidate) {
            return;
        }
        if (latitudeInput.value === "" || longitudeInput.value === "") {
            event.preventDefault();
            document.getElementById("map-error").classList.remove("d-none");
            mapElement.scrollIntoView({ behavior: "smooth", block: "center" });
        }
    });
}
