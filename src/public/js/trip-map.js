// Karta izleta: mjesto okupljanja i aktivnosti spojene redom kojim se obilaze.

async function initTripMap() {
    const mapElement = document.getElementById("trip-map");
    if (!mapElement) {
        return;
    }

    const { Map, InfoWindow, Polyline } = await google.maps.importLibrary("maps");
    const { AdvancedMarkerElement } = await google.maps.importLibrary("marker");
    const { LatLngBounds } = await google.maps.importLibrary("core");

    // prva točka je mjesto okupljanja, ostale su aktivnosti
    const points = JSON.parse(mapElement.dataset.points);
    const photos = points.map(() => []);

    const map = new Map(mapElement, {
        center: points[0],
        zoom: 14,
        mapId: mapElement.dataset.mapId || "DEMO_MAP_ID",
        streetViewControl: false,
    });
    const infoWindow = new InfoWindow();
    const bounds = new LatLngBounds();

    points.forEach((point, i) => {
        const position = { lat: point.lat, lng: point.lng };
        bounds.extend(position);

        const label = document.createElement("div");
        label.className = `trip-marker ${i === 0 ? "trip-marker-start" : ""}`;
        label.textContent = i === 0 ? "S" : i;

        const marker = new AdvancedMarkerElement({
            map,
            position,
            content: label,
            title: point.name,
            gmpClickable: true,
        });
        marker.addListener("click", () => {
            const content = document.createElement("div");
            content.style.width = "220px";

            const name = document.createElement("strong");
            name.textContent = i === 0 ? point.name : `${i}. ${point.name}`;
            const location = document.createElement("div");
            location.textContent = point.locationName;
            content.append(name, location);

            if (photos[i].length > 0) {
                const slot = document.createElement("div");
                slot.className = "photo-slot rounded mt-1";
                fillPhotoSlot(slot, photos[i][0], point.name);
                content.append(slot);
            }
            infoWindow.setContent(content);
            infoWindow.open({ map, anchor: marker });
        });
    });

    new Polyline({
        map,
        path: points.map(({ lat, lng }) => ({ lat, lng })),
        strokeColor: "#8f81ca",
        strokeWeight: 4,
        icons: [{
            icon: { path: google.maps.SymbolPath.FORWARD_OPEN_ARROW },
            offset: "60px",
            repeat: "120px",
        }],
    });

    if (points.length > 1) {
        map.fitBounds(bounds, 50);
    }

    // Slike aktivnosti: na karticu, u oblačić na karti i u galeriju
    await Promise.all(points.map(async (point, i) => {
        if (i === 0) {
            return;
        }
        try {
            photos[i] = await findPhotos(point.locationName, point.lat, point.lng);
        } catch (error) {
            console.error("Slike aktivnosti nisu dohvaćene:", error);
        }
        fillPhotoSlot(document.getElementById(`activity-photo-${point.id}`), photos[i][0], point.name);
    }));

    // Galerija ima 4 mjesta: prvo po jedna slika svake aktivnosti, pa druga...
    const gallery = [];
    for (let n = 0; n < 4; n++) {
        photos.forEach((list, i) => {
            if (list[n]) {
                gallery.push({ photo: list[n], name: points[i].name });
            }
        });
    }
    document.querySelectorAll("#trip-gallery .photo-slot").forEach((slot, i) => {
        fillPhotoSlot(slot, gallery[i]?.photo, gallery[i]?.name);
    });
}
