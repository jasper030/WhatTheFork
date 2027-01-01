import { setOptions, importLibrary } from "@googlemaps/js-api-loader";

function getCurrentLocation() {
    return new Promise((resolve, reject) => {
        navigator.geolocation.getCurrentPosition((position) => {
            resolve({
                lat: position.coords.latitude,
                lng: position.coords.longitude
            });
        },
        (error) => reject(error)
        );
    });
}; 

async function main() {
    const MAP_KEY = import.meta.env.VITE_GOOGLE_MAPS_API_KEY;
    setOptions({key: MAP_KEY});

    const { Map, InfoWindow } = await importLibrary("maps");
    const { AdvancedMarkerElement } = await importLibrary("marker");

    let currentLocation;
    try {
        currentLocation = await getCurrentLocation();
    } catch (err) {
        alert(`Could not get your location: ${err.message}`);
        return;
    }

    // Create map element
    const mapEl = document.getElementById("map");
    const mapOptions = {
        center: currentLocation,
        zoom: 14,
        mapId: "STORE_MAP",
    };

    const map = new Map(mapEl, mapOptions);

    // Show user position
    new AdvancedMarkerElement({
        map: map,
        position: currentLocation,
        title: "You",
    });

    let storeMarker = null;
    let storeInfo = null;
    // Button function
    document.getElementById("getFood").addEventListener("click", () => {
        const apiUrl = import.meta.env.VITE_API_URL || '/.netlify/functions/';
        fetch(`${apiUrl}get_food?lat=${currentLocation.lat}&lng=${currentLocation.lng}`)
        .then(res => res.json())
        .then(data => {
            // Check for valid restaurant data
            if (
                data &&
                typeof data === "object" &&
                typeof data.name === "string" &&
                typeof data.address === "string" &&
                data.location &&
                typeof data.location.lat === "number" &&
                typeof data.location.lng === "number"
            ) {
                if (storeInfo !== null) {
                    storeInfo.close();
                }
                if (storeMarker !== null) {
                    storeMarker.map = null; // Remove the marker from the map
                }
                storeMarker = new AdvancedMarkerElement({
                        map: map,
                        position: {
                            lat: data.location.lat, 
                            lng: data.location.lng,
                        },
                });
                storeInfo = new InfoWindow({
                    content: `<h3>${data.name}</h3>
                              <p>${data.address}</p>
                              <p>⭐ ${data.rating}</p>`,
                    headerContent: `Store information`,
                });
                
                storeInfo.open({
                    anchor: storeMarker,
                    map: map,
                });
                
            } else if (
                data &&
                typeof data === "object" &&
                typeof data.message === "string"
            ) {
                alert(data.message); // Show the message from the API
            } else {
                alert("No valid restaurant data found.");
            }
        })
        .catch(error => {
            alert(`Error: ${error.message}`);
        });
    });
};

main();
