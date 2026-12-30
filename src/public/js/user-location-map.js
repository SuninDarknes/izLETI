// Prikaz trenutne lokacije korisnika na karti. Dobavljanje lokacije se nalazi u user-location.js.

const DEFAULT_CENTER = { lat: 45.815, lng: 15.9819 }; // Zagreb; dok lokacija nije poznata

async function initUserLocationMap() {
    const mapElement = document.getElementById("user-location-map");
    if (!mapElement) {
        return;
    }

    const statusElement = document.getElementById("location-status");
    const detailsElement = document.getElementById("location-details");

    const { Map, Circle } = await google.maps.importLibrary("maps");
    const { AdvancedMarkerElement } = await google.maps.importLibrary("marker");

    const map = new Map(mapElement, {
        center: DEFAULT_CENTER,
        zoom: 12,
        mapId: mapElement.dataset.mapId || "DEMO_MAP_ID",
        streetViewControl: false,
    });

    const marker = new AdvancedMarkerElement({
        map: null,
        position: DEFAULT_CENTER,
        title: "Vaša lokacija",
    });

    // Krug pokazuje koliko je očitanje precizno
    const accuracyCircle = new Circle({
        map: null,
        strokeColor: "#0d6efd",
        strokeOpacity: 0.5,
        strokeWeight: 1,
        fillColor: "#0d6efd",
        fillOpacity: 0.12,
    });

    function showStatus(message, variant) {
        statusElement.textContent = message;
        statusElement.className = `alert alert-${variant}`;
    }

    // Karta prati lokaciju dok je korisnik sam ne pomakne. Tada mu se ponudi centriranje karte,
    // da ga sljedeće očitanje ne vrati s mjesta koje gleda.
    const recenterButton = document.getElementById("location-recenter");
    let following = true;
    let zoomed = false;
    let lastPoint = null;

    map.addListener("dragstart", () => {
        following = false;
        recenterButton.classList.remove("d-none");
    });

    recenterButton.addEventListener("click", () => {
        following = true;
        recenterButton.classList.add("d-none");
        if (lastPoint) {
            map.setCenter(lastPoint);
        }
    });

    showStatus("Tražim lokaciju, dopustite pristup u pregledniku.", "secondary");

    const stopWatching = watchUserLocation(
        (position) => {
            const point = { lat: position.latitude, lng: position.longitude };
            lastPoint = point;

            marker.position = point;
            marker.map = map;
            accuracyCircle.setCenter(point);
            accuracyCircle.setRadius(position.accuracy);
            accuracyCircle.setMap(map);

            if (following) {
                map.setCenter(point);
                if (!zoomed) {
                    map.setZoom(16);
                    zoomed = true;
                }
            }

            showStatus("Lokacija je poznata, pratim je.", "success");
            detailsElement.textContent =
                `${position.latitude.toFixed(6)}, ${position.longitude.toFixed(6)}`
                + ` (±${Math.round(position.accuracy)} m)`;
        },
        (reason, message) => {
            showStatus(message, reason === "denied" || reason === "insecure" ? "danger" : "warning");
        });

    window.addEventListener("pagehide", stopWatching);
}
