// Dobavljanje lokacije korisnika preko preglednika.

const LOCATION_OPTIONS = {
    enableHighAccuracy: true,
    timeout: 10000,
    maximumAge: 5000,
};

// Razlozi zbog kojih lokacija nije dostupna, s porukom za korisnika.
const LOCATION_REASONS = {
    unsupported: "Preglednik ne podržava geolokaciju.",
    insecure: "Lokacija je dostupna samo preko HTTPS-a ili na localhostu.",
    denied: "Pristup lokaciji nije dopušten.",
    unavailable: "Lokacija trenutno nije poznata, čekam signal.",
    timeout: "Lokacija se ne može odrediti, pokušavam dalje.",
};

function locationReason(error) {
    if (error.code === error.PERMISSION_DENIED) {
        return "denied";
    }
    if (error.code === error.TIMEOUT) {
        return "timeout";
    }
    return "unavailable";
}

/**
 * Prati lokaciju korisnika dok se ne pozove vraćena funkcija.
 * Pogreška ne prekida praćenje: preglednik javlja ponovno kad se signal vrati.
 * @param {(position : {latitude : number, longitude : number, accuracy : number}) => void} onPosition
 * @param {(reason : string, message : string) => void} onError
 * @returns {() => void} funkcija koja prekida praćenje
 */
function watchUserLocation(onPosition, onError) {
    if (!("geolocation" in navigator)) {
        onError("unsupported", LOCATION_REASONS.unsupported);
        return () => {};
    }

    // Preglednici daju lokaciju samo u sigurnom kontekstu, inače bi poziv tiho istekao.
    if (!window.isSecureContext) {
        onError("insecure", LOCATION_REASONS.insecure);
        return () => {};
    }

    const watchId = navigator.geolocation.watchPosition(
        (position) => onPosition({
            latitude: position.coords.latitude,
            longitude: position.coords.longitude,
            accuracy: position.coords.accuracy,
        }),
        (error) => {
            const reason = locationReason(error);
            onError(reason, LOCATION_REASONS[reason]);
        },
        LOCATION_OPTIONS);

    return () => navigator.geolocation.clearWatch(watchId);
}
