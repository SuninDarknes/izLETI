const ZAGREB = { lat: 45.815, lng: 15.9819 };

async function initActivityMap() {
    const mapElement = document.getElementById("location-map");
    if (!mapElement) {
        return;
    }

    const { Map } = await google.maps.importLibrary("maps");
    const { AdvancedMarkerElement } = await google.maps.importLibrary("marker");
    const { Geocoder } = await google.maps.importLibrary("geocoding");
    const { LatLng } = await google.maps.importLibrary("core");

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

    if (hasPosition) {
        const locationName = editable ? locationNameInput.value : mapElement.dataset.locationName;
        showActivityPhotos(locationName, startLat, startLng);
    }

    if (!editable) {
        return;
    }

    const geocoder = new Geocoder();
    const { Place } = await google.maps.importLibrary("places");
    let lastPick = 0;

    function setLocation(position, name) {
        const { lat, lng } = new LatLng(position).toJSON();

        marker.position = { lat, lng };
        marker.map = map;
        latitudeInput.value = lat.toFixed(6);
        longitudeInput.value = lng.toFixed(6);
        locationNameInput.value = name.slice(0, 150);
        document.getElementById("map-error").classList.add("d-none");
    }

    async function pick(position, placeId) {
        const currentPick = ++lastPick;
        setLocation(position, "");

        let name = "";
        try {
            if (placeId) {
                const place = new Place({ id: placeId });
                await place.fetchFields({ fields: ["displayName"] });
                name = place.displayName;
            } else {
                const { results } = await geocoder.geocode({ location: position });
                name = results[0]?.formatted_address ?? "";
            }
        } catch (error) {
            console.error("Naziv lokacije nije dohvaćen:", error);
        }

        if (currentPick === lastPick) {
            setLocation(position, name);
            showPhotos();
        }
    }

    function showPhotos() {
        if (latitudeInput.value !== "") {
            showActivityPhotos(locationNameInput.value.trim(), Number(latitudeInput.value), Number(longitudeInput.value));
        }
    }

    map.addListener("click", event => {
        // bez ovoga Google otvori svoj oblačić za označeno mjesto
        event.stop();
        pick(event.latLng, event.placeId);
    });
    marker.addListener("dragend", () => pick(marker.position));
    locationNameInput.addEventListener("change", showPhotos);

    const searchInput = document.getElementById("map-search");
    const searchButton = document.getElementById("map-search-button");
    const searchError = document.getElementById("map-search-error");

    async function findLocation(query) {
        try {
            const { places } = await Place.searchByText({
                textQuery: query,
                fields: ["displayName", "location"],
                locationBias: map.getCenter(),
                maxResultCount: 1,
            });
            if (places.length > 0) {
                return { position: places[0].location, name: places[0].displayName };
            }
        } catch (error) {
            console.error("Pretraga mjesta nije uspjela:", error);
        }

        const { results } = await geocoder.geocode({ address: query });
        return { position: results[0].geometry.location, name: results[0].formatted_address };
    }

    async function search() {
        const query = searchInput.value.trim();
        if (query === "") {
            return;
        }

        const currentPick = ++lastPick;
        try {
            const { position, name } = await findLocation(query);
            if (currentPick !== lastPick) {
                return;
            }
            searchError.classList.add("d-none");
            map.setCenter(position);
            map.setZoom(15);
            setLocation(position, name);
            showPhotos();
        } catch {
            searchError.classList.remove("d-none");
        }
    }

    searchButton.addEventListener("click", search);
    searchInput.addEventListener("keydown", event => {
        if (event.key === "Enter") {
            event.preventDefault();
            search();
        }
    });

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
